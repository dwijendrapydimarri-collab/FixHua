import {
  BrowserProvider,
  Contract,
  Interface,
  JsonRpcProvider,
  hexlify,
  keccak256,
  solidityPackedKeccak256,
  type Eip1193Provider,
  type Signer,
} from "ethers";
import FixHuaAbi from "./FixHuaAbi.json";
import {
  CONTRACT_ADDRESS,
  IS_CONTRACT_CONFIGURED,
  SEPOLIA_CHAIN_HEX,
  SEPOLIA_CHAIN_ID,
  SEPOLIA_RPC_URL,
} from "./config";
import {
  RepairStateNames,
  TicketStatusNames,
  type LiveTicket,
  type RepairStateName,
  type TicketStatusName,
} from "../lib/schemas";
import { formatFriendlyRpcError } from "../lib/format";

export const FIXHUA_INTERFACE = new Interface(FixHuaAbi);
export const MAX_HASH_FILE_BYTES = 10 * 1024 * 1024; // 10 MB client-side guard

const ERROR_EXPLANATIONS: Record<string, string> = {
  Unauthorized: "Unauthorized: only the ticket resident or assigned co-pilot (or assigned pro/arbiter for their own step) can run this action.",
  InvalidStatus: "InvalidStatus: this ticket is not in the required stage for that action.",
  InvalidTimeout: "InvalidTimeout: constructor timeouts must be between 1 second and 365 days.",
  DeadlineNotReached: "DeadlineNotReached: the waiting timer has not expired yet.",
  DeadlinePassed: "DeadlinePassed: the allowed window already passed; use Refund to keep money safe.",
  InvalidShares: "InvalidShares: flat shares must be > 0 and add up to 100% (10,000 bps).",
  TooManyPayers: "TooManyPayers: a ticket supports up to 20 distinct payers.",
  DuplicatePayer: "DuplicatePayer: each payer address can only appear once.",
  InvalidRoleSeparation: "InvalidRoleSeparation: resident, co-pilot, pro, arbiter, and payers must stay separated.",
  ZeroAmount: "ZeroAmount: amount must be greater than zero.",
  ZeroAddress: "ZeroAddress: a valid non-zero Ethereum address is required.",
  QuotesRequired: "QuotesRequired: jobs above the petty cap need 3 non-zero quote hashes.",
  DuplicateQuote: "DuplicateQuote: all 3 quote hashes must be distinct.",
  UnexpectedValue: "UnexpectedValue: send exact total for single-payer booking, or 0 ETH to open funding.",
  Overpayment: "Overpayment: sent ETH exceeds your remaining owed share.",
  NotAPayer: "NotAPayer: connected wallet is not listed on this ticket's split.",
  RoundMismatch: "RoundMismatch: this ticket was refunded and re-booked; refresh and confirm the new round.",
  AlreadyFunded: "AlreadyFunded: your share for this round is already paid.",
  InvalidSecret: "InvalidSecret: QR secret does not match keccak256(abi.encodePacked(ticketId, secret)).",
  InvalidProof: "InvalidProof: a non-zero keccak256 hash is required.",
  WarrantyExpired: "WarrantyExpired: the warranty reopen window after CLOSED has ended.",
  DisputeLocked: "DisputeLocked: after 2 reopens in one round, pro claim() is blocked so the arbiter can settle.",
  ReopenCountTooLow: "ReopenCountTooLow: arbiter settle() is locked until the ticket is reopened at least twice in the current round.",
  BpsOutOfRange: "BpsOutOfRange: pro share must be between 0 and 10,000 bps (0% to 100%).",
  AlreadyDisbursed: "AlreadyDisbursed: repair escrow for this round was already paid, refunded, or settled.",
  NothingToWithdraw: "NothingToWithdraw: this wallet has 0 ETH waiting in pull payments.",
  TransferFailed: "TransferFailed: recipient rejected the ETH withdrawal.",
  AlreadyStamped: "AlreadyStamped: this document hash is already stamped under your wallet.",
  DocumentNotFound: "DocumentNotFound: tenant must stamp this hash before a landlord can co-sign.",
  AlreadyCosigned: "AlreadyCosigned: this wallet already co-signed this document hash.",
  TicketNotFound: "TicketNotFound: no ticket exists with that ID.",
};

export interface EthProviderWindow extends Window {
  ethereum?: Eip1193Provider & {
    on?: (event: string, listener: (...args: unknown[]) => void) => void;
    removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
  };
}

export function isValidAddress(addr: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(addr.trim());
}

export function isValidBytes32(hex: string): boolean {
  return /^0x[a-fA-F0-9]{64}$/.test(hex.trim());
}

let cachedReadProviderKey = "";
let cachedReadProvider: JsonRpcProvider | null = null;

export function getReadProvider(): JsonRpcProvider {
  const key = `${SEPOLIA_RPC_URL}|${SEPOLIA_CHAIN_ID}`;
  if (!cachedReadProvider || cachedReadProviderKey !== key) {
    cachedReadProvider?.destroy();
    cachedReadProvider = new JsonRpcProvider(SEPOLIA_RPC_URL, SEPOLIA_CHAIN_ID, {
      staticNetwork: true,
    });
    cachedReadProviderKey = key;
  }
  return cachedReadProvider;
}

