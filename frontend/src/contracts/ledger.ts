import type { EventLog, Log } from "ethers";
import {
  CONTRACT_ADDRESS,
  DEPLOY_BLOCK,
  IS_CONTRACT_CONFIGURED,
  etherscanAddressUrl,
} from "./config";
import { FIXHUA_INTERFACE, fetchLiveTicket, getReadContract, getReadProvider } from "./fixhua";
import {
  formatInrWithEth,
  formatShortIstDate,
  shortAddress,
  shortHash,
} from "../lib/format";
import { TicketStatusNames, type LiveTicket } from "../lib/schemas";

export interface LedgerEventRow {
  id: string;
  eventName: string;
  label: string;
  detail: string;
  actor: string;
  actorRole: string;
  ticketId?: string;
  amountWei?: bigint;
  blockNumber: number;
  logIndex: number;
  txHash: string;
  timestampSec: number;
  tone: "accent" | "amber" | "danger" | "default";
}

export interface ProPassportStats {
  address: string;
  jobsBooked: number;
  qrStarts: number;
  resolved: number;
  confirmed: number;
  reopens: number;
  claimsOrSettlements: number;
}

export interface SocietyLedgerSnapshot {
  latestBlock: number;
  fromBlock: number;
  scannedFullRange: boolean;
  totalTickets: number;
  activeUnresolved: number;
  reopenedCount: number;
  closedCount: number;
  /** Actual ETH deposited into escrow on-chain (single-payer BOOKED + FUNDING TicketFunded events). */
  actualEscrowedWei: bigint;
  /** Sum of visitFee + repairAmount targets across booked rounds (includes unfunded shares). */
  bookedTargetWei: bigint;
  proofStampsCount: number;
  events: LedgerEventRow[];
}

const CHUNK_SIZE = 45_000;
const FALLBACK_CHUNK_SIZE = 9_500;
const MAX_CHUNKS = 8;

async function fetchRawLogsChunked(
  fromBlock: number,
  toBlock: number,
): Promise<{ logs: Array<Log | EventLog>; actualFromBlock: number; scannedFullRange: boolean }> {
  const provider = getReadProvider();
  const collected: Array<Log | EventLog> = [];

  const totalSpan = Math.max(0, toBlock - fromBlock + 1);
  const maxSpan = CHUNK_SIZE * MAX_CHUNKS;
  const startBlock = totalSpan > maxSpan ? toBlock - maxSpan + 1 : fromBlock;
  const scannedFullRange = startBlock === fromBlock;

  let cursor = toBlock;
  let chunkSize = CHUNK_SIZE;
  let chunksFetched = 0;

  while (cursor >= startBlock && chunksFetched < MAX_CHUNKS * 2) {
    const chunkFrom = Math.max(startBlock, cursor - chunkSize + 1);
    try {
      const batch = await provider.getLogs({
        address: CONTRACT_ADDRESS,
        fromBlock: chunkFrom,
        toBlock: cursor,
      });
      collected.push(...batch);
      cursor = chunkFrom - 1;
      chunksFetched += 1;
    } catch {
      if (chunkSize > FALLBACK_CHUNK_SIZE) {
        chunkSize = FALLBACK_CHUNK_SIZE;
        continue;
      }
      throw new Error("Could not read event logs from public Sepolia RPC.");
    }
  }

  return {
    logs: collected,
    actualFromBlock: Math.max(startBlock, cursor + 1),
    scannedFullRange: scannedFullRange && cursor < startBlock,
  };
}

