# Frontend Package (`frontend/`)

React 19 + Vite + TypeScript (`strict: true`) + Tailwind CSS v4 + ethers v6 + Zod client for FixHua.

## Interface

- `./src/App.tsx:App` — top-level shell with read-before-connect Sepolia RPC hydration, accessible `tablist` switching Flows 1–3, Elderly Lite Mode toggle, live status/error announcements, and footer boundary disclosure.
- `./src/contracts/config.ts` — resolves `CONTRACT_ADDRESS` (`VITE_CONTRACT_ADDRESS` env takes precedence over `./src/data/deployed.json`), `SEPOLIA_RPC_URL`, `etherscanTxUrl`, `etherscanAddressUrl`, and `TIMEOUT_COMPARISON`.
- `./src/contracts/fixhua.ts` — `getReadProvider`, `getReadContract`, `getWriteContract`, `computeStartHash` (exact `solidityPackedKeccak256(["uint256","bytes32"], ...)` match), `generateQrSecret` (32 random bytes), `hashBytes` (10 MB guard), `flipDeterministicByte`, `decodeContractError`, `fetchLiveTicket`, `connectMetaMask`, and `simulateStaffGhostClose` (`staticCall` with `from` override).
- `./src/lib/schemas.ts` — Zod schemas for `deployed.json`, `demoData.json`, addresses, and `bytes32` hashes.
- `./src/components/Header.tsx`, `StatusTimeline.tsx`, `DemoControlsPanel.tsx`, `FlowBurstPipe.tsx`, `FlowFloorSplit.tsx`, `FlowProofVault.tsx`, `ElderlyLiteMode.tsx`.
- `./src/data/demoData.json` — static off-chain labels and local SVG asset paths (`/demo/*.svg`), labeled honestly as cached metadata.

## Invariants

- Reads live Sepolia state via public RPC before MetaMask connects; never depends on `localStorage` to render judge demo data.
- Never hardcodes `gasLimit: 21000` (safe for Sepolia Glamsterdam EIP-8037).
- `Try Staff Ghost-Close` runs `confirm.staticCall` from the RWA/FM address so judges always inspect the real EVM revert without closing the ticket or wasting gas.
- Proof Vault 1-byte tamper test flips a deterministic byte in a `Uint8Array` (never canvas re-encoding).
- Elderly Lite Mode buttons stay >= 68px tall with clear contrast and `focus-visible` outlines.

## Side Effects

- Performs read-only JSON-RPC calls to `SEPOLIA_RPC_URL` on mount and refresh.
- Stores Flow 1's 32-byte QR secret in `localStorage` under `${CONTRACT_ADDRESS}:${ticketId}` (best-effort; manual input fallback exists).
- Sends wallet-signed transactions only when the user clicks an action button after connecting MetaMask on Sepolia (`11155111`).

## Verification

```powershell
cd frontend
npm run typecheck
npm run build
```
