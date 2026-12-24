import { useState } from "react";
import { ShieldAlert, QrCode, CheckCircle2, RotateCcw, ArrowUpRight, Wrench, Banknote } from "lucide-react";
import { parseEther } from "ethers";
import type { DemoTicketMeta, LiveTicket } from "../lib/schemas";
import { StatusTimeline } from "./StatusTimeline";
import { formatEthAmount, shortAddress, shortHash, isZeroHash } from "../lib/format";
import { etherscanTxUrl } from "../contracts/config";
import type { GhostCloseResult } from "../contracts/fixhua";
import { hashText, isValidAddress, isValidBytes32 } from "../contracts/fixhua";

interface FlowBurstPipeProps {
  meta: DemoTicketMeta;
  liveTicket: LiveTicket | null;
  availableTicketIds: bigint[];
  selectedTicketId: bigint;
  onSelectTicketId: (id: bigint) => void;
  isLiveConfigured: boolean;
  walletReady: boolean;
  activeQrSecret: string;
  nowMs: number;
  busy: boolean;
  lastTxHash: string;
  onRaise: () => Promise<void>;
  onBook: (pro: string, arbiter: string, visitFeeWei: bigint, repairWei: bigint) => Promise<void>;
  onStart: (ticketId: bigint, secret: string) => Promise<void>;
  onResolve: (ticketId: bigint, proofHash: string) => Promise<void>;
  onTryStaffGhostClose: (ticketId: bigint, rwaAddress: string) => Promise<void>;
  onReopen: (ticketId: bigint, reasonHash: string) => Promise<void>;
  onConfirm: (ticketId: bigint) => Promise<void>;
  onRefund: (ticketId: bigint) => Promise<void>;
  onClaim: (ticketId: bigint) => Promise<void>;
  onSettle: (ticketId: bigint, proShareBps: bigint) => Promise<void>;
  ghostCloseResult: GhostCloseResult | null;
}

