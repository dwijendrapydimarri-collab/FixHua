import { useState } from "react";
import { ChevronDown, ChevronUp, KeyRound, Info } from "lucide-react";
import { TIMEOUT_COMPARISON } from "../contracts/config";
import type { DemoData } from "../lib/schemas";

interface DemoControlsPanelProps {
  demoData: DemoData;
  activeQrSecret: string;
  onChangeQrSecret: (next: string) => void;
  onGenerateQrSecret: () => void;
}

export function DemoControlsPanel({
  demoData,
  activeQrSecret,
  onChangeQrSecret,
  onGenerateQrSecret,
}: DemoControlsPanelProps) {
  const [open, setOpen] = useState(false);

  return (
    <section className="ledger-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div>
          <h2 className="font-sans text-sm font-semibold text-[var(--ink)]">
            Demo Controls, Wallet Roles &amp; Timeout Table
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">
            {demoData.notice} Keep Simulated Dispatch labels honest when judging.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="btn-secondary inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-medium"
        >
          <span>{open ? "Hide" : "Show"}</span>
          {open ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {open ? (
        <div className="space-y-5 border-t border-[var(--border)] bg-[var(--bg)] px-4 py-4 sm:px-5">
          <div className="ledger-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="demo-qr-secret"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]"
              >
                <KeyRound className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                32-Byte Arrival QR Secret (Flow 1)
              </label>
              <button
                type="button"
                onClick={onGenerateQrSecret}
                className="btn-secondary rounded-md px-3 text-xs font-medium"
              >
                Generate fresh 32-byte secret
              </button>
            </div>
            <p id="demo-qr-hint" className="mt-1 text-xs text-[var(--ink-muted)]">
              Hashed on-chain with{" "}
              <code>keccak256(abi.encodePacked(uint256(ticketId), bytes32(secret)))</code>. Never use a 4-digit OTP (brute-forceable on-chain) and never reuse a secret across rounds.
            </p>
            <input
              id="demo-qr-secret"
              type="text"
              value={activeQrSecret}
              onChange={(e) => onChangeQrSecret(e.target.value)}
              aria-describedby="demo-qr-hint"
              placeholder="0x... (66 hex chars)"
              className="mt-2 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--ink)]"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="ledger-card overflow-x-auto p-4">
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
                      <th scope="row" className="py-2 pr-2 font-mono font-semibold text-[var(--ink)]">
                        {w.slot}
                      </th>
                      <td className="py-2 pr-2 text-[var(--ink)]">{w.flow1Role}</td>
                      <td className="py-2 text-[var(--ink-muted)]">{w.flow2Role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="ledger-card overflow-x-auto p-4">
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
                      <th scope="row" className="py-2 pr-2 font-medium text-[var(--ink)]">
                        {row.name}
                      </th>
                      <td className="py-2 pr-2 font-mono text-[var(--amber)]">{row.demo}</td>
                      <td className="py-2 font-mono text-[var(--accent)]">{row.production}</td>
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
      ) : null}
    </section>
  );
}
