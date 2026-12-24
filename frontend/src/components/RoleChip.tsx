import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { shortAddress } from "../lib/format";

interface RoleChipProps {
  role: string;
  address: string;
  tone?: "default" | "accent" | "amber" | "danger";
}

const TONE_CLASSES: Record<NonNullable<RoleChipProps["tone"]>, string> = {
  default: "border-[var(--border-strong)] bg-[var(--surface-warm)] text-[var(--ink)]",
  accent: "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]",
  amber: "border-[var(--amber)]/40 bg-[var(--amber-soft)] text-[var(--amber)]",
  danger: "border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger)]",
};

export function RoleChip({ role, address, tone = "default" }: RoleChipProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API can fail in restricted contexts; keep UI calm.
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      title={`Copy ${role} address: ${address}`}
      aria-label={copied ? `Copied ${role} address` : `Copy ${role} address ${shortAddress(address)}`}
      className={`inline-flex min-h-[36px] max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors hover:brightness-95 ${TONE_CLASSES[tone]}`}
    >
      <span className="font-semibold">{role}</span>
      <span aria-hidden="true" className="opacity-50">
        ·
      </span>
      <span className="truncate font-mono">{shortAddress(address)}</span>
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0 opacity-65" aria-hidden="true" />
      )}
    </button>
  );
}
