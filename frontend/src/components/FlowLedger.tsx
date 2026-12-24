import { useState, useEffect, useRef } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  MessageCircle,
  RefreshCw,
  ScrollText,
  AlertCircle,
} from "lucide-react";
import {
  CONTRACT_ADDRESS,
  DEPLOY_BLOCK,
  IS_CONTRACT_CONFIGURED,
  etherscanAddressUrl,
  etherscanTxUrl,
} from "../contracts/config";
import {
  buildWhatsAppDigest,
  type SocietyLedgerSnapshot,
} from "../contracts/ledger";
import {
  formatFriendlyRpcError,
  formatInrFromWei,
  formatEthAmount,
  formatShortIstDate,
} from "../lib/format";
import { RoleChip } from "./RoleChip";

interface FlowLedgerProps {
  snapshot: SocietyLedgerSnapshot | null;
  loading: boolean;
  error: string;
  onRefresh: () => void;
}

const TONE_BADGE: Record<"accent" | "amber" | "danger" | "default", string> = {
  accent: "border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent)]",
  amber: "border-[var(--amber)]/35 bg-[var(--amber-soft)] text-[var(--amber)]",
  danger: "border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]",
  default: "border-[var(--border-strong)] bg-[var(--surface-warm)] text-[var(--ink)]",
};

