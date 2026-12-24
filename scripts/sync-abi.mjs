import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const artifactPath = resolve(rootDir, "artifacts/contracts/FixHua.sol/FixHua.json");
const outPath = resolve(rootDir, "frontend/src/contracts/FixHuaAbi.json");

const artifact = JSON.parse(readFileSync(artifactPath, "utf8"));
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(artifact.abi, null, 2)}\n`, "utf8");
console.log(`Synced FixHua ABI (${artifact.abi.length} entries) -> ${outPath}`);
