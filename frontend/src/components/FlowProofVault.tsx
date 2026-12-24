import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  ShieldCheck,
  ShieldX,
  Upload,
  Stamp,
  UserCheck,
  ArrowUpRight,
  AlertCircle,
  ChevronDown,
  RefreshCw,
  FileImage,
  FileText,
  FlaskConical,
} from "lucide-react";
import type { DemoData } from "../lib/schemas";
import {
  hashBytes,
  getReadContract,
  isValidAddress,
  MAX_HASH_FILE_BYTES,
} from "../contracts/fixhua";
import {
  formatFriendlyRpcError,
  formatIstTimestamp,
  shortAddress,
  shortHash,
} from "../lib/format";
import { etherscanTxUrl } from "../contracts/config";
import { RoleChip } from "./RoleChip";

interface FlowProofVaultProps {
  demoData: DemoData;
  isLiveConfigured: boolean;
  walletAddress: string;
  walletReady: boolean;
  busy: boolean;
  lastTxHash: string;
  refreshTick?: number;
  autoTamperTick?: number;
  onStamp: (docHash: string) => Promise<void>;
  onCosign: (tenant: string, docHash: string) => Promise<void>;
}

interface TamperDiff {
  byteIndex: number;
  beforeHex: string;
  afterHex: string;
  tamperedHash: string;
}

type VerifyPairState =
  | { status: "idle" }
  | { status: "invalid-owner" }
  | { status: "checking" }
  | { status: "rpc-error"; message: string }
  | {
      status: "done";
      source: "live" | "simulated";
      originalStampedAt: bigint;
      originalCosignedAt: bigint;
      tamperedStampedAt: bigint;
    };

function buildTamperCopy(bytes: Uint8Array): TamperDiff {
  const copy = new Uint8Array(bytes);
  const idx = copy.length - 1;
  const before = copy[idx];
  const after = before ^ 0x01;
  copy[idx] = after;
  return {
    byteIndex: idx,
    beforeHex: `0x${before.toString(16).padStart(2, "0")}`,
    afterHex: `0x${after.toString(16).padStart(2, "0")}`,
    tamperedHash: hashBytes(copy),
  };
}

