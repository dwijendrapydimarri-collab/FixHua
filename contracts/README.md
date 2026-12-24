# Contracts Package (`contracts/`)

Contains the single unified escrow and Proof Vault contract plus test-only receiver mocks.

## Interface

- `./FixHua.sol:FixHua` — inherits OpenZeppelin v5 `ReentrancyGuard` (`@openzeppelin/contracts/utils/ReentrancyGuard.sol`).
  - Ticket lifecycle: `raise`, `book`, `fund`, `fundRound`, `start`, `resolve`, `confirm`, `reopen`, `refund`, `claim`, `settle`, `withdraw`.
  - Proof Vault: `stamp`, `cosign`, `verifyDoc`, `verifyCosign`.
  - View helpers: `getTicketCore`, `getTicketPayers`, `getTicketQuotes`, `getContribution`, `getContributionForRound`, `getPayerOwed`, `ticketCount`, `pendingWithdrawals`.
  - Immutable config getters and constants: `BPS_DENOMINATOR`, `MAX_PAYERS`, `MAX_TIMEOUT`, `pettyCap`, `fundTimeout`, `startTimeout`, `resolveTimeout`, `confirmTimeout`, `warrantyTimeout`.
- `./mocks/TestReceivers.sol:ReentrancyAttacker`, `./mocks/TestReceivers.sol:RevertingReceiver` — test-only contracts exercising `withdraw()` reentrancy and failed ETH transfer handling. Never deploy to Sepolia.

## Invariants

- Ticket IDs are 1-indexed (`1..ticketCount`); `0` and `> ticketCount` revert `TicketNotFound`.
- `raisedAt` is written once in `raise()` and never changes across reopens or refunds.
- `confirm()` allows only `resident` or non-zero `copilot`. No admin, RWA, pro, arbiter, or timer can set `Status.CLOSED`.
- `book()` enforces role separation (`pro != arbiter`, neither equals `resident`, `copilot`, or any listed `payer`).
- `BookingRound` and `RepairState` are keyed per `bookingRound` so refunded tickets can be safely re-booked without locked flags or double payouts.
- `claim()` reverts `DisputeLocked` when `roundReopenCount >= 2` and leaves status `RESOLVED`.
- `settle()` requires `msg.sender == r.arbiter`, `status == WORKING || RESOLVED`, `roundReopenCount >= 2`, `proShareBps <= 10_000`, `RepairState.Escrowed`, and never sets status `CLOSED`.
- Rounding dust in share owed and pro-rata payouts is absorbed by the last payer index.

## Side Effects

- Mutates contract escrow mappings, `pendingWithdrawals`, and Proof Vault timestamps.
- `withdraw()` transfers ETH via `.call{value: amount}("")` after zeroing `pendingWithdrawals[msg.sender]`.
- Emits lifecycle events (`TicketRaised`, `TicketBooked`, `TicketFunded`, `TicketStarted`, `TicketResolved`, `TicketConfirmed`, `TicketReopened`, `TicketRefunded`, `TicketClaimed`, `TicketSettled`, `Withdrawn`, `DocumentStamped`, `DocumentCosigned`).
- Direct ETH transfers revert (no `receive()` or `fallback()`).

## Verification

```powershell
npx hardhat compile
npx hardhat test
```