function summarizeParsedEvent(
  log: Log,
  timestampSec: number,
): {
  row: LedgerEventRow | null;
  bookedTargetWei: bigint;
  actualDepositedWei: bigint;
  isStamp: boolean;
} {
  const parsed = FIXHUA_INTERFACE.parseLog({
    topics: Array.from(log.topics),
    data: log.data,
  });
  if (!parsed) {
    return { row: null, bookedTargetWei: 0n, actualDepositedWei: 0n, isStamp: false };
  }

  const base = {
    id: `${log.transactionHash}-${log.index}`,
    eventName: parsed.name,
    blockNumber: log.blockNumber,
    logIndex: log.index,
    txHash: log.transactionHash,
    timestampSec,
  };

  switch (parsed.name) {
    case "TicketRaised":
      return {
        row: {
          ...base,
          label: "Issue Raised (Awaaz)",
          detail: `Ticket #${String(parsed.args.id)} opened by ${shortAddress(String(parsed.args.resident))} (${(parsed.args.payers as string[]).length} payer${(parsed.args.payers as string[]).length === 1 ? "" : "s"})`,
          actor: String(parsed.args.resident),
          actorRole: "Resident",
          ticketId: String(parsed.args.id),
          tone: "default",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: false,
      };
    case "TicketBooked": {
      const visit = parsed.args.visitFee as bigint;
      const repair = parsed.args.repairAmount as bigint;
      const total = visit + repair;
      const statusIdx = Number(parsed.args.status);
      // Status.BOOKED (2) means single payer deposited exact total inside book().
      // Status.FUNDING (1) means 0 ETH deposited yet; actual deposits arrive via TicketFunded.
      const depositedHere = statusIdx === 2 ? total : 0n;
      return {
        row: {
          ...base,
          label: statusIdx === 2 ? "Pro Booked (Funded)" : "Pro Booked (Awaiting Split)",
          detail: `Ticket #${String(parsed.args.id)} · ${formatInrWithEth(total)} target · ${TicketStatusNames[statusIdx] ?? "FUNDING"}`,
          actor: String(parsed.args.pro),
          actorRole: "Pro",
          ticketId: String(parsed.args.id),
          amountWei: depositedHere,
          tone: "accent",
        },
        bookedTargetWei: total,
        actualDepositedWei: depositedHere,
        isStamp: false,
      };
    }
    case "TicketFunded": {
      const amt = parsed.args.amount as bigint;
      const unlocked = Boolean(parsed.args.unlocked);
      return {
        row: {
          ...base,
          label: unlocked ? "Split 100% Funded" : "Share Paid",
          detail: `Ticket #${String(parsed.args.id)} · ${formatInrWithEth(amt)}${unlocked ? " · BOOKED" : ""}`,
          actor: String(parsed.args.payer),
          actorRole: "Payer",
          ticketId: String(parsed.args.id),
          amountWei: amt,
          tone: unlocked ? "accent" : "default",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: amt,
        isStamp: false,
      };
    }
    case "TicketStarted": {
      const visit = parsed.args.visitFeeCredited as bigint;
      return {
        row: {
          ...base,
          label: "QR Arrival Verified",
          detail: `Ticket #${String(parsed.args.id)} · Visit fee ${formatInrWithEth(visit)} unlocked`,
          actor: String(parsed.args.pro),
          actorRole: "Pro",
          ticketId: String(parsed.args.id),
          amountWei: visit,
          tone: "accent",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: false,
      };
    }
    case "TicketResolved":
      return {
        row: {
          ...base,
          label: "Marked Resolved",
          detail: `Ticket #${String(parsed.args.id)} · Proof ${shortHash(String(parsed.args.proofHash))}`,
          actor: String(parsed.args.pro),
          actorRole: "Pro",
          ticketId: String(parsed.args.id),
          tone: "amber",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: false,
      };
    case "TicketConfirmed": {
      const credit = parsed.args.repairCredited as bigint;
      const paidNow = Boolean(parsed.args.paidNow);
      return {
        row: {
          ...base,
          label: "Fix Hua (Confirmed)",
          detail: paidNow
            ? `Ticket #${String(parsed.args.id)} closed · ${formatInrWithEth(credit)} credited`
            : `Ticket #${String(parsed.args.id)} closed (escrow already settled/claimed)`,
          actor: String(parsed.args.closer),
          actorRole: "Resident",
          ticketId: String(parsed.args.id),
          amountWei: credit,
          tone: "accent",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: false,
      };
    }
    case "TicketReopened":
      return {
        row: {
          ...base,
          label: "Nahi Hua (Reopened)",
          detail: `Ticket #${String(parsed.args.id)} · Reopen #${String(parsed.args.totalReopenCount)} · age clock kept`,
          actor: String(parsed.args.actor),
          actorRole: "Resident",
          ticketId: String(parsed.args.id),
          tone: "danger",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: false,
      };
    case "TicketRefunded": {
      const refunded = parsed.args.totalRefunded as bigint;
      return {
        row: {
          ...base,
          label: `Stage-${String(parsed.args.stage)} Refund`,
          detail: `Ticket #${String(parsed.args.id)} returned to OPEN · ${formatInrWithEth(refunded)}`,
          actor: CONTRACT_ADDRESS,
          actorRole: "Escrow",
          ticketId: String(parsed.args.id),
          amountWei: refunded,
          tone: "amber",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: false,
      };
    }
    case "TicketClaimed": {
      const amt = parsed.args.amount as bigint;
      return {
        row: {
          ...base,
          label: "Pro Claimed (Awaiting Say)",
          detail: `Ticket #${String(parsed.args.id)} · ${formatInrWithEth(amt)} · stays RESOLVED`,
          actor: String(parsed.args.pro),
          actorRole: "Pro",
          ticketId: String(parsed.args.id),
          amountWei: amt,
          tone: "amber",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: false,
      };
    }
    case "TicketSettled": {
      const proAmt = parsed.args.proAmount as bigint;
      const poolAmt = parsed.args.payerPool as bigint;
      return {
        row: {
          ...base,
          label: "Arbiter Split Settled",
          detail: `Ticket #${String(parsed.args.id)} · Pro ${formatInrWithEth(proAmt)} / Payers ${formatInrWithEth(poolAmt)}`,
          actor: String(parsed.args.arbiter),
          actorRole: "Arbiter",
          ticketId: String(parsed.args.id),
          amountWei: proAmt + poolAmt,
          tone: "amber",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: false,
      };
    }
    case "Withdrawn": {
      const amt = parsed.args.amount as bigint;
      return {
        row: {
          ...base,
          label: "Escrow Withdrawn",
          detail: `${formatInrWithEth(amt)} pulled to ${shortAddress(String(parsed.args.account))}`,
          actor: String(parsed.args.account),
          actorRole: "Wallet",
          amountWei: amt,
          tone: "accent",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: false,
      };
    }
    case "DocumentStamped":
      return {
        row: {
          ...base,
          label: "Proof Vault Stamped",
          detail: `Hash ${shortHash(String(parsed.args.docHash))}`,
          actor: String(parsed.args.owner),
          actorRole: "Tenant",
          tone: "accent",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: true,
      };
    case "DocumentCosigned":
      return {
        row: {
          ...base,
          label: "Landlord Co-Signed",
          detail: `Hash ${shortHash(String(parsed.args.docHash))} for ${shortAddress(String(parsed.args.tenant))}`,
          actor: String(parsed.args.cosigner),
          actorRole: "Landlord",
          tone: "accent",
        },
        bookedTargetWei: 0n,
        actualDepositedWei: 0n,
        isStamp: false,
      };
    default:
      return { row: null, bookedTargetWei: 0n, actualDepositedWei: 0n, isStamp: false };
  }
}

export async function fetchSocietyLedger(
  knownTickets?: LiveTicket[],
): Promise<SocietyLedgerSnapshot> {
  if (!IS_CONTRACT_CONFIGURED) {
    throw new Error("FixHua contract address is not configured.");
  }

  const provider = getReadProvider();
  const contract = getReadContract();
  const fromBlock = DEPLOY_BLOCK > 0 ? DEPLOY_BLOCK : 0;

  const [latestBlock, ticketCountBig] = await Promise.all([
    provider.getBlockNumber(),
    contract.ticketCount() as Promise<bigint>,
  ]);

  const rawLogsResult = await fetchRawLogsChunked(fromBlock, latestBlock);

  const uniqueBlocks = Array.from(new Set(rawLogsResult.logs.map((l) => l.blockNumber)))
    .sort((a, b) => b - a)
    .slice(0, 25);
  const blockTsMap = new Map<number, number>();
  await Promise.all(
    uniqueBlocks.map(async (blk) => {
      try {
        const block = await provider.getBlock(blk);
        if (block) blockTsMap.set(blk, Number(block.timestamp));
      } catch {
        // Optional enrichment; block number remains visible.
      }
    }),
  );

  const events: LedgerEventRow[] = [];
  let bookedTargetWei = 0n;
  let actualEscrowedWei = 0n;
  let proofStampsCount = 0;

  for (const log of rawLogsResult.logs) {
    try {
      const { row, bookedTargetWei: target, actualDepositedWei: dep, isStamp } =
        summarizeParsedEvent(log, blockTsMap.get(log.blockNumber) ?? 0);
      if (row) events.push(row);
      bookedTargetWei += target;
      actualEscrowedWei += dep;
      if (isStamp) proofStampsCount += 1;
    } catch {
      // Skip unrelated/unparseable logs cleanly.
    }
  }

  events.sort((a, b) => b.blockNumber - a.blockNumber || b.logIndex - a.logIndex);

  let tickets: LiveTicket[] = knownTickets ?? [];
  const totalTickets = Number(ticketCountBig);
  if (tickets.length === 0 && totalTickets > 0) {
    const startId = totalTickets > 20 ? totalTickets - 19 : 1;
    const ids: bigint[] = [];
    for (let i = startId; i <= totalTickets; i += 1) {
      ids.push(BigInt(i));
    }
    tickets = await Promise.all(ids.map((id) => fetchLiveTicket(id)));
  }

  let activeUnresolved = 0;
  let reopenedCount = 0;
  let closedCount = 0;
  let ticketFundedSum = 0n;
  let ticketTargetSum = 0n;

  for (const t of tickets) {
    if (t.status === "CLOSED") closedCount += 1;
    else activeUnresolved += 1;
    reopenedCount += t.totalReopenCount;
    ticketFundedSum += t.fundedAmount;
    ticketTargetSum += t.visitFee + t.repairAmount;
  }

  // Fallback to live ticket state sums if event window truncated older logs.
  const finalActualEscrowedWei =
    actualEscrowedWei >= ticketFundedSum ? actualEscrowedWei : ticketFundedSum;
  const finalBookedTargetWei =
    bookedTargetWei >= ticketTargetSum ? bookedTargetWei : ticketTargetSum;

  return {
    latestBlock,
    fromBlock: rawLogsResult.actualFromBlock,
    scannedFullRange: rawLogsResult.scannedFullRange,
    totalTickets,
    activeUnresolved,
    reopenedCount,
    closedCount,
    actualEscrowedWei: finalActualEscrowedWei,
    bookedTargetWei: finalBookedTargetWei,
    proofStampsCount,
    events,
  };
}

export function deriveProPassport(
  proAddress: string,
  snapshot: SocietyLedgerSnapshot | null,
  tickets: LiveTicket[],
): ProPassportStats {
  const norm = proAddress.toLowerCase();
  const proTicketIds = new Set<string>();
  let jobsBooked = 0;

  for (const t of tickets) {
    if (t.pro.toLowerCase() === norm) {
      proTicketIds.add(t.id.toString());
    }
  }

  let qrStarts = 0;
  let resolved = 0;
  let confirmed = 0;
  let reopens = 0;
  let claimsOrSettlements = 0;

  for (const ev of snapshot?.events ?? []) {
    if (ev.eventName === "TicketBooked" && ev.actor.toLowerCase() === norm) {
      jobsBooked += 1;
      if (ev.ticketId) proTicketIds.add(ev.ticketId);
    } else if (ev.eventName === "TicketStarted" && ev.actor.toLowerCase() === norm) {
      qrStarts += 1;
    } else if (ev.eventName === "TicketResolved" && ev.actor.toLowerCase() === norm) {
      resolved += 1;
    } else if (ev.eventName === "TicketConfirmed" && ev.ticketId && proTicketIds.has(ev.ticketId)) {
      confirmed += 1;
    } else if (ev.eventName === "TicketReopened" && ev.ticketId && proTicketIds.has(ev.ticketId)) {
      reopens += 1;
    } else if (
      (ev.eventName === "TicketClaimed" || ev.eventName === "TicketSettled") &&
      ev.ticketId &&
      proTicketIds.has(ev.ticketId)
    ) {
      claimsOrSettlements += 1;
    }
  }

  return {
    address: proAddress,
    jobsBooked: Math.max(jobsBooked, proTicketIds.size),
    qrStarts,
    resolved,
    confirmed,
    reopens,
    claimsOrSettlements,
  };
}

export function buildWhatsAppDigest(snapshot: SocietyLedgerSnapshot): string {
  const latestLine =
    snapshot.events.length > 0
      ? `Latest: ${snapshot.events[0].label} (${snapshot.events[0].detail})${
          snapshot.events[0].timestampSec > 0
            ? ` · ${formatShortIstDate(snapshot.events[0].timestampSec)}`
            : ""
        }`
      : "Latest: 0 on-chain actions recorded yet.";

  return [
    "*FixHua Weekly Society Hisaab* (Band nahi, fix hua)",
    "",
    `Total tickets raised: ${snapshot.totalTickets}`,
    `Active unresolved: ${snapshot.activeUnresolved}`,
    `Reopened (Nahi hua): ${snapshot.reopenedCount}`,
    `Actual escrowed on-chain: ${formatInrWithEth(snapshot.actualEscrowedWei)}`,
    `Booked target total: ${formatInrWithEth(snapshot.bookedTargetWei)}`,
    `Proof Vault stamps: ${snapshot.proofStampsCount}`,
    "",
    latestLine,
    `Demo rate: 1 ETH = ₹10,00,000`,
    "",
    `Verify live on Sepolia: ${etherscanAddressUrl(CONTRACT_ADDRESS)}`,
    `Open app: https://frontend-mu-jade-58.vercel.app`,
  ].join("\n");
}
