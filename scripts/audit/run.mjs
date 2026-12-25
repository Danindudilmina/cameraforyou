// Runs a Node program with the test keys only. Usage: node scripts/audit/run.mjs <file.js> [options]
import { spawn } from "node:child_process";
import { cleanEnv, testEnv } from "./guard.mjs";

const child = spawn(process.execPath, process.argv.slice(2), { stdio: "inherit", env: cleanEnv(testEnv()) });
child.on("exit", (code) => process.exit(code ?? 1));
