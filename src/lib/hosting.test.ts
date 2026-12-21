import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Hosting is Netlify (22 Dec 2026). Reminders must run every hour and call the protected address.
describe("Netlify hosting files", () => {
  const job = readFileSync("netlify/functions/reminders.mts", "utf8");
  const toml = readFileSync("netlify.toml", "utf8");

  it("runs the reminders job every hour with the secret", () => {
    expect(job).toContain('schedule: "@hourly"');
    expect(job).toContain("/api/cron/reminders");
    expect(job).toContain("Bearer ${secret}");
  });

  it("builds with npm run build", () => {
    expect(toml).toContain('command = "npm run build"');
  });
});