export function getReadContract(): Contract {
  if (!IS_CONTRACT_CONFIGURED) {
    throw new Error("FixHua contract address is not configured yet.");
  }
  return new Contract(CONTRACT_ADDRESS, FixHuaAbi, getReadProvider());
}

export function getWriteContract(signer: Signer): Contract {
  if (!IS_CONTRACT_CONFIGURED) {
    throw new Error("FixHua contract address is not configured yet.");
  }
  return new Contract(CONTRACT_ADDRESS, FixHuaAbi, signer);
}

/**
 * Exact cross-layer match with Solidity:
 *   keccak256(abi.encodePacked(uint256(ticketId), bytes32(secret)))
 */
export function computeStartHash(ticketId: bigint, secretBytes32: string): string {
  return solidityPackedKeccak256(["uint256", "bytes32"], [ticketId, secretBytes32]);
}

/** Generates a 32-byte cryptographically random secret (never a 4-digit OTP). */
export function generateQrSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return hexlify(bytes);
}

export function hashBytes(bytes: Uint8Array): string {
  if (bytes.byteLength > MAX_HASH_FILE_BYTES) {
    throw new Error("File exceeds the 10 MB browser hashing limit.");
  }
  return keccak256(bytes);
}

export function hashText(text: string): string {
  const encoder = new TextEncoder();
  return keccak256(encoder.encode(text));
}

export function flipDeterministicByte(bytes: Uint8Array): Uint8Array {
  if (bytes.length === 0) {
    throw new Error("Cannot flip a byte in an empty file.");
  }
  const copy = new Uint8Array(bytes);
  copy[copy.length - 1] = copy[copy.length - 1] ^ 0x01;
  return copy;
}

export function decodeContractError(err: unknown): {
  name: string;
  message: string;
  isContractRevert: boolean;
} {
  const candidate = err as {
    code?: unknown;
    data?: unknown;
    error?: { data?: unknown; message?: string };
    info?: { error?: { data?: unknown; message?: string } };
    shortMessage?: string;
    message?: string;
  };

  const dataCandidates = [
    candidate?.data,
    candidate?.error?.data,
    candidate?.info?.error?.data,
  ];

  for (const data of dataCandidates) {
    if (typeof data === "string" && data.startsWith("0x") && data.length >= 10) {
      try {
        const parsed = FIXHUA_INTERFACE.parseError(data);
        if (parsed) {
          return {
            name: parsed.name,
            message: ERROR_EXPLANATIONS[parsed.name] ?? `Reverted with ${parsed.name}.`,
            isContractRevert: true,
          };
        }
      } catch {
        // Ignore unparseable data and inspect next candidate.
      }
    }
  }

  const rawText =
    candidate?.shortMessage ||
    candidate?.info?.error?.message ||
    candidate?.error?.message ||
    candidate?.message ||
    "Transaction reverted or was rejected.";

  for (const errName of Object.keys(ERROR_EXPLANATIONS)) {
    if (rawText.includes(errName)) {
      return {
        name: errName,
        message: ERROR_EXPLANATIONS[errName],
        isContractRevert: true,
      };
    }
  }

  if (rawText.toLowerCase().includes("user rejected") || candidate?.code === "ACTION_REJECTED") {
    return {
      name: "UserRejected",
      message: "Wallet request cancelled by user.",
      isContractRevert: false,
    };
  }

  return { name: "RpcError", message: rawText, isContractRevert: false };
}

export function readSecretFromStorage(ticketId: bigint): string {
  if (!CONTRACT_ADDRESS) return "";
  try {
    return window.localStorage.getItem(`${CONTRACT_ADDRESS}:${ticketId.toString()}`) ?? "";
  } catch {
    return "";
  }
}

export function writeSecretToStorage(ticketId: bigint, secret: string): void {
  if (!CONTRACT_ADDRESS) return;
  try {
    window.localStorage.setItem(`${CONTRACT_ADDRESS}:${ticketId.toString()}`, secret);
  } catch {
    // Non-fatal in private browsing or storage-restricted tabs.
  }
}

interface RawCoreView {
  id: bigint;
  resident: string;
  copilot: string;
  status: bigint;
  repairState: bigint;
  bookingRound: bigint;
  raisedAt: bigint;
  totalReopenCount: bigint;
  roundReopenCount: bigint;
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
}

