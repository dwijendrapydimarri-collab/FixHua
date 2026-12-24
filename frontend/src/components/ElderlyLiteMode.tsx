import { MessageSquareWarning, FileText, Wallet } from "lucide-react";
import { formatEthAmount } from "../lib/format";

interface ElderlyLiteModeProps {
  walletAddress: string;
  pendingWithdrawalWei: bigint;
  isLiveConfigured: boolean;
  busy: boolean;
  onRaiseIssue: () => Promise<void>;
  onOpenProofBills: () => void;
  onWithdrawOrConnect: () => Promise<void>;
}

/**
 * 3-Button Elderly Lite Mode: high contrast, >= 68px tall targets, plain trust language.
 */
export function ElderlyLiteMode({
  walletAddress,
  pendingWithdrawalWei,
  isLiveConfigured,
  busy,
  onRaiseIssue,
  onOpenProofBills,
  onWithdrawOrConnect,
}: ElderlyLiteModeProps) {
  const hasPending = pendingWithdrawalWei > 0n;

  return (
    <section
      aria-labelledby="lite-mode-heading"
      className="ledger-card mx-auto max-w-2xl space-y-5 p-4 sm:space-y-6 sm:p-8"
    >
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
          Simple Mode · Senior-friendly
        </p>
        <h2 id="lite-mode-heading" className="mt-1 text-2xl font-medium text-[var(--ink)] sm:text-3xl">
          3 clear buttons. No ads, no clutter.
        </h2>
        <p className="mt-2 text-sm text-[var(--ink-muted)] sm:text-base">
          Your complaint stays open until you say <strong>Fix hua</strong>. Nobody else can close it or take your money quietly.
        </p>
      </div>

      <div className="space-y-3.5 sm:space-y-4">
        <button
          type="button"
          onClick={() => void onRaiseIssue()}
          disabled={busy}
          className="btn-primary flex min-h-[68px] w-full items-center gap-3.5 rounded-lg px-4 py-3 text-left text-base font-semibold disabled:opacity-60 sm:gap-4 sm:px-6 sm:text-lg"
        >
          <MessageSquareWarning className="h-7 w-7 shrink-0" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block leading-tight">Raise Issue (Awaaz)</span>
            <span className="block text-sm font-normal opacity-95">
              {isLiveConfigured && walletAddress
                ? "Open a new ticket on Sepolia with your wallet."
                : "Go to Issue view to connect your wallet and raise."}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenProofBills}
          className="btn-secondary flex min-h-[68px] w-full items-center gap-3.5 rounded-lg px-4 py-3 text-left text-base font-semibold sm:gap-4 sm:px-6 sm:text-lg"
        >
          <FileText className="h-6 w-6 shrink-0 text-[var(--accent)] sm:h-7 sm:w-7" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block leading-tight">Check Bills &amp; Proof (Hisaab)</span>
            <span className="block text-sm font-normal text-[var(--ink-muted)]">
              See flat shares, repair photos, and verified dates.
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => void onWithdrawOrConnect()}
          disabled={busy || (Boolean(walletAddress) && !hasPending)}
          className="btn-secondary flex min-h-[68px] w-full items-center gap-3.5 rounded-lg border-[var(--accent)] px-4 py-3 text-left text-base font-semibold text-[var(--ink)] disabled:opacity-60 sm:gap-4 sm:px-6 sm:text-lg"
        >
          <Wallet className="h-6 w-6 shrink-0 text-[var(--accent)] sm:h-7 sm:w-7" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block leading-tight">
              {walletAddress
                ? `My Wallet Withdraw (${formatEthAmount(pendingWithdrawalWei)} ETH)`
                : "Connect My Wallet Withdraw"}
            </span>
            <span className="block text-sm font-normal text-[var(--ink-muted)]">
              {walletAddress
                ? hasPending
                  ? "Tap to send your waiting ETH directly to your wallet."
                  : "0 ETH waiting right now. Refunds and payouts show here."
                : "Connect MetaMask to see or pull money owed to you."}
            </span>
          </span>
        </button>
      </div>
    </section>
  );
}
