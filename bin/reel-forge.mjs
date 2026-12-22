#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const command = process.argv[2] ?? "dev";

const ALLOWED_COMMANDS = new Set(["dev", "start", "bootstrap"]);
if (!ALLOWED_COMMANDS.has(command)) {
  console.error(`Unknown reel-forge command: "${command}". Use one of: dev, start, bootstrap`);
  process.exit(1);
}

let scriptArgs;
if (command === "bootstrap") {
  const remotionCli = path.join(rootDir, "node_modules", "@remotion", "cli", "remotion-cli.js");
  if (!existsSync(remotionCli)) {
    console.error("Remotion CLI not found. Run `pnpm install` first.");
    process.exit(1);
  }
  scriptArgs = [remotionCli, "browser", "ensure", "--chrome-mode=chrome-for-testing"];
} else {
  const tsxCli = path.join(rootDir, "node_modules", "tsx", "dist", "cli.mjs");
  if (!existsSync(tsxCli)) {
    console.error("tsx runtime not found. Run `pnpm install` first.");
    process.exit(1);
  }
  const entry = command === "start" ? "src/server/index.ts" : "src/server/dev.ts";
  scriptArgs = [tsxCli, entry];
}

// Always invoke Node directly with shell: false (cross-platform, zero shell injection)
const child = spawn(process.execPath, scriptArgs, {
  cwd: rootDir,
  stdio: "inherit",
  shell: false,
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
