import { Wallet, ShieldCheck, ArrowUpRight, Accessibility } from "lucide-react";
import {
  CONTRACT_ADDRESS,
  IS_CONTRACT_CONFIGURED,
  etherscanAddressUrl,
} from "../contracts/config";
import { formatEthAmount, shortAddress } from "../lib/format";

interface HeaderProps {
  walletAddress: string;
  pendingWithdrawalWei: bigint;
  liteMode: boolean;
  onToggleLiteMode: () => void;
  onConnect: () => void;
  onWithdraw: () => void;
  busy: boolean;
  chainLabel: string;
}

export function Header({
  walletAddress,
  pendingWithdrawalWei,
  liteMode,
  onToggleLiteMode,
  onConnect,
  onWithdraw,
  busy,
  chainLabel,
}: HeaderProps) {
  const hasPending = pendingWithdrawalWei > 0n;

  return (
    <header className="border-b border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--accent)] text-white"
            aria-hidden="true"
          >
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-serif text-xl font-semibold leading-tight text-[var(--ink)]">
                FixHua
              </span>
              <span className="rounded border border-[var(--border-strong)] bg-[var(--surface-muted)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--ink)]">
                {chainLabel}
              </span>
            </div>
            <p className="text-xs font-medium text-[var(--ink-muted)]">
              Band nahi, fix hua
            </p>
          </div>
        </div>

        <nav aria-label="Wallet and accessibility controls" className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleLiteMode}
            aria-pressed={liteMode}
            className={`btn-secondary inline-flex items-center gap-2 rounded-md px-3.5 text-sm font-medium ${
              liteMode ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : ""
            }`}
          >
            <Accessibility className="h-4 w-4" aria-hidden="true" />
            <span>{liteMode ? "Full View" : "3-Button Lite"}</span>
          </button>

          {walletAddress ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onWithdraw}
                disabled={busy || !hasPending}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-md border px-3.5 text-sm font-medium tabular-nums transition-colors ${
                  hasPending
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[#d5e8de]"
                    : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--ink-muted)] cursor-not-allowed"
                }`}
                aria-label={`Pending Withdrawal ${formatEthAmount(pendingWithdrawalWei)} ETH. Withdraw`}
              >
                <span>Pending Withdrawal: {formatEthAmount(pendingWithdrawalWei)} ETH</span>
                <span className="rounded bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-white">
                  Withdraw
                </span>
              </button>

              <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 font-mono text-xs font-medium text-[var(--ink)]">
                <Wallet className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                {shortAddress(walletAddress)}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={onConnect}
              disabled={busy}
              className="btn-primary inline-flex items-center gap-2 rounded-md px-4 text-sm font-semibold"
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              <span>Connect Wallet</span>
            </button>
          )}

          {IS_CONTRACT_CONFIGURED ? (
            <a
              href={etherscanAddressUrl(CONTRACT_ADDRESS)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1 rounded-md px-2.5 text-xs font-medium text-[var(--accent)] underline underline-offset-4 hover:text-[var(--accent-hover)]"
            >
              Contract
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
