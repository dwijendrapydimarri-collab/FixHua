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

  const isClosed = status === "CLOSED";

  const timeMetricLabel =
    deadlineLabel && deadlineSeconds && deadlineSeconds > 0n
      ? deadlineLabel
      : raisedAt > 0n
        ? "Raised (IST)"
        : "Clock";

  const timeMetricValue =
    deadlineLabel && deadlineSeconds && deadlineSeconds > 0n
      ? formatCountdown(deadlineSeconds, nowMs)
      : raisedAt > 0n
        ? formatIstTimestamp(raisedAt)
        : "Snapshot";

  return (
    <div className="space-y-3">
      {/* Compact stage indicator for <640px viewports */}
      <div className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 sm:hidden">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--ink)]">
            Stage {currentIndex + 1} of {TicketStatusNames.length}
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
              isClosed
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]"
            }`}
          >
            {STEP_LABELS[status]}
          </span>
        </div>
        <div className="mt-2 flex gap-1" aria-hidden="true">
          {TicketStatusNames.map((step, idx) => {
            const isCurrent = idx === currentIndex;
            const isDone = idx < currentIndex;
            return (
              <span
                key={step}
                className={`h-1.5 flex-1 rounded-full ${
                  isCurrent
                    ? isClosed
                      ? "bg-[var(--accent)]"
                      : "bg-[var(--amber)]"
                    : isDone
                      ? "bg-[var(--accent)]"
                      : "bg-[var(--border-strong)]/40"
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* 2-column metric grid on mobile, single row summary on sm+ */}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 sm:px-4 sm:py-2.5 sm:text-sm">
        <div className="min-w-0">
          <dt className="flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)] sm:sr-only">
            <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--amber)]" aria-hidden="true" />
            <span>Ticket Age</span>
          </dt>
          <dd className="mt-0.5 block font-medium text-[var(--ink)] tabular-nums sm:mt-0 sm:inline-flex sm:items-center sm:gap-1.5">
            <Clock className="hidden h-4 w-4 text-[var(--amber)] sm:inline" aria-hidden="true" />
            <span className="hidden sm:inline" aria-hidden="true">Ticket Age:</span>
            <strong className="font-mono text-xs sm:text-sm">{ageDisplay}</strong>
          </dd>
        </div>

        <div className="min-w-0">
          <dt className="flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)] sm:sr-only">
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Reopens</span>
          </dt>
          <dd className="mt-0.5 block text-[var(--ink-muted)] tabular-nums sm:mt-0 sm:inline-flex sm:items-center sm:gap-1.5">
            <RotateCcw className="hidden h-4 w-4 sm:inline" aria-hidden="true" />
            <span className="hidden sm:inline" aria-hidden="true">Reopens:</span>
            <span className="font-mono text-xs font-semibold text-[var(--ink)] sm:text-sm">
              {roundReopenCount} rd / {totalReopenCount} tot
            </span>
          </dd>
        </div>

        <div className="min-w-0">
          <dt className="block text-[11px] font-medium text-[var(--ink-muted)] sm:sr-only">
            Round &amp; Escrow
          </dt>
          <dd className="mt-0.5 block font-mono text-xs text-[var(--ink)] sm:mt-0 sm:text-[var(--ink-muted)]">
            Round #{bookingRound.toString()} · {repairState}
          </dd>
        </div>

        <div className="min-w-0">
          <dt className="block text-[11px] font-medium text-[var(--ink-muted)] sm:sr-only">
            {timeMetricLabel}
          </dt>
          <dd
            className={`mt-0.5 block break-words font-mono text-xs font-medium sm:mt-0 ${
              deadlineLabel && deadlineSeconds && deadlineSeconds > 0n
                ? "text-[var(--amber)]"
                : "text-[var(--ink-muted)]"
            }`}
          >
            <span className="hidden sm:inline" aria-hidden="true">{timeMetricLabel}: </span>
            {timeMetricValue}
          </dd>
        </div>
      </dl>

      {/* Full 6-step horizontal stepper on >=640px */}
      <ol
        className="hidden gap-2 sm:grid sm:grid-cols-6"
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
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]"
                    : "border-[var(--amber)] bg-[var(--amber-soft)] font-semibold text-[var(--amber)]"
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
