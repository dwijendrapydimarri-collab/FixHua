import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Signer } from "ethers";
import {
  Accessibility,
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Database,
  Radio,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import rawDemoData from "./data/demoData.json";
import { DemoDataSchema, type LiveTicket } from "./lib/schemas";
import {
  CONTRACT_ADDRESS,
  IS_CONTRACT_CONFIGURED,
  SEPOLIA_CHAIN_ID,
  etherscanAddressUrl,
} from "./contracts/config";
import {
  computeStartHash,
  connectMetaMask,
  decodeContractError,
  fetchLiveTicket,
  generateQrSecret,
  getReadContract,
  getWriteContract,
  readSecretFromStorage,
  refreshBrowserSigner,
  simulateStaffGhostClose,
  writeSecretToStorage,
  type EthProviderWindow,
  type GhostCloseResult,
} from "./contracts/fixhua";
import {
  deriveProPassport,
  fetchSocietyLedger,
  type SocietyLedgerSnapshot,
} from "./contracts/ledger";
import { Header } from "./components/Header";
import { JudgeQuickVerifyStrip } from "./components/JudgeQuickVerifyStrip";
import { FlowBurstPipe } from "./components/FlowBurstPipe";
import { FlowFloorSplit } from "./components/FlowFloorSplit";
import { FlowProofVault } from "./components/FlowProofVault";
import { FlowLedger } from "./components/FlowLedger";
import { DemoControlsPanel } from "./components/DemoControlsPanel";
import { ElderlyLiteMode } from "./components/ElderlyLiteMode";
import { formatFriendlyRpcError, formatInrWithEth, shortAddress } from "./lib/format";

const demoData = DemoDataSchema.parse(rawDemoData);

type TabId = "burst-pipe" | "floor-split" | "proof-vault" | "ledger";

const TAB_ITEMS: ReadonlyArray<{
  id: TabId;
  shortLabel: string;
  label: string;
  ariaLabel: string;
}> = [
  { id: "burst-pipe", shortLabel: "Fix Hua", label: "Fix Hua · Burst Pipe", ariaLabel: "Flow 1: Fix Hua — Burst Pipe" },
  { id: "floor-split", shortLabel: "Split", label: "Split · 4-Flat Motor", ariaLabel: "Flow 2: Split — 4-Flat Motor" },
  { id: "proof-vault", shortLabel: "Vault", label: "Vault · Tamper Lab", ariaLabel: "Flow 3: Proof Vault and Tamper Lab" },
  { id: "ledger", shortLabel: "Ledger", label: "Ledger · Live Feed", ariaLabel: "Tab 4: Live On-Chain Society Ledger" },
];

type TxFlowKey = "burstPipe" | "floorSplit" | "proofVault";

function renderNavIcon(id: TabId) {
  switch (id) {
    case "burst-pipe":
      return <Wrench className="h-5 w-5" aria-hidden="true" />;
    case "floor-split":
      return <Users className="h-5 w-5" aria-hidden="true" />;
    case "proof-vault":
      return <ShieldCheck className="h-5 w-5" aria-hidden="true" />;
    case "ledger":
      return <ScrollText className="h-5 w-5" aria-hidden="true" />;
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("burst-pipe");
  const [liteMode, setLiteMode] = useState(false);
  const [showQuickVerify, setShowQuickVerify] = useState(true);
  const [autoTamperTick, setAutoTamperTick] = useState(0);
  const [walletAddress, setWalletAddress] = useState("");
  const [signer, setSigner] = useState<Signer | null>(null);
  const [walletChainId, setWalletChainId] = useState<number | null>(null);
  const [chainLabel, setChainLabel] = useState("Sepolia");
  const [pendingWithdrawalWei, setPendingWithdrawalWei] = useState(0n);

  const [ticketsById, setTicketsById] = useState<Record<string, LiveTicket>>({});
  const [availableTicketIds, setAvailableTicketIds] = useState<bigint[]>([]);
  const [selectedFlow1Id, setSelectedFlow1Id] = useState<bigint>(1n);

  const [ledgerSnapshot, setLedgerSnapshot] = useState<SocietyLedgerSnapshot | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState("");

  const [rpcState, setRpcState] = useState<"idle" | "loading" | "live" | "error">(
    IS_CONTRACT_CONFIGURED ? "loading" : "idle",
  );
  const [rpcError, setRpcError] = useState("");
  const [rpcRefreshTick, setRpcRefreshTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [lastTxByFlow, setLastTxByFlow] = useState<Record<TxFlowKey, string>>({
    burstPipe: "",
    floorSplit: "",
    proofVault: "",
  });
  const [ghostCloseResult, setGhostCloseResult] = useState<GhostCloseResult | null>(null);
  const [qrSecret, setQrSecret] = useState<string>(() => {
    const stored = readSecretFromStorage(1n);
    return stored || generateQrSecret();
  });
  const [nowMs, setNowMs] = useState(() => Date.now());

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const refreshSeqRef = useRef(0);
  const ledgerSeqRef = useRef(0);

  const isWrongNetwork = walletChainId !== null && walletChainId !== SEPOLIA_CHAIN_ID;
  const walletReady = Boolean(walletAddress && signer && !isWrongNetwork);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const stored = readSecretFromStorage(selectedFlow1Id);
    if (stored) {
      setQrSecret(stored);
    }
  }, [selectedFlow1Id]);

  const refreshLedger = useCallback(async (knownTickets?: LiveTicket[]) => {
    if (!IS_CONTRACT_CONFIGURED) return;
    const seq = ++ledgerSeqRef.current;
    setLedgerLoading(true);
    setLedgerError("");
    try {
      const snap = await fetchSocietyLedger(knownTickets);
      if (seq !== ledgerSeqRef.current) return;
      setLedgerSnapshot(snap);
    } catch (err) {
      if (seq !== ledgerSeqRef.current) return;
      setLedgerError(err instanceof Error ? err.message : "Could not load Sepolia event logs.");
    } finally {
      if (seq === ledgerSeqRef.current) setLedgerLoading(false);
    }
  }, []);

  const refreshChainState = useCallback(
    async (addrOverride?: string, focusTicketId?: bigint, manual = false) => {
      if (!IS_CONTRACT_CONFIGURED) {
        setRpcState("idle");
        return;
      }
      if (manual) {
        setRpcRefreshTick((n) => n + 1);
      }
      const seq = ++refreshSeqRef.current;
      setRpcState("loading");
      try {
        const contract = getReadContract();
        const totalTickets = (await contract.ticketCount()) as bigint;

        const idList: bigint[] = [];
        const startId = totalTickets > 20n ? totalTickets - 19n : 1n;
        if (totalTickets >= 1n && startId > 1n) idList.push(1n);
        if (totalTickets >= 2n && startId > 2n) idList.push(2n);
        for (let i = startId; i <= totalTickets; i += 1n) {
          idList.push(i);
        }

        const activeAddr = addrOverride ?? walletAddress;
        const [loadedTickets, pendingWei] = await Promise.all([
          Promise.all(idList.map((id) => fetchLiveTicket(id))),
          activeAddr
            ? (contract.pendingWithdrawals(activeAddr) as Promise<bigint>)
            : Promise.resolve(0n),
        ]);

        if (seq !== refreshSeqRef.current) return;

        const map: Record<string, LiveTicket> = {};
        for (const t of loadedTickets) {
          map[t.id.toString()] = t;
        }
        setTicketsById(map);
        setAvailableTicketIds(idList);
        if (focusTicketId !== undefined) {
          setSelectedFlow1Id(focusTicketId);
        }
        if (activeAddr) {
          setPendingWithdrawalWei(pendingWei);
        }
        setRpcError("");
        setRpcState("live");
        void refreshLedger(loadedTickets);
      } catch (err) {
        if (seq !== refreshSeqRef.current) return;
        setRpcState("error");
        setRpcError(
          err instanceof Error ? err.message : "Could not read live Sepolia state.",
        );
      }
    },
    [walletAddress, refreshLedger],
  );

  useEffect(() => {
    void refreshChainState();
  }, [refreshChainState]);

  useEffect(() => {
    const eth = (window as EthProviderWindow).ethereum;
    if (!eth?.on || !eth?.removeListener) return;

    const onAccountsChanged = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? accounts : [];
      const next = typeof list[0] === "string" ? list[0] : "";
      if (!next) {
        setWalletAddress("");
        setSigner(null);
        setWalletChainId(null);
        setPendingWithdrawalWei(0n);
        setStatusMessage("");
        return;
      }
      void refreshBrowserSigner(next)
        .then((refreshed) => {
          if (!refreshed) return;
          setSigner(refreshed.signer);
          setWalletAddress(refreshed.address);
          setWalletChainId(refreshed.chainId);
          setChainLabel(
            refreshed.chainId === SEPOLIA_CHAIN_ID
              ? "Sepolia"
              : `Chain ${refreshed.chainId}`,
          );
          if (refreshed.chainId !== SEPOLIA_CHAIN_ID) {
            setStatusMessage("");
            setErrorMessage("Please switch your wallet to Ethereum Sepolia (chainId 11155111).");
          } else {
            setErrorMessage("");
          }
          void refreshChainState(refreshed.address);
        })
        .catch(() => {
          setSigner(null);
          setWalletAddress("");
          setStatusMessage("");
        });
    };

    const onChainChanged = () => {
      void refreshBrowserSigner()
        .then((refreshed) => {
          if (!refreshed) return;
          setSigner(refreshed.signer);
          setWalletAddress(refreshed.address);
          setWalletChainId(refreshed.chainId);
          setChainLabel(
            refreshed.chainId === SEPOLIA_CHAIN_ID
              ? "Sepolia"
              : `Chain ${refreshed.chainId}`,
          );
          if (refreshed.chainId !== SEPOLIA_CHAIN_ID) {
            setStatusMessage("");
            setErrorMessage("Wrong network detected. Switch MetaMask back to Ethereum Sepolia (11155111).");
          } else {
            setErrorMessage("");
            setStatusMessage(`Connected ${shortAddress(refreshed.address)} on Sepolia.`);
          }
          void refreshChainState(refreshed.address);
        })
        .catch(() => {
          setSigner(null);
          setWalletChainId(null);
          setChainLabel("Wrong net");
          setStatusMessage("");
        });
    };

    eth.on("accountsChanged", onAccountsChanged);
    eth.on("chainChanged", onChainChanged);
    return () => {
      eth.removeListener?.("accountsChanged", onAccountsChanged);
      eth.removeListener?.("chainChanged", onChainChanged);
    };
  }, [refreshChainState]);

  const handleConnect = useCallback(async () => {
    setBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const conn = await connectMetaMask();
      setSigner(conn.signer);
      setWalletAddress(conn.address);
      setWalletChainId(conn.chainId);
      setChainLabel(conn.chainId === SEPOLIA_CHAIN_ID ? "Sepolia" : `Chain ${conn.chainId}`);
      setStatusMessage(`Connected ${shortAddress(conn.address)} on Sepolia.`);
      await refreshChainState(conn.address);
    } catch (err) {
      setErrorMessage(decodeContractError(err).message);
    } finally {
      setBusy(false);
    }
  }, [refreshChainState]);

  const runTx = useCallback(
    async (
      flow: TxFlowKey | "withdraw",
      label: string,
      action: (
        contract: ReturnType<typeof getWriteContract>,
      ) => Promise<{ hash: string; wait: () => Promise<unknown> }>,
      afterConfirm?: () => Promise<bigint | undefined>,
    ): Promise<bigint | undefined> => {
      if (!signer || !walletAddress) {
        setErrorMessage("Connect your Sepolia wallet first.");
        return undefined;
      }
      if (isWrongNetwork) {
        setErrorMessage("Switch MetaMask to Ethereum Sepolia (chainId 11155111) before signing.");
        return undefined;
      }
      setBusy(true);
      setErrorMessage("");
      setStatusMessage(`${label} — confirm in wallet...`);
      try {
        const contract = getWriteContract(signer);
        const tx = await action(contract);
        if (flow !== "withdraw") {
          setLastTxByFlow((prev) => ({ ...prev, [flow]: tx.hash }));
        }
        setStatusMessage(`${label} submitted. Waiting for confirmation...`);
        await tx.wait();
        const focusId = afterConfirm ? await afterConfirm() : undefined;
        setStatusMessage(
          focusId !== undefined
            ? `${label} confirmed on Sepolia (Ticket #${focusId.toString()}).`
            : `${label} confirmed on Sepolia.`,
        );
        await refreshChainState(walletAddress, focusId);
        return focusId;
      } catch (err) {
        setErrorMessage(decodeContractError(err).message);
        setStatusMessage("");
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [signer, walletAddress, isWrongNetwork, refreshChainState],
  );

  const handleWithdraw = useCallback(async () => {
    await runTx("withdraw", "Withdraw pending ETH", (c) => c.withdraw());
  }, [runTx]);

  const handleRaise = useCallback(async () => {
    if (!walletReady) {
      await handleConnect();
      return;
    }
    await runTx(
      "burstPipe",
      "Raise ticket",
      (c) =>
        c.raise(
          "0x0000000000000000000000000000000000000000",
          [walletAddress],
          [10_000n],
        ),
      async () => {
        const count = (await getReadContract().ticketCount()) as bigint;
        return count > 0n ? count : undefined;
      },
    );
  }, [walletReady, walletAddress, handleConnect, runTx]);

  const ticket1 = ticketsById[selectedFlow1Id.toString()] ?? null;
  const ticket2 = ticketsById["2"] ?? null;
  const allLoadedTickets = Object.values(ticketsById);
  const proBAddress =
    ticket1?.pro && ticket1.pro !== "0x0000000000000000000000000000000000000000"
      ? ticket1.pro
      : demoData.tickets["1"].proDemoAddress;
  const proBPassport = deriveProPassport(proBAddress, ledgerSnapshot, allLoadedTickets);

  const toggleLiteMode = useCallback((next?: boolean) => {
    setLiteMode((prev) => (typeof next === "boolean" ? next : !prev));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleBook = useCallback(
    async (pro: string, arbiter: string, visitFeeWei: bigint, repairWei: bigint) => {
      const targetId = ticket1?.id ?? selectedFlow1Id;
      const freshSecret = generateQrSecret();
      setQrSecret(freshSecret);
      writeSecretToStorage(targetId, freshSecret);
      const startHash = computeStartHash(targetId, freshSecret);
      const total = visitFeeWei + repairWei;
      await runTx("burstPipe", `Book Pro B on Ticket #${targetId.toString()}`, (c) =>
        c.book(
          targetId,
          pro,
          arbiter,
          visitFeeWei,
          repairWei,
          startHash,
          [
            "0x0000000000000000000000000000000000000000000000000000000000000000",
            "0x0000000000000000000000000000000000000000000000000000000000000000",
            "0x0000000000000000000000000000000000000000000000000000000000000000",
          ],
          { value: total },
        ),
      );
    },
    [ticket1, selectedFlow1Id, runTx],
  );

  const handleStart = useCallback(
    async (ticketId: bigint, secret: string) => {
      await runTx("burstPipe", "Start with QR secret", (c) => c.start(ticketId, secret));
    },
    [runTx],
  );

  const handleResolve = useCallback(
    async (ticketId: bigint, proofHash: string) => {
      await runTx("burstPipe", "Resolve with part-photo hash", (c) =>
        c.resolve(ticketId, proofHash),
      );
    },
    [runTx],
  );

  const handleTryStaffGhostClose = useCallback(
    async (ticketId: bigint, rwaAddress: string) => {
      setBusy(true);
      setErrorMessage("");
      setGhostCloseResult(null);
      try {
        const res = await simulateStaffGhostClose(ticketId, rwaAddress);
        setGhostCloseResult(res);
      } catch (err) {
        setErrorMessage(decodeContractError(err).message);
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const handleReopen = useCallback(
    async (ticketId: bigint, reasonHash: string) => {
      await runTx("burstPipe", "Reopen ticket", (c) => c.reopen(ticketId, reasonHash));
    },
    [runTx],
  );

  const handleConfirm = useCallback(
    async (ticketId: bigint) => {
      await runTx("burstPipe", "Confirm Fix hua", (c) => c.confirm(ticketId));
    },
    [runTx],
  );

  const handleRefundBurstPipe = useCallback(
    async (ticketId: bigint) => {
      await runTx("burstPipe", "Safety refund", (c) => c.refund(ticketId));
    },
    [runTx],
  );

  const handleRefundFloorSplit = useCallback(
    async (ticketId: bigint) => {
      await runTx("floorSplit", "Stage-0 refund", (c) => c.refund(ticketId));
    },
    [runTx],
  );

  const handleClaim = useCallback(
    async (ticketId: bigint) => {
      await runTx("burstPipe", "Pro claim repair pay", (c) => c.claim(ticketId));
    },
    [runTx],
  );

  const handleSettle = useCallback(
    async (ticketId: bigint, proShareBps: bigint) => {
      await runTx("burstPipe", "Arbiter settle split", (c) =>
        c.settle(ticketId, proShareBps),
      );
    },
    [runTx],
  );

  const handleFundShare = useCallback(
    async (ticketId: bigint, expectedRound: bigint, amountWei: bigint) => {
      await runTx("floorSplit", "Fund floor share", (c) =>
        c.fundRound(ticketId, expectedRound, { value: amountWei }),
      );
    },
    [runTx],
  );

  const handleStamp = useCallback(
    async (docHash: string) => {
      await runTx("proofVault", "Stamp Proof Vault hash", (c) => c.stamp(docHash));
    },
    [runTx],
  );

  const handleCosign = useCallback(
    async (tenant: string, docHash: string) => {
      await runTx("proofVault", "Landlord co-sign hash", (c) => c.cosign(tenant, docHash));
    },
    [runTx],
  );

  function selectTab(idx: number, focus = false) {
    setLiteMode(false);
    setActiveTab(TAB_ITEMS[idx].id);
    const el = tabRefs.current[idx];
    if (el) {
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (focus) el.focus();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleQuickVerifyGhostClose() {
    setLiteMode(false);
    setActiveTab("burst-pipe");
    const targetId = ticketsById["1"] ? 1n : selectedFlow1Id;
    setSelectedFlow1Id(targetId);
    void handleTryStaffGhostClose(targetId, demoData.tickets["1"].rwaDemoAddress);
  }

  function handleQuickVerifyTamperLab() {
    setLiteMode(false);
    setActiveTab("proof-vault");
    setAutoTamperTick((n) => n + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleQuickVerifyLedger() {
    setLiteMode(false);
    setActiveTab("ledger");
    void refreshLedger();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    const count = TAB_ITEMS.length;
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % count;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + count) % count;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = count - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      selectTab(nextIdx, true);
    }
  }

  const hasSyncedTickets = Object.keys(ticketsById).length > 0;
  const hasPendingWithdrawal = pendingWithdrawalWei > 0n;
  const showRpcFallback = rpcState === "error" || (rpcState === "loading" && Boolean(rpcError));
  const friendlyRpcFallback = rpcError ? formatFriendlyRpcError(rpcError) : "";

  return (
    <div className="flex min-h-screen flex-col pb-20 md:pb-0">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Header
        walletAddress={walletAddress}
        hasPendingWithdrawal={hasPendingWithdrawal}
        rpcState={rpcState}
        isWrongNetwork={isWrongNetwork}
        liteMode={liteMode}
        onToggleLiteMode={() => toggleLiteMode()}
        onConnect={() => void handleConnect()}
        busy={busy || isWrongNetwork}
        chainLabel={chainLabel}
      />

      <main className="mx-auto w-full min-w-0 max-w-[1120px] flex-1 space-y-5 px-4 py-5 sm:space-y-6 sm:px-6 sm:py-7">
        <section className="space-y-2.5 border-b border-[var(--border)] pb-4">
          <h1
            id="main-content"
            tabIndex={-1}
            className="text-2xl font-medium leading-tight text-[var(--ink)] sm:text-4xl"
          >
            Closing and paying are separate. Payer and closer are separate.
          </h1>
          <p className="max-w-3xl text-sm text-[var(--ink-muted)] sm:text-base">
            <strong>Proof</strong>, <strong>Hisaab</strong>, and <strong>Bharosa</strong> for Indian homes, RWAs, builder floors, and PGs on Ethereum Sepolia.{" "}
            <span className="text-[var(--ink)]">
              The chain proves who said what, when, and holds the money.
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
            <span
              role="status"
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 font-medium ${
                rpcState === "live"
                  ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
                  : showRpcFallback
                    ? "border-[var(--amber)]/40 bg-[var(--amber-soft)] text-[var(--amber)]"
                    : "border-[var(--border-strong)] bg-[var(--surface-warm)] text-[var(--ink)]"
              }`}
            >
              {showRpcFallback ? (
                <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              {rpcState === "live"
                ? availableTicketIds.length > 0
                  ? "Sepolia live"
                  : "Sepolia live · Snapshot preview"
                : showRpcFallback
                  ? rpcState === "loading"
                    ? "Retrying Sepolia…"
                    : hasSyncedTickets
                      ? "Offline · Last synced data"
                      : "Snapshot mode"
                  : rpcState === "loading"
                    ? "Syncing Sepolia..."
                    : "Demo snapshot"}
            </span>

            {IS_CONTRACT_CONFIGURED ? (
              <button
                type="button"
                onClick={() => void refreshChainState(undefined, undefined, true)}
                disabled={busy || rpcState === "loading"}
                className="btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 shrink-0 ${rpcState === "loading" ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>{showRpcFallback ? "Retry" : "Refresh"}</span>
              </button>
            ) : null}

            {walletAddress ? (
              <button
                type="button"
                onClick={() => void handleWithdraw()}
                disabled={busy || isWrongNetwork || !hasPendingWithdrawal}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border px-3 text-xs font-medium tabular-nums transition-colors ${
                  hasPendingWithdrawal
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[#d2eae3]"
                    : "cursor-not-allowed border-[var(--border)] bg-[var(--surface-warm)] text-[var(--ink-muted)]"
                }`}
              >
                <span>Pending: {formatInrWithEth(pendingWithdrawalWei)}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold text-white ${
                    hasPendingWithdrawal ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"
                  }`}
                >
                  Withdraw
                </span>
              </button>
            ) : null}

            <span className="text-[11px] text-[var(--ink-muted)]">
              Demo rate: 1 ETH = ₹10,00,000
            </span>
          </div>

          {showRpcFallback ? (
            <div
              role="status"
              className="rounded-xl border border-[var(--amber)] bg-[var(--amber-soft)] px-3.5 py-2.5 text-xs text-[var(--ink)]"
            >
              <p className="font-medium">
                {friendlyRpcFallback}{" "}
                {hasSyncedTickets
                  ? "Showing last synced on-chain ticket data — tap Retry to refresh."
                  : "Showing cached demo snapshot — tap Retry to connect live Sepolia state."}
              </p>
            </div>
          ) : null}
        </section>

        {showQuickVerify && !liteMode ? (
          <JudgeQuickVerifyStrip
            busy={busy}
            onTestGhostClose={handleQuickVerifyGhostClose}
            onRunTamperLab={handleQuickVerifyTamperLab}
            onInspectLedger={handleQuickVerifyLedger}
            onDismiss={() => setShowQuickVerify(false)}
          />
        ) : null}

        <div aria-live="polite" className="space-y-2 empty:hidden">
          {statusMessage ? (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-sm text-[var(--ink)]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <span className="min-w-0 break-words">{statusMessage}</span>
            </div>
          ) : null}
          {errorMessage ? (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-xl border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-2.5 text-sm text-[var(--danger)] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{errorMessage}</span>
              </div>
              {isWrongNetwork ? (
                <button
                  type="button"
                  onClick={() => void handleConnect()}
                  disabled={busy}
                  className="btn-secondary shrink-0 rounded-xl px-3 text-xs font-semibold text-[var(--ink)] disabled:opacity-60"
                >
                  Switch to Sepolia
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {liteMode ? (
          <ElderlyLiteMode
            walletAddress={walletAddress}
            pendingWithdrawalWei={pendingWithdrawalWei}
            isLiveConfigured={IS_CONTRACT_CONFIGURED}
            busy={busy || isWrongNetwork}
            onExit={() => toggleLiteMode(false)}
            onRaiseIssue={async () => {
              if (!walletReady || !IS_CONTRACT_CONFIGURED || ticket1?.status === "RESOLVED") {
                toggleLiteMode(false);
                setActiveTab("burst-pipe");
                return;
              }
              await handleRaise();
            }}
            onOpenProofBills={() => {
              toggleLiteMode(false);
              setActiveTab("floor-split");
            }}
            onWithdrawOrConnect={async () => {
              if (!walletAddress) {
                await handleConnect();
              } else {
                await handleWithdraw();
              }
            }}
          />
        ) : (
          <>
            {/* Desktop top navigation bar (>=768px); mobile uses fixed bottom nav below */}
            <div
              role="tablist"
              aria-label="FixHua sections"
              className="hidden flex-wrap gap-2 md:flex"
            >
              {TAB_ITEMS.map((tab, idx) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`tab-${tab.id}`}
                    aria-label={tab.ariaLabel}
                    aria-selected={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => selectTab(idx)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className="tab-pill inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold"
                  >
                    {renderNavIcon(tab.id)}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              aria-labelledby="tab-burst-pipe"
              hidden={activeTab !== "burst-pipe"}
            >
              <FlowBurstPipe
                meta={demoData.tickets["1"]}
                liveTicket={ticket1}
                availableTicketIds={availableTicketIds}
                selectedTicketId={selectedFlow1Id}
                onSelectTicketId={(id) => setSelectedFlow1Id(id)}
                isLiveConfigured={IS_CONTRACT_CONFIGURED}
                walletReady={walletReady}
                activeQrSecret={qrSecret}
                onChangeQrSecret={(val) => {
                  setQrSecret(val);
                  writeSecretToStorage(selectedFlow1Id, val);
                }}
                onGenerateQrSecret={() => {
                  const next = generateQrSecret();
                  setQrSecret(next);
                  writeSecretToStorage(selectedFlow1Id, next);
                }}
                nowMs={nowMs}
                busy={busy}
                lastTxHash={lastTxByFlow.burstPipe}
                onRaise={handleRaise}
                onBook={handleBook}
                onStart={handleStart}
                onResolve={handleResolve}
                onTryStaffGhostClose={handleTryStaffGhostClose}
                onReopen={handleReopen}
                onConfirm={handleConfirm}
                onRefund={handleRefundBurstPipe}
                onClaim={handleClaim}
                onSettle={handleSettle}
                ghostCloseResult={ghostCloseResult}
                proPassport={proBPassport}
                ledgerLoading={ledgerLoading}
              />
            </div>

            <div
              role="tabpanel"
              aria-labelledby="tab-floor-split"
              hidden={activeTab !== "floor-split"}
            >
              <FlowFloorSplit
                meta={demoData.tickets["2"]}
                liveTicket={ticket2}
                isLiveConfigured={IS_CONTRACT_CONFIGURED}
                walletAddress={walletAddress}
                walletReady={walletReady}
                nowMs={nowMs}
                busy={busy}
                lastTxHash={lastTxByFlow.floorSplit}
                onFundShare={handleFundShare}
                onRefund={handleRefundFloorSplit}
              />
            </div>

            <div
              role="tabpanel"
              aria-labelledby="tab-proof-vault"
              hidden={activeTab !== "proof-vault"}
            >
              <FlowProofVault
                demoData={demoData}
                isLiveConfigured={IS_CONTRACT_CONFIGURED}
                walletAddress={walletAddress}
                walletReady={walletReady}
                busy={busy}
                lastTxHash={lastTxByFlow.proofVault}
                refreshTick={rpcRefreshTick}
                autoTamperTick={autoTamperTick}
                onStamp={handleStamp}
                onCosign={handleCosign}
              />
            </div>

            <div
              role="tabpanel"
              aria-labelledby="tab-ledger"
              hidden={activeTab !== "ledger"}
            >
              <FlowLedger
                snapshot={ledgerSnapshot}
                loading={ledgerLoading}
                error={ledgerError}
                onRefresh={() => void refreshLedger()}
              />
            </div>

            <DemoControlsPanel demoData={demoData} />
          </>
        )}
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-3 px-4 py-4 text-xs text-[var(--ink-muted)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
          <p>
            FixHua · IIT Hyderabad Blockchain Hackathon (Elan &amp; nVision 2027) · Zero ads.
          </p>
          <p>
            Demo conversion rate: 1 ETH = ₹10,00,000. On-chain records timestamps, hashes &amp; escrow only.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => toggleLiteMode()}
              className="inline-flex min-h-[44px] items-center gap-1.5 font-medium text-[var(--ink)] underline underline-offset-4 hover:text-[var(--accent)]"
            >
              <Accessibility className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{liteMode ? "Exit Lite Mode" : "3-Button Lite Mode"}</span>
            </button>
            {IS_CONTRACT_CONFIGURED ? (
              <a
                href={etherscanAddressUrl(CONTRACT_ADDRESS)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1 font-mono font-medium text-[var(--accent)] underline underline-offset-4"
              >
                <span>Sepolia Contract {shortAddress(CONTRACT_ADDRESS)}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>
      </footer>

      {/* Fixed mobile bottom navigation bar (<768px) */}
      <nav aria-label="Primary mobile navigation" className="bottom-nav md:hidden">
        <div className="grid grid-cols-4">
          {TAB_ITEMS.map((tab, idx) => {
            const selected = !liteMode && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={selected ? "page" : undefined}
                aria-label={tab.ariaLabel}
                onClick={() => selectTab(idx)}
                className="bottom-nav-btn flex flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium"
              >
                {renderNavIcon(tab.id)}
                <span className="truncate">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
