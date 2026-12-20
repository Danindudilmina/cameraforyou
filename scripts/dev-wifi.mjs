// Starts the test version of the site for phones on the same Wi-Fi only (not the internet).
// Usage: npm run dev:wifi   then open the printed address on the phone.
import { networkInterfaces } from "node:os";
import { spawn } from "node:child_process";
import { createServer } from "node:net";

const ip = Object.values(networkInterfaces())
  .flat()
  .find((n) => n && n.family === "IPv4" && !n.internal && /^(192\.168|10)\./.test(n.address))?.address;
if (!ip) {
  console.error("No home Wi-Fi address found. Is this computer connected to Wi-Fi?");
  process.exit(1);
}
const url = `http://${ip}:3000`;
const busy = await new Promise((done) => {
  const t = createServer().once("error", () => done(true)).once("listening", () => t.close(() => done(false)));
  t.listen(3000, "0.0.0.0");
});
if (busy) {
  console.log(`\nThe site is already running. On your phone (same Wi-Fi), open:  ${url}\n`);
  process.exit(0);
}
console.log(`\nOn your phone (same Wi-Fi), open:  ${url}\n`);
spawn("npx", ["next", "dev", "-H", "0.0.0.0", "-p", "3000"], {
  stdio: "inherit",
  shell: process.platform === "win32", // Windows (e.g. the Dell) can only start npx through a shell
  env: { ...process.env, NEXT_PUBLIC_SITE_URL: url },
}).on("exit", (code) => process.exit(code ?? 0));
