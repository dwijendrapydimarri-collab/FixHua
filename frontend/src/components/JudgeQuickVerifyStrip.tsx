import { FlaskConical, ScrollText, ShieldAlert, X } from "lucide-react";

interface JudgeQuickVerifyStripProps {
  busy: boolean;
  onTestGhostClose: () => void;
  onRunTamperLab: () => void;
  onInspectLedger: () => void;
  onDismiss: () => void;
}

/**
 * Dismissible top strip giving judges 3 live read-only Sepolia checks with zero wallet required.
 */
export function JudgeQuickVerifyStrip({
  busy,
  onTestGhostClose,
  onRunTamperLab,
  onInspectLedger,
  onDismiss,
}: JudgeQuickVerifyStripProps) {
  return (
    <aside
      aria-label="Judge Quick-Verify without MetaMask"
      className="rounded-2xl border border-[var(--accent)]/35 bg-[var(--surface)] p-3.5 shadow-[var(--shadow-card)] sm:p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--ink)]">
            Judge Quick-Verify{" "}
            <span className="font-normal text-[var(--ink-muted)]">(No MetaMask Needed)</span>
          </p>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            3 instant read-only Ethereum Sepolia checks you can run in incognito.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss Judge Quick-Verify strip"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-warm)] hover:text-[var(--ink)] sm:h-9 sm:w-9"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <button
          type="button"
          onClick={onTestGhostClose}
          disabled={busy}
          className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--danger)] disabled:opacity-50"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>1. Test RWA Ghost-Close</span>
        </button>
        <button
          type="button"
          onClick={onRunTamperLab}
          className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--ink)]"
        >
          <FlaskConical className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <span>2. Run 1-Byte Tamper Lab</span>
        </button>
        <button
          type="button"
          onClick={onInspectLedger}
          className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--ink)]"
        >
          <ScrollText className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <span>3. Inspect Live Ledger</span>
        </button>
      </div>
    </aside>
  );
}
