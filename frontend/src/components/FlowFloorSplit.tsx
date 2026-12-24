import { Users, CheckCircle2, ArrowUpRight, FileCheck2 } from "lucide-react";
import { parseEther } from "ethers";
import type { DemoTicketMeta, LiveTicket } from "../lib/schemas";
import { StatusTimeline } from "./StatusTimeline";
import { bpsToPercent, formatEthAmount, shortAddress, shortHash, isZeroHash } from "../lib/format";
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
        hash: `Snapshot quote #${i + 1} (3 distinct required above 0.005 ETH)`,
      }));

  const activeTicketId = liveTicket?.id ?? BigInt(meta.ticketId);
  const normalizedWallet = walletAddress.toLowerCase();
  const myRow = liveTicket
    ? payers.find((p) => p.address.toLowerCase() === normalizedWallet)
    : undefined;
  const myRemaining = myRow && myRow.owedWei > myRow.paidWei ? myRow.owedWei - myRow.paidWei : 0n;

  return (
    <div className="ledger-card space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-wide text-[var(--accent)]">
            Flow 2 · Barabar hisaab
          </p>
          <h2 className="mt-1 text-2xl font-medium text-[var(--ink)]">{meta.title}</h2>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            {meta.location} · {meta.category}
          </p>
        </div>
        <span className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-muted)] px-3 py-1 font-mono text-xs font-semibold text-[var(--ink)]">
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

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-4">
          <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                <Users className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                Combined Pool Progress
              </span>
              <span className="font-mono text-sm font-semibold text-[var(--ink)] tabular-nums">
                {formatEthAmount(fundedWei)} / {formatEthAmount(totalWei)} ETH ({progressPct}%)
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
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[var(--ink)]">{row.label}</p>
                      <p className="font-mono text-xs text-[var(--ink-muted)]">
                        {bpsToPercent(row.shareBps)} share
                        {row.address ? ` · ${shortAddress(row.address)}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-medium text-[var(--ink)] tabular-nums">
                        {formatEthAmount(row.paidWei)} / {formatEthAmount(row.owedWei)} ETH
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold ${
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

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void onFundShare(activeTicketId, bookingRound, myRemaining)}
                disabled={!isLiveConfigured || !walletReady || !liveTicket || liveTicket.status !== "FUNDING" || myRemaining === 0n || busy}
                className="btn-primary rounded-md px-4 text-sm font-semibold disabled:opacity-50"
              >
                {myRemaining > 0n
                  ? `Fund My Remaining Share (${formatEthAmount(myRemaining)} ETH)`
                  : walletAddress
                    ? "No Share Pending for This Wallet"
                    : "Connect Listed Flat Wallet to Fund"}
              </button>

              <button
                type="button"
                onClick={() => void onRefund(activeTicketId)}
                disabled={!isLiveConfigured || !walletReady || !liveTicket || liveTicket.status !== "FUNDING" || busy}
                className="btn-secondary rounded-md px-3.5 text-xs font-medium disabled:opacity-50"
              >
                Stage-0 Refund (after deadline)
              </button>
            </div>
            {lastTxHash ? (
              <a
                href={etherscanTxUrl(lastTxHash)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] underline underline-offset-4"
              >
                View transaction on Sepolia Etherscan
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
              <FileCheck2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              3 Distinct Quote Hashes (Required above Petty Cap)
            </h3>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Contract rejects missing or duplicate quote hashes whenever <code>visitFee + repairAmount &gt; pettyCap</code>.
            </p>
            <ol className="mt-3 space-y-2 text-xs">
              {quotes.map((q, idx) => (
                <li
                  key={q.label}
                  className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
                >
                  <p className="font-medium text-[var(--ink)]">
                    Quote {idx + 1}: {q.label}
                  </p>
                  <p className="mt-0.5 font-mono text-[var(--ink-muted)]">
                    {liveTicket
                      ? isZeroHash(q.hash)
                        ? "Not submitted"
                        : shortHash(q.hash)
                      : q.hash}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="space-y-3">
          <div className="overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-muted)]">
            <img
              src={meta.assetImage}
              alt={meta.assetAlt}
              className="h-auto w-full object-cover"
            />
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Barabar hisaab: every flat sees exact wei owed, rounded so the final payer absorbs at most 1–3 wei dust. Stage-0 refund returns exact contributions if someone drops out.
          </p>
        </div>
      </div>
    </div>
  );
}