export function FlowBurstPipe({
  meta,
  liveTicket,
  availableTicketIds,
  selectedTicketId,
  onSelectTicketId,
  isLiveConfigured,
  walletReady,
  activeQrSecret,
  nowMs,
  busy,
  lastTxHash,
  onRaise,
  onBook,
  onStart,
  onResolve,
  onTryStaffGhostClose,
  onReopen,
  onConfirm,
  onRefund,
  onClaim,
  onSettle,
  ghostCloseResult,
}: FlowBurstPipeProps) {
  const [proInput, setProInput] = useState(meta.proDemoAddress);
  const [arbiterInput, setArbiterInput] = useState(meta.arbiterDemoAddress);
  const [rwaInput, setRwaInput] = useState(meta.rwaDemoAddress);
  const [reopenNote, setReopenNote] = useState("Elbow joint still dripping after test run");
  const [proSharePct, setProSharePct] = useState("40");

  const status = liveTicket?.status ?? meta.snapshotStatus;
  const repairState = liveTicket?.repairState ?? meta.snapshotRepairState;
  const raisedAt = liveTicket?.raisedAt ?? 0n;
  const bookingRound = liveTicket?.bookingRound ?? 1n;
  const roundReopens = liveTicket?.roundReopenCount ?? meta.snapshotRoundReopens;
  const totalReopens = liveTicket?.totalReopenCount ?? meta.snapshotTotalReopens;
  const visitDisplay = liveTicket
    ? formatEthAmount(liveTicket.visitFee)
    : meta.snapshotVisitEth;
  const repairDisplay = liveTicket
    ? formatEthAmount(liveTicket.repairAmount)
    : meta.snapshotRepairEth;

  let deadlineLabel: string | undefined;
  let deadlineSeconds: bigint | undefined;
  if (liveTicket) {
    if (status === "FUNDING") {
      deadlineLabel = "Funding deadline";
      deadlineSeconds = liveTicket.fundDeadline;
    } else if (status === "BOOKED") {
      deadlineLabel = "Arrival deadline";
      deadlineSeconds = liveTicket.startDeadline;
    } else if (status === "WORKING") {
      deadlineLabel = "Repair deadline";
      deadlineSeconds = liveTicket.resolveDeadline;
    } else if (status === "RESOLVED" && repairState === "Escrowed" && liveTicket.confirmDeadline > 0n) {
      deadlineLabel = "Claim unlocks after";
      deadlineSeconds = liveTicket.confirmDeadline;
    } else if (status === "CLOSED") {
      deadlineLabel = "Warranty ends";
      deadlineSeconds = liveTicket.warrantyDeadline;
    }
  }

  const activeTicketId = liveTicket?.id ?? selectedTicketId;
  const canSendLive = isLiveConfigured && walletReady && !busy;
  const bookingInputsValid = isValidAddress(proInput) && isValidAddress(arbiterInput);
  const qrValid = isValidBytes32(activeQrSecret);
  const reopenValid = reopenNote.trim().length > 0;

  return (
    <div className="space-y-5">
      <div className="ledger-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-medium uppercase tracking-wide text-[var(--accent)]">
              Flow 1 · Band nahi, fix hua
            </p>
            <h2 className="mt-1 text-2xl font-medium text-[var(--ink)]">
              {meta.title}
            </h2>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">
              {meta.location} · {meta.category}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {availableTicketIds.length > 1 ? (
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <span>Ticket</span>
                <select
                  value={selectedTicketId.toString()}
                  onChange={(e) => onSelectTicketId(BigInt(e.target.value))}
                  className="rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-1 font-mono text-xs text-[var(--ink)]"
                >
                  {availableTicketIds.map((id) => (
                    <option key={id.toString()} value={id.toString()}>
                      #{id.toString()}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <span className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-muted)] px-3 py-1 font-mono text-xs font-semibold text-[var(--ink)]">
              Ticket #{activeTicketId.toString()} · {status}
            </span>
          </div>
        </div>

        <p className="mt-3 max-w-2xl text-sm text-[var(--ink)]">{meta.summary}</p>

        {meta.simulatedDispatchNote ? (
          <div className="mt-3 rounded-md border border-[var(--border-strong)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs text-[var(--ink)]">
            <strong className="font-semibold">Simulated Dispatch:</strong>{" "}
            {meta.simulatedDispatchNote.replace("Simulated Dispatch: ", "")} Off-chain dispatch fallback is simulated for demo; booking and escrow stay on Sepolia.
          </div>
        ) : null}

        <div className="mt-4">
          <StatusTimeline
            status={status}
            repairState={repairState}
            raisedAt={raisedAt}
            bookingRound={bookingRound}
            roundReopenCount={roundReopens}
            totalReopenCount={totalReopens}
            deadlineLabel={deadlineLabel}
            deadlineSeconds={deadlineSeconds}
            nowMs={nowMs}
            snapshotAgeHours={liveTicket ? undefined : meta.snapshotAgeHours}
          />
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 rounded-md border border-[var(--border)] bg-[var(--bg)] p-4 text-sm">
              <div>
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Visit Fee (on QR start)</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold text-[var(--ink)] tabular-nums">
                  {visitDisplay} ETH
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Repair Escrow (on Fix hua)</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold text-[var(--ink)] tabular-nums">
                  {repairDisplay} ETH
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Pro B</dt>
                <dd className="mt-0.5 font-mono text-xs text-[var(--ink)]">
                  {shortAddress(liveTicket?.pro && liveTicket.pro !== "0x0000000000000000000000000000000000000000" ? liveTicket.pro : proInput)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Proof Photo Hash</dt>
                <dd className="mt-0.5 font-mono text-xs text-[var(--ink)]">
                  {liveTicket && !isZeroHash(liveTicket.lastProofHash)
                    ? shortHash(liveTicket.lastProofHash)
                    : isLiveConfigured
                      ? "Pending resolve"
                      : "Available after deploy"}
                </dd>
              </div>
            </dl>

            <div className="space-y-3 rounded-md border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="text-sm font-semibold text-[var(--ink)]">
                Step Actions (Hisaab &amp; Closure)
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                Only the resident (or assigned family co-pilot) can mark <code>CLOSED</code>. Staff, RWA, pro, arbiter, and timers cannot close a ticket.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onRaise()}
                  disabled={!canSendLive}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3.5 text-sm font-medium disabled:opacity-50"
                >
                  <Wrench className="h-4 w-4" aria-hidden="true" />
                  <span>Raise New Ticket</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void onBook(
                      proInput.trim(),
                      arbiterInput.trim(),
                      parseEther("0.0005"),
                      parseEther("0.0015"),
                    )
                  }
                  disabled={!canSendLive || !liveTicket || liveTicket.status !== "OPEN" || !bookingInputsValid}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3.5 text-sm font-medium disabled:opacity-50"
                >
                  <span>Book Pro B (0.002 ETH)</span>
                </button>

                <button
                  type="button"
                  onClick={() => void onStart(activeTicketId, activeQrSecret.trim())}
                  disabled={!canSendLive || !liveTicket || liveTicket.status !== "BOOKED" || !qrValid}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3.5 text-sm font-medium disabled:opacity-50"
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  <span>Start with QR Secret</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void onResolve(
                      activeTicketId,
                      hashText(`fixhua-part-photo-ticket-${activeTicketId.toString()}-round-${bookingRound.toString()}`),
                    )
                  }
                  disabled={!canSendLive || !liveTicket || liveTicket.status !== "WORKING"}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3.5 text-sm font-medium disabled:opacity-50"
                >
                  <span>Resolve (Part Photo Hash)</span>
                </button>
              </div>

              <div className="grid gap-3 pt-1 sm:grid-cols-2">
                <div>
                  <label htmlFor="flow1-rwa-addr" className="block text-xs font-medium text-[var(--ink-muted)]">
                    RWA / FM staff address (for ghost-close check)
                  </label>
                  <input
                    id="flow1-rwa-addr"
                    type="text"
                    value={rwaInput}
                    onChange={(e) => setRwaInput(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-2 font-mono text-xs text-[var(--ink)]"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => void onTryStaffGhostClose(activeTicketId, rwaInput)}
                    disabled={!isLiveConfigured || busy}
                    className="btn-danger inline-flex w-full items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold disabled:opacity-50"
                  >
                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                    <span>Try Staff Ghost-Close</span>
                  </button>
                </div>
              </div>

              {ghostCloseResult ? (
                <div
                  role="alert"
                  className={`rounded-md border px-3.5 py-2.5 text-xs ${
                    ghostCloseResult.kind === "reverted"
                      ? "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]"
                      : "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--ink)]"
                  }`}
                >
                  <p className="font-semibold">
                    {ghostCloseResult.kind === "reverted"
                      ? `Blocked by contract (${ghostCloseResult.errorName})`
                      : ghostCloseResult.kind === "error"
                        ? `Check could not complete (${ghostCloseResult.errorName})`
                        : "Warning: call did not revert"}
                  </p>
                  <p className="mt-0.5 text-[var(--ink)]">{ghostCloseResult.message}</p>
                </div>
              ) : null}

              <div className="border-t border-[var(--border)] pt-3">
                <label htmlFor="flow1-reopen-reason" className="block text-xs font-medium text-[var(--ink-muted)]">
                  Resident &ldquo;Nahi hua&rdquo; reason (hashed on-chain)
                </label>
                <div className="mt-1 flex flex-wrap gap-2">
                  <input
                    id="flow1-reopen-reason"
                    type="text"
                    value={reopenNote}
                    onChange={(e) => setReopenNote(e.target.value)}
                    className="min-w-[200px] flex-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => void onReopen(activeTicketId, hashText(reopenNote.trim()))}
                    disabled={
                      !canSendLive ||
                      !liveTicket ||
                      !reopenValid ||
                      (liveTicket.status !== "RESOLVED" && liveTicket.status !== "CLOSED")
                    }
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3.5 text-sm font-medium disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Nahi hua (Reopen)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onConfirm(activeTicketId)}
                    disabled={!canSendLive || !liveTicket || liveTicket.status !== "RESOLVED"}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-md px-4 text-sm font-semibold disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Fix hua (Confirm &amp; Pay)</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3">
                <button
                  type="button"
                  onClick={() => void onRefund(activeTicketId)}
                  disabled={
                    !canSendLive ||
                    !liveTicket ||
                    (liveTicket.status !== "FUNDING" &&
                      liveTicket.status !== "BOOKED" &&
                      liveTicket.status !== "WORKING")
                  }
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-medium disabled:opacity-50"
                >
                  <span>Safety Refund (after timeout)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onClaim(activeTicketId)}
                  disabled={!canSendLive || !liveTicket || liveTicket.status !== "RESOLVED"}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-medium disabled:opacity-50"
                >
                  <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pro Claim (after silence)</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="settle-pct" className="text-xs text-[var(--ink-muted)]">
                    Arbiter %
                  </label>
                  <input
                    id="settle-pct"
                    type="number"
                    min={0}
                    max={100}
                    value={proSharePct}
                    onChange={(e) => setProSharePct(e.target.value)}
                    className="w-16 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-2 font-mono text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const pct = Math.max(0, Math.min(100, Number(proSharePct) || 0));
                      void onSettle(activeTicketId, BigInt(Math.round(pct * 100)));
                    }}
                    disabled={
                      !canSendLive ||
                      !liveTicket ||
                      (liveTicket.status !== "WORKING" && liveTicket.status !== "RESOLVED")
                    }
                    className="btn-secondary rounded-md px-3 text-xs font-medium disabled:opacity-50"
                  >
                    Settle (2+ reopens)
                  </button>
                </div>
              </div>

              <div className="grid gap-2 border-t border-[var(--border)] pt-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="flow1-pro-addr" className="block text-xs font-medium text-[var(--ink-muted)]">
                    Pro B wallet (for new booking)
                  </label>
                  <input
                    id="flow1-pro-addr"
                    type="text"
                    value={proInput}
                    onChange={(e) => setProInput(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label htmlFor="flow1-arbiter-addr" className="block text-xs font-medium text-[var(--ink-muted)]">
                    Arbiter wallet (for new booking)
                  </label>
                  <input
                    id="flow1-arbiter-addr"
                    type="text"
                    value={arbiterInput}
                    onChange={(e) => setArbiterInput(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
                  />
                </div>
              </div>

              {lastTxHash ? (
                <a
                  href={etherscanTxUrl(lastTxHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] underline underline-offset-4"
                >
                  View latest transaction on Sepolia Etherscan
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : null}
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
              Photo ke saath: part-only evidence is hashed before <code>resolve()</code>. No indoor room videos leave the device.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
