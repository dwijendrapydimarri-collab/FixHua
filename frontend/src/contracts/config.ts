import deployedJson from "../data/deployed.json";
import { DeployedConfigSchema } from "../lib/schemas";

export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_CHAIN_HEX = "0xaa36a7";
export const DEFAULT_SEPOLIA_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
export const SEPOLIA_ETHERSCAN_BASE = "https://sepolia.etherscan.io";

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function isNonZeroAddress(addr: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(addr) && addr.toLowerCase() !== ZERO_ADDRESS;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const parsedDeployed = DeployedConfigSchema.parse(deployedJson);

const envAddress = (import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined)?.trim() ?? "";
const envRpc = (import.meta.env.VITE_SEPOLIA_RPC_URL as string | undefined)?.trim() ?? "";
const envBlockRaw = (import.meta.env.VITE_DEPLOY_BLOCK as string | undefined)?.trim() ?? "";

export const CONTRACT_ADDRESS = isNonZeroAddress(envAddress)
  ? envAddress
  : isNonZeroAddress(parsedDeployed.contractAddress)
    ? parsedDeployed.contractAddress
    : "";

export const SEPOLIA_RPC_URL = isValidHttpUrl(envRpc) ? envRpc : DEFAULT_SEPOLIA_RPC;

export const DEPLOY_BLOCK =
  /^\d+$/.test(envBlockRaw) && Number(envBlockRaw) > 0
    ? Number(envBlockRaw)
    : parsedDeployed.deployBlock;

export const IS_CONTRACT_CONFIGURED = isNonZeroAddress(CONTRACT_ADDRESS);

export function etherscanTxUrl(txHash: string): string {
  return `${SEPOLIA_ETHERSCAN_BASE}/tx/${txHash}`;
}

export function etherscanAddressUrl(address: string): string {
  return `${SEPOLIA_ETHERSCAN_BASE}/address/${address}`;
}

export const TIMEOUT_COMPARISON = [
  {
    name: "Funding window (Stage 0 refund)",
    demo: "300s (5 min)",
    production: "48 hours",
    purpose: "Lets co-payers reclaim exact shares if one flat abandons funding.",
  },
  {
    name: "Arrival window (Stage 1 refund)",
    demo: "180s (3 min)",
    production: "48 hours",
    purpose: "Returns visit fee + repair escrow if booked pro never scans QR.",
  },
  {
    name: "Repair window (Stage 2 refund)",
    demo: "180s (3 min)",
    production: "7 days",
    purpose: "Keeps earned visit fee with pro, returns repair escrow if work stalls.",
  },
  {
    name: "Resident silence (pro claim)",
    demo: "120s (2 min)",
    production: "48 hours",
    purpose: "Pro claims repair pay if resident stays silent; status stays RESOLVED.",
  },
  {
    name: "Warranty reopen window",
    demo: "300s (5 min)",
    production: "7 days",
    purpose: "Allows resident or co-pilot to reopen a CLOSED ticket on repeat failure.",
  },
] as const;
