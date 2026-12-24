// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IFixHuaWithdraw {
    function withdraw() external;
    function start(uint256 id, bytes32 secret) external;
}

/**
 * @title ReentrancyAttacker
 * @notice Test-only helper used by test/FixHua.ts to verify withdraw() reentrancy guard.
 */
contract ReentrancyAttacker {
    IFixHuaWithdraw public immutable escrow;
    uint256 public reenterCount;
    bool public reenterSucceeded;

    constructor(address _escrow) {
        escrow = IFixHuaWithdraw(_escrow);
    }

    function triggerStart(uint256 id, bytes32 secret) external {
        escrow.start(id, secret);
    }

    function attack() external {
        escrow.withdraw();
    }

    receive() external payable {
        if (reenterCount == 0) {
            reenterCount += 1;
            (bool ok, ) = address(escrow).call(abi.encodeCall(IFixHuaWithdraw.withdraw, ()));
            reenterSucceeded = ok;
        }
    }
}

/**
 * @title RevertingReceiver
 * @notice Test-only helper that always rejects ETH to verify TransferFailed on withdraw().
 */
contract RevertingReceiver {
    IFixHuaWithdraw public immutable escrow;

    constructor(address _escrow) {
        escrow = IFixHuaWithdraw(_escrow);
    }

    function triggerStart(uint256 id, bytes32 secret) external {
        escrow.start(id, secret);
    }

    function attemptWithdraw() external {
        escrow.withdraw();
    }

    receive() external payable {
        revert("Rejecting ETH");
    }
}
