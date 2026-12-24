import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Single-key Sepolia demo seeder using ONLY the existing deployer key (SEPOLIA_PRIVATE_KEY).
 * Seeds:
 *   - Ticket #1 (Flow 1 — Burst Pipe): raised & single-payer BOOKED (0.002 ETH = ₹2,000 demo rate)
 *   - Ticket #2 (Flow 2 — 4-Flat Split): raised & booked with 3 distinct quotes (0.008 ETH > 0.005 pettyCap),
 *     Flat 1 (10% = 0.0008 ETH) funded live -> FUNDING status
 *   - Proof Vault record: stamps frontend/public/demo/move-in-meter.svg under deployer address
 *
 * Notice: Pro B / Arbiter / Flats 2-4 use deterministic non-conflicting demo addresses so
 * strict on-chain role separation (!isPayer(pro) && !isPayer(arbiter)) passes with 1 funded wallet.
 * Calling Try Staff Ghost-Close from RWA staff (0x3333...0003) on Ticket #1 reverts Unauthorized.
 */
async function main() {
  const { ethers } = await network.create();
  const deployedPath = resolve(__dirname, "../frontend/src/data/deployed.json");
  const deployed = JSON.parse(readFileSync(deployedPath, "utf8")) as {
    contractAddress: string;
  };

  const contractAddress = process.env.VITE_CONTRACT_ADDRESS?.trim() || deployed.contractAddress;
  if (!contractAddress) {
    throw new Error("Missing deployed contract address in frontend/src/data/deployed.json.");
  }

  const privateKey = process.env.SEPOLIA_PRIVATE_KEY?.trim();
  const deployer = privateKey
    ? new ethers.Wallet(privateKey, ethers.provider)
    : (await ethers.getSigners())[0];

  if (!deployer) {
    throw new Error("No signer available. Set SEPOLIA_PRIVATE_KEY or Hardhat keystore first.");
  }

  const net = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Network: chainId=${net.chainId} | Contract: ${contractAddress}`);
  console.log(`Deployer/Resident: ${deployer.address} | Balance: ${ethers.formatEther(balance)} ETH`);

  const minNeeded = ethers.parseEther("0.005");
  if (balance < minNeeded) {
    throw new Error(
      `Deployer balance too low (${ethers.formatEther(balance)} ETH). Fund at least 0.005-0.01 Sepolia ETH.`,
    );
  }

  const proB = "0x2222222222222222222222222222222222220002";
  const rwaStaff = "0x3333333333333333333333333333333333330003";
  const arbiter = "0x4444444444444444444444444444444444440004";
  const flat2 = "0x5555555555555555555555555555555555550002";
  const flat3 = "0x5555555555555555555555555555555555550003";
  const flat4 = "0x5555555555555555555555555555555555550004";

  const fixHua = await ethers.getContractAt("FixHua", contractAddress, deployer);
  const existingCount = await fixHua.ticketCount();
  console.log(`Existing ticketCount: ${existingCount.toString()}`);

  const secret1 = ethers.hexlify(ethers.randomBytes(32));

  // 1. Flow 1 — Ticket #1 (BOOKED single-payer burst pipe)
  if (existingCount < 1n) {
    console.log("1/3 Raising Ticket #1 (Flow 1: Burst Pipe)...");
    const r1 = await fixHua.raise(ethers.ZeroAddress, [deployer.address], [10_000n]);
    const r1Rec = await r1.wait();
    console.log(`    raise tx: ${r1Rec?.hash}`);

    const startHash1 = ethers.solidityPackedKeccak256(["uint256", "bytes32"], [1n, secret1]);
    const visitFee1 = ethers.parseEther("0.0005");
    const repairAmt1 = ethers.parseEther("0.0015");
    const b1 = await fixHua.book(
      1n,
      proB,
      arbiter,
      visitFee1,
      repairAmt1,
      startHash1,
      [ethers.ZeroHash, ethers.ZeroHash, ethers.ZeroHash],
      { value: visitFee1 + repairAmt1 },
    );
    const b1Rec = await b1.wait();
    console.log(`    book tx:  ${b1Rec?.hash} (Ticket #1 is now BOOKED)`);
    console.log(`    Ticket #1 32-byte QR Secret (keep off-chain): ${secret1}`);
    console.log(`    RWA Ghost-Close test address (reverts Unauthorized): ${rwaStaff}`);
  } else {
    console.log("1/3 Ticket #1 already exists — skipping.");
  }

  // 2. Flow 2 — Ticket #2 (4-flat motor split 10/20/30/40 + 3 distinct quotes > pettyCap)
  const countAfter1 = await fixHua.ticketCount();
  if (countAfter1 < 2n) {
    console.log("2/3 Raising Ticket #2 (Flow 2: 4-Flat Motor Split)...");
    const r2 = await fixHua.raise(
      ethers.ZeroAddress,
      [deployer.address, flat2, flat3, flat4],
      [1_000n, 2_000n, 3_000n, 4_000n],
    );
    const r2Rec = await r2.wait();
    console.log(`    raise tx: ${r2Rec?.hash}`);

    const secret2 = ethers.hexlify(ethers.randomBytes(32));
    const startHash2 = ethers.solidityPackedKeccak256(["uint256", "bytes32"], [2n, secret2]);
    const quotes: [string, string, string] = [
      ethers.keccak256(ethers.toUtf8Bytes("FixHua-Motor-ShreeElectricals-8000INR")),
      ethers.keccak256(ethers.toUtf8Bytes("FixHua-Motor-DeccanPumps-8600INR")),
      ethers.keccak256(ethers.toUtf8Bytes("FixHua-Motor-SaiServices-8900INR")),
    ];
    const b2 = await fixHua.book(
      2n,
      proB,
      arbiter,
      ethers.parseEther("0.001"),
      ethers.parseEther("0.007"),
      startHash2,
      quotes,
    );
    const b2Rec = await b2.wait();
    console.log(`    book tx:  ${b2Rec?.hash} (3 distinct quotes stored, FUNDING open)`);

    const owed1 = await fixHua.getPayerOwed(2n, deployer.address);
    const f2 = await fixHua.fundRound(2n, 1n, { value: owed1 });
    const f2Rec = await f2.wait();
    console.log(`    fund tx:  ${f2Rec?.hash} (Flat 1 funded ${ethers.formatEther(owed1)} ETH -> 10% live)`);
  } else {
    console.log("2/3 Ticket #2 already exists — skipping.");
  }

  // 3. Flow 3 — Proof Vault stamp of built-in move-in-meter.svg
  const svgPath = resolve(__dirname, "../frontend/public/demo/move-in-meter.svg");
  const moveInHash = ethers.keccak256(readFileSync(svgPath));
  const alreadyStamped = await fixHua.verifyDoc(deployer.address, moveInHash);
  if (alreadyStamped === 0n) {
    console.log("3/3 Stamping Move-In Proof Vault sample...");
    const sTx = await fixHua.stamp(moveInHash);
    const sRec = await sTx.wait();
    console.log(`    stamp tx: ${sRec?.hash}`);
    console.log(`    owner:    ${deployer.address}`);
    console.log(`    docHash:  ${moveInHash}`);
  } else {
    console.log(`3/3 Proof Vault hash already stamped at unix=${alreadyStamped.toString()} — skipping.`);
  }

  console.log("\nDone! View live state on:");
  console.log(`- Etherscan: https://sepolia.etherscan.io/address/${contractAddress}`);
  console.log(`- FixHua App: https://frontend-mu-jade-58.vercel.app`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
