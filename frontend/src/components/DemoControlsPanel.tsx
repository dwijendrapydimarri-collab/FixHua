import { ChevronDown, Info, SlidersHorizontal } from "lucide-react";
import { TIMEOUT_COMPARISON } from "../contracts/config";
import type { DemoData } from "../lib/schemas";

interface DemoControlsPanelProps {
  demoData: DemoData;
}

export function DemoControlsPanel({ demoData }: DemoControlsPanelProps) {
  return (
    <details className="auditor-details ledger-card overflow-hidden">
      <summary className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <div className="min-w-0">
            <span className="block text-sm font-semibold text-[var(--ink)]">
              Wallet Roles &amp; Timeout Reference
            </span>
            <span className="block text-xs text-[var(--ink-muted)]">
              4-wallet reuse map, demo vs production timers &amp; Glamsterdam gas note
            </span>
          </div>
        </div>
        <ChevronDown
          className="auditor-chevron h-4 w-4 shrink-0 text-[var(--ink-muted)]"
          aria-hidden="true"
        />
      </summary>

      <div className="space-y-4 border-t border-[var(--border)] bg-[var(--bg)] px-4 py-4 sm:px-5">
        <p className="text-xs text-[var(--ink-muted)]">
          {demoData.notice} Keep Simulated Dispatch labels honest when judging.
        </p>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="ledger-card min-w-0 overflow-x-auto p-4">
            <h3 className="text-sm font-semibold text-[var(--ink)]">
              4-Wallet Reuse Map
            </h3>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Flow 2 enforces <code>!isPayer(pro)</code> and <code>!isPayer(arbiter)</code> on-chain, so seed scripts use distinct pro/arbiter addresses for that split.
            </p>
            <table className="mt-3 w-full border-collapse text-left text-xs">
              <caption className="sr-only">Wallet role mapping across Flow 1 and Flow 2</caption>
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                  <th scope="col" className="py-1.5 pr-2 font-semibold">Slot</th>
                  <th scope="col" className="py-1.5 pr-2 font-semibold">Flow 1</th>
                  <th scope="col" className="py-1.5 font-semibold">Flow 2</th>
                </tr>
              </thead>
              <tbody>
                {demoData.wallets.map((w) => (
                  <tr key={w.slot} className="border-b border-[var(--border)] last:border-0">
                    <th scope="row" className="py-2 pr-2 align-top font-mono font-semibold text-[var(--ink)]">
                      {w.slot}
                    </th>
                    <td className="py-2 pr-2 align-top text-[var(--ink)]">{w.flow1Role}</td>
                    <td className="py-2 align-top text-[var(--ink-muted)]">{w.flow2Role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ledger-card min-w-0 overflow-x-auto p-4">
            <h3 className="text-sm font-semibold text-[var(--ink)]">
              Demo Timeouts vs Production Defaults
            </h3>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Sepolia demo uses 120s–300s constructor timers so judges can test expiry live without <code>vm.warp</code>.
            </p>
            <table className="mt-3 w-full border-collapse text-left text-xs">
              <caption className="sr-only">Demo vs production timeout parameters</caption>
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                  <th scope="col" className="py-1.5 pr-2 font-semibold">Timer</th>
                  <th scope="col" className="py-1.5 pr-2 font-semibold">Sepolia Demo</th>
                  <th scope="col" className="py-1.5 font-semibold">Production</th>
                </tr>
              </thead>
              <tbody>
                {TIMEOUT_COMPARISON.map((row) => (
                  <tr key={row.name} className="border-b border-[var(--border)] last:border-0">
                    <th scope="row" className="py-2 pr-2 align-top font-medium text-[var(--ink)]">
                      {row.name}
                    </th>
                    <td className="py-2 pr-2 align-top whitespace-nowrap font-mono text-[var(--amber)]">
                      {row.demo}
                    </td>
                    <td className="py-2 align-top whitespace-nowrap font-mono text-[var(--accent)]">
                      {row.production}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs text-[var(--ink-muted)]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <p>
            <strong>Glamsterdam gas note:</strong> Sepolia transfers to uninitialized addresses can exceed 200,000 gas (EIP-8037). This app never hardcodes a 21,000 gas limit; ethers v6 and MetaMask estimate dynamically.
          </p>
        </div>
      </div>
    </details>
  );
}
