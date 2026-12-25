// The built website on http://127.0.0.1:3100 with the made-up keys only, in the same time zone as Netlify (UTC).
import { spawn } from "node:child_process";
import { cleanEnv, noStrayKeys } from "./guard.mjs";
import { env } from "./local-env.mjs";
noStrayKeys();
const c = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3100", "-H", "127.0.0.1"], { stdio: "inherit", env: { ...cleanEnv(env), TZ: "UTC", ...JSON.parse(process.env.AUDIT_EXTRA ?? "{}") } });
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => { c.kill(); process.exit(); });
c.on("exit", (x) => process.exit(x ?? 1));
