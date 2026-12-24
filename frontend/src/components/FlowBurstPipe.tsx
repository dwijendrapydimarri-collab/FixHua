import { useEffect, useState } from "react";
import {
  ShieldAlert,
  QrCode,
  CheckCircle2,
  RotateCcw,
  ArrowUpRight,
  Wrench,
  Banknote,
  ChevronDown,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import { parseEther } from "ethers";
import type { DemoTicketMeta, LiveTicket } from "../lib/schemas";
import { StatusTimeline } from "./StatusTimeline";
import { TechnicianGatePass } from "./TechnicianGatePass";
import { MistriPassport } from "./MistriPassport";
import { RoleChip } from "./RoleChip";
import type { ProPassportStats } from "../contracts/ledger";
import {
  formatInrWithEth,
  formatInrWithEthString,
  shortHash,
  isZeroHash,
} from "../lib/format";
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
  onChangeQrSecret: (next: string) => void;
  onGenerateQrSecret: () => void;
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
  proPassport: ProPassportStats;
  ledgerLoading: boolean;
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
  onChangeQrSecret,
  onGenerateQrSecret,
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
  proPassport,
  ledgerLoading,
}: FlowBurstPipeProps) {
  const [proInput, setProInput] = useState(meta.proDemoAddress);
  const [arbiterInput, setArbiterInput] = useState(meta.arbiterDemoAddress);
  const [rwaInput, setRwaInput] = useState(meta.rwaDemoAddress);
  const [reopenNote, setReopenNote] = useState("Elbow joint still dripping after test run");
  const [proSharePct, setProSharePct] = useState("40");
  const [auditorOpen, setAuditorOpen] = useState(false);

  useEffect(() => {
    if (ghostCloseResult) {
      setAuditorOpen(true);
    }
  }, [ghostCloseResult]);

  const status = liveTicket?.status ?? meta.snapshotStatus;
  const repairState = liveTicket?.repairState ?? meta.snapshotRepairState;
  const raisedAt = liveTicket?.raisedAt ?? 0n;
  const bookingRound = liveTicket?.bookingRound ?? 1n;
  const roundReopens = liveTicket?.roundReopenCount ?? meta.snapshotRoundReopens;
  const totalReopens = liveTicket?.totalReopenCount ?? meta.snapshotTotalReopens;
  const visitDisplay = liveTicket
    ? formatInrWithEth(liveTicket.visitFee)
    : formatInrWithEthString(meta.snapshotVisitEth);
  const repairDisplay = liveTicket
    ? formatInrWithEth(liveTicket.repairAmount)
    : formatInrWithEthString(meta.snapshotRepairEth);

  const proDisplayAddress =
    liveTicket?.pro && liveTicket.pro !== "0x0000000000000000000000000000000000000000"
      ? liveTicket.pro
      : proInput;
  const arbiterDisplayAddress =
    liveTicket?.arbiter && liveTicket.arbiter !== "0x0000000000000000000000000000000000000000"
      ? liveTicket.arbiter
      : arbiterInput;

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

  const arrivalExpired =
    Boolean(liveTicket) &&
    status === "BOOKED" &&
    (liveTicket?.startDeadline ?? 0n) > 0n &&
    nowMs / 1000 > Number(liveTicket?.startDeadline ?? 0n);

  const canRefundStatus =
    Boolean(liveTicket) &&
    (liveTicket?.status === "FUNDING" ||
      liveTicket?.status === "BOOKED" ||
      liveTicket?.status === "WORKING");

  const startDisabled =
    !canSendLive ||
    !liveTicket ||
    liveTicket.status !== "BOOKED" ||
    !qrValid ||
    arrivalExpired;

  const showReopenInputInPrimary = status === "RESOLVED" || status === "CLOSED";

  return (
    <div className="space-y-4">
      <div className="ledger-card p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="text-xl font-medium leading-snug text-[var(--ink)] sm:text-2xl">
              {meta.title}
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-muted)] sm:text-sm">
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
                  className="field-input rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 font-mono text-[var(--ink)]"
                >
                  {availableTicketIds.map((id) => (
                    <option key={id.toString()} value={id.toString()}>
                      #{id.toString()}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <span className="rounded-full border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-semibold text-[var(--accent)]">
              Ticket #{activeTicketId.toString()} · {status}
            </span>
          </div>
        </div>

        <p className="mt-3 max-w-2xl text-sm text-[var(--ink)]">{meta.summary}</p>

        {/* Clean role chips replacing raw 42-char hex strings in the primary UI */}
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Ticket participants">
          {liveTicket?.resident ? (
            <RoleChip role="Resident" address={liveTicket.resident} tone="default" />
          ) : null}
          <RoleChip role="Pro B" address={proDisplayAddress} tone="accent" />
          <RoleChip role="Arbiter" address={arbiterDisplayAddress} tone="amber" />
          <RoleChip role="RWA Staff" address={rwaInput} tone="danger" />
        </div>

        {meta.simulatedDispatchNote ? (
          <div className="mt-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-warm)] px-3.5 py-2.5 text-xs text-[var(--ink)]">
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
          <div className="min-w-0 space-y-4">
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-sm sm:p-4">
              <div className="min-w-0">
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Visit Fee (on QR start)</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold leading-snug text-[var(--ink)] tabular-nums sm:text-base">
                  {visitDisplay}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Repair Escrow</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold leading-snug text-[var(--accent)] tabular-nums sm:text-base">
                  {repairDisplay}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Demo Rate Note</dt>
                <dd className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  1 ETH = ₹10,00,000
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Part Proof Hash</dt>
                <dd className="mt-0.5 truncate font-mono text-xs text-[var(--ink)]">
                  {liveTicket && !isZeroHash(liveTicket.lastProofHash)
                    ? shortHash(liveTicket.lastProofHash)
                    : isLiveConfigured
                      ? "Pending resolve"
                      : "After deploy"}
                </dd>
              </div>
            </dl>

            <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  Next Action ({status})
                </h3>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  Only the resident (or assigned co-pilot) can mark <code>CLOSED</code>. Staff, RWA, pro, arbiter, and timers cannot close a ticket.
                </p>
              </div>

              {/* Stage-aware primary actions: strictly 1-2 valid actions for the current ticket state */}
              <div className="space-y-3">
                {showReopenInputInPrimary ? (
                  <div>
                    <label htmlFor="flow1-reopen-reason" className="block text-xs font-medium text-[var(--ink-muted)]">
                      Resident &ldquo;Nahi hua&rdquo; reason (hashed on-chain)
                    </label>
                    <input
                      id="flow1-reopen-reason"
                      type="text"
                      value={reopenNote}
                      onChange={(e) => setReopenNote(e.target.value)}
                      className="field-input mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-[var(--ink)]"
                    />
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                  {status === "OPEN" ? (
                    <>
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
                        disabled={!canSendLive || !liveTicket || !bookingInputsValid}
                        className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
                      >
                        <span>Book Pro B (₹2,000)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRaise()}
                        disabled={!canSendLive}
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Raise New Ticket</span>
                      </button>
                    </>
                  ) : null}

                  {status === "FUNDING" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void onRefund(activeTicketId)}
                        disabled={!canSendLive || !canRefundStatus}
                        className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
                      >
                        <span>Safety Refund</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRaise()}
                        disabled={!canSendLive}
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Raise New Ticket</span>
                      </button>
                    </>
                  ) : null}

                  {status === "BOOKED" && arrivalExpired ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void onRefund(activeTicketId)}
                        disabled={!canSendLive || !canRefundStatus}
                        className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
                      >
                        <span>Safety Refund</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRaise()}
                        disabled={!canSendLive}
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Raise New Ticket</span>
                      </button>
                    </>
                  ) : null}

                  {status === "BOOKED" && !arrivalExpired ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void onStart(activeTicketId, activeQrSecret.trim())}
                        disabled={startDisabled}
                        className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
                      >
                        <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Start with QR Secret</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRaise()}
                        disabled={!canSendLive}
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Raise New Ticket</span>
                      </button>
                    </>
                  ) : null}

                  {status === "WORKING" ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void onResolve(
                            activeTicketId,
                            hashText(
                              `fixhua-part-photo-ticket-${activeTicketId.toString()}-round-${bookingRound.toString()}`,
                            ),
                          )
                        }
                        disabled={!canSendLive || !liveTicket}
                        className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
                      >
                        <span>Resolve (Part Photo Hash)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRefund(activeTicketId)}
                        disabled={!canSendLive || !canRefundStatus}
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <span>Safety Refund</span>
                      </button>
                    </>
                  ) : null}

                  {status === "RESOLVED" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void onConfirm(activeTicketId)}
                        disabled={!canSendLive || !liveTicket}
                        className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Fix hua (Confirm &amp; Pay)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onReopen(activeTicketId, hashText(reopenNote.trim()))}
                        disabled={!canSendLive || !liveTicket || !reopenValid}
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Nahi hua (Reopen)</span>
                      </button>
                    </>
                  ) : null}

                  {status === "CLOSED" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void onReopen(activeTicketId, hashText(reopenNote.trim()))}
                        disabled={!canSendLive || !liveTicket || !reopenValid}
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Nahi hua (Reopen)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRaise()}
                        disabled={!canSendLive}
                        className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
                      >
                        <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Raise New Ticket</span>
                      </button>
                    </>
                  ) : null}
                </div>

                {arrivalExpired ? (
                  <p className="rounded-xl border border-[var(--amber)]/45 bg-[var(--amber-soft)] px-3 py-2 text-xs text-[var(--ink)]">
                    <strong>Arrival window expired — Safety Refund unlocked.</strong> Connect the payer wallet to refund full escrow back to <code>OPEN</code>, or open <strong>Demo / Auditor Controls</strong> to inspect inactive lifecycle actions.
                  </p>
                ) : !walletReady ? (
                  <p className="text-xs text-[var(--ink-muted)]">
                    Connect a Sepolia wallet above to sign live actions, or open <strong>Demo / Auditor Controls</strong> to run read-only Ghost-Close proof without a wallet.
                  </p>
                ) : null}
              </div>

              {/* Progressive disclosure: Ghost-Close, inactive lifecycle buttons, raw hex addresses, QR secret generator & arbiter/claim actions */}
              <details
                open={auditorOpen}
                onToggle={(e) => setAuditorOpen(e.currentTarget.open)}
                className="auditor-details rounded-xl border border-[var(--border-strong)] bg-[var(--bg)]"
              >
                <summary className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <div className="min-w-0">
                      <span className="block text-sm font-semibold text-[var(--ink)]">
                        Demo / Auditor Controls
                      </span>
                      <span className="block text-[11px] text-[var(--ink-muted)]">
                        Ghost-Close test, other lifecycle buttons, QR secret &amp; hex fields
                      </span>
                    </div>
                  </div>
                  <ChevronDown
                    className="auditor-chevron h-4 w-4 shrink-0 text-[var(--ink-muted)]"
                    aria-hidden="true"
                  />
                </summary>

                <div className="space-y-4 rounded-b-xl border-t border-[var(--border)] bg-[var(--surface)] p-3.5">
                  <div className="space-y-2.5">
                    <div>
                      <label htmlFor="flow1-rwa-addr" className="block text-xs font-medium text-[var(--ink-muted)]">
                        RWA / FM staff address (for ghost-close check)
                      </label>
                      <input
                        id="flow1-rwa-addr"
                        type="text"
                        value={rwaInput}
                        onChange={(e) => setRwaInput(e.target.value)}
                        className="field-input mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-[var(--ink)]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void onTryStaffGhostClose(activeTicketId, rwaInput)}
                      disabled={!isLiveConfigured || busy}
                      className="btn-danger inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 sm:w-auto"
                    >
                      <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Try Staff Ghost-Close</span>
                    </button>

                    {ghostCloseResult ? (
                      <div
                        role="alert"
                        className={`rounded-xl border px-3.5 py-2.5 text-xs break-words ${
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
                        {ghostCloseResult.errorName === "TicketNotFound" ? (
                          <p className="mt-1 text-[var(--ink-muted)]">
                            Raise Ticket #1 first (or run <code>scripts/seed-live-demo.ts</code>) to test the <code>Unauthorized</code> revert against a live ticket.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {/* Inactive / other lifecycle buttons grouped here so primary area stays focused */}
                  <div className="space-y-2 border-t border-[var(--border)] pt-3">
                    <p className="text-xs font-semibold text-[var(--ink)]">
                      All Lifecycle Actions (stage-gated on-chain)
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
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
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <span>Book Pro B (₹2,000)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onStart(activeTicketId, activeQrSecret.trim())}
                        disabled={startDisabled}
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Start with QR Secret</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void onResolve(
                            activeTicketId,
                            hashText(
                              `fixhua-part-photo-ticket-${activeTicketId.toString()}-round-${bookingRound.toString()}`,
                            ),
                          )
                        }
                        disabled={!canSendLive || !liveTicket || liveTicket.status !== "WORKING"}
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <span>Resolve (Part Photo Hash)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onConfirm(activeTicketId)}
                        disabled={!canSendLive || !liveTicket || liveTicket.status !== "RESOLVED"}
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Fix hua (Confirm)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onReopen(activeTicketId, hashText(reopenNote.trim()))}
                        disabled={
                          !canSendLive ||
                          !liveTicket ||
                          !reopenValid ||
                          (liveTicket.status !== "RESOLVED" && liveTicket.status !== "CLOSED")
                        }
                        className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium disabled:opacity-50 sm:w-auto"
                      >
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Nahi hua (Reopen)</span>
                      </button>
                    </div>
                    {arrivalExpired ? (
                      <p className="text-[11px] font-medium text-[var(--danger)]">
                        Arrival window expired — Safety Refund unlocked. Start with QR Secret is disabled.
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-2 border-t border-[var(--border)] pt-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <label
                        htmlFor="flow1-qr-secret"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]"
                      >
                        <KeyRound className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                        32-Byte Arrival QR Secret
                      </label>
                      <button
                        type="button"
                        onClick={onGenerateQrSecret}
                        className="btn-secondary w-full rounded-xl px-3 text-xs font-medium sm:w-auto"
                      >
                        Generate fresh 32-byte secret
                      </button>
                    </div>
                    <p id="flow1-qr-hint" className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
                      Hashed on-chain with{" "}
                      <code className="break-words [overflow-wrap:anywhere]">
                        keccak256(abi.encodePacked(ticketId, secret))
                      </code>
                      . Booking always generates a fresh secret; edit here only to match a booked round when calling Start.
                    </p>
                    <input
                      id="flow1-qr-secret"
                      type="text"
                      value={activeQrSecret}
                      onChange={(e) => onChangeQrSecret(e.target.value)}
                      aria-describedby="flow1-qr-hint"
                      placeholder="0x... (66 hex chars)"
                      className="field-input w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-[var(--ink)]"
                    />
                    {!qrValid ? (
                      <p className="text-xs font-medium text-[var(--danger)]">
                        Enter a valid 32-byte hex secret (0x followed by 64 hex chars).
                      </p>
                    ) : null}
                  </div>

                  {/* Single-column grid so 42-char hex wallet addresses never clip */}
                  <div className="grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-3">
                    <div className="min-w-0">
                      <label htmlFor="flow1-pro-addr" className="block text-xs font-medium text-[var(--ink-muted)]">
                        Pro B wallet (for new booking)
                      </label>
                      <input
                        id="flow1-pro-addr"
                        type="text"
                        value={proInput}
                        onChange={(e) => setProInput(e.target.value)}
                        className="field-input mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-[var(--ink)]"
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="flow1-arbiter-addr" className="block text-xs font-medium text-[var(--ink-muted)]">
                        Arbiter wallet (for new booking)
                      </label>
                      <input
                        id="flow1-arbiter-addr"
                        type="text"
                        value={arbiterInput}
                        onChange={(e) => setArbiterInput(e.target.value)}
                        className="field-input mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-[var(--ink)]"
                      />
                    </div>
                    {!bookingInputsValid ? (
                      <p className="text-xs font-medium text-[var(--danger)]">
                        Enter valid 20-byte Ethereum addresses for Pro B and Arbiter.
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-2.5 border-t border-[var(--border)] pt-3">
                    <button
                      type="button"
                      onClick={() => void onClaim(activeTicketId)}
                      disabled={!canSendLive || !liveTicket || liveTicket.status !== "RESOLVED"}
                      className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                    >
                      <Banknote className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Pro Claim (after silence)</span>
                    </button>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-2">
                        <label htmlFor="settle-pct" className="shrink-0 text-xs font-medium text-[var(--ink-muted)]">
                          Arbiter % to Pro
                        </label>
                        <input
                          id="settle-pct"
                          type="number"
                          min={0}
                          max={100}
                          value={proSharePct}
                          onChange={(e) => setProSharePct(e.target.value)}
                          className="field-input w-24 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-[var(--ink)]"
                        />
                      </div>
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
                        className="btn-secondary inline-flex w-full items-center justify-center rounded-xl px-3.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                      >
                        Settle (2+ reopens)
                      </button>
                    </div>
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
                  View latest transaction on Sepolia Etherscan
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>

          <div className="min-w-0 space-y-4">
            <TechnicianGatePass
              ticketId={activeTicketId}
              bookingRound={bookingRound}
              flatLabel={meta.location}
              proAddress={proDisplayAddress}
              visitFeeWei={liveTicket ? liveTicket.visitFee : null}
              visitFeeEthFallback={meta.snapshotVisitEth}
              status={status}
              startDeadline={liveTicket?.startDeadline ?? 0n}
              activeQrSecret={activeQrSecret}
              nowMs={nowMs}
            />

            <MistriPassport stats={proPassport} loading={ledgerLoading} />

            <div className="space-y-2">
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
                Photo ke saath: part-only evidence is hashed before <code>resolve()</code>. No indoor room videos leave the device.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
