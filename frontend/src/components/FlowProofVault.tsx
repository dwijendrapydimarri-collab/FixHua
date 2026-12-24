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
} from "lucide-react";
import type { DemoData } from "../lib/schemas";
import {
  flipDeterministicByte,
  hashBytes,
  getReadContract,
  isValidAddress,
  MAX_HASH_FILE_BYTES,
} from "../contracts/fixhua";
import { formatFriendlyRpcError, formatIstTimestamp, shortAddress, shortHash } from "../lib/format";
import { etherscanTxUrl } from "../contracts/config";

interface FlowProofVaultProps {
  demoData: DemoData;
  isLiveConfigured: boolean;
  walletReady: boolean;
  busy: boolean;
  lastTxHash: string;
  refreshTick?: number;
  onStamp: (docHash: string) => Promise<void>;
  onCosign: (tenant: string, docHash: string) => Promise<void>;
}

type VerifyState =
  | { status: "idle" }
  | { status: "invalid-owner" }
  | { status: "checking" }
  | { status: "rpc-error"; message: string }
  | {
      status: "done";
      source: "live" | "simulated";
      stampedAt: bigint;
      cosignedAt: bigint;
    };

export function FlowProofVault({
  demoData,
  isLiveConfigured,
  walletReady,
  busy,
  lastTxHash,
  refreshTick = 0,
  onStamp,
  onCosign,
}: FlowProofVaultProps) {
  const sample = demoData.vaultSample;
  const [variant, setVariant] = useState<"original" | "edited" | "custom">("original");
  const [sampleBytes, setSampleBytes] = useState<Uint8Array | null>(null);
  const [activeHash, setActiveHash] = useState<string>("");
  const [fileLabel, setFileLabel] = useState<string>("move-in-meter.svg (built-in sample)");
  const [fileError, setFileError] = useState<string>("");
  const [ownerInput, setOwnerInput] = useState<string>(sample.defaultOwnerAddress);
  const [cosignerInput, setCosignerInput] = useState<string>(sample.defaultLandlordAddress);
  const [verifyNonce, setVerifyNonce] = useState(0);
  const [verifyState, setVerifyState] = useState<VerifyState>({ status: "idle" });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  useEffect(() => {
    let active = true;
    fetch(sample.assetPath)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (!active) return;
        const bytes = new Uint8Array(buf);
        setSampleBytes(bytes);
        // Never overwrite a custom file dropped before the built-in sample finished loading.
        if (variantRef.current === "original") {
          setActiveHash(hashBytes(bytes));
          setFileLabel("move-in-meter.svg (Original)");
        } else if (variantRef.current === "edited") {
          setActiveHash(hashBytes(flipDeterministicByte(bytes)));
          setFileLabel("move-in-meter.svg (1-Byte Edited Copy)");
        }
      })
      .catch(() => {
        if (!active) return;
        setFileError("Could not load built-in demo asset.");
      });
    return () => {
      active = false;
    };
  }, [sample.assetPath]);

  useEffect(() => {
    if (!sampleBytes) return;
    if (variant === "original") {
      setActiveHash(hashBytes(sampleBytes));
      setFileLabel("move-in-meter.svg (Original)");
      setFileError("");
    } else if (variant === "edited") {
      setActiveHash(hashBytes(flipDeterministicByte(sampleBytes)));
      setFileLabel("move-in-meter.svg (1-Byte Edited Copy)");
      setFileError("");
    }
  }, [variant, sampleBytes]);

  useEffect(() => {
    if (!activeHash) return;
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
        stampedAt: variant === "original" && ownerMatchesSample ? 1766569200n : 0n,
        cosignedAt:
          variant === "original" && ownerMatchesSample && cosignerMatchesSample
            ? 1766569500n
            : 0n,
      });
      return;
    }

    let cancelled = false;
    setVerifyState({ status: "checking" });
    const contract = getReadContract();
    const cosignerValid = isValidAddress(cosignerInput);
    Promise.all([
      contract.verifyDoc(ownerInput.trim(), activeHash) as Promise<bigint>,
      cosignerValid
        ? (contract.verifyCosign(ownerInput.trim(), activeHash, cosignerInput.trim()) as Promise<bigint>)
        : Promise.resolve(0n),
    ])
      .then(([stampedAt, cosignedAt]) => {
        if (!cancelled) {
          setVerifyState({ status: "done", source: "live", stampedAt, cosignedAt });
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
    activeHash,
    ownerInput,
    cosignerInput,
    isLiveConfigured,
    variant,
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
      setVariant("custom");
      setActiveHash(digest);
      setFileLabel(`${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`);
      setFileError("");
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "Could not hash selected file.");
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    void handleFile(e.dataTransfer.files?.[0]);
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    void handleFile(e.target.files?.[0]);
  }

  const isVerified = verifyState.status === "done" && verifyState.stampedAt > 0n;
  const isRpcError = verifyState.status === "rpc-error";
  const isInvalidOwner = verifyState.status === "invalid-owner";

  return (
    <div className="ledger-card space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="font-mono text-xs font-medium uppercase tracking-wide text-[var(--accent)]">
            Flow 3 · Proof Vault
          </p>
          <h2 className="mt-1 text-xl font-medium leading-snug text-[var(--ink)] sm:text-2xl">
            {sample.title}
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-muted)] sm:text-sm">{sample.subtitle}</p>
        </div>
        <span className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-muted)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--ink)]">
          Move-In Deposit Vault
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-3 rounded-md border border-[var(--border)] bg-[var(--bg)] p-3.5 text-sm sm:p-4">
        <div className="min-w-0">
          <dt className="text-xs font-medium text-[var(--ink-muted)]">Selected Mode</dt>
          <dd className="mt-0.5 truncate font-mono text-sm font-semibold text-[var(--ink)]">
            {variant === "original" ? "Original" : variant === "edited" ? "1-Byte Edited" : "Custom File"}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-[var(--ink-muted)]">Hash Preview</dt>
          <dd className="mt-0.5 font-mono text-xs font-semibold text-[var(--ink)] sm:text-sm">
            {activeHash ? shortHash(activeHash) : "Computing…"}
          </dd>
        </div>
      </dl>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Compare original and tampered asset">
            <button
              type="button"
              onClick={() => setVariant("original")}
              aria-pressed={variant === "original"}
              className={`inline-flex w-full items-center justify-center rounded-md px-4 text-sm font-semibold sm:w-auto ${
                variant === "original" ? "btn-primary" : "btn-secondary"
              }`}
            >
              Original Move-In File
            </button>
            <button
              type="button"
              onClick={() => setVariant("edited")}
              aria-pressed={variant === "edited"}
              className={`inline-flex w-full items-center justify-center rounded-md px-4 text-sm font-semibold sm:w-auto ${
                variant === "edited" ? "btn-danger" : "btn-secondary"
              }`}
            >
              1-Byte Edited Copy
            </button>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className="rounded-md border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg)] p-4 text-center"
          >
            <Upload className="mx-auto h-5 w-5 text-[var(--ink-muted)]" aria-hidden="true" />
            <p className="mt-1.5 text-sm font-medium text-[var(--ink)]">
              Drop any photo or PDF to hash locally (never uploaded)
            </p>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Only the 32-byte keccak256 digest goes on-chain. Max 10 MB.
            </p>
            <label
              htmlFor="vault-file-input"
              className="btn-secondary mt-3 inline-flex w-full cursor-pointer items-center justify-center rounded-md px-4 text-sm font-semibold sm:w-auto sm:text-xs"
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

          <div className="space-y-4 rounded-md border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--ink-muted)]">Active asset: {fileLabel}</p>
              <p className="mt-1 break-all font-mono text-xs text-[var(--ink)]">
                {activeHash || "Computing keccak256..."}
              </p>
            </div>

            <div
              role="status"
              className={`flex items-start gap-3 rounded-md border p-3.5 text-sm ${
                verifyState.status === "checking" || verifyState.status === "idle"
                  ? "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--ink)]"
                  : isRpcError || isInvalidOwner
                    ? "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--ink)]"
                    : isVerified
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]"
                      : "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--ink)]"
              }`}
            >
              {isRpcError || isInvalidOwner ? (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--amber)]" aria-hidden="true" />
              ) : isVerified ? (
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              ) : (
                <ShieldX className="mt-0.5 h-5 w-5 shrink-0 text-[var(--danger)]" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-semibold">
                  {verifyState.status === "checking"
                    ? "Checking Sepolia Proof Vault..."
                    : isInvalidOwner
                      ? "Enter a valid tenant Ethereum address"
                      : isRpcError
                        ? "Live verification paused (RPC unreachable)"
                        : isVerified
                          ? "Verified record found"
                          : "No Record (hash does not match)"}
                </p>
                {verifyState.status === "rpc-error" ? (
                  <div className="space-y-2">
                    <p className="text-xs text-[var(--ink)]">
                      {verifyState.message} Your file hash is computed locally and was not treated as tampered.
                    </p>
                    <button
                      type="button"
                      onClick={() => setVerifyNonce((n) => n + 1)}
                      className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold sm:w-auto"
                    >
                      <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Retry Verification</span>
                    </button>
                  </div>
                ) : isInvalidOwner ? (
                  <p className="text-xs text-[var(--ink)]">
                    Expected a 20-byte hex address starting with <code>0x</code>. Open Demo / Auditor Controls below to edit.
                  </p>
                ) : isVerified && verifyState.status === "done" ? (
                  <p className="break-words text-xs text-[var(--ink)]">
                    Stamped: <span className="font-mono">{formatIstTimestamp(verifyState.stampedAt)}</span>
                    <br />
                    Landlord co-sign ({shortAddress(cosignerInput)}):{" "}
                    <span className="font-mono">
                      {verifyState.cosignedAt > 0n
                        ? formatIstTimestamp(verifyState.cosignedAt)
                        : "Not co-signed by this address"}
                    </span>
                    {verifyState.source === "simulated" ? (
                      <span className="mt-1 block text-[var(--amber)]">
                        Local preview before Sepolia deploy — live verification runs once contract address is set.
                      </span>
                    ) : null}
                  </p>
                ) : (
                  <p className="text-xs text-[var(--ink)]">
                    Even a 1-byte edit changes the keccak256 digest completely, so forged copies return timestamp 0.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
              <button
                type="button"
                onClick={() => void onStamp(activeHash)}
                disabled={!isLiveConfigured || !walletReady || !activeHash || busy}
                className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-md px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
              >
                <Stamp className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Stamp Hash</span>
              </button>
              <button
                type="button"
                onClick={() => void onCosign(ownerInput.trim(), activeHash)}
                disabled={!isLiveConfigured || !walletReady || !activeHash || !isValidAddress(ownerInput) || busy}
                className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-md px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
              >
                <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Landlord Co-Sign</span>
              </button>
            </div>

            {/* Progressive disclosure: raw hex owner & co-signer address fields */}
            <details className="auditor-details rounded-md border border-[var(--border-strong)] bg-[var(--bg)]">
              <summary className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                  <div className="min-w-0">
                    <span className="block text-sm font-semibold text-[var(--ink)]">
                      Demo / Auditor Controls
                    </span>
                    <span className="block text-[11px] text-[var(--ink-muted)]">
                      Edit tenant &amp; landlord hex addresses ({shortAddress(ownerInput)})
                    </span>
                  </div>
                </div>
                <ChevronDown
                  className="auditor-chevron h-4 w-4 shrink-0 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
              </summary>

              <div className="grid gap-3 rounded-b-md border-t border-[var(--border)] bg-[var(--surface)] p-3.5 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="vault-owner-addr" className="block text-xs font-medium text-[var(--ink-muted)]">
                    Tenant / Owner address
                  </label>
                  <input
                    id="vault-owner-addr"
                    type="text"
                    value={ownerInput}
                    onChange={(e) => setOwnerInput(e.target.value)}
                    className="field-input mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-[var(--ink)]"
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
                    className="field-input mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-[var(--ink)]"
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
        </div>

        <div className="min-w-0 space-y-2.5">
          <div className="overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-muted)]">
            <img
              src={sample.assetPath}
              alt={sample.assetAlt}
              width={640}
              height={360}
              className="block aspect-[16/9] h-auto w-full object-cover"
            />
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Bharosa: co-signs are keyed per <code>(tenant, docHash, cosigner)</code>, so an unrelated stranger cannot block the real landlord from signing.
          </p>
        </div>
      </div>
    </div>
  );
}
