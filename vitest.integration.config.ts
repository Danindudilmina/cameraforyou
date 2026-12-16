import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/** Tests against the real database, on DEMO data only (npm run test:scan). */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.int.test.ts"], testTimeout: 60_000, hookTimeout: 60_000, fileParallelism: false },
});
