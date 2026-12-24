# FixHua — Band nahi, fix hua

In Indian apartments, builder floors, and PGs, society staff close leaks before repairs hold, one owner chases three neighbors for motor money on WhatsApp, and security deposits disappear without a tamper-proof move-in record.
FixHua puts **Proof**, **Hisaab**, and **Bharosa** on one verified Ethereum Sepolia contract ([contracts/FixHua.sol](./contracts/FixHua.sol)): escrow holds repair pay until the resident confirms, shared bills split automatically, and photos hash to immutable timestamps.
**Core rule: closing and paying are separate. Payer and closer are separate.**

*The chain proves who said what, when, and holds the money. It does not inspect physical pipes, judge photo pixels, or call municipal APIs.*

## 60-second judge walkthrough (no MetaMask needed)

Open **https://frontend-mu-jade-58.vercel.app** in any incognito mobile or desktop browser. Live Sepolia state loads immediately over public RPC before a wallet connects.

1. **Judge Quick-Verify strip (top):** Tap **1. Test RWA Ghost-Close** to fire a live `confirm.staticCall` from RWA Staff (`0x3333...0003`) against Ticket #1 and watch Sepolia revert `Unauthorized`.
2. **Tab 1 — `Fix Hua` (Burst Pipe, Ticket #1 live):** Inspect the **Technician Gate Pass & Start QR** (real in-browser SVG QR code), **Mistri Passport** (derived from live Sepolia logs for Pro B), expired arrival badge (`Arrival Window Passed · Refundable`), and stage-aware actions. Open **Demo / Auditor Controls** for raw hex addresses, QR secret rotation, and arbiter settle.
3. **Tab 2 — `Split` (4-Flat Motor, Ticket #2 live):** See `₹8,000 (0.008 ETH)` target split `10 / 20 / 30 / 40` with Flat 1 (`0x63d3...81a7`) funded `₹800 (0.0008 ETH)` live on-chain, 3 tap-to-copy distinct quote hashes above the `₹5,000` petty cap, and Stage-0 refund protection.
4. **Tab 3 — `Vault` (Move-In Tamper Lab):** Tap **Load Sample Move-In Photo** (or upload any photo/PDF `<=10 MB`), then tap **Simulate 1-Byte Tamper (Edited Photo)** to compare Original vs Tampered (`+1 byte`) live against Sepolia `verifyDoc`.
5. **Tab 4 — `Ledger` (Live Society Ledger & WhatsApp Digest):** Inspect `Actual Escrowed On-Chain` (`₹2,800 / 0.0028 ETH`, `₹10,000` booked target), chronological Etherscan-linked event rows from block `12,402,773`, and **Share Society WhatsApp Digest** (`Copy Text` + `wa.me`).
6. **`Lite` toggle (Elderly Mode):** Switch to 3 full-width `>=84px` cards (**Awaaz · Raise/Confirm**, **Hisaab · Bills & Proof**, **Paisa · Withdraw Escrow**) with one-tap **Exit Lite Mode**.

## Live Sepolia deployment & seeded transactions

| Item | Verified Reference |
| :--- | :--- |
| **Live App** (public, no login) | https://frontend-mu-jade-58.vercel.app |
| **Verified Contract** (`FixHua`) | [`0xE0CBC73ea5ce913a0b8430BE113645efd43b3590`](https://sepolia.etherscan.io/address/0xE0CBC73ea5ce913a0b8430BE113645efd43b3590) |
| **Deploy Tx** | [`0x864abf08...6025c735`](https://sepolia.etherscan.io/tx/0x864abf08577e670520a90a45cbf8e7219ab5820e2d25221ed67aac586025c735) (block `12,402,773`) |
| **GitHub Repo** | https://github.com/dwijendrapydimarri-collab/FixHua |
| **Compiler & License** | `v0.8.24+commit.e11b9ed9`, `evmVersion: shanghai`, optimizer (`200` runs), MIT |

**Seeded live Sepolia txs** *(demo rate: `1 ETH = ₹10,00,000`; no QR secrets stored in repo)*:
- **Ticket #1 (`BOOKED`, ₹2,000 / `0.002 ETH`):**
  - `raise`: [`0x72aa9200...ea6b9b8`](https://sepolia.etherscan.io/tx/0x72aa9200290ca670922abb6a955aead7057e33bf9f786c884a45f2629ea6b9b8)
  - `book`: [`0xfb471d3b...e94b894e`](https://sepolia.etherscan.io/tx/0xfb471d3bd449202776a3b656f3722128fc5dad1f9dfc8b01eb6c6d53e94b894e)
- **Ticket #2 (`FUNDING`, 3 distinct quotes, Flat 1 10% = ₹800 / `0.0008 ETH` funded):**
  - `raise`: [`0xf22aace1...a69f4b7`](https://sepolia.etherscan.io/tx/0xf22aace1817b5d300bd3a0f882fbfe6e180ace1ed16ff43beccbcbad8a69f4b7)
  - `book`: [`0x1abee1be...5ddd735`](https://sepolia.etherscan.io/tx/0x1abee1bed6816fe7e3383a1d47156a385c8589d0dac08a57ead7ca9c45ddd735)
  - `fundRound`: [`0x9bd06e97...4607805d`](https://sepolia.etherscan.io/tx/0x9bd06e978f670b6580c3fc4ab68a84535b6f3af2c0522d73ea31f9494607805d)
- **Proof Vault (`move-in-meter.svg`, owner `0x63d3...81a7`):** Not yet stamped on-chain (running `npx hardhat run scripts/seed-live-demo.ts --network sepolia` automatically skips Tickets #1 & #2 and executes only the `stamp()` tx, or tap **Stamp Hash** in the Vault tab).

## Local environment setup & commands

Copy [.env.example](./.env.example) (root) and [frontend/.env.example](./frontend/.env.example) (optional RPC override). Never commit `.env` or private keys.

```sh
# Contracts & tests (Hardhat 3, Solidity 0.8.24)
npm install
npx hardhat compile
npx hardhat test

# Frontend dev server & production build (reads deployed Sepolia contract by default)
cd frontend
npm install
npm run dev
npm run typecheck
npm run build
```

## State machine (`contracts/FixHua.sol`)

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

<details>
<summary><strong>Deep technical details (invariants, Glamsterdam gas, timers & deploy)</strong></summary>

- **Per-round escrow state:** `BookingRound` stores `enum RepairState { None, Escrowed, Paid, Refunded, Settled }` per `bookingRound`. Stage-0/1/2 refunds increment `bookingRound`, keeping Round 2+ clean.
- **Dispute lock & reopen tracking:** `roundReopenCount` resets per round; `totalReopenCount` never resets. At `roundReopenCount >= 2`, `claim()` reverts `DisputeLocked` so the arbiter calls `settle()` (which never sets `CLOSED`).
- **Role separation:** `book()` enforces `pro != arbiter` and forbids either from matching `resident`, `copilot`, or any listed `payer`.
- **Exact rounding:** Last payer absorbs 1–3 wei division dust on funding shares, refunds, and settlements.
- **QR hash match:** Solidity `keccak256(abi.encodePacked(uint256(id), bytes32(secret)))` matches `ethers.solidityPackedKeccak256(["uint256", "bytes32"], [id, secretBytes32])` with a fresh 32-byte CSPRNG secret per booking round.
- **Glamsterdam (EIP-8037) gas:** Zero `.transfer()`, `.send()`, or hardcoded `21000` gas limits. `withdraw()` uses CEI with OpenZeppelin v5 `ReentrancyGuard`. Direct ETH sends revert.
- **Cosigner-keyed Proof Vault:** Stored under `(tenant, docHash, cosigner)` so strangers cannot block the real landlord's signature slot.

| Timer | Sepolia Demo | Production Default | Purpose |
| :--- | :--- | :--- | :--- |
| `fundTimeout` | `300s` (5 min) | `172800s` (48 h) | Stage-0 refund if a floor payer ghosts |
| `startTimeout` | `180s` (3 min) | `172800s` (48 h) | Stage-1 refund if pro never scans QR |
| `resolveTimeout` | `180s` (3 min) | `604800s` (7 d) | Stage-2 refund (visit fee earned; repair returned) |
| `confirmTimeout` | `120s` (2 min) | `172800s` (48 h) | Pro `claim()` after silence; stays `RESOLVED` |
| `warrantyTimeout` | `300s` (5 min) | `604800s` (7 d) | Window to reopen a `CLOSED` ticket |

**Deploy / seed:** Use Hardhat keystore (`npx hardhat keystore set SEPOLIA_RPC_URL` & `SEPOLIA_PRIVATE_KEY`), then `npx hardhat run scripts/deploy.ts --network sepolia` or `npx hardhat run scripts/seed-live-demo.ts --network sepolia`. Remix fallback: [remix/FixHua.flat.sol](./remix/FixHua.flat.sol) (`0.8.24`, `shanghai`, optimizer `200`).

Package docs: [contracts/README.md](./contracts/README.md) · [scripts/README.md](./scripts/README.md) · [frontend/README.md](./frontend/README.md) · [LICENSE](./LICENSE).

</details>

## Built today vs. roadmap

**Built and verified today:**
- Verified `FixHua.sol` on Ethereum Sepolia with 2 live tickets (`₹2,800 / 0.0028 ETH` actual escrowed) and 5 live event logs.
- 1 Mocha `describe` suite with 9 Ethers v6 tests covering unauthorized close, `raisedAt` preservation, `claim()` keeping `RESOLVED`, Stage-0/1/2 `refund()`, Round 2+ re-booking, Proof Vault tamper + cosign griefing, 10/20/30/40 math + odd-wei dust, exact QR hashing, `settle()` gating, role separation, reentrancy, and global solvency.
- Mobile-first React 19 + Vite + TypeScript strict + ethers v6 frontend live at https://frontend-mu-jade-58.vercel.app (4-tab bottom nav, `Judge Quick-Verify`, Gate Pass SVG QR, Mistri Passport, Proof Vault Tamper Lab, Live Ledger + WhatsApp Digest, 3-Button Elderly Lite Mode).

**Known limitations (honest boundaries):**
- Physical repair quality and photo authenticity stay off-chain; dispatch fallback is *Simulated Dispatch*.
- `book()` lets the resident/co-pilot choose the arbiter; pros should verify the arbiter before calling `start()`.
- Post-`claim()`, post-`CLOSED` warranty, and post-`settle()` reopens carry no remaining escrowed stake.
- Splitting jobs below `pettyCap` bypasses the 3-quote rule; never reuse a 32-byte QR secret across rounds.

**Roadmap:**
- ERC-20 INR-pegged stablecoin escrow and account-abstraction gas sponsorship for elderly residents.
- Encrypted IPFS/Filecoin pinning for part-only proof photos alongside on-chain hashes.
- Verified RWA registry directory and neutral arbiter pools.
