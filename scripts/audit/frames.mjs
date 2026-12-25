// Same test website on port 3101 without the "never show in a frame" rule, so one page can measure all others at many widths. This computer only.
import { createServer, request } from "node:http"; import { readFileSync } from "node:fs";
createServer((q, r) => {
  if (q.url === "/_measure") { r.writeHead(200, { "content-type": "text/html" }); return r.end("<!doctype html><title>measure</title><body style='margin:0'>measure"); }
  if (q.url === "/_bad") { r.writeHead(200, { "content-type": "text/html" }); return r.end(`<!doctype html><body style="margin:0;background:#fff"><h1>x</h1><div style="width:500px">wide <button style="width:20px;height:20px"></button><input style="font-size:12px"><p style="color:#bbb;font-size:10px">pale tiny</p><img src=x></div>`); }
  if (q.url === "/_m.js") { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(readFileSync("scripts/audit/measure.js")); }
  if (q.url === "/_seed") { r.writeHead(200, { "content-type": "application/json" }); return r.end(readFileSync("audit-data/seed.json")); }
  if (q.url === "/_sign/owner" || q.url === "/_sign/customer") { const s = JSON.parse(readFileSync("audit-data/seed.json", "utf8")); const c = q.url.endsWith("owner") ? s.owner : s.cookies; r.writeHead(200, { "set-cookie": Object.entries(c).map(([k, v]) => `${k}=${v}; path=/`) }); return r.end("ok"); }
  const p = request({ host: "127.0.0.1", port: 3100, path: q.url, method: q.method, headers: q.headers }, (s) => { const h = { ...s.headers }; delete h["x-frame-options"]; delete h["content-security-policy"]; r.writeHead(s.statusCode, h); s.pipe(r); }); p.on("error", () => { r.writeHead(502); r.end(); }); q.pipe(p);
}).listen(3101, "127.0.0.1", () => console.log("frames ready"));
