// Starts the test version of the site for phones on the same Wi-Fi only (not the internet).
// Usage: npm run dev:wifi   then open the printed address on the phone.
import { networkInterfaces } from "node:os";
import { spawn } from "node:child_process";
import { createServer } from "node:net";

// Private addresses only (192.168.x, 10.x, 172.16–31.x). Skip virtual adapters (VirtualBox, VMware,
// Hyper-V, Bluetooth): on the Dell, VirtualBox's 192.168.56.1 came first and phones could not reach it.
// The adapter called Wi-Fi / WLAN / en0 wins when there is one.
const privateIp = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/;
const virtual = /virtualbox|vmware|vethernet|hyper-v|bluetooth|docker|wsl|loopback|tailscale|zerotier/i;
const candidates = Object.entries(networkInterfaces())
  .filter(([name]) => !virtual.test(name))
  .flatMap(([name, list]) => (list ?? []).map((n) => ({ name, ...n })))
  .filter((n) => n.family === "IPv4" && !n.internal && privateIp.test(n.address) && !n.address.startsWith("192.168.56."));
const ip = (candidates.find((n) => /wi-?fi|wlan|wireless|^en0$/i.test(n.name)) ?? candidates[0])?.address;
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
