// The QR reader for iPhone Safari (no built-in barcode reader) runs as WebAssembly.
// It is served from this site, not a third-party CDN: copied here before every dev and build.
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/vendor", { recursive: true });
copyFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm", "public/vendor/zxing_reader.wasm");
