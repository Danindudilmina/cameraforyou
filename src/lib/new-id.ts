/**
 * A random UUID (version 4). crypto.randomUUID only exists on secure (https or localhost) pages,
 * so on the home Wi-Fi test link (http://192.168…) it is missing and taps did nothing.
 * crypto.getRandomValues works everywhere, so fall back to it.
 */
export function newId(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
