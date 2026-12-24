import { useEffect, useRef, useState } from "react";
import { Users, CheckCircle2, ArrowUpRight, FileCheck2, Copy, Check } from "lucide-react";
import { parseEther } from "ethers";
import type { DemoTicketMeta, LiveTicket } from "../lib/schemas";
import { StatusTimeline } from "./StatusTimeline";
import { RoleChip } from "./RoleChip";
import {
  bpsToPercent,
  formatInrFromWei,
  formatInrWithEth,
  formatEthAmount,
  shortHash,
  isZeroHash,
} from "../lib/format";
import { etherscanTxUrl } from "../contracts/config";

interface FlowFloorSplitProps {
  meta: DemoTicketMeta;
  liveTicket: LiveTicket | null;
  isLiveConfigured: boolean;
  walletAddress: string;
  walletReady: boolean;
  nowMs: number;
  busy: boolean;
  lastTxHash: string;
  onFundShare: (ticketId: bigint, expectedRound: bigint, amountWei: bigint) => Promise<void>;
  onRefund: (ticketId: bigint) => Promise<void>;
}

export function FlowFloorSplit({
  meta,
  liveTicket,
  isLiveConfigured,
  walletAddress,
  walletReady,
  nowMs,
  busy,
  lastTxHash,
  onFundShare,
  onRefund,
}: FlowFloorSplitProps) {
  const [copiedQuoteIdx, setCopiedQuoteIdx] = useState<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  async function handleCopyQuoteHash(idx: number, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedQuoteIdx(idx);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedQuoteIdx(null), 1600);
    } catch {
      // Clipboard blocked in restricted browsers.
    }
  }

  const status = liveTicket?.status ?? meta.snapshotStatus;
  const repairState = liveTicket?.repairState ?? meta.snapshotRepairState;
  const raisedAt = liveTicket?.raisedAt ?? 0n;
  const bookingRound = liveTicket?.bookingRound ?? 1n;

  const totalWei = liveTicket
    ? liveTicket.visitFee + liveTicket.repairAmount
    : parseEther(meta.snapshotVisitEth) + parseEther(meta.snapshotRepairEth);
  const fundedWei = liveTicket
    ? liveTicket.fundedAmount
    : parseEther(meta.snapshotFundedEth);

  const progressPct = totalWei > 0n ? Number((fundedWei * 100n) / totalWei) : 0;

  const payers = liveTicket
    ? liveTicket.payers.map((address, idx) => ({
        label: meta.payerLabels[idx] ?? `Flat ${idx + 1}`,
        shortRole: `Flat ${idx + 1}`,
        address,
        shareBps: Number(liveTicket.shares[idx] ?? 0n),
        owedWei: liveTicket.owed[idx] ?? 0n,
        paidWei: liveTicket.contributions[idx] ?? 0n,
      }))
    : meta.snapshotSharesBps.map((bps, idx) => {
        const owedWei = (totalWei * BigInt(bps)) / 10_000n;
        const paidBps = meta.snapshotFundedSharesBps[idx] ?? 0;
        const paidWei = (totalWei * BigInt(paidBps)) / 10_000n;
        return {
          label: meta.payerLabels[idx] ?? `Flat ${idx + 1}`,
          shortRole: `Flat ${idx + 1}`,
          address: "",
          shareBps: bps,
          owedWei,
          paidWei,
        };
      });

  const quotes = liveTicket
    ? liveTicket.quoteHashes.map((h, i) => ({
        label: meta.quoteLabels[i] ?? `Quote ${i + 1}`,
        hash: h,
      }))
    : meta.quoteLabels.map((label, i) => ({
        label,
        hash: `Snapshot quote #${i + 1} (3 distinct required above ₹5,000 / 0.005 ETH)`,
      }));

  const activeTicketId = liveTicket?.id ?? BigInt(meta.ticketId);
  const normalizedWallet = walletAddress.toLowerCase();
  const myRow = liveTicket
    ? payers.find((p) => p.address.toLowerCase() === normalizedWallet)
    : undefined;
  const myRemaining = myRow && myRow.owedWei > myRow.paidWei ? myRow.owedWei - myRow.paidWei : 0n;

  return (
    <div className="ledger-card space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-xl font-medium leading-snug text-[var(--ink)] sm:text-2xl">
            {meta.title}
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-muted)] sm:text-sm">
            {meta.location} · {meta.category}
          </p>
        </div>
        <span className="rounded-full border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-semibold text-[var(--accent)]">
          Ticket #{activeTicketId.toString()} · {progressPct}% Funded
        </span>
      </div>

      <p className="max-w-2xl text-sm text-[var(--ink)]">{meta.summary}</p>

      <StatusTimeline
        status={status}
        repairState={repairState}
        raisedAt={raisedAt}
        bookingRound={bookingRound}
        roundReopenCount={liveTicket?.roundReopenCount ?? meta.snapshotRoundReopens}
        totalReopenCount={liveTicket?.totalReopenCount ?? meta.snapshotTotalReopens}
        deadlineLabel={liveTicket && status === "FUNDING" ? "Funding timeout" : undefined}
        deadlineSeconds={liveTicket && status === "FUNDING" ? liveTicket.fundDeadline : undefined}
        nowMs={nowMs}
        snapshotAgeHours={liveTicket ? undefined : meta.snapshotAgeHours}
      />

      <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-sm sm:grid-cols-4 sm:p-4">
        <div className="min-w-0">
          <dt className="text-xs font-medium text-[var(--ink-muted)]">Funded Pool</dt>
          <dd className="mt-0.5 font-mono text-sm font-semibold leading-snug text-[var(--ink)] tabular-nums sm:text-base">
            {formatInrFromWei(fundedWei)}
            <span className="block text-[11px] font-medium text-[var(--ink-muted)]">
              {formatEthAmount(fundedWei)} ETH
            </span>
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-[var(--ink-muted)]">Total Target</dt>
          <dd className="mt-0.5 font-mono text-sm font-semibold leading-snug text-[var(--ink)] tabular-nums sm:text-base">
            {formatInrFromWei(totalWei)}
            <span className="block text-[11px] font-medium text-[var(--ink-muted)]">
              {formatEthAmount(totalWei)} ETH
            </span>
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-[var(--ink-muted)]">Progress</dt>
          <dd className="mt-0.5 font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">
            {progressPct}%
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-[var(--ink-muted)]">Co-Payers</dt>
          <dd className="mt-0.5 font-mono text-base font-semibold text-[var(--ink)] tabular-nums">
            {payers.length} flats
            <span className="block text-[11px] font-normal text-[var(--ink-muted)]">
              Demo: 1 ETH = ₹10L
            </span>
          </dd>
        </div>
      </dl>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="min-w-0 space-y-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                <Users className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                Combined Pool Progress
              </span>
              <span className="font-mono text-xs font-semibold text-[var(--ink)] tabular-nums sm:text-sm">
                {formatInrFromWei(fundedWei)} / {formatInrFromWei(totalWei)}
              </span>
            </div>
            <div
              className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-[var(--border)]"
              role="progressbar"
              aria-label="Floor split funding progress"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-[var(--accent)] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
              />
            </div>

            <ul className="mt-4 space-y-2.5">
              {payers.map((row) => {
                const paid = row.owedWei > 0n && row.paidWei >= row.owedWei;
                return (
                  <li
                    key={row.address || row.label}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-sm"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-medium text-[var(--ink)]">{row.label}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-[var(--surface-warm)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink)]">
                          {bpsToPercent(row.shareBps)}
                        </span>
                        {row.address ? <RoleChip role={row.shortRole} address={row.address} /> : null}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-mono text-xs font-semibold text-[var(--ink)] tabular-nums">
                        {formatInrWithEth(row.paidWei)}
                      </span>
                      <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                        of {formatInrWithEth(row.owedWei)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          paid
                            ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "bg-[var(--amber-soft)] text-[var(--amber)]"
                        }`}
                      >
                        {paid ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Paid
                          </>
                        ) : (
                          "Pending"
                        )}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => void onFundShare(activeTicketId, bookingRound, myRemaining)}
                disabled={!isLiveConfigured || !walletReady || !liveTicket || liveTicket.status !== "FUNDING" || myRemaining === 0n || busy}
                className="btn-primary inline-flex w-full items-center justify-center rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
              >
                {myRemaining > 0n
                  ? `Fund Share (${formatInrWithEth(myRemaining)})`
                  : walletAddress
                    ? "No Share Pending for This Wallet"
                    : "Connect Listed Flat Wallet to Fund"}
              </button>

              <button
                type="button"
                onClick={() => void onRefund(activeTicketId)}
                disabled={!isLiveConfigured || !walletReady || !liveTicket || liveTicket.status !== "FUNDING" || busy}
                className="btn-secondary inline-flex w-full items-center justify-center rounded-xl px-3.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
              >
                Stage-0 Refund (after deadline)
              </button>
            </div>
            {lastTxHash ? (
              <a
                href={etherscanTxUrl(lastTxHash)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[var(--accent)] underline underline-offset-4"
              >
                View transaction on Sepolia Etherscan
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
              <FileCheck2 className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              3 Distinct Quote Hashes (Above ₹5,000 Petty Cap)
            </h3>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Contract rejects missing or duplicate quote hashes whenever <code>visitFee + repairAmount &gt; pettyCap</code>.
            </p>
            <ol className="mt-3 space-y-2 text-xs">
              {quotes.map((q, idx) => {
                const canCopy = Boolean(liveTicket && !isZeroHash(q.hash));
                const isCopied = copiedQuoteIdx === idx;
                return (
                  <li
                    key={q.label}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--ink)]">
                        Quote {idx + 1}: {q.label}
                      </p>
                      <p className="mt-0.5 break-words [overflow-wrap:anywhere] font-mono text-[var(--ink-muted)]">
                        {liveTicket
                          ? isZeroHash(q.hash)
                            ? "Not submitted"
                            : shortHash(q.hash)
                          : q.hash}
                      </p>
                    </div>
                    {canCopy ? (
                      <button
                        type="button"
                        onClick={() => void handleCopyQuoteHash(idx, q.hash)}
                        aria-label={`Copy full hash for Quote ${idx + 1}`}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                      >
                        {isCopied ? (
                          <Check className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        <div className="min-w-0 space-y-2.5">
          <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-warm)]">
            <img
              src={meta.assetImage}
              alt={meta.assetAlt}
              width={640}
              height={360}
              className="block aspect-[16/9] h-auto w-full object-cover"
            />
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Barabar hisaab: every flat sees exact rupees and wei owed, rounded so the final payer absorbs at most 1–3 wei dust. Stage-0 refund returns exact contributions if someone drops out.
          </p>
        </div>
      </div>
    </div>
  );
}
