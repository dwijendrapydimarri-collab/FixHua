// Sources flattened with hardhat v3.25.0 https://hardhat.org

// SPDX-License-Identifier: MIT

// File npm/@openzeppelin/contracts@5.6.1/utils/StorageSlot.sol

// Original license: SPDX_License_Identifier: MIT
// OpenZeppelin Contracts (last updated v5.1.0) (utils/StorageSlot.sol)
// This file was procedurally generated from scripts/generate/templates/StorageSlot.js.

pragma solidity ^0.8.24;

/**
 * @dev Library for reading and writing primitive types to specific storage slots.
 *
 * Storage slots are often used to avoid storage conflict when dealing with upgradeable contracts.
 * This library helps with reading and writing to such slots without the need for inline assembly.
 *
 * The functions in this library return Slot structs that contain a `value` member that can be used to read or write.
 *
 * Example usage to set ERC-1967 implementation slot:
 * ```solidity
 * contract ERC1967 {
 *     // Define the slot. Alternatively, use the SlotDerivation library to derive the slot.
 *     bytes32 internal constant _IMPLEMENTATION_SLOT = 0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;
 *
 *     function _getImplementation() internal view returns (address) {
 *         return StorageSlot.getAddressSlot(_IMPLEMENTATION_SLOT).value;
 *     }
 *
 *     function _setImplementation(address newImplementation) internal {
 *         require(newImplementation.code.length > 0);
 *         StorageSlot.getAddressSlot(_IMPLEMENTATION_SLOT).value = newImplementation;
 *     }
 * }
 * ```
 *
 * TIP: Consider using this library along with {SlotDerivation}.
 */
