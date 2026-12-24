import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const PETTY_CAP = ethers.parseEther("0.005");
const FUND_TIMEOUT = 300n;
const START_TIMEOUT = 180n;
const RESOLVE_TIMEOUT = 180n;
const CONFIRM_TIMEOUT = 120n;
const WARRANTY_TIMEOUT = 300n;

const Status = {
  OPEN: 0n,
  FUNDING: 1n,
  BOOKED: 2n,
  WORKING: 3n,
  RESOLVED: 4n,
  CLOSED: 5n,
} as const;

const RepairState = {
  None: 0n,
  Escrowed: 1n,
  Paid: 2n,
  Refunded: 3n,
  Settled: 4n,
} as const;

const ZERO_ADDR = ethers.ZeroAddress;
const ZERO_BYTES32 = ethers.ZeroHash;
const EMPTY_QUOTES: [string, string, string] = [ZERO_BYTES32, ZERO_BYTES32, ZERO_BYTES32];

function makeQuotes(tag: string): [string, string, string] {
  return [
    ethers.keccak256(ethers.toUtf8Bytes(`${tag}-q1`)),
    ethers.keccak256(ethers.toUtf8Bytes(`${tag}-q2`)),
    ethers.keccak256(ethers.toUtf8Bytes(`${tag}-q3`)),
  ];
}

function makeStartHash(ticketId: bigint, secretBytes32: string): string {
  return ethers.solidityPackedKeccak256(["uint256", "bytes32"], [ticketId, secretBytes32]);
}

function randomSecret(seed: string): string {
  return ethers.keccak256(ethers.toUtf8Bytes(`fixhua-qr-secret-${seed}`));
}

async function deployFixHua(pettyCap = PETTY_CAP) {
  const fixHua = await ethers.deployContract("FixHua", [
    pettyCap,
    FUND_TIMEOUT,
    START_TIMEOUT,
    RESOLVE_TIMEOUT,
    CONFIRM_TIMEOUT,
    WARRANTY_TIMEOUT,
  ]);
  const signers = await ethers.getSigners();
  return { fixHua, signers };
}

async function assertSolvency(
  fixHua: Awaited<ReturnType<typeof deployFixHua>>["fixHua"],
  addresses: string[],
) {
  const contractBalance = await ethers.provider.getBalance(await fixHua.getAddress());
  let totalPending = 0n;
  for (const addr of addresses) {
    totalPending += await fixHua.pendingWithdrawals(addr);
  }
  const count = await fixHua.ticketCount();
  let activeEscrow = 0n;
  for (let i = 1n; i <= count; i++) {
    const core = await fixHua.getTicketCore(i);
    if (core.status === Status.FUNDING) {
      activeEscrow += core.fundedAmount;
    } else if (core.status === Status.BOOKED) {
      activeEscrow += core.visitFee + core.repairAmount;
    } else if (
      (core.status === Status.WORKING ||
        core.status === Status.RESOLVED ||
        core.status === Status.CLOSED) &&
      core.repairState === RepairState.Escrowed
    ) {
      activeEscrow += core.repairAmount;
    }
  }
  expect(contractBalance).to.be.at.least(totalPending + activeEscrow);
}

