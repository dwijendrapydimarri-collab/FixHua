import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Clock, Copy, ShieldCheck, Ticket } from "lucide-react";
import { CONTRACT_ADDRESS, SEPOLIA_CHAIN_ID } from "../contracts/config";
import {
  formatCountdown,
  formatInrWithEth,
  formatInrWithEthString,
} from "../lib/format";
import { RoleChip } from "./RoleChip";
import type { TicketStatusName } from "../lib/schemas";

interface TechnicianGatePassProps {
  ticketId: bigint;
  bookingRound: bigint;
  flatLabel: string;
  proAddress: string;
  visitFeeWei: bigint | null;
  visitFeeEthFallback: string;
  status: TicketStatusName;
  startDeadline: bigint;
  activeQrSecret: string;
  nowMs: number;
}

export function TechnicianGatePass({
  ticketId,
  bookingRound,
  flatLabel,
  proAddress,
  visitFeeWei,
  visitFeeEthFallback,
  status,
  startDeadline,
  activeQrSecret,
  nowMs,
}: TechnicianGatePassProps) {
  const [copiedPayload, setCopiedPayload] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const qrPayload = useMemo(() => {
    return JSON.stringify({
      v: 1,
      app: "FixHua",
      chainId: SEPOLIA_CHAIN_ID,
      contract: CONTRACT_ADDRESS,
      ticketId: ticketId.toString(),
      round: bookingRound.toString(),
      secret: activeQrSecret,
    });
  }, [ticketId, bookingRound, activeQrSecret]);

  const visitFeeLabel =
    visitFeeWei !== null
      ? formatInrWithEth(visitFeeWei)
      : formatInrWithEthString(visitFeeEthFallback);

  const isUnlocked = status === "WORKING" || status === "RESOLVED" || status === "CLOSED";
  const arrivalExpired =
    status === "BOOKED" && startDeadline > 0n && nowMs / 1000 > Number(startDeadline);
  const hasActiveDeadline = status === "BOOKED" && startDeadline > 0n && !arrivalExpired;

  async function handleCopyPayload() {
    try {
      await navigator.clipboard.writeText(qrPayload);
      setCopiedPayload(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopiedPayload(false), 1800);
    } catch {
      // Clipboard unavailable in restricted iframe/tab.
    }
  }

  return (
    <section
      aria-labelledby="gate-pass-heading"
      className="overflow-hidden rounded-2xl border border-[var(--accent)]/35 bg-[var(--surface)] shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--accent-soft)]/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <Ticket className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <h3 id="gate-pass-heading" className="text-sm font-semibold text-[var(--ink)]">
            Technician Gate Pass &amp; Start QR
          </h3>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
            isUnlocked
              ? "border-[var(--accent)]/40 bg-[var(--surface)] text-[var(--accent)]"
              : arrivalExpired
                ? "border-[var(--danger)]/45 bg-[var(--danger-soft)] text-[var(--danger)]"
                : "border-[var(--amber)]/40 bg-[var(--amber-soft)] text-[var(--amber)]"
          }`}
        >
          {isUnlocked
            ? "Scanned & Unlocked"
            : arrivalExpired
              ? "Arrival Window Passed · Refundable"
              : status === "BOOKED"
                ? "Ready to Scan"
                : "Pass Preview"}
        </span>
      </div>

      <div className="space-y-4 p-4">
        <div className="flex flex-col items-center gap-2 rounded-xl border border-[var(--border)] bg-white p-4">
          <QRCodeSVG
            value={qrPayload}
            size={172}
            level="M"
            includeMargin={false}
            bgColor="#FFFFFF"
            fgColor="#14202B"
            role="img"
            aria-label={`Start QR code for FixHua Ticket ${ticketId.toString()} Round ${bookingRound.toString()}`}
          />
          <p className="text-center font-mono text-[11px] text-[var(--ink-muted)]">
            Ticket #{ticketId.toString()} · Round #{bookingRound.toString()} · 32-byte Secret
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-xs">
          <div className="min-w-0">
            <dt className="font-medium text-[var(--ink-muted)]">Flat / Location</dt>
            <dd className="mt-0.5 font-semibold text-[var(--ink)]">{flatLabel}</dd>
          </div>
          <div className="min-w-0">
            <dt className="font-medium text-[var(--ink-muted)]">Arrival Timer</dt>
            <dd
              className={`mt-0.5 inline-flex items-center gap-1 font-mono font-semibold ${
                arrivalExpired ? "text-[var(--danger)]" : "text-[var(--amber)]"
              }`}
            >
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {arrivalExpired
                  ? "Expired"
                  : hasActiveDeadline
                    ? formatCountdown(startDeadline, nowMs)
                    : isUnlocked
                      ? "Verified"
                      : "Starts at BOOKED"}
              </span>
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center gap-2">
          <RoleChip role="Pro B" address={proAddress} tone="accent" />
        </div>

        {arrivalExpired ? (
          <div
            role="status"
            className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-2.5 text-xs font-medium text-[var(--danger)]"
          >
            Arrival window expired — Safety Refund unlocked. <code>start()</code> is disabled for this round.
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--ink)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <p>
              <strong>Visit Fee Rule:</strong> {visitFeeLabel} unlocks only when Pro B scans this QR and submits <code>start()</code> on Sepolia.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleCopyPayload()}
          className="btn-secondary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
        >
          {copiedPayload ? (
            <>
              <Check className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <span>Copied Gate Pass Payload</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copy QR Payload (Ticket + Secret)</span>
            </>
          )}
        </button>

        <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
          Rendered locally as SVG with zero external image APIs. Edit or rotate the 32-byte secret inside <strong>Demo / Auditor Controls</strong>.
        </p>
      </div>
    </section>
  );
}