library StorageSlot {
    struct AddressSlot {
        address value;
    }

    struct BooleanSlot {
        bool value;
    }

    struct Bytes32Slot {
        bytes32 value;
    }

    struct Uint256Slot {
        uint256 value;
    }

    struct Int256Slot {
        int256 value;
    }

    struct StringSlot {
        string value;
    }

    struct BytesSlot {
        bytes value;
    }

    /**
     * @dev Returns an `AddressSlot` with member `value` located at `slot`.
     */
    function getAddressSlot(bytes32 slot) internal pure returns (AddressSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `BooleanSlot` with member `value` located at `slot`.
     */
    function getBooleanSlot(bytes32 slot) internal pure returns (BooleanSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `Bytes32Slot` with member `value` located at `slot`.
     */
    function getBytes32Slot(bytes32 slot) internal pure returns (Bytes32Slot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `Uint256Slot` with member `value` located at `slot`.
     */
    function getUint256Slot(bytes32 slot) internal pure returns (Uint256Slot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `Int256Slot` with member `value` located at `slot`.
     */
    function getInt256Slot(bytes32 slot) internal pure returns (Int256Slot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `StringSlot` with member `value` located at `slot`.
     */
    function getStringSlot(bytes32 slot) internal pure returns (StringSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `StringSlot` representation of the string storage pointer `store`.
     */
    function getStringSlot(string storage store) internal pure returns (StringSlot storage r) {
        assembly ("memory-safe") {
            r.slot := store.slot
        }
    }

    /**
     * @dev Returns a `BytesSlot` with member `value` located at `slot`.
     */
    function getBytesSlot(bytes32 slot) internal pure returns (BytesSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `BytesSlot` representation of the bytes storage pointer `store`.
     */
    function getBytesSlot(bytes storage store) internal pure returns (BytesSlot storage r) {
        assembly ("memory-safe") {
            r.slot := store.slot
        }
    }
}


// File npm/@openzeppelin/contracts@5.6.1/utils/ReentrancyGuard.sol

// Original license: SPDX_License_Identifier: MIT
// OpenZeppelin Contracts (last updated v5.5.0) (utils/ReentrancyGuard.sol)


/**
 * @dev Contract module that helps prevent reentrant calls to a function.
 *
 * Inheriting from `ReentrancyGuard` will make the {nonReentrant} modifier
 * available, which can be applied to functions to make sure there are no nested
 * (reentrant) calls to them.
 *
 * Note that because there is a single `nonReentrant` guard, functions marked as
 * `nonReentrant` may not call one another. This can be worked around by making
 * those functions `private`, and then adding `external` `nonReentrant` entry
 * points to them.
 *
 * TIP: If EIP-1153 (transient storage) is available on the chain you're deploying at,
 * consider using {ReentrancyGuardTransient} instead.
 *
 * TIP: If you would like to learn more about reentrancy and alternative ways
 * to protect against it, check out our blog post
 * https://blog.openzeppelin.com/reentrancy-after-istanbul/[Reentrancy After Istanbul].
 *
 * IMPORTANT: Deprecated. This storage-based reentrancy guard will be removed and replaced
 * by the {ReentrancyGuardTransient} variant in v6.0.
 *
 * @custom:stateless
 */
abstract contract ReentrancyGuard {
    using StorageSlot for bytes32;

    // keccak256(abi.encode(uint256(keccak256("openzeppelin.storage.ReentrancyGuard")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 private constant REENTRANCY_GUARD_STORAGE =
        0x9b779b17422d0df92223018b32b4d1fa46e071723d6817e2486d003becc55f00;

    // Booleans are more expensive than uint256 or any type that takes up a full
    // word because each write operation emits an extra SLOAD to first read the
    // slot's contents, replace the bits taken up by the boolean, and then write
    // back. This is the compiler's defense against contract upgrades and
    // pointer aliasing, and it cannot be disabled.

    // The values being non-zero value makes deployment a bit more expensive,
    // but in exchange the refund on every call to nonReentrant will be lower in
    // amount. Since refunds are capped to a percentage of the total
    // transaction's gas, it is best to keep them low in cases like this one, to
    // increase the likelihood of the full refund coming into effect.
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;

    /**
     * @dev Unauthorized reentrant call.
     */
    error ReentrancyGuardReentrantCall();

    constructor() {
        _reentrancyGuardStorageSlot().getUint256Slot().value = NOT_ENTERED;
    }

    /**
     * @dev Prevents a contract from calling itself, directly or indirectly.
     * Calling a `nonReentrant` function from another `nonReentrant`
     * function is not supported. It is possible to prevent this from happening
     * by making the `nonReentrant` function external, and making it call a
     * `private` function that does the actual work.
     */
    modifier nonReentrant() {
        _nonReentrantBefore();
        _;
        _nonReentrantAfter();
    }

    /**
     * @dev A `view` only version of {nonReentrant}. Use to block view functions
     * from being called, preventing reading from inconsistent contract state.
     *
     * CAUTION: This is a "view" modifier and does not change the reentrancy
     * status. Use it only on view functions. For payable or non-payable functions,
     * use the standard {nonReentrant} modifier instead.
     */
    modifier nonReentrantView() {
        _nonReentrantBeforeView();
        _;
    }

    function _nonReentrantBeforeView() private view {
        if (_reentrancyGuardEntered()) {
            revert ReentrancyGuardReentrantCall();
        }
    }

    function _nonReentrantBefore() private {
        // On the first call to nonReentrant, _status will be NOT_ENTERED
        _nonReentrantBeforeView();

        // Any calls to nonReentrant after this point will fail
        _reentrancyGuardStorageSlot().getUint256Slot().value = ENTERED;
    }

    function _nonReentrantAfter() private {
        // By storing the original value once again, a refund is triggered (see
        // https://eips.ethereum.org/EIPS/eip-2200)
        _reentrancyGuardStorageSlot().getUint256Slot().value = NOT_ENTERED;
    }

    /**
     * @dev Returns true if the reentrancy guard is currently set to "entered", which indicates there is a
     * `nonReentrant` function in the call stack.
     */
    function _reentrancyGuardEntered() internal view returns (bool) {
        return _reentrancyGuardStorageSlot().getUint256Slot().value == ENTERED;
    }

    function _reentrancyGuardStorageSlot() internal pure virtual returns (bytes32) {
        return REENTRANCY_GUARD_STORAGE;
    }
}


// File contracts/FixHua.sol

// Original license: SPDX_License_Identifier: MIT

/**
 * @title FixHua
 * @notice Unified residential maintenance escrow and immutable Proof Vault.
 * @dev Core rule: closing and paying are separate; payer and closer are separate.
 *      The contract proves who said what, when, and holds funds via pull payments.
 *      It does not inspect physical repairs or call external municipal APIs.
 */
contract FixHua is ReentrancyGuard {
    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant MAX_PAYERS = 20;
    uint64 public constant MAX_TIMEOUT = 365 days;

    enum Status {
        OPEN,
        FUNDING,
        BOOKED,
        WORKING,
        RESOLVED,
        CLOSED
    }

    enum RepairState {
        None,
        Escrowed,
        Paid,
        Refunded,
        Settled
    }

    struct Ticket {
        address resident;
        address copilot;
        Status status;
        uint256 bookingRound;
        uint64 raisedAt;
        uint32 totalReopenCount;
        address[] payers;
        uint256[] shares;
    }

    struct BookingRound {
        address pro;
        address arbiter;
        uint256 visitFee;
        uint256 repairAmount;
        uint256 fundedAmount;
        bytes32 startHash;
        bytes32[3] quoteHashes;
        uint64 fundDeadline;
        uint64 startDeadline;
        uint64 resolveDeadline;
        uint64 confirmDeadline;
        uint64 closedAt;
        uint64 warrantyDeadline;
        uint32 roundReopenCount;
        RepairState repairState;
        bytes32 lastProofHash;
        bytes32 lastReasonHash;
    }

    struct TicketCoreView {
        uint256 id;
        address resident;
        address copilot;
        Status status;
        RepairState repairState;
        uint256 bookingRound;
        uint64 raisedAt;
        uint32 totalReopenCount;
        uint32 roundReopenCount;
        address pro;
        address arbiter;
        uint256 visitFee;
        uint256 repairAmount;
        uint256 fundedAmount;
        uint64 fundDeadline;
        uint64 startDeadline;
        uint64 resolveDeadline;
        uint64 confirmDeadline;
        uint64 closedAt;
        uint64 warrantyDeadline;
        bytes32 startHash;
        bytes32 lastProofHash;
        bytes32 lastReasonHash;
    }

    uint256 public immutable pettyCap;
    uint64 public immutable fundTimeout;
    uint64 public immutable startTimeout;
    uint64 public immutable resolveTimeout;
    uint64 public immutable confirmTimeout;
    uint64 public immutable warrantyTimeout;

    uint256 public ticketCount;

    mapping(uint256 id => Ticket) private _tickets;
    mapping(uint256 id => mapping(uint256 round => BookingRound)) private _rounds;
    mapping(uint256 id => mapping(uint256 round => mapping(address payer => uint256))) private _contributions;
    mapping(uint256 id => mapping(address payer => bool)) private _isPayer;
    mapping(uint256 id => mapping(address payer => uint256)) private _payerIndexPlusOne;

    mapping(address account => uint256) public pendingWithdrawals;

    mapping(address owner => mapping(bytes32 docHash => uint64 stampedAt)) private _vaultStampedAt;
    mapping(address owner => mapping(bytes32 docHash => mapping(address cosigner => uint64 cosignedAt)))
        private _vaultCosignedAt;

    error TicketNotFound();
    error Unauthorized();
    error InvalidStatus();
    error InvalidTimeout();
    error InvalidShares();
    error TooManyPayers();
    error DuplicatePayer();
    error InvalidRoleSeparation();
    error ZeroAmount();
    error ZeroAddress();
    error QuotesRequired();
    error DuplicateQuote();
    error UnexpectedValue();
    error Overpayment();
    error NotAPayer();
    error RoundMismatch();
    error AlreadyFunded();
    error DeadlineNotReached();
    error DeadlinePassed();
    error InvalidSecret();
    error InvalidProof();
    error WarrantyExpired();
    error DisputeLocked();
    error ReopenCountTooLow();
    error BpsOutOfRange();
    error AlreadyDisbursed();
    error NothingToWithdraw();
    error TransferFailed();
    error AlreadyStamped();
    error DocumentNotFound();
    error AlreadyCosigned();

    event TicketRaised(
        uint256 indexed id,
        address indexed resident,
        address indexed copilot,
        uint64 raisedAt,
        address[] payers,
        uint256[] shares
    );

    event TicketBooked(
        uint256 indexed id,
        uint256 indexed round,
        address indexed pro,
        address arbiter,
        uint256 visitFee,
        uint256 repairAmount,
        Status status,
        bytes32 startHash,
        bytes32[3] quoteHashes
    );

    event TicketFunded(
        uint256 indexed id,
        uint256 indexed round,
        address indexed payer,
        uint256 amount,
        uint256 fundedTotal,
        uint256 targetTotal,
        bool unlocked
    );

    event TicketStarted(
        uint256 indexed id,
        uint256 indexed round,
        address indexed pro,
        uint256 visitFeeCredited,
        uint64 resolveDeadline
    );

    event TicketResolved(
        uint256 indexed id,
        uint256 indexed round,
        address indexed pro,
        bytes32 proofHash,
        uint64 confirmDeadline
    );

    event TicketConfirmed(
        uint256 indexed id,
        uint256 indexed round,
        address indexed closer,
        uint256 repairCredited,
        bool paidNow,
        uint64 warrantyDeadline
    );

    event TicketReopened(
        uint256 indexed id,
        uint256 indexed round,
        address indexed actor,
        bytes32 reasonHash,
        uint32 roundReopenCount,
        uint32 totalReopenCount,
        uint64 newResolveDeadline
    );

    event TicketRefunded(
        uint256 indexed id,
        uint256 indexed round,
        uint8 stage,
        uint256 totalRefunded
    );

    event TicketClaimed(
        uint256 indexed id,
        uint256 indexed round,
        address indexed pro,
        uint256 amount
    );

    event TicketSettled(
        uint256 indexed id,
        uint256 indexed round,
        address indexed arbiter,
        uint256 proShareBps,
        uint256 proAmount,
        uint256 payerPool
    );

    event Withdrawn(address indexed account, uint256 amount);
    event DocumentStamped(address indexed owner, bytes32 indexed docHash, uint64 stampedAt);
    event DocumentCosigned(
        address indexed tenant,
        address indexed cosigner,
        bytes32 indexed docHash,
        uint64 cosignedAt
    );

    constructor(
        uint256 _pettyCap,
        uint64 _fundTimeout,
        uint64 _startTimeout,
        uint64 _resolveTimeout,
        uint64 _confirmTimeout,
        uint64 _warrantyTimeout
    ) {
        if (
            _fundTimeout == 0 ||
            _fundTimeout > MAX_TIMEOUT ||
            _startTimeout == 0 ||
            _startTimeout > MAX_TIMEOUT ||
            _resolveTimeout == 0 ||
            _resolveTimeout > MAX_TIMEOUT ||
            _confirmTimeout == 0 ||
            _confirmTimeout > MAX_TIMEOUT ||
            _warrantyTimeout == 0 ||
            _warrantyTimeout > MAX_TIMEOUT
        ) {
            revert InvalidTimeout();
        }

        pettyCap = _pettyCap;
        fundTimeout = _fundTimeout;
        startTimeout = _startTimeout;
        resolveTimeout = _resolveTimeout;
        confirmTimeout = _confirmTimeout;
        warrantyTimeout = _warrantyTimeout;
    }

    /**
     * @notice Creates a ticket in OPEN status. `raisedAt` is written once and never resets.
     */
    function raise(
        address copilot,
        address[] calldata payers,
        uint256[] calldata shares
    ) external returns (uint256 id) {
        if (copilot == msg.sender) revert InvalidRoleSeparation();
        uint256 len = payers.length;
        if (len == 0 || len != shares.length) revert InvalidShares();
        if (len > MAX_PAYERS) revert TooManyPayers();

        id = ++ticketCount;
        Ticket storage t = _tickets[id];
        t.resident = msg.sender;
        t.copilot = copilot;
        t.status = Status.OPEN;
        t.bookingRound = 1;
        t.raisedAt = uint64(block.timestamp);

        uint256 totalShares;
        for (uint256 i = 0; i < len; ++i) {
            address payer = payers[i];
            uint256 share = shares[i];
            if (payer == address(0)) revert ZeroAddress();
            if (share == 0) revert InvalidShares();
            if (_isPayer[id][payer]) revert DuplicatePayer();

            _isPayer[id][payer] = true;
            _payerIndexPlusOne[id][payer] = i + 1;
            t.payers.push(payer);
            t.shares.push(share);
            totalShares += share;
        }
        if (totalShares != BPS_DENOMINATOR) revert InvalidShares();

        emit TicketRaised(id, msg.sender, copilot, t.raisedAt, payers, shares);
    }

    /**
     * @notice Books a service provider and arbiter for the current booking round.
     *         If there is a single payer equal to `msg.sender` and `msg.value == total`,
     *         the ticket skips FUNDING and enters BOOKED directly.
     */
    function book(
        uint256 id,
        address pro,
        address arbiter,
        uint256 visitFee,
        uint256 repairAmount,
        bytes32 startHash,
        bytes32[3] calldata quoteHashes
    ) external payable {
        Ticket storage t = _requireTicket(id);
        _requireResidentOrCopilot(t);
        if (t.status != Status.OPEN) revert InvalidStatus();
        if (pro == address(0) || arbiter == address(0)) revert ZeroAddress();
        if (startHash == bytes32(0)) revert InvalidSecret();

        if (
            pro == t.resident ||
            (t.copilot != address(0) && pro == t.copilot) ||
            arbiter == pro ||
            arbiter == t.resident ||
            (t.copilot != address(0) && arbiter == t.copilot) ||
            _isPayer[id][pro] ||
            _isPayer[id][arbiter]
        ) {
            revert InvalidRoleSeparation();
        }

        uint256 total = visitFee + repairAmount;
        if (total == 0) revert ZeroAmount();

        if (total > pettyCap) {
            bytes32 q0 = quoteHashes[0];
            bytes32 q1 = quoteHashes[1];
            bytes32 q2 = quoteHashes[2];
            if (q0 == bytes32(0) || q1 == bytes32(0) || q2 == bytes32(0)) {
                revert QuotesRequired();
            }
            if (q0 == q1 || q1 == q2 || q0 == q2) {
                revert DuplicateQuote();
            }
        }

        uint256 round = t.bookingRound;
        BookingRound storage r = _rounds[id][round];
        r.pro = pro;
        r.arbiter = arbiter;
        r.visitFee = visitFee;
        r.repairAmount = repairAmount;
        r.startHash = startHash;
        r.quoteHashes = quoteHashes;
        r.repairState = RepairState.Escrowed;

        uint64 nowTs = uint64(block.timestamp);
        if (msg.value == 0) {
            t.status = Status.FUNDING;
            r.fundDeadline = nowTs + fundTimeout;
        } else if (t.payers.length == 1 && msg.sender == t.payers[0]) {
            if (msg.value > total) revert Overpayment();
            if (msg.value != total) revert UnexpectedValue();
            _contributions[id][round][msg.sender] = total;
            r.fundedAmount = total;
            t.status = Status.BOOKED;
            r.startDeadline = nowTs + startTimeout;
        } else {
            revert UnexpectedValue();
        }

        emit TicketBooked(
            id,
            round,
            pro,
            arbiter,
            visitFee,
            repairAmount,
            t.status,
            startHash,
            quoteHashes
        );
    }

    /**
     * @notice Funds the caller's share for the current booking round.
     */
    function fund(uint256 id) external payable {
        _fund(id, _requireTicket(id).bookingRound);
    }

    /**
     * @notice Front-run-safe variant that reverts if `bookingRound` changed while tx was in flight.
     */
    function fundRound(uint256 id, uint256 expectedRound) external payable {
        _fund(id, expectedRound);
    }

    /**
     * @notice Provider confirms arrival with the 32-byte QR secret, unlocking `visitFee` via pull payment.
     */
    function start(uint256 id, bytes32 secret) external {
        Ticket storage t = _requireTicket(id);
        if (t.status != Status.BOOKED) revert InvalidStatus();
        uint256 round = t.bookingRound;
        BookingRound storage r = _rounds[id][round];
        if (msg.sender != r.pro) revert Unauthorized();
        if (block.timestamp > r.startDeadline) revert DeadlinePassed();
        if (keccak256(abi.encodePacked(id, secret)) != r.startHash) {
            revert InvalidSecret();
        }

        t.status = Status.WORKING;
        r.resolveDeadline = uint64(block.timestamp) + resolveTimeout;

        if (r.visitFee > 0) {
            pendingWithdrawals[r.pro] += r.visitFee;
        }

        emit TicketStarted(id, round, r.pro, r.visitFee, r.resolveDeadline);
    }

    /**
     * @notice Provider submits repaired-part photo hash (no room videos) and marks RESOLVED.
     */
    function resolve(uint256 id, bytes32 proofHash) external {
        Ticket storage t = _requireTicket(id);
        if (t.status != Status.WORKING) revert InvalidStatus();
        uint256 round = t.bookingRound;
        BookingRound storage r = _rounds[id][round];
        if (msg.sender != r.pro) revert Unauthorized();
        if (block.timestamp > r.resolveDeadline) revert DeadlinePassed();
        if (proofHash == bytes32(0)) revert InvalidProof();

        t.status = Status.RESOLVED;
        r.lastProofHash = proofHash;
        r.confirmDeadline = uint64(block.timestamp) + confirmTimeout;

        emit TicketResolved(id, round, r.pro, proofHash, r.confirmDeadline);
    }

    /**
     * @notice Only resident or assigned copilot may close a ticket. Admin, RWA, arbiter, and timers cannot.
     */
    function confirm(uint256 id) external {
        Ticket storage t = _requireTicket(id);
        _requireResidentOrCopilot(t);
        if (t.status != Status.RESOLVED) revert InvalidStatus();

        uint256 round = t.bookingRound;
        BookingRound storage r = _rounds[id][round];
        uint64 nowTs = uint64(block.timestamp);

        t.status = Status.CLOSED;
        r.closedAt = nowTs;
        r.warrantyDeadline = nowTs + warrantyTimeout;

        uint256 payout;
        bool paidNow;
        if (r.repairState == RepairState.Escrowed) {
            r.repairState = RepairState.Paid;
            payout = r.repairAmount;
            paidNow = true;
            if (payout > 0) {
                pendingWithdrawals[r.pro] += payout;
            }
        }

        emit TicketConfirmed(id, round, msg.sender, payout, paidNow, r.warrantyDeadline);
    }

    /**
     * @notice Reopens a RESOLVED ticket (unbounded) or a CLOSED ticket within warranty.
     *         Original `raisedAt` is never reset; `roundReopenCount` and `totalReopenCount` increment.
     */
    function reopen(uint256 id, bytes32 reasonHash) external {
        Ticket storage t = _requireTicket(id);
        _requireResidentOrCopilot(t);
        if (reasonHash == bytes32(0)) revert InvalidProof();

        uint256 round = t.bookingRound;
        BookingRound storage r = _rounds[id][round];
        if (t.status == Status.CLOSED) {
            if (block.timestamp > r.warrantyDeadline) revert WarrantyExpired();
        } else if (t.status != Status.RESOLVED) {
            revert InvalidStatus();
        }

        t.status = Status.WORKING;
        r.confirmDeadline = 0;
        r.resolveDeadline = uint64(block.timestamp) + resolveTimeout;
        r.lastReasonHash = reasonHash;
        r.roundReopenCount += 1;
        t.totalReopenCount += 1;

        emit TicketReopened(
            id,
            round,
            msg.sender,
            reasonHash,
            r.roundReopenCount,
            t.totalReopenCount,
            r.resolveDeadline
        );
    }

    /**
     * @notice Three-stage safety refund (permissionless; funds only ever return to original payers):
     *         Stage 0 (FUNDING, after fundDeadline): exact contribution refund -> OPEN.
     *         Stage 1 (BOOKED, after startDeadline): visitFee + repairAmount exact refund -> OPEN.
     *         Stage 2 (WORKING, after resolveDeadline): repairAmount pro-rata if Escrowed (0 if Paid/Settled) -> OPEN.
     */
    function refund(uint256 id) external {
        Ticket storage t = _requireTicket(id);
        uint256 round = t.bookingRound;
        BookingRound storage r = _rounds[id][round];
        Status st = t.status;

        uint8 stage;
        uint256 totalRefunded;

        if (st == Status.FUNDING) {
            if (block.timestamp <= r.fundDeadline) revert DeadlineNotReached();
            stage = 0;
            r.repairState = RepairState.Refunded;
            totalRefunded = _refundExactContributions(id, round, t.payers);
        } else if (st == Status.BOOKED) {
            if (block.timestamp <= r.startDeadline) revert DeadlineNotReached();
            stage = 1;
            r.repairState = RepairState.Refunded;
            totalRefunded = _refundExactContributions(id, round, t.payers);
        } else if (st == Status.WORKING) {
            if (block.timestamp <= r.resolveDeadline) revert DeadlineNotReached();
            stage = 2;
            if (r.repairState == RepairState.Escrowed) {
                r.repairState = RepairState.Refunded;
                totalRefunded = _distributeProRata(t.payers, t.shares, r.repairAmount);
            }
        } else {
            revert InvalidStatus();
        }

        t.status = Status.OPEN;
        t.bookingRound = round + 1;

        emit TicketRefunded(id, round, stage, totalRefunded);
    }

    /**
     * @notice Allows provider to claim escrowed repairAmount after resident silence past confirmDeadline.
     *         Status stays RESOLVED ("awaiting your say") and never auto-closes.
     *         Blocked once `roundReopenCount >= 2` so arbiter settlement cannot be bypassed.
     */
    function claim(uint256 id) external {
        Ticket storage t = _requireTicket(id);
        if (t.status != Status.RESOLVED) revert InvalidStatus();

        uint256 round = t.bookingRound;
        BookingRound storage r = _rounds[id][round];
        if (msg.sender != r.pro) revert Unauthorized();
        if (block.timestamp <= r.confirmDeadline) revert DeadlineNotReached();
        if (r.roundReopenCount >= 2) revert DisputeLocked();
        if (r.repairState != RepairState.Escrowed) revert AlreadyDisbursed();

        r.repairState = RepairState.Paid;
        if (r.repairAmount > 0) {
            pendingWithdrawals[r.pro] += r.repairAmount;
        }

        emit TicketClaimed(id, round, r.pro, r.repairAmount);
    }

    /**
     * @notice Arbiter splits held repairAmount after at least 2 reopens in the current round.
     *         Never sets ticket status to CLOSED.
     */
    function settle(uint256 id, uint256 proShareBps) external {
        Ticket storage t = _requireTicket(id);
        if (t.status != Status.WORKING && t.status != Status.RESOLVED) {
            revert InvalidStatus();
        }
        uint256 round = t.bookingRound;
        BookingRound storage r = _rounds[id][round];
        if (msg.sender != r.arbiter) revert Unauthorized();
        if (r.roundReopenCount < 2) revert ReopenCountTooLow();
        if (proShareBps > BPS_DENOMINATOR) revert BpsOutOfRange();
        if (r.repairState != RepairState.Escrowed) revert AlreadyDisbursed();

        r.repairState = RepairState.Settled;
        uint256 proAmount = (r.repairAmount * proShareBps) / BPS_DENOMINATOR;
        uint256 payerPool = r.repairAmount - proAmount;

        if (proAmount > 0) {
            pendingWithdrawals[r.pro] += proAmount;
        }
        if (payerPool > 0) {
            _distributeProRata(t.payers, t.shares, payerPool);
        }

        emit TicketSettled(id, round, msg.sender, proShareBps, proAmount, payerPool);
    }

    /**
     * @notice Pull-payment withdrawal using CEI and dynamic gas forwarding (safe under Glamsterdam EIP-8037).
     */
    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        pendingWithdrawals[msg.sender] = 0;

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit Withdrawn(msg.sender, amount);
    }

    /**
     * @notice Stamps an immutable document/photo hash under `msg.sender`.
     */
    function stamp(bytes32 docHash) external {
        if (docHash == bytes32(0)) revert InvalidProof();
        if (_vaultStampedAt[msg.sender][docHash] != 0) revert AlreadyStamped();

        uint64 ts = uint64(block.timestamp);
        _vaultStampedAt[msg.sender][docHash] = ts;
        emit DocumentStamped(msg.sender, docHash, ts);
    }

    /**
     * @notice Records a cosign timestamp keyed by `(tenant, docHash, msg.sender)` so strangers
     *         cannot block the intended landlord from co-signing.
     */
    function cosign(address tenant, bytes32 docHash) external {
        if (tenant == address(0)) revert ZeroAddress();
        if (docHash == bytes32(0)) revert InvalidProof();
        if (msg.sender == tenant) revert InvalidRoleSeparation();
        if (_vaultStampedAt[tenant][docHash] == 0) revert DocumentNotFound();
        if (_vaultCosignedAt[tenant][docHash][msg.sender] != 0) revert AlreadyCosigned();

        uint64 ts = uint64(block.timestamp);
        _vaultCosignedAt[tenant][docHash][msg.sender] = ts;
        emit DocumentCosigned(tenant, msg.sender, docHash, ts);
    }

    function getTicketCore(uint256 id) external view returns (TicketCoreView memory viewData) {
        Ticket storage t = _requireTicket(id);
        uint256 round = t.bookingRound;
        BookingRound storage r = _rounds[id][round];

        viewData = TicketCoreView({
            id: id,
            resident: t.resident,
            copilot: t.copilot,
            status: t.status,
            repairState: r.repairState,
            bookingRound: round,
            raisedAt: t.raisedAt,
            totalReopenCount: t.totalReopenCount,
            roundReopenCount: r.roundReopenCount,
            pro: r.pro,
            arbiter: r.arbiter,
            visitFee: r.visitFee,
            repairAmount: r.repairAmount,
            fundedAmount: r.fundedAmount,
            fundDeadline: r.fundDeadline,
            startDeadline: r.startDeadline,
            resolveDeadline: r.resolveDeadline,
            confirmDeadline: r.confirmDeadline,
            closedAt: r.closedAt,
            warrantyDeadline: r.warrantyDeadline,
            startHash: r.startHash,
            lastProofHash: r.lastProofHash,
            lastReasonHash: r.lastReasonHash
        });
    }

    function getTicketPayers(
        uint256 id
    ) external view returns (address[] memory payers, uint256[] memory shares) {
        Ticket storage t = _requireTicket(id);
        return (t.payers, t.shares);
    }

    function getTicketQuotes(uint256 id) external view returns (bytes32[3] memory quoteHashes) {
        Ticket storage t = _requireTicket(id);
        return _rounds[id][t.bookingRound].quoteHashes;
    }

    function getContribution(uint256 id, address payer) external view returns (uint256) {
        Ticket storage t = _requireTicket(id);
        return _contributions[id][t.bookingRound][payer];
    }

    function getContributionForRound(
        uint256 id,
        uint256 round,
        address payer
    ) external view returns (uint256) {
        _requireTicket(id);
        return _contributions[id][round][payer];
    }

    function getPayerOwed(uint256 id, address payer) external view returns (uint256) {
        Ticket storage t = _requireTicket(id);
        if (t.status == Status.OPEN || !_isPayer[id][payer]) return 0;

        BookingRound storage r = _rounds[id][t.bookingRound];
        uint256 total = r.visitFee + r.repairAmount;
        uint256 idx = _payerIndexPlusOne[id][payer] - 1;
        return _owedForIndex(t.shares, idx, total);
    }

    function verifyDoc(address owner, bytes32 docHash) external view returns (uint64 stampedAt) {
        return _vaultStampedAt[owner][docHash];
    }

    function verifyCosign(
        address owner,
        bytes32 docHash,
        address cosigner
    ) external view returns (uint64 cosignedAt) {
        return _vaultCosignedAt[owner][docHash][cosigner];
    }

    function _fund(uint256 id, uint256 expectedRound) private {
        Ticket storage t = _requireTicket(id);
        if (t.status != Status.FUNDING) revert InvalidStatus();
        uint256 round = t.bookingRound;
        if (round != expectedRound) revert RoundMismatch();
        if (!_isPayer[id][msg.sender]) revert NotAPayer();
        if (msg.value == 0) revert ZeroAmount();

        BookingRound storage r = _rounds[id][round];
        uint256 total = r.visitFee + r.repairAmount;
        uint256 idx = _payerIndexPlusOne[id][msg.sender] - 1;
        uint256 owed = _owedForIndex(t.shares, idx, total);
        uint256 already = _contributions[id][round][msg.sender];

        if (already >= owed) revert AlreadyFunded();
        if (already + msg.value > owed) revert Overpayment();

        _contributions[id][round][msg.sender] = already + msg.value;
        r.fundedAmount += msg.value;

        bool unlocked;
        if (r.fundedAmount == total) {
            t.status = Status.BOOKED;
            r.startDeadline = uint64(block.timestamp) + startTimeout;
            unlocked = true;
        }

        emit TicketFunded(id, round, msg.sender, msg.value, r.fundedAmount, total, unlocked);
    }

    function _refundExactContributions(
        uint256 id,
        uint256 round,
        address[] storage payers
    ) private returns (uint256 totalRefunded) {
        uint256 len = payers.length;
        for (uint256 i = 0; i < len; ++i) {
            address payer = payers[i];
            uint256 contrib = _contributions[id][round][payer];
            if (contrib > 0) {
                pendingWithdrawals[payer] += contrib;
                totalRefunded += contrib;
            }
        }
    }

    function _distributeProRata(
        address[] storage payers,
        uint256[] storage shares,
        uint256 pool
    ) private returns (uint256 distributed) {
        if (pool == 0) return 0;
        uint256 len = payers.length;
        for (uint256 i = 0; i < len; ++i) {
            uint256 cut = (i == len - 1)
                ? pool - distributed
                : (pool * shares[i]) / BPS_DENOMINATOR;
            if (cut > 0) {
                pendingWithdrawals[payers[i]] += cut;
                distributed += cut;
            }
        }
    }

    function _owedForIndex(
        uint256[] storage shares,
        uint256 idx,
        uint256 total
    ) private view returns (uint256) {
        uint256 len = shares.length;
        if (idx < len - 1) {
            return (total * shares[idx]) / BPS_DENOMINATOR;
        }
        uint256 running;
        for (uint256 i = 0; i < len - 1; ++i) {
            running += (total * shares[i]) / BPS_DENOMINATOR;
        }
        return total - running;
    }

    function _requireTicket(uint256 id) private view returns (Ticket storage) {
        if (id == 0 || id > ticketCount) revert TicketNotFound();
        return _tickets[id];
    }

    function _requireResidentOrCopilot(Ticket storage t) private view {
        if (msg.sender != t.resident && (t.copilot == address(0) || msg.sender != t.copilot)) {
            revert Unauthorized();
        }
    }
}
