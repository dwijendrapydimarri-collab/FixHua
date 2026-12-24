import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";

const __dirname = dirname(fileURLToPath(import.meta.url));

function requireEnv(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val;
}

/**
 * Seeds Flow 1 (burst pipe, RESOLVED awaiting resident/copilot confirmation),
 * Flow 2 (4-flat motor split, 3/4 shares funded at 60% waiting for Flat 4),
 * and Flow 3 (Proof Vault stamped + landlord cosigned) onto a deployed FixHua contract.
 *
 * Only run AFTER explicit approval and live Sepolia deployment.
 */
async function main() {
  const { ethers } = await network.create();
  const deployedPath = resolve(__dirname, "../frontend/src/data/deployed.json");
  const deployed = JSON.parse(readFileSync(deployedPath, "utf8")) as {
    contractAddress: string;
  };
  const contractAddress = process.env.VITE_CONTRACT_ADDRESS?.trim() || deployed.contractAddress;
  if (!contractAddress) {
    throw new Error("No deployed contract address found. Run scripts/deploy.ts first.");
  }

  const resident = new ethers.Wallet(requireEnv("SEPOLIA_PRIVATE_KEY"), ethers.provider);
  const pro = new ethers.Wallet(requireEnv("SEPOLIA_PRO_KEY"), ethers.provider);
  const rwa = new ethers.Wallet(requireEnv("SEPOLIA_RWA_KEY"), ethers.provider);
  const arbiter = new ethers.Wallet(requireEnv("SEPOLIA_ARBITER_KEY"), ethers.provider);
  const payer2 = new ethers.Wallet(requireEnv("SEPOLIA_PAYER2_KEY"), ethers.provider);
  const payer3 = new ethers.Wallet(requireEnv("SEPOLIA_PAYER3_KEY"), ethers.provider);
  const payer4 = new ethers.Wallet(requireEnv("SEPOLIA_PAYER4_KEY"), ethers.provider);

  const fixHua = await ethers.getContractAt("FixHua", contractAddress, resident);

  console.log(`Seeding FixHua at ${contractAddress}...`);

  // Flow 1: RWA burst pipe (copilot = address(0) so RWA staff reverts on ghost-close).
  const tx1 = await fixHua.connect(resident).raise(ethers.ZeroAddress, [resident.address], [10_000n]);
  await tx1.wait();
  const ticket1Id = await fixHua.ticketCount();
  const secret1 = ethers.hexlify(ethers.randomBytes(32));
  const startHash1 = ethers.solidityPackedKeccak256(["uint256", "bytes32"], [ticket1Id, secret1]);
  const visitFee1 = ethers.parseEther("0.0005");
  const repairAmt1 = ethers.parseEther("0.0015");
  await (
    await fixHua
      .connect(resident)
      .book(ticket1Id, pro.address, arbiter.address, visitFee1, repairAmt1, startHash1, [
        ethers.ZeroHash,
        ethers.ZeroHash,
        ethers.ZeroHash,
      ], { value: visitFee1 + repairAmt1 })
  ).wait();
  await (await fixHua.connect(pro).start(ticket1Id, secret1)).wait();
  const proof1 = ethers.keccak256(readFileSync(resolve(__dirname, "../frontend/public/demo/pipe-burst-part.svg")));
  await (await fixHua.connect(pro).resolve(ticket1Id, proof1)).wait();
  console.log(`Seeded Flow 1 ticket #${ticket1Id} (RESOLVED). RWA address=${rwa.address}`);

  // Flow 2: 4-flat builder floor motor repair (10/20/30/40), 3/4 funded = 60%.
  const tx2 = await fixHua
    .connect(resident)
    .raise(
      ethers.ZeroAddress,
      [resident.address, payer2.address, payer3.address, payer4.address],
      [1_000n, 2_000n, 3_000n, 4_000n],
    );
  await tx2.wait();
  const ticket2Id = await fixHua.ticketCount();
  const secret2 = ethers.hexlify(ethers.randomBytes(32));
  const startHash2 = ethers.solidityPackedKeccak256(["uint256", "bytes32"], [ticket2Id, secret2]);
  const quotes: [string, string, string] = [
    ethers.keccak256(ethers.toUtf8Bytes("FixHua-Motor-Quote-ShreeElectricals-4200")),
    ethers.keccak256(ethers.toUtf8Bytes("FixHua-Motor-Quote-DeccanPumps-4500")),
    ethers.keccak256(ethers.toUtf8Bytes("FixHua-Motor-Quote-SaiServices-4650")),
  ];
  await (
    await fixHua
      .connect(resident)
      .book(
        ticket2Id,
        pro.address,
        arbiter.address,
        ethers.parseEther("0.001"),
        ethers.parseEther("0.007"),
        startHash2,
        quotes,
      )
  ).wait();
  for (const w of [resident, payer2, payer3]) {
    const owed = await fixHua.getPayerOwed(ticket2Id, w.address);
    await (await fixHua.connect(w).fundRound(ticket2Id, 1n, { value: owed })).wait();
  }
  console.log(`Seeded Flow 2 ticket #${ticket2Id} (FUNDING 60%, awaiting Flat 4=${payer4.address}).`);

  // Flow 3: Proof Vault move-in sheet stamped by tenant + cosigned by landlord (rwa wallet reused as landlord).
  const moveInHash = ethers.keccak256(
    readFileSync(resolve(__dirname, "../frontend/public/demo/move-in-meter.svg")),
  );
  await (await fixHua.connect(resident).stamp(moveInHash)).wait();
  await (await fixHua.connect(rwa).cosign(resident.address, moveInHash)).wait();
  console.log(`Seeded Flow 3 Proof Vault docHash=${moveInHash} owner=${resident.address} landlord=${rwa.address}`);
  console.log(`Flow 1 already used secret1 on-chain during start().`);
  console.log(`Flow 2 QR secret2 (keep off-chain until Flat 4 unlocks BOOKED): ${secret2}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
