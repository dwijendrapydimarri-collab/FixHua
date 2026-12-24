import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";

const __dirname = dirname(fileURLToPath(import.meta.url));

function readPositiveBigInt(name: string, fallback: string): bigint {
  const raw = process.env[name]?.trim();
  const value = BigInt(raw && raw.length > 0 ? raw : fallback);
  if (value <= 0n) {
    throw new Error(`${name} must be > 0`);
  }
  return value;
}

async function main() {
  const { ethers, networkName } = await network.create();
  const [deployer] = await ethers.getSigners();
  const chainInfo = await ethers.provider.getNetwork();

  const pettyCapEth = process.env.PETTY_CAP_ETH?.trim() || "0.005";
  const pettyCap = ethers.parseEther(pettyCapEth);
  const fundTimeout = readPositiveBigInt("FUND_TIMEOUT_SECONDS", "300");
  const startTimeout = readPositiveBigInt("START_TIMEOUT_SECONDS", "180");
  const resolveTimeout = readPositiveBigInt("RESOLVE_TIMEOUT_SECONDS", "180");
  const confirmTimeout = readPositiveBigInt("CONFIRM_TIMEOUT_SECONDS", "120");
  const warrantyTimeout = readPositiveBigInt("WARRANTY_TIMEOUT_SECONDS", "300");

  console.log(`Deploying FixHua to ${networkName} (chainId=${chainInfo.chainId})...`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(
    `Params: pettyCap=${pettyCapEth} ETH, fund=${fundTimeout}s, start=${startTimeout}s, resolve=${resolveTimeout}s, confirm=${confirmTimeout}s, warranty=${warrantyTimeout}s`,
  );

  const deployBlockBefore = await ethers.provider.getBlockNumber();
  const fixHua = await ethers.deployContract("FixHua", [
    pettyCap,
    fundTimeout,
    startTimeout,
    resolveTimeout,
    confirmTimeout,
    warrantyTimeout,
  ]);
  await fixHua.waitForDeployment();

  const address = await fixHua.getAddress();
  const receipt = await fixHua.deploymentTransaction()?.wait();
  const deployBlock = receipt?.blockNumber ?? deployBlockBefore;

  console.log(`FixHua deployed at: ${address}`);
  console.log(`Deploy block: ${deployBlock}`);
  if (chainInfo.chainId === 11155111n) {
    console.log(`Etherscan: https://sepolia.etherscan.io/address/${address}`);
  }

  const writeLocal = process.argv.includes("--write-local");
  const isEphemeral = networkName === "default" || networkName === "hardhat" || chainInfo.chainId === 31337n;
  if (!isEphemeral || writeLocal) {
    const outPath = resolve(__dirname, "../frontend/src/data/deployed.json");
    const payload = {
      contractAddress: address,
      chainId: Number(chainInfo.chainId),
      deployBlock,
      network: networkName,
      deployedAt: new Date().toISOString(),
    };
    writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    console.log(`Updated ${outPath}`);
  } else {
    console.log("Skipping frontend/src/data/deployed.json update on ephemeral local network.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
