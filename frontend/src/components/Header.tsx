import { Wallet, ShieldCheck } from "lucide-react";
import { shortAddress } from "../lib/format";

export type RpcStatus = "idle" | "loading" | "live" | "error";

interface HeaderProps {
  walletAddress: string;
  hasPendingWithdrawal: boolean;
  rpcState: RpcStatus;
  isWrongNetwork: boolean;
  onConnect: () => void;
  busy: boolean;
  chainLabel: string;
}

export function Header({
  walletAddress,
  hasPendingWithdrawal,
  rpcState,
  isWrongNetwork,
  onConnect,
  busy,
  chainLabel,
}: HeaderProps) {
  const dotColor = isWrongNetwork
    ? "bg-[var(--danger)]"
    : rpcState === "live"
      ? "bg-[var(--accent)]"
      : rpcState === "loading"
        ? "bg-[var(--amber)] animate-pulse"
        : "bg-[var(--amber)]";

  const dotLabel = isWrongNetwork
    ? "Wrong wallet network — switch to Ethereum Sepolia"
    : rpcState === "live"
      ? `${chainLabel} RPC live`
      : rpcState === "loading"
        ? `Syncing ${chainLabel} RPC`
        : "Showing cached snapshot";

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--accent)] text-white sm:h-9 sm:w-9"
            aria-hidden="true"
          >
            <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-serif text-lg font-semibold leading-none text-[var(--ink)] sm:text-xl">
                FixHua
              </span>
              <span
                role="status"
                aria-label={dotLabel}
                title={dotLabel}
                className="inline-flex shrink-0 items-center gap-1.5"
              >
                <span className={`h-2.5 w-2.5 rounded-full ${dotColor}`} aria-hidden="true" />
                <span className="sr-only">{dotLabel}</span>
              </span>
              <span className="hidden rounded border border-[var(--border-strong)] bg-[var(--surface-muted)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ink)] sm:inline-block">
                {chainLabel}
              </span>
            </div>
            <p className="hidden text-xs font-medium text-[var(--ink-muted)] sm:block">
              Band nahi, fix hua
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center">
          {walletAddress ? (
            <span
              className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 font-mono text-xs font-medium text-[var(--ink)]"
              title={`Connected: ${walletAddress}`}
            >
              <Wallet className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <span>{shortAddress(walletAddress)}</span>
              {hasPendingWithdrawal ? (
                <span
                  className="h-2 w-2 rounded-full bg-[var(--accent)]"
                  title="Pending withdrawal ready below"
                  aria-label="Pending withdrawal available"
                />
              ) : null}
            </span>
          ) : (
            <button
              type="button"
              onClick={onConnect}
              disabled={busy}
              className="btn-primary inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 text-sm font-semibold sm:px-4"
            >
              <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Connect Wallet</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
