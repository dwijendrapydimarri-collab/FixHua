# FixHua — Band nahi, fix hua

Built for the IIT Hyderabad Blockchain Hackathon (Elan & nVision 2027).

**Live Deployment (Ethereum Sepolia)**
- **Live App:** https://frontend-mu-jade-58.vercel.app
- **Contract:** `FixHua` (`0xE0CBC73ea5ce913a0b8430BE113645efd43b3590`, verified)
- **Deploy Tx:** `0x864abf08577e670520a90a45cbf8e7219ab5820e2d25221ed67aac586025c735`
- **Deploy Block:** `12402773` (`2026-12-24T11:53:01.909Z`)
- **Etherscan (Verified):** https://sepolia.etherscan.io/address/0xE0CBC73ea5ce913a0b8430BE113645efd43b3590
- **Deploy Tx on Etherscan:** https://sepolia.etherscan.io/tx/0x864abf08577e670520a90a45cbf8e7219ab5820e2d25221ed67aac586025c735
- **Compiler:** `v0.8.24+commit.e11b9ed9`, `evmVersion: shanghai`, optimizer enabled (`200` runs), MIT license
- **GitHub:** https://github.com/dwijendrapydimarri-collab/FixHua

One Ethereum Sepolia smart contract ([contracts/FixHua.sol](./contracts/FixHua.sol)) handles escrow, multi-payer splits, proof hashing, and timestamped records for Indian residential maintenance: gated RWAs, 4 to 12 flat builder floors, independent homes, PGs, and remote children managing parents' homes.

Core rule: **Closing and paying are separate. Payer and closer are separate.**

The chain proves who said what, when, and holds the money. It does not inspect physical pipes, judge photo pixels, or call municipal APIs.

## The problem

- Society staff and facility managers mark complaints "Closed" while the leak continues.
- On 4-flat builder floors, one owner pays the motor mechanic and chases three neighbors for weeks over WhatsApp.
- On move-out, landlords deduct deposits over pre-existing cracks or meter readings because nobody holds a tamper-proof move-in record.
- Elderly residents get buried under noisy apps and ads when they only need to raise a fault, see the bill, and collect a refund.

## Why blockchain fits

A normal database owned by an RWA vendor or landlord lets the operator edit timestamps, force-close tickets, or alter move-in photos. FixHua puts three narrow guarantees on Ethereum Sepolia:

1. **Closure control:** Only the resident (or assigned co-pilot, such as a remote child) can call `confirm()`. RWA staff, the pro, the arbiter, and timers cannot set status to `CLOSED`.
2. **Escrow custody:** Visit fees unlock only when the pro proves arrival with a 32-byte QR secret. Repair money stays locked until the resident confirms, a silence deadline passes (`claim()`, status stays `RESOLVED`), a safety timeout triggers `refund()`, or an arbiter runs `settle()` after two reopens in the same round.
3. **Immutable hashes:** Move-in photos, repair-part photos, and three vendor quotes are hashed locally (`keccak256`). Flipping one byte produces a different hash and returns timestamp `0`.

## State machine (`contracts/FixHua.sol`)

```mermaid
stateDiagram-v2
    [*] --> OPEN: raise(copilot, payers, shares)
    OPEN --> FUNDING: book(..., msg.value == 0)
    OPEN --> BOOKED: book(..., single payer, msg.value == total)
    FUNDING --> BOOKED: fund() / fundRound() hits 100%
    FUNDING --> OPEN: refund() after fundDeadline [Stage 0]
    BOOKED --> WORKING: start(id, secret) [visitFee credited]
    BOOKED --> OPEN: refund() after startDeadline [Stage 1]
    WORKING --> RESOLVED: resolve(id, proofHash)
    WORKING --> OPEN: refund() after resolveDeadline [Stage 2]
    RESOLVED --> CLOSED: confirm(id) [resident or copilot only]
    RESOLVED --> RESOLVED: claim(id) after confirmDeadline [roundReopenCount < 2]
    RESOLVED --> WORKING: reopen(id, reasonHash) [raisedAt unchanged]
    CLOSED --> WORKING: reopen(id, reasonHash) [within warranty]
    WORKING --> WORKING: settle(id, proShareBps) [arbiter, roundReopenCount >= 2]
    RESOLVED --> RESOLVED: settle(id, proShareBps) [arbiter, roundReopenCount >= 2]
```

