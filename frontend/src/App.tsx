import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Signer } from "ethers";
import { Radio, RefreshCw, AlertCircle, CheckCircle2 } from "lucide-react";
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
import { Header } from "./components/Header";
import { FlowBurstPipe } from "./components/FlowBurstPipe";
import { FlowFloorSplit } from "./components/FlowFloorSplit";
import { FlowProofVault } from "./components/FlowProofVault";
import { DemoControlsPanel } from "./components/DemoControlsPanel";
import { ElderlyLiteMode } from "./components/ElderlyLiteMode";
import { shortAddress } from "./lib/format";

const demoData = DemoDataSchema.parse(rawDemoData);

type TabId = "burst-pipe" | "floor-split" | "proof-vault";
const TAB_ITEMS: ReadonlyArray<{ id: TabId; label: string; subtitle: string }> = [
  { id: "burst-pipe", label: "Band nahi, fix hua", subtitle: "Flow 1 · RWA Burst Pipe" },
  { id: "floor-split", label: "Barabar hisaab", subtitle: "Flow 2 · 4-Flat Split" },
  { id: "proof-vault", label: "Proof Vault", subtitle: "Flow 3 · Move-In Stamp" },
];

type TxFlowKey = "burstPipe" | "floorSplit" | "proofVault";

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("burst-pipe");
  const [liteMode, setLiteMode] = useState(false);
  const [walletAddress, setWalletAddress] = useState("");
  const [signer, setSigner] = useState<Signer | null>(null);
  const [walletChainId, setWalletChainId] = useState<number | null>(null);
  const [chainLabel, setChainLabel] = useState("Sepolia");
  const [pendingWithdrawalWei, setPendingWithdrawalWei] = useState(0n);

  const [ticketsById, setTicketsById] = useState<Record<string, LiveTicket>>({});
  const [availableTicketIds, setAvailableTicketIds] = useState<bigint[]>([]);
  const [selectedFlow1Id, setSelectedFlow1Id] = useState<bigint>(1n);

  const [rpcState, setRpcState] = useState<"idle" | "loading" | "live" | "error">(
    IS_CONTRACT_CONFIGURED ? "loading" : "idle",
  );
  const [rpcError, setRpcError] = useState("");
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

  const isWrongNetwork = walletChainId !== null && walletChainId !== SEPOLIA_CHAIN_ID;
  const walletReady = Boolean(walletAddress && signer && !isWrongNetwork);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Load stored secret when selected Flow 1 ticket changes.
  useEffect(() => {
    const stored = readSecretFromStorage(selectedFlow1Id);
    if (stored) {
      setQrSecret(stored);
    }
  }, [selectedFlow1Id]);

  const refreshChainState = useCallback(
    async (addrOverride?: string, focusTicketId?: bigint) => {
      if (!IS_CONTRACT_CONFIGURED) {
        setRpcState("idle");
        return;
      }
      const seq = ++refreshSeqRef.current;
      setRpcState("loading");
      setRpcError("");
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

        // Drop stale out-of-order responses.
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
        setRpcState("live");
      } catch (err) {
        if (seq !== refreshSeqRef.current) return;
        setRpcState("error");
        setRpcError(
          err instanceof Error ? err.message : "Could not read live Sepolia state.",
        );
      }
    },
    [walletAddress],
  );

  // Read live state from public Sepolia RPC BEFORE MetaMask connects.
  useEffect(() => {
    void refreshChainState();
  }, [refreshChainState]);

  // Keep BrowserProvider, signer, walletAddress, and chainLabel synchronized across wallet changes.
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
            setErrorMessage("Please switch your wallet to Ethereum Sepolia (chainId 11155111).");
          } else {
            setErrorMessage("");
          }
          void refreshChainState(refreshed.address);
        })
        .catch(() => {
          setSigner(null);
          setWalletAddress("");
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
            setErrorMessage("Wrong network detected. Switch MetaMask back to Ethereum Sepolia (11155111).");
          } else {
            setErrorMessage("");
          }
          void refreshChainState(refreshed.address);
        })
        .catch(() => {
          setSigner(null);
          setWalletChainId(null);
          setChainLabel("Wrong network");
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

  const handleBook = useCallback(
    async (pro: string, arbiter: string, visitFeeWei: bigint, repairWei: bigint) => {
      const targetId = ticket1?.id ?? selectedFlow1Id;
      // Always generate a fresh 32-byte CSPRNG secret per booking round (never reuse prior round secrets).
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

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    const count = TAB_ITEMS.length;
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % count;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + count) % count;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = count - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      setActiveTab(TAB_ITEMS[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Header
        walletAddress={walletAddress}
        pendingWithdrawalWei={pendingWithdrawalWei}
        liteMode={liteMode}
        onToggleLiteMode={() => setLiteMode((v) => !v)}
        onConnect={() => void handleConnect()}
        onWithdraw={() => void handleWithdraw()}
        busy={busy || isWrongNetwork}
        chainLabel={chainLabel}
      />

      <main className="mx-auto w-full max-w-[1120px] flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <section className="space-y-2 border-b border-[var(--border)] pb-5">
          <h1
            id="main-content"
            tabIndex={-1}
            className="text-3xl font-medium leading-tight text-[var(--ink)] sm:text-4xl"
          >
            Closing and paying are separate. Payer and closer are separate.
          </h1>
          <p className="max-w-3xl text-sm text-[var(--ink-muted)] sm:text-base">
            One unified escrow and Proof Vault for Indian homes, RWAs, builder floors, PGs, and remote kids managing parents&rsquo; flats. Built on Ethereum Sepolia with <strong>Proof</strong>, <strong>Hisaab</strong>, <strong>Bharosa</strong>, and <strong>Time par</strong> accountability.{" "}
            <span className="text-[var(--ink)]">
              The chain proves who said what, when, and holds the money.
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium ${
                rpcState === "live"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : rpcState === "error"
                    ? "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]"
                    : "border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--ink)]"
              }`}
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              {rpcState === "live"
                ? "Live Sepolia RPC connected (read-only before wallet)"
                : rpcState === "loading"
                  ? "Reading public Sepolia RPC..."
                  : rpcState === "error"
                    ? `RPC read issue: ${rpcError}`
                    : "Read-only demo snapshot (awaiting deployed Sepolia contract address)"}
            </span>

            {IS_CONTRACT_CONFIGURED ? (
              <button
                type="button"
                onClick={() => void refreshChainState()}
                disabled={busy}
                className="btn-secondary inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh on-chain state
              </button>
            ) : null}
          </div>
        </section>

        <div aria-live="polite" className="space-y-2">
          {statusMessage ? (
            <div className="flex items-center gap-2 rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-sm text-[var(--ink)]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          ) : null}
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-md border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-2.5 text-sm text-[var(--danger)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}
        </div>

        {liteMode ? (
          <ElderlyLiteMode
            walletAddress={walletAddress}
            pendingWithdrawalWei={pendingWithdrawalWei}
            isLiveConfigured={IS_CONTRACT_CONFIGURED}
            busy={busy || isWrongNetwork}
            onRaiseIssue={async () => {
              if (!walletReady || !IS_CONTRACT_CONFIGURED) {
                setLiteMode(false);
                setActiveTab("burst-pipe");
                return;
              }
              await handleRaise();
            }}
            onOpenProofBills={() => {
              setLiteMode(false);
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
            <div
              role="tablist"
              aria-label="FixHua demo flows"
              className="flex gap-1 overflow-x-auto border-b border-[var(--border)]"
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
                    aria-selected={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`tab-btn shrink-0 px-4 py-2.5 text-left transition-colors ${
                      selected
                        ? "text-[var(--accent)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <span className="block text-sm font-semibold">{tab.label}</span>
                    <span className="block font-mono text-[11px] opacity-85">{tab.subtitle}</span>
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
                walletReady={walletReady}
                busy={busy}
                lastTxHash={lastTxByFlow.proofVault}
                onStamp={handleStamp}
                onCosign={handleCosign}
              />
            </div>

            <DemoControlsPanel
              demoData={demoData}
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
            />
          </>
        )}
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-[var(--ink-muted)] sm:px-6">
          <p>
            FixHua · IIT Hyderabad Blockchain Hackathon (Elan &amp; nVision 2027) · Zero ads.
          </p>
          <p>
            Honest boundary: the chain records timestamps, hashes, and escrow — it does not inspect physical pipes or call municipal APIs.
            {IS_CONTRACT_CONFIGURED ? (
              <>
                {" "}
                <a
                  href={etherscanAddressUrl(CONTRACT_ADDRESS)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[var(--accent)] underline underline-offset-4"
                >
                  {shortAddress(CONTRACT_ADDRESS)}
                </a>
              </>
            ) : null}
          </p>
        </div>
      </footer>
    </div>
  );
}