export function FlowProofVault({
  demoData,
  isLiveConfigured,
  walletAddress,
  walletReady,
  busy,
  lastTxHash,
  refreshTick = 0,
  autoTamperTick = 0,
  onStamp,
  onCosign,
}: FlowProofVaultProps) {
  const sample = demoData.vaultSample;
  const defaultLookupOwner = isValidAddress(sample.defaultOwnerAddress)
    ? sample.defaultOwnerAddress
    : walletAddress || sample.defaultOwnerAddress;
  const [loadedLabel, setLoadedLabel] = useState(sample.title);
  const [loadedIsImage, setLoadedIsImage] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string>(sample.assetPath);
  const [isObjectUrl, setIsObjectUrl] = useState(false);
  const [loadedBytes, setLoadedBytes] = useState<Uint8Array | null>(null);
  const [originalHash, setOriginalHash] = useState("");
  const [tamperDiff, setTamperDiff] = useState<TamperDiff | null>(null);
  const [fileError, setFileError] = useState("");
  const [ownerInput, setOwnerInput] = useState<string>(defaultLookupOwner);
  const [cosignerInput, setCosignerInput] = useState<string>(sample.defaultLandlordAddress);
  const [verifyNonce, setVerifyNonce] = useState(0);
  const [verifyState, setVerifyState] = useState<VerifyPairState>({ status: "idle" });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hasCustomUploadRef = useRef(false);
  const lastTamperTickRef = useRef(0);

  // Clean up object URLs so uploaded image previews never leak memory.
  useEffect(() => {
    return () => {
      if (isObjectUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [isObjectUrl, previewUrl]);

  async function loadBuiltInSample(force = false) {
    try {
      const res = await fetch(sample.assetPath);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (!force && hasCustomUploadRef.current) return;
      hasCustomUploadRef.current = false;
      setLoadedBytes(bytes);
      setOriginalHash(hashBytes(bytes));
      setLoadedLabel("move-in-meter.svg (Sample Move-In Photo)");
      setLoadedIsImage(true);
      setIsObjectUrl(false);
      setPreviewUrl(sample.assetPath);
      setFileError("");
      if (force) setTamperDiff(null);
    } catch {
      setFileError("Could not load built-in move-in sample.");
    }
  }

  useEffect(() => {
    void loadBuiltInSample(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sample.assetPath]);

  // Allow Judge Quick-Verify strip to run the 1-byte tamper lab in 1 click.
  useEffect(() => {
    if (autoTamperTick === 0 || autoTamperTick === lastTamperTickRef.current) return;
    lastTamperTickRef.current = autoTamperTick;
    if (loadedBytes) {
      setTamperDiff(buildTamperCopy(loadedBytes));
      return;
    }
    void fetch(sample.assetPath)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        const bytes = new Uint8Array(buf);
        setLoadedBytes(bytes);
        setOriginalHash(hashBytes(bytes));
        setLoadedLabel("move-in-meter.svg (Sample Move-In Photo)");
        setLoadedIsImage(true);
        setIsObjectUrl(false);
        setPreviewUrl(sample.assetPath);
        setTamperDiff(buildTamperCopy(bytes));
      })
      .catch(() => {
        setFileError("Could not load built-in move-in sample.");
      });
  }, [autoTamperTick, loadedBytes, sample.assetPath]);

  // Verify original hash (and tampered hash if simulated) live on Sepolia.
  useEffect(() => {
    if (!originalHash) return;
    if (!isValidAddress(ownerInput)) {
      setVerifyState({ status: "invalid-owner" });
      return;
    }

    if (!isLiveConfigured) {
      const ownerMatchesSample =
        ownerInput.trim().toLowerCase() === sample.defaultOwnerAddress.toLowerCase();
      const cosignerMatchesSample =
        cosignerInput.trim().toLowerCase() === sample.defaultLandlordAddress.toLowerCase();
      setVerifyState({
        status: "done",
        source: "simulated",
        originalStampedAt: ownerMatchesSample ? 1766569200n : 0n,
        originalCosignedAt: ownerMatchesSample && cosignerMatchesSample ? 1766569500n : 0n,
        tamperedStampedAt: 0n,
      });
      return;
    }

    let cancelled = false;
    setVerifyState({ status: "checking" });
    const contract = getReadContract();
    const cleanOwner = ownerInput.trim();
    const cosignerValid = isValidAddress(cosignerInput);
    const cleanCosigner = cosignerInput.trim();

    Promise.all([
      contract.verifyDoc(cleanOwner, originalHash) as Promise<bigint>,
      cosignerValid
        ? (contract.verifyCosign(cleanOwner, originalHash, cleanCosigner) as Promise<bigint>)
        : Promise.resolve(0n),
      tamperDiff
        ? (contract.verifyDoc(cleanOwner, tamperDiff.tamperedHash) as Promise<bigint>)
        : Promise.resolve(0n),
    ])
      .then(([origTs, cosignTs, tamperTs]) => {
        if (!cancelled) {
          setVerifyState({
            status: "done",
            source: "live",
            originalStampedAt: origTs,
            originalCosignedAt: cosignTs,
            tamperedStampedAt: tamperTs,
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const raw = err instanceof Error ? err.message : "Could not query Sepolia RPC.";
          setVerifyState({
            status: "rpc-error",
            message: formatFriendlyRpcError(raw),
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    originalHash,
    tamperDiff,
    ownerInput,
    cosignerInput,
    isLiveConfigured,
    sample.defaultOwnerAddress,
    sample.defaultLandlordAddress,
    verifyNonce,
    refreshTick,
  ]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (file.size === 0) {
      setFileError("Selected file is empty (0 bytes). Choose a non-empty file.");
      return;
    }
    if (file.size > MAX_HASH_FILE_BYTES) {
      setFileError("File exceeds 10 MB limit. Hash a smaller photo or PDF.");
      return;
    }
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const digest = hashBytes(buf);
      hasCustomUploadRef.current = true;
      setLoadedBytes(buf);
      setOriginalHash(digest);
      setTamperDiff(null);
      setLoadedLabel(`${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`);
      const isImg = file.type.startsWith("image/") || /\.(png|jpe?g|webp|svg|gif)$/i.test(file.name);
      setLoadedIsImage(isImg);
      if (isImg) {
        const nextUrl = URL.createObjectURL(file);
        setIsObjectUrl(true);
        setPreviewUrl(nextUrl);
      } else {
        setIsObjectUrl(false);
        setPreviewUrl("");
      }
      setFileError("");
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "Could not hash selected file.");
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handleSimulateTamper() {
    if (!loadedBytes) return;
    setTamperDiff(buildTamperCopy(loadedBytes));
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    void handleFile(e.dataTransfer.files?.[0]);
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    void handleFile(e.target.files?.[0]);
  }

  const origVerified = verifyState.status === "done" && verifyState.originalStampedAt > 0n;
  const tamperVerified = verifyState.status === "done" && verifyState.tamperedStampedAt > 0n;
  const isRpcError = verifyState.status === "rpc-error";
  const isInvalidOwner = verifyState.status === "invalid-owner";

  return (
    <div className="ledger-card space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-xl font-medium leading-snug text-[var(--ink)] sm:text-2xl">
            Proof Vault &amp; Tamper Lab
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-muted)] sm:text-sm">
            {sample.subtitle}
          </p>
        </div>
        <span className="rounded-full border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-semibold text-[var(--accent)]">
          Move-In Deposit Vault
        </span>
      </div>

      {/* Role Chips */}
      <div className="flex flex-wrap items-center gap-2" aria-label="Vault addresses">
        <RoleChip role="Tenant" address={ownerInput} tone="default" />
        <RoleChip role="Landlord" address={cosignerInput} tone="accent" />
        {walletAddress && walletAddress.toLowerCase() !== ownerInput.toLowerCase() ? (
          <button
            type="button"
            onClick={() => setOwnerInput(walletAddress)}
            className="inline-flex min-h-[36px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            Check my connected wallet
          </button>
        ) : null}
      </div>

      {/* 1-Tap Controls */}
      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
        <button
          type="button"
          onClick={() => void loadBuiltInSample(true)}
          className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold sm:w-auto"
        >
          <FileImage className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <span>Load Sample Move-In Photo</span>
        </button>

        <button
          type="button"
          onClick={handleSimulateTamper}
          disabled={!loadedBytes}
          className="btn-danger inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
        >
          <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Simulate 1-Byte Tamper (Edited Photo)</span>
        </button>
      </div>

      {/* Drag & drop local file hasher */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="rounded-xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg)] p-4 text-center"
      >
        <Upload className="mx-auto h-5 w-5 text-[var(--ink-muted)]" aria-hidden="true" />
        <p className="mt-1.5 text-sm font-medium text-[var(--ink)]">
          Upload your own photo or PDF to hash locally (never uploaded)
        </p>
        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
          Only the 32-byte keccak256 fingerprint leaves your browser. Max 10 MB.
        </p>
        <label
          htmlFor="vault-file-input"
          className="btn-secondary mt-3 inline-flex w-full cursor-pointer items-center justify-center rounded-xl px-4 text-sm font-semibold sm:w-auto sm:text-xs"
        >
          Choose file from device
        </label>
        <input
          ref={fileInputRef}
          id="vault-file-input"
          type="file"
          onChange={handleInputChange}
          className="sr-only"
        />
      </div>

      {fileError ? (
        <p role="alert" className="text-xs font-medium text-[var(--danger)]">
          {fileError}
        </p>
      ) : null}

      {/* RPC or invalid owner guard */}
      {isRpcError || isInvalidOwner ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-[var(--amber)] bg-[var(--amber-soft)] p-3.5 text-sm text-[var(--ink)] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--amber)]" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {isInvalidOwner
                  ? "Enter a valid tenant Ethereum address"
                  : "Live verification paused (RPC unreachable)"}
              </p>
              <p className="text-xs">
                {verifyState.status === "rpc-error"
                  ? `${verifyState.message} Local keccak256 hashes remain valid.`
                  : "Expected a 20-byte address starting with 0x. Edit inside Demo / Auditor Controls below."}
              </p>
            </div>
          </div>
          {isRpcError ? (
            <button
              type="button"
              onClick={() => setVerifyNonce((n) => n + 1)}
              className="btn-secondary inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Retry</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Dramatic side-by-side comparison (Original vs 1-Byte Tampered Copy) */}
      <div className={`grid gap-4 ${tamperDiff ? "md:grid-cols-2" : "md:grid-cols-[1.1fr_0.9fr]"}`}>
        {/* Original Card */}
        <article
          className={`rounded-2xl border p-4 ${
            origVerified
              ? "border-[var(--accent)] bg-[var(--accent-soft)]/50"
              : "border-[var(--border)] bg-[var(--surface)]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${origVerified ? "text-[var(--accent)]" : "text-[var(--ink-muted)]"}`}
                aria-hidden="true"
              />
              Original File
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                verifyState.status === "checking"
                  ? "bg-[var(--surface-warm)] text-[var(--ink-muted)]"
                  : origVerified
                    ? "bg-[var(--accent)] text-white"
                    : "bg-[var(--amber-soft)] text-[var(--amber)]"
              }`}
            >
              {verifyState.status === "checking"
                ? "Checking…"
                : origVerified
                  ? "Verified On-Chain"
                  : "Not Yet Stamped"}
            </span>
          </div>

          <p className="mt-2 truncate text-xs font-medium text-[var(--ink-muted)]">{loadedLabel}</p>
          <p className="mt-1 break-all rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 font-mono text-[11px] text-[var(--ink)]">
            {originalHash || "Computing keccak256…"}
          </p>

          {verifyState.status === "done" ? (
            <div className="mt-3 space-y-1 text-xs text-[var(--ink)]">
              <p>
                <strong>verifyDoc:</strong>{" "}
                <span className="font-mono">
                  {origVerified
                    ? formatIstTimestamp(verifyState.originalStampedAt)
                    : "Timestamp 0 (tap Stamp Hash to record on Sepolia)"}
                </span>
              </p>
              <p>
                <strong>Landlord co-sign ({shortAddress(cosignerInput)}):</strong>{" "}
                <span className="font-mono">
                  {verifyState.originalCosignedAt > 0n
                    ? formatIstTimestamp(verifyState.originalCosignedAt)
                    : "Not co-signed by this wallet"}
                </span>
              </p>
              {verifyState.source === "simulated" ? (
                <p className="text-[var(--amber)]">Preview mode — live check runs with deployed address.</p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-4 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
            <button
              type="button"
              onClick={() => void onStamp(originalHash)}
              disabled={!isLiveConfigured || !walletReady || !originalHash || busy}
              className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
            >
              <Stamp className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Stamp Hash</span>
            </button>
            <button
              type="button"
              onClick={() => void onCosign(ownerInput.trim(), originalHash)}
              disabled={
                !isLiveConfigured || !walletReady || !originalHash || !isValidAddress(ownerInput) || busy
              }
              className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
            >
              <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Landlord Co-Sign</span>
            </button>
          </div>
        </article>

        {/* Right slot: either live visual preview OR side-by-side Tampered Copy */}
        {tamperDiff ? (
          <article className="rounded-2xl border border-[var(--danger)] bg-[var(--danger-soft)]/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--danger)]">
                <ShieldX className="h-4 w-4 shrink-0" aria-hidden="true" />
                Tampered Copy (+1 byte)
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  tamperVerified
                    ? "bg-[var(--amber)] text-white"
                    : "bg-[var(--danger)] text-white"
                }`}
              >
                {verifyState.status === "checking"
                  ? "Checking…"
                  : tamperVerified
                    ? "Unexpected Match"
                    : "Timestamp 0 · No Record"}
              </span>
            </div>

            <p className="mt-2 text-xs font-medium text-[var(--ink)]">
              Modified byte #{tamperDiff.byteIndex.toLocaleString("en-IN")}:{" "}
              <code className="rounded bg-white px-1 py-0.5">{tamperDiff.beforeHex}</code>{" "}
              &rarr;{" "}
              <code className="rounded bg-white px-1 py-0.5 text-[var(--danger)]">
                {tamperDiff.afterHex}
              </code>
            </p>
            <p className="mt-1 break-all rounded-lg border border-[var(--danger)]/35 bg-white p-2 font-mono text-[11px] text-[var(--danger)]">
              {tamperDiff.tamperedHash}
            </p>

            <p className="mt-3 text-xs text-[var(--ink)]">
              <strong>Live Sepolia verifyDoc result:</strong>{" "}
              <span className="font-mono font-semibold text-[var(--danger)]">
                {tamperVerified
                  ? formatIstTimestamp(
                      verifyState.status === "done" ? verifyState.tamperedStampedAt : 0n,
                    )
                  : "0 (No Record found)"}
              </span>
            </p>
            <p className="mt-1.5 text-xs text-[var(--ink-muted)]">
              Hash changed from <code className="font-mono">{shortHash(originalHash)}</code> to{" "}
              <code className="font-mono">{shortHash(tamperDiff.tamperedHash)}</code>. Even an invisible 1-byte edit invalidates the proof immediately.
            </p>

            <button
              type="button"
              onClick={() => setTamperDiff(null)}
              className="btn-secondary mt-4 inline-flex w-full items-center justify-center rounded-xl px-3.5 text-xs font-semibold sm:w-auto"
            >
              Back to File Preview
            </button>
          </article>
        ) : (
          <div className="min-w-0 space-y-2.5">
            {loadedIsImage && previewUrl ? (
              <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-warm)]">
                <img
                  src={previewUrl}
                  alt={`Preview of ${loadedLabel}`}
                  className="block aspect-[16/9] h-auto w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex aspect-[16/9] flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-warm)] p-4 text-center">
                <FileText className="h-8 w-8 text-[var(--accent)]" aria-hidden="true" />
                <p className="max-w-full truncate text-sm font-medium text-[var(--ink)]">
                  {loadedLabel}
                </p>
                <p className="text-xs text-[var(--ink-muted)]">Non-image document hashed in memory</p>
              </div>
            )}
            <p className="text-xs text-[var(--ink-muted)]">
              Bharosa: co-signs are keyed per <code>(tenant, docHash, cosigner)</code> so strangers cannot block your landlord&rsquo;s signature.
            </p>
          </div>
        )}
      </div>

      {/* Progressive disclosure: raw hex owner & co-signer address fields */}
      <details className="auditor-details rounded-xl border border-[var(--border-strong)] bg-[var(--bg)]">
        <summary className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <div className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--ink)]">
                Demo / Auditor Controls
              </span>
              <span className="block text-[11px] text-[var(--ink-muted)]">
                Override tenant &amp; landlord addresses ({shortAddress(ownerInput)})
              </span>
            </div>
          </div>
          <ChevronDown
            className="auditor-chevron h-4 w-4 shrink-0 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
        </summary>

        <div className="grid gap-3 rounded-b-xl border-t border-[var(--border)] bg-[var(--surface)] p-3.5 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="vault-owner-addr" className="block text-xs font-medium text-[var(--ink-muted)]">
              Tenant / Owner address
            </label>
            <input
              id="vault-owner-addr"
              type="text"
              value={ownerInput}
              onChange={(e) => setOwnerInput(e.target.value)}
              className="field-input mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-[var(--ink)]"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="vault-cosigner-addr" className="block text-xs font-medium text-[var(--ink-muted)]">
              Expected landlord co-signer
            </label>
            <input
              id="vault-cosigner-addr"
              type="text"
              value={cosignerInput}
              onChange={(e) => setCosignerInput(e.target.value)}
              className="field-input mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-[var(--ink)]"
            />
          </div>
        </div>
      </details>

      {lastTxHash ? (
        <a
          href={etherscanTxUrl(lastTxHash)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[var(--accent)] underline underline-offset-4"
        >
          View Proof Vault transaction on Sepolia Etherscan
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
      ) : null}
    </div>
  );
}