export function FlowLedger({
  snapshot,
  loading,
  error,
  onRefresh,
}: FlowLedgerProps) {
  const [copiedDigest, setCopiedDigest] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const digestText = snapshot
    ? buildWhatsAppDigest(snapshot)
    : [
        "*FixHua Weekly Society Hisaab* (Band nahi, fix hua)",
        "",
        "Reading live Ethereum Sepolia logs…",
        `Contract: ${etherscanAddressUrl(CONTRACT_ADDRESS)}`,
      ].join("\n");

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(digestText)}`;

  async function handleCopyDigest() {
    try {
      await navigator.clipboard.writeText(digestText);
      setCopiedDigest(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopiedDigest(false), 1800);
    } catch {
      // Clipboard blocked in restricted browsers; WhatsApp link still works.
    }
  }

  return (
    <div className="space-y-4">
      <div className="ledger-card space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-medium leading-snug text-[var(--ink)] sm:text-2xl">
              Live Society Ledger
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-muted)] sm:text-sm">
              Every event read directly from Sepolia block{" "}
              <span className="font-mono">{(snapshot?.fromBlock ?? DEPLOY_BLOCK).toLocaleString("en-US")}</span>{" "}
              to{" "}
              <span className="font-mono">
                {snapshot ? snapshot.latestBlock.toLocaleString("en-US") : "latest"}
              </span>
              . Demo rate: 1 ETH = ₹10,00,000.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={!IS_CONTRACT_CONFIGURED || loading}
            className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold disabled:opacity-60 sm:w-auto"
          >
            <RefreshCw
              className={`h-4 w-4 shrink-0 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{loading ? "Syncing logs…" : "Refresh Ledger"}</span>
          </button>
        </div>

        {error ? (
          <div
            role="status"
            className="flex flex-col gap-2 rounded-xl border border-[var(--amber)] bg-[var(--amber-soft)] px-3.5 py-3 text-xs text-[var(--ink)] sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--amber)]" aria-hidden="true" />
              <p>{formatFriendlyRpcError(error)} Tap Refresh Ledger to try again.</p>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="btn-secondary shrink-0 rounded-lg px-3 text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Society accountability summary stats */}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <dt className="text-xs font-medium text-[var(--ink-muted)]">Total Tickets Raised</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-[var(--ink)] tabular-nums">
              {snapshot ? snapshot.totalTickets : "—"}
            </dd>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <dt className="text-xs font-medium text-[var(--ink-muted)]">Active Unresolved</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-[var(--amber)] tabular-nums">
              {snapshot ? snapshot.activeUnresolved : "—"}
            </dd>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <dt className="text-xs font-medium text-[var(--ink-muted)]">Reopened Count</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-[var(--danger)] tabular-nums">
              {snapshot ? snapshot.reopenedCount : "—"}
            </dd>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <dt className="text-xs font-medium text-[var(--ink-muted)]">Actual Escrowed On-Chain</dt>
            <dd className="mt-1 font-mono text-lg font-semibold leading-tight text-[var(--accent)] tabular-nums">
              {snapshot ? formatInrFromWei(snapshot.actualEscrowedWei) : "—"}
              <span className="mt-0.5 block text-[11px] font-medium text-[var(--ink-muted)]">
                {snapshot ? `${formatEthAmount(snapshot.actualEscrowedWei)} ETH` : ""}
              </span>
              {snapshot ? (
                <span className="mt-1 block font-sans text-[11px] font-normal text-[var(--ink-muted)]">
                  {formatInrFromWei(snapshot.bookedTargetWei)} ({formatEthAmount(snapshot.bookedTargetWei)} ETH) booked target
                </span>
              ) : null}
            </dd>
          </div>
        </dl>

        {/* WhatsApp Weekly Society Digest */}
        <section
          aria-labelledby="wa-digest-heading"
          className="rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)]/55 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 id="wa-digest-heading" className="text-sm font-semibold text-[var(--ink)]">
                Share Society WhatsApp Digest
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                One tap formats live Sepolia numbers for your RWA or floor WhatsApp group.
              </p>
            </div>
            <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto">
              <button
                type="button"
                onClick={() => void handleCopyDigest()}
                disabled={!snapshot}
                className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold disabled:opacity-50 sm:w-auto"
              >
                {copiedDigest ? (
                  <>
                    <Check className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    <span>Copied Digest</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold sm:w-auto"
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Open in WhatsApp</span>
              </a>
            </div>
          </div>

          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs leading-relaxed text-[var(--ink)]">
            {digestText}
          </pre>
        </section>

        {/* Chronological On-Chain Activity Feed */}
        <section aria-labelledby="activity-feed-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3
              id="activity-feed-heading"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]"
            >
              <ScrollText className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              On-Chain Activity Feed
            </h3>
            {IS_CONTRACT_CONFIGURED ? (
              <a
                href={etherscanAddressUrl(CONTRACT_ADDRESS)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[var(--accent)] underline underline-offset-4"
              >
                <span>Open contract on Etherscan</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          {!snapshot && loading ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-6 text-center text-sm text-[var(--ink-muted)]">
              Scanning Sepolia logs from block {DEPLOY_BLOCK.toLocaleString("en-US")}…
            </div>
          ) : snapshot && snapshot.events.length === 0 ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-6 text-center">
              <p className="text-sm font-semibold text-[var(--ink)]">
                No on-chain actions recorded yet
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-[var(--ink-muted)]">
                0 events emitted on Sepolia since deploy block{" "}
                <span className="font-mono">{DEPLOY_BLOCK.toLocaleString("en-US")}</span>. Once you raise a ticket, stamp a move-in photo, or run{" "}
                <code>scripts/seed-live-demo.ts</code>, every transaction appears here automatically with Etherscan proof.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {(snapshot?.events ?? []).map((ev) => (
                <li
                  key={ev.id}
                  className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${TONE_BADGE[ev.tone]}`}
                      >
                        {ev.label}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                        {ev.timestampSec > 0
                          ? formatShortIstDate(ev.timestampSec)
                          : `Block #${ev.blockNumber.toLocaleString("en-US")}`}
                      </span>
                    </div>
                    <p className="break-words text-sm text-[var(--ink)]">{ev.detail}</p>
                    <RoleChip role={ev.actorRole} address={ev.actor} />
                  </div>
                  <a
                    href={etherscanTxUrl(ev.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary inline-flex shrink-0 items-center justify-center gap-1 rounded-xl px-3 text-xs font-semibold text-[var(--accent)]"
                  >
                    <span>View Tx</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          )}

          {snapshot && !snapshot.scannedFullRange ? (
            <p className="text-[11px] text-[var(--ink-muted)]">
              Showing most recent window starting at block {snapshot.fromBlock.toLocaleString("en-US")} to stay within public RPC limits.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
