import { ShieldCheck } from "lucide-react";
import type { ProPassportStats } from "../contracts/ledger";
import { RoleChip } from "./RoleChip";

interface MistriPassportProps {
  stats: ProPassportStats;
  loading: boolean;
}

/**
 * Compact on-chain technician reliability summary derived purely from live Sepolia FixHua logs.
 */
export function MistriPassport({ stats, loading }: MistriPassportProps) {
  return (
    <section
      aria-labelledby="mistri-passport-heading"
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <h3 id="mistri-passport-heading" className="text-sm font-semibold text-[var(--ink)]">
            Mistri Passport
          </h3>
        </div>
        <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
          On-Chain Reliability
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <RoleChip role="Pro B" address={stats.address} tone="accent" />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5">
          <dt className="text-[11px] font-medium text-[var(--ink-muted)]">Jobs Booked</dt>
          <dd className="mt-0.5 font-mono text-lg font-semibold text-[var(--ink)] tabular-nums">
            {loading && stats.jobsBooked === 0 ? "—" : stats.jobsBooked}
          </dd>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5">
          <dt className="text-[11px] font-medium text-[var(--ink-muted)]">QR Starts</dt>
          <dd className="mt-0.5 font-mono text-lg font-semibold text-[var(--accent)] tabular-nums">
            {loading && stats.jobsBooked === 0 ? "—" : stats.qrStarts}
          </dd>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5">
          <dt className="text-[11px] font-medium text-[var(--ink-muted)]">Confirmed</dt>
          <dd className="mt-0.5 font-mono text-lg font-semibold text-[var(--accent)] tabular-nums">
            {loading && stats.jobsBooked === 0 ? "—" : stats.confirmed}
          </dd>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5">
          <dt className="text-[11px] font-medium text-[var(--ink-muted)]">Reopens</dt>
          <dd className="mt-0.5 font-mono text-lg font-semibold text-[var(--danger)] tabular-nums">
            {loading && stats.jobsBooked === 0 ? "—" : stats.reopens}
          </dd>
        </div>
      </dl>

      {stats.claimsOrSettlements > 0 ? (
        <p className="mt-2 text-[11px] font-medium text-[var(--amber)]">
          Claims / Arbiter settlements recorded: {stats.claimsOrSettlements}
        </p>
      ) : null}

      <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--ink-muted)]">
        Derived from live Sepolia <code>FixHua</code> event logs. Zero fake star ratings.
      </p>
    </section>
  );
}
