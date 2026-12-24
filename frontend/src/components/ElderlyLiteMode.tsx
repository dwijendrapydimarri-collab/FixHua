import { MessageSquareWarning, FileText, Wallet, ArrowLeft } from "lucide-react";
import { formatInrWithEth } from "../lib/format";

interface ElderlyLiteModeProps {
  walletAddress: string;
  pendingWithdrawalWei: bigint;
  isLiveConfigured: boolean;
  busy: boolean;
  onExit: () => void;
  onRaiseIssue: () => Promise<void>;
  onOpenProofBills: () => void;
  onWithdrawOrConnect: () => Promise<void>;
}

/**
 * 3-Button Elderly Lite Mode: warm high-contrast full-width cards (>= 72px height)
 * with Hindi/Hinglish + English labels and one-tap Exit pill.
 */
export function ElderlyLiteMode({
  walletAddress,
  pendingWithdrawalWei,
  isLiveConfigured,
  busy,
  onExit,
  onRaiseIssue,
  onOpenProofBills,
  onWithdrawOrConnect,
}: ElderlyLiteModeProps) {
  const hasPending = pendingWithdrawalWei > 0n;

  return (
    <section
      aria-labelledby="lite-mode-heading"
      className="ledger-card mx-auto max-w-2xl space-y-5 p-5 sm:space-y-6 sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
          Simple Mode · Senior-friendly
        </span>
        <button
          type="button"
          onClick={onExit}
          className="btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Exit Lite Mode</span>
        </button>
      </div>

      <div>
        <h2 id="lite-mode-heading" className="text-2xl font-medium text-[var(--ink)] sm:text-3xl">
          3 bade buttons. Seedha kaam, zero ads.
        </h2>
        <p className="mt-2 text-base text-[var(--ink-muted)]">
          <strong>Awaaz</strong> (raise or confirm), <strong>Hisaab</strong> (bills &amp; proof), aur <strong>Paisa</strong> (withdraw escrow). Koi aur aapki shikayat band nahi kar sakta.
        </p>
      </div>

      <div className="space-y-4">
        <button
          type="button"
          onClick={() => void onRaiseIssue()}
          disabled={busy}
          className="btn-primary flex min-h-[84px] w-full items-center gap-4 rounded-2xl px-5 py-4 text-left text-lg font-semibold shadow-sm disabled:opacity-60 sm:px-6"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15" aria-hidden="true">
            <MessageSquareWarning className="h-7 w-7" />
          </span>
          <span className="min-w-0">
            <span className="block leading-tight">Awaaz · Raise/Confirm</span>
            <span className="mt-0.5 block text-sm font-normal opacity-95">
              {isLiveConfigured && walletAddress
                ? "Nayi shikayat kholein ya resolved ticket par Fix hua confirm karein."
                : "Open Issue screen to connect wallet, raise, or confirm Fix hua."}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenProofBills}
          className="btn-secondary flex min-h-[84px] w-full items-center gap-4 rounded-2xl border-[var(--border-strong)] px-5 py-4 text-left text-lg font-semibold shadow-sm sm:px-6"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]" aria-hidden="true">
            <FileText className="h-7 w-7" />
          </span>
          <span className="min-w-0">
            <span className="block leading-tight">Hisaab · Check Bills &amp; Proof</span>
            <span className="mt-0.5 block text-sm font-normal text-[var(--ink-muted)]">
              Dekhein har flat ka share, 3 quotes aur verified dates.
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => void onWithdrawOrConnect()}
          disabled={busy || (Boolean(walletAddress) && !hasPending)}
          className="btn-secondary flex min-h-[84px] w-full items-center gap-4 rounded-2xl border-[var(--accent)] px-5 py-4 text-left text-lg font-semibold text-[var(--ink)] shadow-sm disabled:opacity-60 sm:px-6"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--amber-soft)] text-[var(--amber)]" aria-hidden="true">
            <Wallet className="h-7 w-7" />
          </span>
          <span className="min-w-0">
            <span className="block leading-tight">Paisa · Withdraw Escrow</span>
            <span className="mt-0.5 block text-sm font-normal text-[var(--ink-muted)]">
              {walletAddress
                ? hasPending
                  ? `${formatInrWithEth(pendingWithdrawalWei)} ready — tap to receive.`
                  : "₹0 (0 ETH) waiting right now. Refunds show here."
                : "Connect wallet to pull refunds or repair payouts safely."}
            </span>
          </span>
        </button>
      </div>
    </section>
  );
}
