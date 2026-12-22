import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { settingKeys, settingLayout, settingSchemas } from "./definitions";
import { en } from "@/i18n/messages/en";

const sql = readFileSync(
  fileURLToPath(new URL("../../../supabase/migrations/20261216000200_starting_settings.sql", import.meta.url)),
  "utf8",
);
const seeded = new Map<string, unknown>(
  [...sql.matchAll(/\('([a-z_]+)', '([^']*)'\)/g)].map((m) => [m[1], JSON.parse(m[2]) as unknown]),
);
// Added later (20261226000100_branch_hours.sql), built from the branches in the database.
seeded.set("branch_hours", { moratuwa: { all_day: true, days: [1, 2, 3, 4, 5, 6, 7], open: "00:00", close: "23:30" } });
// Added later (20261231000100_shared_stock.sql).
seeded.set("place_notice_hours", { moratuwa: 0, bambalapitiya: 6, galle: 24 });

describe("settings", () => {
  it("seeds every rule from spec section 7, and nothing else", () => {
    expect([...seeded.keys()].sort()).toEqual([...settingKeys].sort());
  });

  it.each(settingKeys)("starting value for %s passes its own check", (key) => {
    const result = settingSchemas[key].safeParse(seeded.get(key));
    expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  });

  it("matches the spec's starting values", () => {
    expect(seeded.get("advance")).toEqual({ percent: 30, round_up_to: 100 });
    expect(seeded.get("long_rental_discounts")).toEqual([
      { min_days: 3, percent: 10 },
      { min_days: 7, percent: 25 },
    ]);
    expect(seeded.get("checkout_hold_minutes")).toBe(20);
    expect(seeded.get("max_days_ahead")).toBe(90);
    expect(seeded.get("opening_hours")).toEqual({ open: "09:00", close: "19:00", days: [1, 2, 3, 4, 5, 6, 7] });
  });

  it("every setting has an editor and a label", () => {
    // "opening_hours" is hidden: it only gives a new branch its starting hours.
    expect(settingLayout.map((s) => s.key).sort()).toEqual(settingKeys.filter((k) => k !== "opening_hours").sort());
    for (const key of settingKeys) expect(en.admin.settings.items[key].label.length).toBeGreaterThan(0);
  });

  it("rejects bad values", () => {
    expect(settingSchemas.opening_hours.safeParse({ open: "19:00", close: "09:00", days: [1] }).success).toBe(false);
    expect(settingSchemas.advance.safeParse({ percent: 0, round_up_to: 100 }).success).toBe(false);
    expect(settingSchemas.long_rental_discounts.safeParse([{ min_days: 3, percent: 10 }, { min_days: 3, percent: 20 }]).success).toBe(false);
  });
});