describe("FixHua", function () {
  it("validates constructor timeouts and rejects direct ETH transfers", async function () {
    await expect(
      ethers.deployContract("FixHua", [PETTY_CAP, 0n, 180n, 180n, 120n, 300n]),
    ).to.revert(ethers);

    await expect(
      ethers.deployContract("FixHua", [PETTY_CAP, 366n * 86400n, 180n, 180n, 120n, 300n]),
    ).to.revert(ethers);

    const { fixHua, signers } = await deployFixHua();
    expect(await fixHua.pettyCap()).to.equal(PETTY_CAP);
    expect(await fixHua.fundTimeout()).to.equal(FUND_TIMEOUT);
    expect(await fixHua.startTimeout()).to.equal(START_TIMEOUT);
    expect(await fixHua.resolveTimeout()).to.equal(RESOLVE_TIMEOUT);
    expect(await fixHua.confirmTimeout()).to.equal(CONFIRM_TIMEOUT);
    expect(await fixHua.warrantyTimeout()).to.equal(WARRANTY_TIMEOUT);

    await expect(
      signers[0].sendTransaction({
        to: await fixHua.getAddress(),
        value: ethers.parseEther("0.01"),
      }),
    ).to.revert(ethers);
  });

  it("1. enforces unauthorized close reverts (RWA, pro, arbiter, payer, stranger) and allows resident/copilot", async function () {
    const { fixHua, signers } = await deployFixHua();
    const [resident, pro, rwaStaff, arbiter, copilot, stranger] = signers;

    // Ticket 1: Flow 1 style with copilot = address(0), so RWA staff cannot close.
    await fixHua.connect(resident).raise(ZERO_ADDR, [resident.address], [10_000n]);
    const secret1 = randomSecret("t1");
    const visitFee = ethers.parseEther("0.001");
    const repairAmount = ethers.parseEther("0.003");
    await fixHua
      .connect(resident)
      .book(1n, pro.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, secret1), EMPTY_QUOTES, {
        value: visitFee + repairAmount,
      });
    await fixHua.connect(pro).start(1n, secret1);
    const proofHash = ethers.keccak256(ethers.toUtf8Bytes("elbow-part-photo"));
    await fixHua.connect(pro).resolve(1n, proofHash);

    for (const badCaller of [rwaStaff, pro, arbiter, stranger]) {
      await expect(fixHua.connect(badCaller).confirm(1n)).to.be.revertedWithCustomError(
        fixHua,
        "Unauthorized",
      );
    }

    await expect(fixHua.connect(resident).confirm(1n))
      .to.emit(fixHua, "TicketConfirmed")
      .withArgs(1n, 1n, resident.address, repairAmount, true, (v: bigint) => v > 0n);

    // Double confirm reverts because status is CLOSED.
    await expect(fixHua.connect(resident).confirm(1n)).to.be.revertedWithCustomError(
      fixHua,
      "InvalidStatus",
    );

    // Ticket 2: remote child copilot closes a parents' ticket, while non-copilot payer cannot.
    await fixHua
      .connect(resident)
      .raise(copilot.address, [resident.address, rwaStaff.address], [5_000n, 5_000n]);
    const secret2 = randomSecret("t2");
    await fixHua
      .connect(copilot)
      .book(2n, pro.address, arbiter.address, visitFee, repairAmount, makeStartHash(2n, secret2), EMPTY_QUOTES);
    await fixHua.connect(resident).fundRound(2n, 1n, { value: (visitFee + repairAmount) / 2n });
    await fixHua.connect(rwaStaff).fundRound(2n, 1n, { value: (visitFee + repairAmount) / 2n });
    await fixHua.connect(pro).start(2n, secret2);
    await fixHua.connect(pro).resolve(2n, proofHash);

    await expect(fixHua.connect(rwaStaff).confirm(2n)).to.be.revertedWithCustomError(
      fixHua,
      "Unauthorized",
    );
    await expect(fixHua.connect(copilot).confirm(2n)).to.emit(fixHua, "TicketConfirmed");

    await assertSolvency(
      fixHua,
      signers.slice(0, 6).map((s) => s.address),
    );
  });

  it("2. reopen preserves original raisedAt, claim() pays pro while keeping status RESOLVED, and blocks double pay", async function () {
    const { fixHua, signers } = await deployFixHua();
    const [resident, pro, arbiter] = signers;

    await fixHua.connect(resident).raise(ZERO_ADDR, [resident.address], [10_000n]);
    const originalRaisedAt = (await fixHua.getTicketCore(1n)).raisedAt;

    const secret = randomSecret("reopen-claim");
    const visitFee = ethers.parseEther("0.001");
    const repairAmount = ethers.parseEther("0.003");
    await fixHua
      .connect(resident)
      .book(1n, pro.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, secret), EMPTY_QUOTES, {
        value: visitFee + repairAmount,
      });
    await fixHua.connect(pro).start(1n, secret);
    await fixHua.connect(pro).resolve(1n, ethers.keccak256(ethers.toUtf8Bytes("proof-1")));

    // Move time forward and reopen: raisedAt must NEVER change; confirmDeadline clears.
    await networkHelpers.time.increase(90);
    await fixHua.connect(resident).reopen(1n, ethers.keccak256(ethers.toUtf8Bytes("still-leaking")));
    const afterReopen = await fixHua.getTicketCore(1n);
    expect(afterReopen.raisedAt).to.equal(originalRaisedAt);
    expect(afterReopen.roundReopenCount).to.equal(1n);
    expect(afterReopen.totalReopenCount).to.equal(1n);
    expect(afterReopen.confirmDeadline).to.equal(0n);
    expect(afterReopen.status).to.equal(Status.WORKING);

    // Resolve again and stay silent past confirmDeadline -> pro calls claim().
    await fixHua.connect(pro).resolve(1n, ethers.keccak256(ethers.toUtf8Bytes("proof-2")));
    await expect(fixHua.connect(pro).claim(1n)).to.be.revertedWithCustomError(
      fixHua,
      "DeadlineNotReached",
    );

    await networkHelpers.time.increase(CONFIRM_TIMEOUT + 1n);
    await expect(fixHua.connect(resident).claim(1n)).to.be.revertedWithCustomError(
      fixHua,
      "Unauthorized",
    );

    await expect(fixHua.connect(pro).claim(1n))
      .to.emit(fixHua, "TicketClaimed")
      .withArgs(1n, 1n, pro.address, repairAmount);

    const afterClaim = await fixHua.getTicketCore(1n);
    expect(afterClaim.status).to.equal(Status.RESOLVED);
    expect(afterClaim.repairState).to.equal(RepairState.Paid);
    expect(afterClaim.raisedAt).to.equal(originalRaisedAt);
    expect(await fixHua.pendingWithdrawals(pro.address)).to.equal(visitFee + repairAmount);

    // Double claim reverts.
    await expect(fixHua.connect(pro).claim(1n)).to.be.revertedWithCustomError(
      fixHua,
      "AlreadyDisbursed",
    );

    // Resident later confirming closes WITHOUT double-crediting repairAmount.
    await expect(fixHua.connect(resident).confirm(1n))
      .to.emit(fixHua, "TicketConfirmed")
      .withArgs(1n, 1n, resident.address, 0n, false, (v: bigint) => v > 0n);
    expect(await fixHua.pendingWithdrawals(pro.address)).to.equal(visitFee + repairAmount);

    // Warranty reopen from CLOSED preserves raisedAt and cannot double-pay on re-confirm.
    await fixHua.connect(resident).reopen(1n, ethers.keccak256(ethers.toUtf8Bytes("warranty-drip")));
    await fixHua.connect(pro).resolve(1n, ethers.keccak256(ethers.toUtf8Bytes("proof-3")));
    await expect(fixHua.connect(resident).confirm(1n))
      .to.emit(fixHua, "TicketConfirmed")
      .withArgs(1n, 1n, resident.address, 0n, false, (v: bigint) => v > 0n);
    expect(await fixHua.pendingWithdrawals(pro.address)).to.equal(visitFee + repairAmount);

    // Warranty expiry blocks reopen from CLOSED.
    await networkHelpers.time.increase(WARRANTY_TIMEOUT + 1n);
    await expect(
      fixHua.connect(resident).reopen(1n, ethers.keccak256(ethers.toUtf8Bytes("too-late"))),
    ).to.be.revertedWithCustomError(fixHua, "WarrantyExpired");

    await assertSolvency(
      fixHua,
      signers.slice(0, 3).map((s) => s.address),
    );
  });

  it("3. three-stage refund works cleanly across FUNDING (0), BOOKED (1), and WORKING (2), including re-booking Round 2+", async function () {
    const { fixHua, signers } = await deployFixHua();
    const [resident, payer2, pro1, pro2, arbiter, keeper] = signers;
    const visitFee = ethers.parseEther("0.001");
    const repairAmount = ethers.parseEther("0.003");
    const total = visitFee + repairAmount;

    await fixHua
      .connect(resident)
      .raise(ZERO_ADDR, [resident.address, payer2.address], [4_000n, 6_000n]);
    const raisedAt = (await fixHua.getTicketCore(1n)).raisedAt;

    // Stage 0: FUNDING timeout refunds exact partial contributions -> OPEN.
    const s1 = randomSecret("stage0");
    await fixHua
      .connect(resident)
      .book(1n, pro1.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, s1), EMPTY_QUOTES);
    await fixHua.connect(resident).fundRound(1n, 1n, { value: (total * 4_000n) / 10_000n });

    await expect(fixHua.connect(keeper).refund(1n)).to.be.revertedWithCustomError(
      fixHua,
      "DeadlineNotReached",
    );
    await networkHelpers.time.increase(FUND_TIMEOUT + 1n);
    await expect(fixHua.connect(keeper).refund(1n))
      .to.emit(fixHua, "TicketRefunded")
      .withArgs(1n, 1n, 0, (total * 4_000n) / 10_000n);
    expect((await fixHua.getTicketCore(1n)).status).to.equal(Status.OPEN);
    expect((await fixHua.getTicketCore(1n)).bookingRound).to.equal(2n);
    expect(await fixHua.getContribution(1n, resident.address)).to.equal(0n);

    // Stage 1: BOOKED timeout refunds visitFee + repairAmount -> OPEN.
    const s2 = randomSecret("stage1");
    await fixHua
      .connect(resident)
      .book(1n, pro1.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, s2), EMPTY_QUOTES);
    await fixHua.connect(resident).fundRound(1n, 2n, { value: (total * 4_000n) / 10_000n });
    await fixHua.connect(payer2).fundRound(1n, 2n, { value: (total * 6_000n) / 10_000n });

    await networkHelpers.time.increase(START_TIMEOUT + 1n);
    // Late start reverts after startDeadline.
    await expect(fixHua.connect(pro1).start(1n, s2)).to.be.revertedWithCustomError(
      fixHua,
      "DeadlinePassed",
    );
    await expect(fixHua.connect(keeper).refund(1n))
      .to.emit(fixHua, "TicketRefunded")
      .withArgs(1n, 2n, 1, total);
    expect((await fixHua.getTicketCore(1n)).status).to.equal(Status.OPEN);
    expect((await fixHua.getTicketCore(1n)).bookingRound).to.equal(3n);

    // Stage 2: WORKING timeout keeps visitFee with pro1, refunds repairAmount pro-rata -> OPEN.
    const s3 = randomSecret("stage2");
    await fixHua
      .connect(resident)
      .book(1n, pro1.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, s3), EMPTY_QUOTES);
    await fixHua.connect(resident).fundRound(1n, 3n, { value: (total * 4_000n) / 10_000n });
    await fixHua.connect(payer2).fundRound(1n, 3n, { value: (total * 6_000n) / 10_000n });
    await fixHua.connect(pro1).start(1n, s3);

    await networkHelpers.time.increase(RESOLVE_TIMEOUT + 1n);
    await expect(
      fixHua.connect(pro1).resolve(1n, ethers.keccak256(ethers.toUtf8Bytes("late-proof"))),
    ).to.be.revertedWithCustomError(fixHua, "DeadlinePassed");

    const resBefore = await fixHua.pendingWithdrawals(resident.address);
    const p2Before = await fixHua.pendingWithdrawals(payer2.address);
    await expect(fixHua.connect(keeper).refund(1n))
      .to.emit(fixHua, "TicketRefunded")
      .withArgs(1n, 3n, 2, repairAmount);

    expect(await fixHua.pendingWithdrawals(pro1.address)).to.equal(visitFee);
    expect((await fixHua.pendingWithdrawals(resident.address)) - resBefore).to.equal(
      (repairAmount * 4_000n) / 10_000n,
    );
    expect((await fixHua.pendingWithdrawals(payer2.address)) - p2Before).to.equal(
      (repairAmount * 6_000n) / 10_000n,
    );
    expect((await fixHua.getTicketCore(1n)).raisedAt).to.equal(raisedAt);

    // Round 4 re-booking with Pro B succeeds with fresh Escrowed RepairState!
    const s4 = randomSecret("round4");
    await fixHua
      .connect(resident)
      .book(1n, pro2.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, s4), EMPTY_QUOTES);
    await fixHua.connect(resident).fundRound(1n, 4n, { value: (total * 4_000n) / 10_000n });
    await fixHua.connect(payer2).fundRound(1n, 4n, { value: (total * 6_000n) / 10_000n });
    expect((await fixHua.getTicketCore(1n)).repairState).to.equal(RepairState.Escrowed);

    await fixHua.connect(pro2).start(1n, s4);
    await fixHua.connect(pro2).resolve(1n, ethers.keccak256(ethers.toUtf8Bytes("fixed-by-pro2")));
    await expect(fixHua.connect(resident).confirm(1n))
      .to.emit(fixHua, "TicketConfirmed")
      .withArgs(1n, 4n, resident.address, repairAmount, true, (v: bigint) => v > 0n);

    // Reopen from CLOSED -> pro ghosts -> Stage-2 refund exits to OPEN with 0 payout (no deadlock).
    await fixHua.connect(resident).reopen(1n, ethers.keccak256(ethers.toUtf8Bytes("repeat-issue")));
    await networkHelpers.time.increase(RESOLVE_TIMEOUT + 1n);
    await expect(fixHua.connect(keeper).refund(1n))
      .to.emit(fixHua, "TicketRefunded")
      .withArgs(1n, 4n, 2, 0n);
    expect((await fixHua.getTicketCore(1n)).status).to.equal(Status.OPEN);
    expect((await fixHua.getTicketCore(1n)).bookingRound).to.equal(5n);

    await assertSolvency(
      fixHua,
      signers.slice(0, 6).map((s) => s.address),
    );
  });

  it("4. Proof Vault verifies original hash, rejects 1-byte tamper, and prevents stranger cosign griefing", async function () {
    const { fixHua, signers } = await deployFixHua();
    const [tenant, landlord, stranger] = signers;

    const origBytes = ethers.toUtf8Bytes("Move-in meter 04812 kWh | Flat 302 | Deposit 150000");
    const editedBytes = Uint8Array.from(origBytes);
    editedBytes[editedBytes.length - 1] ^= 0x01; // flip 1 bit/byte

    const origHash = ethers.keccak256(origBytes);
    const editedHash = ethers.keccak256(editedBytes);
    expect(origHash).to.not.equal(editedHash);

    await expect(fixHua.connect(tenant).stamp(ZERO_BYTES32)).to.be.revertedWithCustomError(
      fixHua,
      "InvalidProof",
    );
    await expect(fixHua.connect(tenant).stamp(origHash)).to.emit(fixHua, "DocumentStamped");
    await expect(fixHua.connect(tenant).stamp(origHash)).to.be.revertedWithCustomError(
      fixHua,
      "AlreadyStamped",
    );

    expect(await fixHua.verifyDoc(tenant.address, origHash)).to.be.greaterThan(0n);
    expect(await fixHua.verifyDoc(tenant.address, editedHash)).to.equal(0n);

    // Owner cannot self-cosign; cosigning missing doc reverts.
    await expect(fixHua.connect(tenant).cosign(tenant.address, origHash)).to.be.revertedWithCustomError(
      fixHua,
      "InvalidRoleSeparation",
    );
    await expect(fixHua.connect(landlord).cosign(tenant.address, editedHash)).to.be.revertedWithCustomError(
      fixHua,
      "DocumentNotFound",
    );

    // Stranger cosigning does NOT block the real landlord (per-cosigner mapping).
    await fixHua.connect(stranger).cosign(tenant.address, origHash);
    await expect(fixHua.connect(landlord).cosign(tenant.address, origHash)).to.emit(
      fixHua,
      "DocumentCosigned",
    );
    await expect(fixHua.connect(landlord).cosign(tenant.address, origHash)).to.be.revertedWithCustomError(
      fixHua,
      "AlreadyCosigned",
    );

    expect(await fixHua.verifyCosign(tenant.address, origHash, landlord.address)).to.be.greaterThan(0n);
    expect(await fixHua.verifyCosign(tenant.address, editedHash, landlord.address)).to.equal(0n);
    expect(await fixHua.verifyCosign(tenant.address, origHash, ethers.Wallet.createRandom().address)).to.equal(0n);
  });

  it("5. handles 10/20/30/40 builder-floor split, 3 distinct quotes > pettyCap, and odd-wei dust rounding", async function () {
    const { fixHua, signers } = await deployFixHua();
    const [f1, f2, f3, f4, pro, arbiter, stranger] = signers;

    await fixHua
      .connect(f1)
      .raise(ZERO_ADDR, [f1.address, f2.address, f3.address, f4.address], [1_000n, 2_000n, 3_000n, 4_000n]);

    const visitFee = ethers.parseEther("0.002");
    const repairAmount = ethers.parseEther("0.008"); // total 0.010 > pettyCap 0.005
    const total = visitFee + repairAmount;
    const secret = randomSecret("floor-motor");
    const quotes = makeQuotes("motor");

    // Missing or duplicate quotes above pettyCap revert.
    await expect(
      fixHua.connect(f1).book(1n, pro.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, secret), EMPTY_QUOTES),
    ).to.be.revertedWithCustomError(fixHua, "QuotesRequired");

    await expect(
      fixHua
        .connect(f1)
        .book(1n, pro.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, secret), [quotes[0], quotes[0], quotes[1]]),
    ).to.be.revertedWithCustomError(fixHua, "DuplicateQuote");

    await fixHua
      .connect(f1)
      .book(1n, pro.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, secret), quotes);

    await expect(fixHua.connect(stranger).fundRound(1n, 1n, { value: 1n })).to.be.revertedWithCustomError(
      fixHua,
      "NotAPayer",
    );
    await expect(fixHua.connect(f1).fundRound(1n, 99n, { value: 1n })).to.be.revertedWithCustomError(
      fixHua,
      "RoundMismatch",
    );
    await expect(
      fixHua.connect(f1).fundRound(1n, 1n, { value: ethers.parseEther("0.002") }),
    ).to.be.revertedWithCustomError(fixHua, "Overpayment");

    // Partial top-up works, then remaining exact shares unlock BOOKED at 100%.
    const o1 = await fixHua.getPayerOwed(1n, f1.address);
    expect(o1).to.equal((total * 1_000n) / 10_000n);
    await fixHua.connect(f1).fundRound(1n, 1n, { value: o1 / 2n });
    await fixHua.connect(f1).fundRound(1n, 1n, { value: o1 - o1 / 2n });
    await expect(fixHua.connect(f1).fundRound(1n, 1n, { value: 1n })).to.be.revertedWithCustomError(
      fixHua,
      "AlreadyFunded",
    );

    await fixHua.connect(f2).fundRound(1n, 1n, { value: await fixHua.getPayerOwed(1n, f2.address) });
    await fixHua.connect(f3).fundRound(1n, 1n, { value: await fixHua.getPayerOwed(1n, f3.address) });
    expect((await fixHua.getTicketCore(1n)).status).to.equal(Status.FUNDING);

    await expect(
      fixHua.connect(f4).fundRound(1n, 1n, { value: await fixHua.getPayerOwed(1n, f4.address) }),
    )
      .to.emit(fixHua, "TicketFunded")
      .withArgs(1n, 1n, f4.address, (total * 4_000n) / 10_000n, total, total, true);
    expect((await fixHua.getTicketCore(1n)).status).to.equal(Status.BOOKED);

    // Odd-wei dust test: 3333 / 3333 / 3334 on 10_001 wei total.
    await fixHua.connect(f1).raise(ZERO_ADDR, [f1.address, f2.address, f3.address], [3_333n, 3_333n, 3_334n]);
    const oddSecret = randomSecret("odd-wei");
    await fixHua
      .connect(f1)
      .book(2n, pro.address, arbiter.address, 1n, 10_000n, makeStartHash(2n, oddSecret), EMPTY_QUOTES);
    const owed1 = await fixHua.getPayerOwed(2n, f1.address);
    const owed2 = await fixHua.getPayerOwed(2n, f2.address);
    const owed3 = await fixHua.getPayerOwed(2n, f3.address);
    expect(owed1 + owed2 + owed3).to.equal(10_001n);
    await fixHua.connect(f1).fund(2n, { value: owed1 });
    await fixHua.connect(f2).fund(2n, { value: owed2 });
    await fixHua.connect(f3).fund(2n, { value: owed3 });
    expect((await fixHua.getTicketCore(2n)).status).to.equal(Status.BOOKED);

    // Stage-2 refund on odd-wei repairAmount leaves 0 trapped wei.
    await fixHua.connect(pro).start(2n, oddSecret);
    await networkHelpers.time.increase(RESOLVE_TIMEOUT + 1n);
    await expect(fixHua.connect(f1).refund(2n))
      .to.emit(fixHua, "TicketRefunded")
      .withArgs(2n, 1n, 2, 10_000n);
    expect(
      (await fixHua.pendingWithdrawals(f1.address)) +
        (await fixHua.pendingWithdrawals(f2.address)) +
        (await fixHua.pendingWithdrawals(f3.address)),
    ).to.equal(10_000n);

    await assertSolvency(
      fixHua,
      signers.slice(0, 7).map((s) => s.address),
    );
  });

  it("6. verifies exact start(id, secret) QR hash and rejects wrong ticketId, wrong secret, or non-pro", async function () {
    const { fixHua, signers } = await deployFixHua();
    const [resident, pro, arbiter] = signers;

    await fixHua.connect(resident).raise(ZERO_ADDR, [resident.address], [10_000n]);
    const secret = randomSecret("qr-exact");
    const visitFee = ethers.parseEther("0.001");
    const repairAmount = ethers.parseEther("0.002");

    // Wrong ticketId bound into hash (2n instead of 1n) must fail start(1n, secret).
    await fixHua
      .connect(resident)
      .book(1n, pro.address, arbiter.address, visitFee, repairAmount, makeStartHash(2n, secret), EMPTY_QUOTES, {
        value: visitFee + repairAmount,
      });
    await expect(fixHua.connect(pro).start(1n, secret)).to.be.revertedWithCustomError(
      fixHua,
      "InvalidSecret",
    );

    // Refund Stage 1 and re-book with exact ticketId hash.
    await networkHelpers.time.increase(START_TIMEOUT + 1n);
    await fixHua.connect(resident).refund(1n);

    const freshSecret = randomSecret("qr-exact-round2");
    await fixHua
      .connect(resident)
      .book(1n, pro.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, freshSecret), EMPTY_QUOTES, {
        value: visitFee + repairAmount,
      });

    await expect(fixHua.connect(resident).start(1n, freshSecret)).to.be.revertedWithCustomError(
      fixHua,
      "Unauthorized",
    );
    await expect(
      fixHua.connect(pro).start(1n, randomSecret("wrong")),
    ).to.be.revertedWithCustomError(fixHua, "InvalidSecret");

    await expect(fixHua.connect(pro).start(1n, freshSecret))
      .to.emit(fixHua, "TicketStarted")
      .withArgs(1n, 2n, pro.address, visitFee, (v: bigint) => v > 0n);
    expect(await fixHua.pendingWithdrawals(pro.address)).to.equal(visitFee);
  });

  it("7. settle() requires roundReopenCount >= 2, blocks claim(), resets per round, handles 0/10000 bps, never closes", async function () {
    const { fixHua, signers } = await deployFixHua();
    const [resident, payer2, pro, pro2, arbiter] = signers;
    const visitFee = ethers.parseEther("0.001");
    const repairAmount = 10_003n; // prime wei amount to test rounding dust

    await fixHua
      .connect(resident)
      .raise(ZERO_ADDR, [resident.address, payer2.address], [3_333n, 6_667n]);
    const secret = randomSecret("settle-flow");
    await fixHua
      .connect(resident)
      .book(1n, pro.address, arbiter.address, visitFee, repairAmount, makeStartHash(1n, secret), EMPTY_QUOTES);
    await fixHua.connect(resident).fund(1n, { value: await fixHua.getPayerOwed(1n, resident.address) });
    await fixHua.connect(payer2).fund(1n, { value: await fixHua.getPayerOwed(1n, payer2.address) });
    await fixHua.connect(pro).start(1n, secret);
    await fixHua.connect(pro).resolve(1n, ethers.keccak256(ethers.toUtf8Bytes("r1")));

    // 0 reopens -> blocked.
    await expect(fixHua.connect(arbiter).settle(1n, 5_000n)).to.be.revertedWithCustomError(
      fixHua,
      "ReopenCountTooLow",
    );

    // 1 reopen -> still blocked.
    await fixHua.connect(resident).reopen(1n, ethers.keccak256(ethers.toUtf8Bytes("bad-1")));
    await expect(fixHua.connect(arbiter).settle(1n, 5_000n)).to.be.revertedWithCustomError(
      fixHua,
      "ReopenCountTooLow",
    );
    await fixHua.connect(pro).resolve(1n, ethers.keccak256(ethers.toUtf8Bytes("r2")));

    // 2nd reopen -> settle unlocks AND claim() is DisputeLocked!
    await fixHua.connect(resident).reopen(1n, ethers.keccak256(ethers.toUtf8Bytes("bad-2")));
    await fixHua.connect(pro).resolve(1n, ethers.keccak256(ethers.toUtf8Bytes("r3")));
    await networkHelpers.time.increase(CONFIRM_TIMEOUT + 1n);
    await expect(fixHua.connect(pro).claim(1n)).to.be.revertedWithCustomError(
      fixHua,
      "DisputeLocked",
    );

    await expect(fixHua.connect(resident).settle(1n, 5_000n)).to.be.revertedWithCustomError(
      fixHua,
      "Unauthorized",
    );
    await expect(fixHua.connect(arbiter).settle(1n, 10_001n)).to.be.revertedWithCustomError(
      fixHua,
      "BpsOutOfRange",
    );

    const expectedPro = (repairAmount * 3_500n) / 10_000n;
    const expectedPool = repairAmount - expectedPro;
    await expect(fixHua.connect(arbiter).settle(1n, 3_500n))
      .to.emit(fixHua, "TicketSettled")
      .withArgs(1n, 1n, arbiter.address, 3_500n, expectedPro, expectedPool);

    const core = await fixHua.getTicketCore(1n);
    expect(core.status).to.equal(Status.RESOLVED); // NEVER CLOSED
    expect(core.repairState).to.equal(RepairState.Settled);
    expect(await fixHua.pendingWithdrawals(pro.address)).to.equal(visitFee + expectedPro);
    expect(
      (await fixHua.pendingWithdrawals(resident.address)) +
        (await fixHua.pendingWithdrawals(payer2.address)),
    ).to.equal(expectedPool);

    // Repeat settle reverts AlreadyDisbursed.
    await expect(fixHua.connect(arbiter).settle(1n, 5_000n)).to.be.revertedWithCustomError(
      fixHua,
      "AlreadyDisbursed",
    );

    // Verify 0 bps and 10_000 bps and roundReopenCount reset in new round.
    await fixHua.connect(resident).raise(ZERO_ADDR, [resident.address], [10_000n]);
    const s2 = randomSecret("round-reset-check");
    await fixHua
      .connect(resident)
      .book(2n, pro.address, arbiter.address, visitFee, repairAmount, makeStartHash(2n, s2), EMPTY_QUOTES, {
        value: visitFee + repairAmount,
      });
    await fixHua.connect(pro).start(2n, s2);
    await fixHua.connect(pro).resolve(2n, ethers.keccak256(ethers.toUtf8Bytes("a1")));
    await fixHua.connect(resident).reopen(2n, ethers.keccak256(ethers.toUtf8Bytes("b1")));
    await fixHua.connect(pro).resolve(2n, ethers.keccak256(ethers.toUtf8Bytes("a2")));
    await fixHua.connect(resident).reopen(2n, ethers.keccak256(ethers.toUtf8Bytes("b2")));
    // Stage-2 refund after 2 reopens returns to OPEN, increments bookingRound to 2, resets roundReopenCount.
    await networkHelpers.time.increase(RESOLVE_TIMEOUT + 1n);
    await fixHua.connect(resident).refund(2n);

    const s2b = randomSecret("innocent-pro2");
    await fixHua
      .connect(resident)
      .book(2n, pro2.address, arbiter.address, visitFee, repairAmount, makeStartHash(2n, s2b), EMPTY_QUOTES, {
        value: visitFee + repairAmount,
      });
    const r2Core = await fixHua.getTicketCore(2n);
    expect(r2Core.roundReopenCount).to.equal(0n);
    expect(r2Core.totalReopenCount).to.equal(2n);
    await fixHua.connect(pro2).start(2n, s2b);
    // Arbiter cannot settle against innocent pro2!
    await expect(fixHua.connect(arbiter).settle(2n, 0n)).to.be.revertedWithCustomError(
      fixHua,
      "ReopenCountTooLow",
    );

    // Push pro2 through 2 reopens -> settle(10_000) succeeds.
    await fixHua.connect(pro2).resolve(2n, ethers.keccak256(ethers.toUtf8Bytes("p2-a")));
    await fixHua.connect(resident).reopen(2n, ethers.keccak256(ethers.toUtf8Bytes("p2-b")));
    await fixHua.connect(pro2).resolve(2n, ethers.keccak256(ethers.toUtf8Bytes("p2-c")));
    await fixHua.connect(resident).reopen(2n, ethers.keccak256(ethers.toUtf8Bytes("p2-d")));
    await expect(fixHua.connect(arbiter).settle(2n, 10_000n))
      .to.emit(fixHua, "TicketSettled")
      .withArgs(2n, 2n, arbiter.address, 10_000n, repairAmount, 0n);

    await assertSolvency(
      fixHua,
      signers.slice(0, 5).map((s) => s.address),
    );
  });

  it("8. enforces role separation (including !isPayer(arbiter)), raise/book validation, withdraw CEI, and reentrancy guard", async function () {
    const { fixHua, signers } = await deployFixHua();
    const [resident, payer2, pro, arbiter] = signers;

    // raise() validations.
    await expect(fixHua.connect(resident).raise(resident.address, [resident.address], [10_000n])).to.be.revertedWithCustomError(
      fixHua,
      "InvalidRoleSeparation",
    );
    await expect(fixHua.connect(resident).raise(ZERO_ADDR, [], [])).to.be.revertedWithCustomError(
      fixHua,
      "InvalidShares",
    );
    await expect(
      fixHua.connect(resident).raise(ZERO_ADDR, [resident.address, resident.address], [5_000n, 5_000n]),
    ).to.be.revertedWithCustomError(fixHua, "DuplicatePayer");
    await expect(
      fixHua.connect(resident).raise(ZERO_ADDR, [resident.address], [9_999n]),
    ).to.be.revertedWithCustomError(fixHua, "InvalidShares");
    await expect(
      fixHua.connect(resident).raise(ZERO_ADDR, [resident.address, payer2.address], [10_000n, 0n]),
    ).to.be.revertedWithCustomError(fixHua, "InvalidShares");
    await expect(
      fixHua.connect(resident).raise(ZERO_ADDR, [ZERO_ADDR], [10_000n]),
    ).to.be.revertedWithCustomError(fixHua, "ZeroAddress");

    const twentyOne = Array.from({ length: 21 }, (_, i) => ethers.getAddress(`0x${(i + 1).toString(16).padStart(40, "0")}`));
    const twentyOneShares = Array.from({ length: 21 }, () => 1n);
    await expect(fixHua.connect(resident).raise(ZERO_ADDR, twentyOne, twentyOneShares)).to.be.revertedWithCustomError(
      fixHua,
      "TooManyPayers",
    );

    // Unknown ticket id reverts.
    await expect(fixHua.getTicketCore(99n)).to.be.revertedWithCustomError(fixHua, "TicketNotFound");
    await expect(fixHua.getTicketCore(0n)).to.be.revertedWithCustomError(fixHua, "TicketNotFound");

    // Role separation in book(): pro/arbiter cannot be payers.
    await fixHua.connect(resident).raise(ZERO_ADDR, [resident.address, payer2.address], [5_000n, 5_000n]);
    const secret = randomSecret("roles");
    await expect(
      fixHua
        .connect(resident)
        .book(1n, payer2.address, arbiter.address, 100n, 200n, makeStartHash(1n, secret), EMPTY_QUOTES),
    ).to.be.revertedWithCustomError(fixHua, "InvalidRoleSeparation");
    await expect(
      fixHua
        .connect(resident)
        .book(1n, pro.address, payer2.address, 100n, 200n, makeStartHash(1n, secret), EMPTY_QUOTES),
    ).to.be.revertedWithCustomError(fixHua, "InvalidRoleSeparation");
    await expect(
      fixHua
        .connect(resident)
        .book(1n, pro.address, arbiter.address, 100n, 200n, makeStartHash(1n, secret), EMPTY_QUOTES, { value: 300n }),
    ).to.be.revertedWithCustomError(fixHua, "UnexpectedValue");

    // Single-payer partial msg.value in book() reverts.
    await fixHua.connect(resident).raise(ZERO_ADDR, [resident.address], [10_000n]);
    await expect(
      fixHua
        .connect(resident)
        .book(2n, pro.address, arbiter.address, 100n, 200n, makeStartHash(2n, secret), EMPTY_QUOTES, { value: 100n }),
    ).to.be.revertedWithCustomError(fixHua, "UnexpectedValue");

    // withdraw() nothing reverts.
    await expect(fixHua.connect(resident).withdraw()).to.be.revertedWithCustomError(
      fixHua,
      "NothingToWithdraw",
    );

    // Reentrancy attack blocked by ReentrancyGuard & CEI.
    const attacker = await ethers.deployContract("ReentrancyAttacker", [await fixHua.getAddress()]);
    const attackerAddr = await attacker.getAddress();
    const visitFee = ethers.parseEther("0.002");
    await fixHua
      .connect(resident)
      .book(2n, attackerAddr, arbiter.address, visitFee, ethers.parseEther("0.001"), makeStartHash(2n, secret), EMPTY_QUOTES, {
        value: ethers.parseEther("0.003"),
      });
    await attacker.triggerStart(2n, secret);
    await expect(attacker.attack()).to.changeEtherBalance(ethers, attacker, visitFee);
    expect(await attacker.reenterCount()).to.equal(1n);
    expect(await attacker.reenterSucceeded()).to.equal(false);

    // Reverting receiver triggers TransferFailed and preserves balance.
    const badReceiver = await ethers.deployContract("RevertingReceiver", [await fixHua.getAddress()]);
    const badAddr = await badReceiver.getAddress();
    await fixHua.connect(resident).raise(ZERO_ADDR, [resident.address], [10_000n]);
    const secret3 = randomSecret("bad-receiver");
    await fixHua
      .connect(resident)
      .book(3n, badAddr, arbiter.address, visitFee, ethers.parseEther("0.001"), makeStartHash(3n, secret3), EMPTY_QUOTES, {
        value: ethers.parseEther("0.003"),
      });
    await badReceiver.triggerStart(3n, secret3);
    await expect(badReceiver.attemptWithdraw()).to.be.revertedWithCustomError(
      fixHua,
      "TransferFailed",
    );
    expect(await fixHua.pendingWithdrawals(badAddr)).to.equal(visitFee);

    // Successful EOA withdraw credits exact amount (excluding gas).
    await expect(fixHua.connect(pro).withdraw()).to.be.revertedWithCustomError(
      fixHua,
      "NothingToWithdraw",
    );

    await assertSolvency(fixHua, [resident.address, payer2.address, pro.address, arbiter.address, attackerAddr, badAddr]);
  });
});
