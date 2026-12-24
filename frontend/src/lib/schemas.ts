import { z } from "zod";

export const EthAddressSchema = z
  .string()
  .regex(/^0x[a-fA-F0-9]{40}$/, "Expected a valid 20-byte Ethereum address");

export const Bytes32Schema = z
  .string()
  .regex(/^0x[a-fA-F0-9]{64}$/, "Expected a valid 32-byte hex hash");

export const DeployedConfigSchema = z.object({
  contractAddress: z.union([z.literal(""), EthAddressSchema]),
  chainId: z.number().int().positive(),
  deployBlock: z.number().int().nonnegative(),
  network: z.string().optional(),
  deployedAt: z.string().optional(),
});

export type DeployedConfig = z.infer<typeof DeployedConfigSchema>;

export const DemoTicketMetaSchema = z.object({
  ticketId: z.string(),
  flow: z.enum(["burst-pipe", "floor-split"]),
  title: z.string(),
  location: z.string(),
  category: z.string(),
  summary: z.string(),
  assetImage: z.string(),
  assetAlt: z.string(),
  quoteLabels: z.array(z.string()).default([]),
  payerLabels: z.array(z.string()).default([]),
  simulatedDispatchNote: z.string().optional(),
  snapshotStatus: z.enum(["OPEN", "FUNDING", "BOOKED", "WORKING", "RESOLVED", "CLOSED"]),
  snapshotRepairState: z.enum(["None", "Escrowed", "Paid", "Refunded", "Settled"]),
  snapshotVisitEth: z.string(),
  snapshotRepairEth: z.string(),
  snapshotFundedEth: z.string(),
  snapshotSharesBps: z.array(z.number().int().positive()),
  snapshotFundedSharesBps: z.array(z.number().int().nonnegative()),
  snapshotRoundReopens: z.number().int().nonnegative(),
  snapshotTotalReopens: z.number().int().nonnegative(),
  snapshotAgeHours: z.number().nonnegative(),
  rwaDemoAddress: EthAddressSchema,
  proDemoAddress: EthAddressSchema,
  arbiterDemoAddress: EthAddressSchema,
});

export type DemoTicketMeta = z.infer<typeof DemoTicketMetaSchema>;

export const DemoVaultItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  subtitle: z.string(),
  assetPath: z.string(),
  assetAlt: z.string(),
  defaultOwnerAddress: EthAddressSchema,
  defaultLandlordAddress: EthAddressSchema,
  note: z.string(),
});

export const DemoDataSchema = z.object({
  notice: z.string(),
  wallets: z.array(
    z.object({
      slot: z.string(),
      flow1Role: z.string(),
      flow2Role: z.string(),
      addressHint: z.string(),
    }),
  ),
  tickets: z.record(z.string(), DemoTicketMetaSchema),
  vaultSample: DemoVaultItemSchema,
});

export type DemoData = z.infer<typeof DemoDataSchema>;

export const TicketStatusNames = [
  "OPEN",
  "FUNDING",
  "BOOKED",
  "WORKING",
  "RESOLVED",
  "CLOSED",
] as const;

export type TicketStatusName = (typeof TicketStatusNames)[number];

export const RepairStateNames = [
  "None",
  "Escrowed",
  "Paid",
  "Refunded",
  "Settled",
] as const;

export type RepairStateName = (typeof RepairStateNames)[number];

export interface LiveTicket {
  id: bigint;
  resident: string;
  copilot: string;
  status: TicketStatusName;
  repairState: RepairStateName;
  bookingRound: bigint;
  raisedAt: bigint;
  totalReopenCount: number;
  roundReopenCount: number;
  pro: string;
  arbiter: string;
  visitFee: bigint;
  repairAmount: bigint;
  fundedAmount: bigint;
  fundDeadline: bigint;
  startDeadline: bigint;
  resolveDeadline: bigint;
  confirmDeadline: bigint;
  closedAt: bigint;
  warrantyDeadline: bigint;
  startHash: string;
  lastProofHash: string;
  lastReasonHash: string;
  payers: string[];
  shares: bigint[];
  contributions: bigint[];
  owed: bigint[];
  quoteHashes: [string, string, string];
}
