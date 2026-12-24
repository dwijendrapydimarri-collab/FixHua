# FixHua — Band nahi, fix hua

Indian residential maintenance fails when society staff close leaks early, one flat chases neighbors for motor money, and deposits vanish without proof.
FixHua puts **Proof**, **Hisaab**, and **Bharosa** on one Ethereum Sepolia contract ([contracts/FixHua.sol](./contracts/FixHua.sol)) for RWAs, builder floors, independent homes, PGs, and remote kids managing parents' flats.
**Core rule: closing and paying are separate. Payer and closer are separate.**

*The chain proves who said what, when, and holds the money. It does not inspect physical pipes, judge photo pixels, or call municipal APIs.*

## Links & verification

| Item | Verified Reference |
| :--- | :--- |
| **Live App** (public, no login) | https://frontend-mu-jade-58.vercel.app |
| **Verified Contract** (`FixHua`) | [`0xE0CBC73ea5ce913a0b8430BE113645efd43b3590`](https://sepolia.etherscan.io/address/0xE0CBC73ea5ce913a0b8430BE113645efd43b3590) |
| **Deploy Tx** | [`0x864abf08...6025c735`](https://sepolia.etherscan.io/tx/0x864abf08577e670520a90a45cbf8e7219ab5820e2d25221ed67aac586025c735) (block `12402773`, `2026-12-24T11:53:01.909Z`) |
| **GitHub Repo** | https://github.com/dwijendrapydimarri-collab/FixHua |
| **Compiler & License** | `v0.8.24+commit.e11b9ed9`, `evmVersion: shanghai`, optimizer enabled (`200` runs), MIT |

## 30-second quickstart

**For judges (no wallet needed):** Open https://frontend-mu-jade-58.vercel.app. The app reads live Sepolia state immediately over a public RPC before MetaMask connects. On the fresh contract (`0` seeded tickets), Flows 1 and 2 show clearly labeled cached preview metadata while Proof Vault queries `verifyDoc`/`verifyCosign` live on Sepolia. Tap **Demo / Auditor Controls** to inspect `Try Staff Ghost-Close`, role addresses, and the 32-byte QR secret tool.

**Local dev & contract tests:**

```sh
npm install
npx hardhat compile
npx hardhat test

cd frontend
npm install
npm run typecheck
npm run build
```

## Three resident flows (one contract)

- **Flow 1 — Band nahi, fix hua (Gated RWA burst pipe)**
  - Resident raises a ticket (`raisedAt` locks once and never resets); simulated dispatch hands off to Pro B (labeled honestly as *Simulated Dispatch*).
  - Pro B scans a 32-byte QR secret (`start`) to unlock the visit fee, then submits a part-only photo hash (`resolve`).
  - Only the resident or assigned co-pilot can call `confirm()` to close. RWA staff, pro, arbiter, and timers revert `Unauthorized` (`Try Staff Ghost-Close` runs `confirm.staticCall` against Sepolia).
  - Reopening (`Nahi hua`) keeps original `raisedAt` age and increments reopen counters. Silence past `confirmDeadline` lets the pro `claim()` repair pay while status stays `RESOLVED`.
- **Flow 2 — Barabar hisaab (4-flat builder floor motor split)**
  - Jobs above `pettyCap` (`0.005 ETH`) require 3 distinct vendor quote hashes before funding opens.
  - Four flats fund exact `10 / 20 / 30 / 40` shares (`fundRound`), unlocking `BOOKED` at 100%; Stage-0 `refund()` returns exact wei if anyone drops out.
- **Flow 3 — Proof Vault (Move-in deposit record)**
  - Files are hashed locally with `keccak256` (max 10 MB, never uploaded) and stamped with immutable `block.timestamp`.
  - Flipping 1 byte produces a different hash and returns timestamp `0` (`No Record`). Landlord co-signs are keyed per `(tenant, docHash, cosigner)`.
- **3-Button Lite Mode (Elderly residents)**
  - High-contrast view (`>= 68px` targets) with only **Raise Issue (Awaaz)**, **Check Bills & Proof (Hisaab)**, and **My Wallet Withdraw**, accessible from secondary controls and the footer.

## Why blockchain fits

A database controlled by an RWA vendor or landlord lets operators backdate timestamps, force-close complaints, or swap move-in photos. FixHua puts three narrow rules on Ethereum Sepolia: only the resident/co-pilot sets `CLOSED`, escrow moves strictly by role + deadline + pull payments, and photo/quote hashes are tamper-evident.

```mermaid
stateDiagram-v2
    [*] --> OPEN: raise()
    OPEN --> FUNDING: book(msg.value == 0)
    OPEN --> BOOKED: book(single payer, exact total)
    FUNDING --> BOOKED: fund()/fundRound() hits 100%
    FUNDING --> OPEN: refund() [Stage 0]
    BOOKED --> WORKING: start(id, secret) [visitFee credited]
    BOOKED --> OPEN: refund() [Stage 1]
    WORKING --> RESOLVED: resolve(id, proofHash)
    WORKING --> OPEN: refund() [Stage 2]
    RESOLVED --> CLOSED: confirm() [resident/copilot only]
    RESOLVED --> RESOLVED: claim() [roundReopenCount < 2]
    RESOLVED --> WORKING: reopen() [raisedAt unchanged]
    CLOSED --> WORKING: reopen() [within warranty]
    WORKING --> WORKING: settle() [arbiter, roundReopenCount >= 2]
    RESOLVED --> RESOLVED: settle() [arbiter, roundReopenCount >= 2]
```

## Deep technical details (invariants, gas, timers & deploy)

<details>
<summary><strong>Expand Solidity invariants, Glamsterdam gas notes, timeouts & deploy steps</strong></summary>

### Contract invariants & security choices
- **Per-round escrow state:** `BookingRound` tracks `enum RepairState { None, Escrowed, Paid, Refunded, Settled }` per `bookingRound`. Stage-0/1/2 refunds increment `bookingRound`, so Round 2+ never inherits stale paid/refunded flags or old contributions.
- **Dispute lock & reopen tracking:** `roundReopenCount` resets per round (protecting a newly booked pro from prior-round reopens), while `totalReopenCount` never resets. At `roundReopenCount >= 2`, `claim()` reverts `DisputeLocked` so the arbiter can call `settle()`, which splits held `repairAmount` and never sets `CLOSED`.
- **Role separation:** `book()` enforces `pro != arbiter`, neither equals `resident`, `copilot`, or any listed `payer`.
- **Exact rounding:** Last payer absorbs 1–3 wei integer-division dust on funding shares, refunds, and settlements (`0` wei trapped).
- **QR hash match:** Solidity computes `keccak256(abi.encodePacked(uint256(id), bytes32(secret)))`; frontend computes `ethers.solidityPackedKeccak256(["uint256", "bytes32"], [id, secretBytes32])` with a fresh 32-byte CSPRNG secret per booking round (never a 4-digit OTP).
- **Glamsterdam (EIP-8037) gas & pull payments:** Sepolia transfers to uninitialized addresses can exceed `200k` gas. FixHua uses zero `.transfer()`, zero `.send()`, zero hardcoded `21000` gas limits, and dynamic ethers/MetaMask gas estimation. `withdraw()` uses CEI with OpenZeppelin v5 `ReentrancyGuard`. Direct ETH sends revert (no `receive()`/`fallback()`).
- **Cosigner-keyed Proof Vault:** Storing cosigns under `(tenant, docHash, cosigner)` prevents strangers from blocking the real landlord's signature slot.

### Timeouts: Sepolia demo vs production defaults

| Timer | Sepolia Demo | Production Default | Purpose |
| :--- | :--- | :--- | :--- |
| `fundTimeout` | `300s` (5 min) | `172800s` (48 h) | Stage-0 refund if a floor payer ghosts |
| `startTimeout` | `180s` (3 min) | `172800s` (48 h) | Stage-1 refund if pro never scans QR |
| `resolveTimeout` | `180s` (3 min) | `604800s` (7 d) | Stage-2 refund (visit fee earned; repair returned) |
| `confirmTimeout` | `120s` (2 min) | `172800s` (48 h) | Pro `claim()` after silence; stays `RESOLVED` |
| `warrantyTimeout` | `300s` (5 min) | `604800s` (7 d) | Window to reopen a `CLOSED` ticket |

### Redeploy / seed instructions (never commit `.env` or keys)

Copy [.env.example](./.env.example) first. Hardhat 3 keystore deploy:

```powershell
npx hardhat keystore set SEPOLIA_RPC_URL
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
npx hardhat run scripts/deploy.ts --network sepolia
```

To pre-seed Flows 1–3 on a fresh contract (Hardhat does not auto-load `.env`, so export `SEPOLIA_RPC_URL`, `SEPOLIA_PRIVATE_KEY`, `SEPOLIA_PRO_KEY`, `SEPOLIA_RWA_KEY`, `SEPOLIA_ARBITER_KEY`, `SEPOLIA_PAYER2_KEY`, `SEPOLIA_PAYER3_KEY`, `SEPOLIA_PAYER4_KEY` in your shell first):

```powershell
npx hardhat run scripts/seed-demo.ts --network sepolia
```

Remix IDE fallback: open [remix/FixHua.flat.sol](./remix/FixHua.flat.sol), compile with `0.8.24` (`shanghai`, optimizer `200`), and deploy with `_pettyCap = 5000000000000000`, `_fundTimeout = 300`, `_startTimeout = 180`, `_resolveTimeout = 180`, `_confirmTimeout = 120`, `_warrantyTimeout = 300`. Update `frontend/src/data/deployed.json` (or `VITE_CONTRACT_ADDRESS`).

Full package notes: [contracts/README.md](./contracts/README.md), [scripts/README.md](./scripts/README.md), [frontend/README.md](./frontend/README.md), [test/FixHua.ts](./test/FixHua.ts).

</details>

## Built today vs. roadmap

**Built and verified today:**
- Verified `FixHua.sol` live on Ethereum Sepolia (`0xE0CBC73ea5ce913a0b8430BE113645efd43b3590`, block `12402773`) + Remix-ready [remix/FixHua.flat.sol](./remix/FixHua.flat.sol).
- 1 Mocha `describe` suite with 9 Ethers v6 tests (unauthorized close, `raisedAt` preservation, `claim()` staying `RESOLVED`, Stage-0/1/2 `refund()` and Round 2+ re-booking, Proof Vault tamper + cosign griefing, 10/20/30/40 math + odd-wei dust, exact QR hashing, `settle()` gating, role separation, reentrancy, reverting receivers, global solvency).
- Mobile-first React 19 + Vite + TypeScript strict + ethers v6 frontend live on https://frontend-mu-jade-58.vercel.app (read-before-connect Sepolia RPC, retryable fallback chip, `Demo / Auditor Controls` accordion, Pending Withdrawal pill, 3-Button Lite Mode).
- Note on unseeded live state: the contract currently holds `0` tickets, so `Try Staff Ghost-Close` returns `TicketNotFound` until Ticket #1 is raised (or `scripts/seed-demo.ts` runs).

**Known limitations (honest boundaries):**
- Physical repair quality and photo authenticity stay off-chain; dispatch fallback ("Pro A timeout -> Pro B accepted") is *Simulated Dispatch*.
- `book()` lets the resident/co-pilot choose the arbiter; pros should verify the arbiter address before calling `start()`.
- Post-`claim()`, post-`CLOSED` warranty, and post-`settle()` reopens carry no remaining escrowed stake because `repairAmount` is already disbursed.
- Splitting work below `pettyCap` bypasses the 3-quote requirement. Never reuse a 32-byte QR secret across booking rounds or deployments.

**Roadmap:**
- ERC-20 INR-pegged stablecoin escrow and account-abstraction gas sponsorship so elderly residents do not hold ETH.
- Encrypted IPFS/Filecoin pinning for part-only proof photos alongside on-chain hashes.
- Verified RWA registry directory and neutral arbiter pools.
