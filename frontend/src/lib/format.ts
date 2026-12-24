import { formatEther } from "ethers";

export function shortAddress(address: string): string {
  if (!address || address.length < 10) return address || "—";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function shortHash(hash: string): string {
  if (!hash || hash.length < 14) return hash || "—";
  if (/^0x0+$/.test(hash)) return "Not set";
  return `${hash.slice(0, 10)}...${hash.slice(-6)}`;
}

export function formatEthAmount(wei: bigint, maxDecimals = 5): string {
  const raw = formatEther(wei);
  const [whole, frac = ""] = raw.split(".");
  if (!frac || /^0+$/.test(frac)) return whole;
  const trimmed = frac.slice(0, maxDecimals).replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole;
}

export function formatIstTimestamp(unixSeconds: bigint | number): string {
  const num = Number(unixSeconds);
  if (!Number.isFinite(num) || num <= 0) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(new Date(num * 1000)) + " IST";
}

export function formatElapsed(raisedAtSeconds: bigint | number, nowMs: number): string {
  const startMs = Number(raisedAtSeconds) * 1000;
  if (!Number.isFinite(startMs) || startMs <= 0) return "—";
  const diffSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatCountdown(deadlineSeconds: bigint | number, nowMs: number): string {
  const dl = Number(deadlineSeconds);
  if (!Number.isFinite(dl) || dl <= 0) return "—";
  const remaining = Math.floor(dl - nowMs / 1000);
  if (remaining <= 0) return "Passed";
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    return `${hours}h ${mins % 60}m left`;
  }
  return mins > 0 ? `${mins}m ${secs}s left` : `${secs}s left`;
}

export function bpsToPercent(bps: bigint | number): string {
  const n = Number(bps);
  return `${(n / 100).toFixed(n % 100 === 0 ? 0 : 2)}%`;
}

export function isZeroHash(hash: string): boolean {
  return !hash || /^0x0{64}$/.test(hash);
}

/**
 * Turns noisy browser/RPC error strings (e.g. "Failed to fetch") into calm UI copy.
 */
export function formatFriendlyRpcError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes("failed to fetch") || lower.includes("network error") || lower.includes("econn") || lower.includes("err_")) {
    return "Public Sepolia RPC is unreachable from this connection right now.";
  }
  if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("aborted")) {
    return "Public Sepolia RPC timed out. Please try again.";
  }
  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Public Sepolia RPC is rate-limited right now. Wait a moment and retry.";
  }
  if (lower.includes("502") || lower.includes("503") || lower.includes("504")) {
    return "Public Sepolia RPC is temporarily unavailable.";
  }
  return "Could not reach live Sepolia RPC right now.";
}