## Security design choices

- **Per-round escrow state:** Bookings live inside `BookingRound` with `enum RepairState { None, Escrowed, Paid, Refunded, Settled }`. Stage-0/1/2 refunds increment `bookingRound`, so Round 2+ never inherits stale paid/refunded flags or old contributions.
- **Stage-0 funding exit:** If a co-payer abandons a shared split, `refund()` returns exact contributions after `fundDeadline`.
- **Dispute lock:** `roundReopenCount` resets per round (protecting a newly booked pro from prior-round reopens), while `totalReopenCount` tracks full ticket age history. Once `roundReopenCount >= 2`, `claim()` reverts with `DisputeLocked` so the arbiter can run `settle()`.
- **Exact rounding:** Last payer absorbs 1–3 wei division dust in both funding shares and pro-rata refunds/settlements. Zero wei stays trapped.
- **QR hash match:** Solidity computes `keccak256(abi.encodePacked(uint256(id), bytes32(secret)))`. Frontend computes `ethers.solidityPackedKeccak256(["uint256", "bytes32"], [id, secretBytes32])` with a 32-byte random CSPRNG secret (never a 4-digit OTP).
- **Pull payments & Glamsterdam gas:** Zero `.transfer()`, zero `.send()`, zero hardcoded `21000` gas limits. Sepolia Glamsterdam (EIP-8037) can charge over 200k gas when transferring ETH to an uninitialized address, so ethers/MetaMask estimate gas dynamically. `withdraw()` follows CEI with OpenZeppelin v5 `ReentrancyGuard`.
- **Cosigner-keyed Proof Vault:** Cosigns are stored under `(tenant, docHash, cosigner)` so a stranger cannot block the real landlord from signing.

## Timeouts: Demo vs Production

| Timer | Sepolia Demo | Production Default | Purpose |
| :--- | :--- | :--- | :--- |
| `fundTimeout` | `300s` (5 min) | `172800s` (48 h) | Stage-0 refund if a floor payer ghosts |
| `startTimeout` | `180s` (3 min) | `172800s` (48 h) | Stage-1 refund if pro never starts with QR |
| `resolveTimeout` | `180s` (3 min) | `604800s` (7 d) | Stage-2 refund (visit fee stays earned; repair refunded) |
| `confirmTimeout` | `120s` (2 min) | `172800s` (48 h) | Pro `claim()` after silence; ticket stays `RESOLVED` |
| `warrantyTimeout` | `300s` (5 min) | `604800s` (7 d) | Window to reopen a `CLOSED` ticket |

## Real Sepolia behavior vs built today & roadmap

**Live on Ethereum Sepolia today (`0xE0CBC73ea5ce913a0b8430BE113645efd43b3590`):**
- Verified contract reads live state directly from a public Sepolia RPC before MetaMask connects (`frontend/src/data/deployed.json` points to chain `11155111`, deploy block `12402773`).
- `demoData.json` supplies off-chain labels and local SVG sample proof images only (honestly marked as cached off-chain metadata); hashes, timestamps, escrow balances, and ticket states come from Sepolia when tickets exist.
- Unified `FixHua.sol` compiled with `v0.8.24+commit.e11b9ed9` (`evmVersion: "shanghai"`, optimizer `200` runs), flattened copy in [remix/FixHua.flat.sol](./remix/FixHua.flat.sol).
- 1 Mocha `describe` suite with 9 Ethers v6 tests covering unauthorized close, `raisedAt` preservation, `claim()` keeping `RESOLVED`, Stage-0/1/2 `refund()` and Round 2+ re-booking, Proof Vault tamper & cosign griefing checks, 10/20/30/40 math + odd-wei dust, exact QR hashing, `settle()` gating, role separation (`!isPayer(pro)` and `!isPayer(arbiter)`), reentrancy, reverting receivers, and global solvency.
- React 19 + Vite + TypeScript strict + ethers v6 frontend with Pending Withdrawal pill, Simulated Dispatch banner, Demo Controls panel, per-flow Etherscan links, and 3-Button Elderly Lite Mode.

