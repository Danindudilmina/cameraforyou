// Runs a Node program with the private test database's made-up keys only, never the live ones.
// Usage: node scripts/audit/run.mjs <file.js> [options]
import { spawn } from "node:child_process";
import { cleanEnv, noStrayKeys } from "./guard.mjs";
import { env } from "./local-env.mjs";

noStrayKeys();
const child = spawn(process.execPath, process.argv.slice(2), { stdio: "inherit", env: cleanEnv(env) });
child.on("exit", (code) => process.exit(code ?? 1));
