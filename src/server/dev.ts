import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createReelForgeServer } from "./index.ts";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { server, port } = createReelForgeServer({ projectRoot, port: 3001 });

server.listen(port, "127.0.0.1", () => {
  console.log(`\n  ReelForge API running at http://127.0.0.1:${port}`);
  console.log("  Starting ReelForge Dashboard on http://127.0.0.1:3000 ...\n");

  const vite = spawn("pnpm", ["exec", "vite", "--host", "127.0.0.1", "--port", "3000"], {
    cwd: projectRoot,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  const shutdown = () => {
    vite.kill("SIGTERM");
    server.close(() => process.exit(0));
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  vite.on("exit", (code) => {
    server.close(() => process.exit(code ?? 0));
  });
});
