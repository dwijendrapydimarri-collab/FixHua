import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const outPath = resolve(rootDir, "remix/FixHua.flat.sol");

const raw = execSync("npx hardhat flatten contracts/FixHua.sol", {
  cwd: rootDir,
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
});

const lines = raw.split(/\r?\n/);
const seenSpdx = new Set();
const seenPragma = new Set();
const cleaned = [];

// Remix rejects duplicate SPDX license identifiers and noisy redundant pragmas.
for (const line of lines) {
  const trimmed = line.trim();
  if (trimmed.startsWith("// SPDX-License-Identifier:")) {
    if (seenSpdx.size === 0) {
      seenSpdx.add(trimmed);
      cleaned.push("// SPDX-License-Identifier: MIT");
    }
    continue;
  }
  if (trimmed.startsWith("pragma solidity")) {
    if (seenPragma.size === 0) {
      seenPragma.add(trimmed);
      cleaned.push("pragma solidity ^0.8.24;");
    }
    continue;
  }
  if (trimmed.startsWith("// Sources flattened with hardhat")) {
    cleaned.push(line);
    continue;
  }
  cleaned.push(line);
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${cleaned.join("\n").trim()}\n`, "utf8");
console.log(`Wrote Remix-ready flattened contract -> ${outPath}`);
