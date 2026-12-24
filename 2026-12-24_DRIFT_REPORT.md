# Drift Report — 2026-12-24

Target specification: [implementation_plan.md](file:///C:/Users/DWIJENDRA/.gemini/antigravity/brain/6bae5e30-a2fa-4c97-a502-405f78bd87ee/implementation_plan.md)

## FixHua.sol (`contracts/FixHua.sol`)

- `contracts/mocks/TestReceivers.sol` renamed the immutable contract variable from `target` to `escrow` to avoid colliding with ethers v6 `BaseContract.target` in Hardhat 3 TypeChain output (not specified in the plan).
- `confirm()` in `contracts/FixHua.sol` matches the planned spec (`resident` or non-zero `copilot`); `FlowBurstPipe.tsx` keeps the `staticCall` ghost-close button and does not add a secondary live-tx ghost-close button when the RWA wallet is connected.

## Frontend (`frontend/`)

- `frontend/vite.config.ts` adds `manualChunks` (`ethers`, `react`) to keep chunks under 500 kB (not listed in the plan).
- `frontend/src/components/FlowBurstPipe.tsx` binds `onBook` to ticket `ticket1?.id ?? 1n` and fixed demo fees (`0.0005` ETH visit / `0.0015` ETH repair) rather than editable fee inputs.
- `frontend/src/components/FlowProofVault.tsx` fetches `/demo/move-in-meter.svg` and hashes the SVG bytes deterministically; offline preview mode (before `deployed.json` has a live Sepolia contract address) returns a static sample timestamp for `original` and `0` for `edited` with an explicit amber notice.
- `frontend/src/index.css` places `.btn-*`, `.tab-btn`, `.ledger-card`, `.skip-link`, and `.tabular-nums` inside `@layer components` so Tailwind v4 utility classes (such as `min-h-[68px]` in Elderly Lite Mode) override base heights properly.
- `frontend/src/components/FlowBurstPipe.tsx` adds a ticket selector dropdown (`availableTicketIds`) so newly raised tickets (`#3+`) are visible immediately; keeps `staticCall` ghost-close checking (`reverted | succeeded | error`) so RPC errors are never mislabeled as contract reverts.
- `frontend/src/components/FlowProofVault.tsx` separates `sampleBytes` from custom file uploads, distinguishes RPC errors and invalid addresses from cryptographic `"No Record"` tamper results, and resets the file input value after selection.
- `frontend/src/App.tsx` refreshes `BrowserProvider`/`signer` on `accountsChanged` and `chainChanged`, tracks `lastTxByFlow` per tab, generates a fresh 32-byte QR secret inside `handleBook()` every round, and uses `refreshSeqRef` to guard against out-of-order RPC responses.
- `frontend/src/components/ElderlyLiteMode.tsx` sets `min-h-[68px]` (exceeding the planned `>= 52px` floor).

## Scripts & Verification (`scripts/`, `test/`)

- `scripts/flatten-remix.mjs` was added to automate `remix/FixHua.flat.sol` generation and SPDX/pragma deduplication (plan mentioned generating the file without naming a separate script).
- `hardhat.config.ts` imports `@nomicfoundation/hardhat-toolbox-mocha-ethers` and uses `network.create()` in `test/FixHua.ts` and `scripts/*.ts` (matching the installed Hardhat 3.0.7 README API).
- `test/FixHua.ts` consolidates checks into 9 Mocha `it(...)` blocks (matching every planned requirement and invariant).
- Live Sepolia deployment (`scripts/deploy.ts --network sepolia`), live seeding (`scripts/seed-demo.ts`), and public Vercel deployment (`npx vercel --prod`) are intentionally **not yet run** because of the explicit user stop gate before funded Sepolia deployment.