export async function fetchLiveTicket(ticketId: bigint): Promise<LiveTicket> {
  const contract = getReadContract();
  const [core, payersResult, quotesResult] = await Promise.all([
    contract.getTicketCore(ticketId) as Promise<RawCoreView>,
    contract.getTicketPayers(ticketId) as Promise<[string[], bigint[]]>,
    contract.getTicketQuotes(ticketId) as Promise<[string, string, string]>,
  ]);

  const payers = Array.from(payersResult[0]);
  const shares = Array.from(payersResult[1]);

  const [contributions, owed] = await Promise.all([
    Promise.all(payers.map((p) => contract.getContribution(ticketId, p) as Promise<bigint>)),
    Promise.all(payers.map((p) => contract.getPayerOwed(ticketId, p) as Promise<bigint>)),
  ]);

  const statusName: TicketStatusName =
    TicketStatusNames[Number(core.status)] ?? "OPEN";
  const repairName: RepairStateName =
    RepairStateNames[Number(core.repairState)] ?? "None";

  return {
    id: core.id,
    resident: core.resident,
    copilot: core.copilot,
    status: statusName,
    repairState: repairName,
    bookingRound: core.bookingRound,
    raisedAt: core.raisedAt,
    totalReopenCount: Number(core.totalReopenCount),
    roundReopenCount: Number(core.roundReopenCount),
    pro: core.pro,
    arbiter: core.arbiter,
    visitFee: core.visitFee,
    repairAmount: core.repairAmount,
    fundedAmount: core.fundedAmount,
    fundDeadline: core.fundDeadline,
    startDeadline: core.startDeadline,
    resolveDeadline: core.resolveDeadline,
    confirmDeadline: core.confirmDeadline,
    closedAt: core.closedAt,
    warrantyDeadline: core.warrantyDeadline,
    startHash: core.startHash,
    lastProofHash: core.lastProofHash,
    lastReasonHash: core.lastReasonHash,
    payers,
    shares,
    contributions,
    owed,
    quoteHashes: [quotesResult[0], quotesResult[1], quotesResult[2]],
  };
}

export async function refreshBrowserSigner(accountAddress?: string): Promise<{
  provider: BrowserProvider;
  signer: Signer;
  address: string;
  chainId: number;
} | null> {
  const eth = (window as EthProviderWindow).ethereum;
  if (!eth) return null;
  const provider = new BrowserProvider(eth);
  const net = await provider.getNetwork();
  const signer = accountAddress
    ? await provider.getSigner(accountAddress)
    : await provider.getSigner();
  const address = await signer.getAddress();
  return { provider, signer, address, chainId: Number(net.chainId) };
}

export async function connectMetaMask(): Promise<{
  provider: BrowserProvider;
  signer: Signer;
  address: string;
  chainId: number;
}> {
  const eth = (window as EthProviderWindow).ethereum;
  if (!eth) {
    throw new Error("MetaMask (or an EIP-1193 wallet) was not detected in this browser.");
  }
  const initialProvider = new BrowserProvider(eth);
  await initialProvider.send("eth_requestAccounts", []);

  const net = await initialProvider.getNetwork();
  if (Number(net.chainId) !== SEPOLIA_CHAIN_ID) {
    try {
      await initialProvider.send("wallet_switchEthereumChain", [
        { chainId: SEPOLIA_CHAIN_HEX },
      ]);
    } catch (switchErr) {
      const code =
        (switchErr as { code?: number; error?: { code?: number } })?.code ??
        (switchErr as { error?: { code?: number } })?.error?.code;
      if (code === 4902) {
        await initialProvider.send("wallet_addEthereumChain", [
          {
            chainId: SEPOLIA_CHAIN_HEX,
            chainName: "Ethereum Sepolia",
            rpcUrls: [SEPOLIA_RPC_URL],
            nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
            blockExplorerUrls: ["https://sepolia.etherscan.io"],
          },
        ]);
      } else {
        throw new Error("Please switch your wallet network to Ethereum Sepolia (chainId 11155111).");
      }
    }
  }

  // Re-instantiate BrowserProvider after switching chains (ethers v6 requirement).
  const provider = new BrowserProvider(eth);
  const updatedNet = await provider.getNetwork();
  if (Number(updatedNet.chainId) !== SEPOLIA_CHAIN_ID) {
    throw new Error("Wallet is still not on Ethereum Sepolia (chainId 11155111).");
  }
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  return { provider, signer, address, chainId: Number(updatedNet.chainId) };
}

export interface GhostCloseResult {
  kind: "reverted" | "succeeded" | "error";
  errorName: string;
  message: string;
}

/**
 * Simulates RWA/FM staff calling confirm(ticketId) via staticCall so judges always see
 * the real EVM custom-error revert without risking closing the ticket or spending gas.
 */
export async function simulateStaffGhostClose(
  ticketId: bigint,
  rwaAddress: string,
): Promise<GhostCloseResult> {
  if (!isValidAddress(rwaAddress)) {
    return {
      kind: "error",
      errorName: "InvalidAddress",
      message: "Enter a valid 20-byte Ethereum address for the RWA / FM staff check.",
    };
  }
  const contract = getReadContract();
  try {
    await contract.confirm.staticCall(ticketId, { from: rwaAddress.trim() });
    return {
      kind: "succeeded",
      errorName: "Succeeded",
      message: "Unexpected: confirm() succeeded from that address. Check ticket resident/co-pilot assignment.",
    };
  } catch (err) {
    const decoded = decodeContractError(err);
    return {
      kind: decoded.isContractRevert ? "reverted" : "error",
      errorName: decoded.name,
      message: decoded.isContractRevert
        ? decoded.message
        : formatFriendlyRpcError(decoded.message),
    };
  }
}