**What to expect when opening a fresh contract (0 seeded tickets):**
- Until you click **Raise New Ticket** (or run `scripts/seed-demo.ts`), Flow 1 and Flow 2 display cached demo labels alongside live RPC status while Proof Vault queries `verifyDoc`/`verifyCosign` directly on Sepolia (`No Record` until stamped).
- Every write action (`raise`, `book`, `fundRound`, `start`, `resolve`, `confirm`, `reopen`, `refund`, `claim`, `settle`, `withdraw`, `stamp`, `cosign`) submits a real Ethereum Sepolia transaction from MetaMask with dynamic gas estimation.
- **Try Staff Ghost-Close** runs `confirm.staticCall` against the live Sepolia contract from the RWA/FM address so judges see the real EVM `Unauthorized` revert without closing a ticket or spending ETH.

**Known limitations (honest boundaries):**
- Physical work quality and photo authenticity stay off-chain. The contract checks hashes, roles, and timestamps only.
- Dispatch fallback ("Pro A timeout -> Pro B accepted") is **Simulated Dispatch** for demo purposes.
- `book()` lets the resident/co-pilot pick the arbiter; in production, pros should verify the arbiter address before calling `start()`.
- Post-`claim()`, post-`CLOSED` warranty, and post-`settle()` reopens carry no remaining escrowed stake because `repairAmount` is already disbursed.
- Splitting a job under `pettyCap` avoids the 3-quote check.
- Never reuse a 32-byte QR secret across booking rounds or deployments.

**Roadmap:**
- ERC-20 INR-pegged stablecoin escrow option and account-abstraction gas sponsorship so elderly residents do not hold ETH.
- Encrypted IPFS/Filecoin pinning for part-only proof photos alongside on-chain hashes.
- Live RWA registry directory and verified arbiter pools.

## Local setup

```powershell
# 1. Root contracts & tests
npm install
npx hardhat compile
node scripts/sync-abi.mjs
npx hardhat test
node scripts/flatten-remix.mjs

# 2. Frontend (defaults to verified Sepolia contract via frontend/src/data/deployed.json)
cd frontend
npm install
npm run typecheck
npm run build
# Optional overrides in frontend/.env.local:
#   VITE_SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
#   VITE_CONTRACT_ADDRESS=0xE0CBC73ea5ce913a0b8430BE113645efd43b3590
#   VITE_DEPLOY_BLOCK=12402773
```

## Sepolia deployment

Never commit `.env` or private keys. Copy [.env.example](./.env.example) first.

### Option A: Hardhat 3 keystore (recommended)

```powershell
npx hardhat keystore set SEPOLIA_RPC_URL
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
npx hardhat run scripts/deploy.ts --network sepolia
```

`scripts/deploy.ts` writes `frontend/src/data/deployed.json` automatically on non-local networks. Optionally seed all three demo flows using separate wallets defined in `.env.example` (Hardhat does not auto-load `.env`, so export them in your shell or pass them via PowerShell `$env:...` first):

```powershell
# Export SEPOLIA_RPC_URL, SEPOLIA_PRIVATE_KEY, SEPOLIA_PRO_KEY, SEPOLIA_RWA_KEY,
# SEPOLIA_ARBITER_KEY, SEPOLIA_PAYER2_KEY, SEPOLIA_PAYER3_KEY, SEPOLIA_PAYER4_KEY
npx hardhat run scripts/seed-demo.ts --network sepolia
```

### Option B: Remix IDE fallback

Open [remix/FixHua.flat.sol](./remix/FixHua.flat.sol) in Remix (already deduplicated for SPDX and pragma), compile with `0.8.24` (`shanghai`, optimizer enabled `200` runs), deploy with:
- `_pettyCap`: `5000000000000000` (`0.005 ether`)
- `_fundTimeout`: `300`
- `_startTimeout`: `180`
- `_resolveTimeout`: `180`
- `_confirmTimeout`: `120`
- `_warrantyTimeout`: `300`

Then paste the deployed address into `frontend/src/data/deployed.json` (or `VITE_CONTRACT_ADDRESS` in Vercel).

## Repository layout

- [contracts/README.md](./contracts/README.md) — `FixHua.sol` contract interface and invariants.
- [scripts/README.md](./scripts/README.md) — ABI sync, Remix flattening, deploy, and demo seed scripts.
- [frontend/README.md](./frontend/README.md) — React + ethers v6 client architecture and config precedence.
- [remix/FixHua.flat.sol](./remix/FixHua.flat.sol) — Single-file flattened contract for Remix deployment.
- [test/FixHua.ts](./test/FixHua.ts) — Hardhat 3 Mocha + Ethers v6 test suite.
