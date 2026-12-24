# Scripts Package (`scripts/`)

Build-sync, flattening, deployment, and post-approval Sepolia seeding helpers.

## Interface

- `./sync-abi.mjs` — reads `artifacts/contracts/FixHua.sol/FixHua.json` and writes `../frontend/src/contracts/FixHuaAbi.json`.
- `./flatten-remix.mjs` — executes `npx hardhat flatten contracts/FixHua.sol`, deduplicates `SPDX-License-Identifier` and `pragma solidity` lines, and writes `../remix/FixHua.flat.sol` (outside `contracts/` so Hardhat never hits duplicate definitions).
- `./deploy.ts` — Hardhat 3 ESM script deploying `FixHua` using `PETTY_CAP_ETH` and timeout env vars (`FUND_TIMEOUT_SECONDS`, `START_TIMEOUT_SECONDS`, `RESOLVE_TIMEOUT_SECONDS`, `CONFIRM_TIMEOUT_SECONDS`, `WARRANTY_TIMEOUT_SECONDS`). Writes `../frontend/src/data/deployed.json` only on non-ephemeral networks (or when `--write-local` is passed).
- `./seed-demo.ts` — post-deploy helper seeding Flow 1 (`RESOLVED`), Flow 2 (`FUNDING` at 60%, awaiting Flat 4), and Flow 3 (Proof Vault stamped + landlord co-signed). Requires distinct wallet keys via environment variables (`SEPOLIA_PRIVATE_KEY`, `SEPOLIA_PRO_KEY`, `SEPOLIA_RWA_KEY`, `SEPOLIA_ARBITER_KEY`, `SEPOLIA_PAYER2_KEY`, `SEPOLIA_PAYER3_KEY`, `SEPOLIA_PAYER4_KEY`).

## Invariants

- Never stores or commits plaintext private keys.
- `deploy.ts` rejects non-positive timeouts before sending transactions.
- `seed-demo.ts` enforces role separation by requiring separate keys for payers, pro, and arbiter in Flow 2.

## Side Effects

- `sync-abi.mjs` overwrites `frontend/src/contracts/FixHuaAbi.json`.
- `flatten-remix.mjs` overwrites `remix/FixHua.flat.sol`.
- `deploy.ts` broadcasts a deployment transaction and updates `frontend/src/data/deployed.json` on live networks.
- `seed-demo.ts` broadcasts demo transactions on the configured network and logs random QR secrets to stdout for off-chain use.

## Verification

```powershell
npx tsc --noEmit
node scripts/sync-abi.mjs
node scripts/flatten-remix.mjs
```
