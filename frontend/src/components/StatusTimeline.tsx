import { Clock, RotateCcw, AlertTriangle } from "lucide-react";
import type { RepairStateName, TicketStatusName } from "../lib/schemas";
import { TicketStatusNames } from "../lib/schemas";
import { formatElapsed, formatCountdown, formatIstTimestamp } from "../lib/format";

interface StatusTimelineProps {
  status: TicketStatusName;
  repairState: RepairStateName;
  raisedAt: bigint;
  bookingRound: bigint;
  roundReopenCount: number;
  totalReopenCount: number;
  deadlineLabel?: string;
  deadlineSeconds?: bigint;
  nowMs: number;
  snapshotAgeHours?: number;
}

const STEP_LABELS: Record<TicketStatusName, string> = {
  OPEN: "Open",
  FUNDING: "Funding",
  BOOKED: "Booked",
  WORKING: "Working",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export function StatusTimeline({
  status,
  repairState,
  raisedAt,
  bookingRound,
  roundReopenCount,
  totalReopenCount,
  deadlineLabel,
  deadlineSeconds,
  nowMs,
  snapshotAgeHours,
}: StatusTimelineProps) {
  const currentIndex = TicketStatusNames.indexOf(status);
  const claimedAwaitingSay = status === "RESOLVED" && repairState === "Paid";
  const settledNotClosed = (status === "RESOLVED" || status === "WORKING") && repairState === "Settled";

  const ageDisplay =
    raisedAt > 0n
      ? formatElapsed(raisedAt, nowMs)
      : snapshotAgeHours !== undefined
        ? `${snapshotAgeHours}h (snapshot)`
        : "—";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 text-sm">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink)] tabular-nums">
            <Clock className="h-4 w-4 text-[var(--amber)]" aria-hidden="true" />
            Ticket Age: <strong className="font-mono">{ageDisplay}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)] tabular-nums">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reopens: <strong className="font-mono text-[var(--ink)]">{roundReopenCount}</strong> this round /{" "}
            <strong className="font-mono text-[var(--ink)]">{totalReopenCount}</strong> total
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            Round #{bookingRound.toString()} · Escrow: {repairState}
          </span>
        </div>
        {deadlineLabel && deadlineSeconds && deadlineSeconds > 0n ? (
          <span className="font-mono text-xs font-medium text-[var(--amber)]">
            {deadlineLabel}: {formatCountdown(deadlineSeconds, nowMs)}
          </span>
        ) : raisedAt > 0n ? (
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            Raised {formatIstTimestamp(raisedAt)}
          </span>
        ) : null}
      </div>

      <ol
        className="grid grid-cols-3 gap-2 sm:grid-cols-6"
        aria-label="Ticket status timeline"
      >
        {TicketStatusNames.map((step, idx) => {
          const isCurrent = idx === currentIndex;
          const isDone = idx < currentIndex;
          return (
            <li
              key={step}
              aria-current={isCurrent ? "step" : undefined}
              className={`rounded-md border px-2.5 py-2 text-center text-xs font-medium ${
                isCurrent
                  ? step === "CLOSED"
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                    : "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)] font-semibold"
                  : isDone
                    ? "border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]"
              }`}
            >
              <span className="block font-mono text-[11px] opacity-80">0{idx + 1}</span>
              <span>{STEP_LABELS[step]}</span>
            </li>
          );
        })}
      </ol>

      {claimedAwaitingSay ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-md border border-[var(--amber)] bg-[var(--amber-soft)] px-3.5 py-2.5 text-sm text-[var(--ink)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--amber)]" aria-hidden="true" />
          <p>
            <strong>Paid after silence, awaiting your say.</strong> The pro claimed repair money past the deadline, but this ticket stays <code>RESOLVED</code> and never auto-closes. You can still reopen or confirm.
          </p>
        </div>
      ) : null}

      {settledNotClosed ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-md border border-[var(--amber)] bg-[var(--amber-soft)] px-3.5 py-2.5 text-sm text-[var(--ink)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--amber)]" aria-hidden="true" />
          <p>
            <strong>Arbiter split completed.</strong> Held escrow was divided via pull payments, and status stays <code>{status}</code> because an arbiter can never mark a ticket <code>CLOSED</code>.
          </p>
        </div>
      ) : null}
    </div>
  );
}
