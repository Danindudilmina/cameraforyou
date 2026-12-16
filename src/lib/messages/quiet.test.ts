import { describe, expect, it } from "vitest";
import { inReminderHours } from "./quiet";

describe("reminder hours (Colombo)", () => {
  it("allows 8:00 am to 8:59 pm", () => {
    expect(inReminderHours(new Date("2026-12-20T08:00:00+05:30"))).toBe(true);
    expect(inReminderHours(new Date("2026-12-20T20:59:00+05:30"))).toBe(true);
  });
  it("holds them at night", () => {
    expect(inReminderHours(new Date("2026-12-20T07:59:00+05:30"))).toBe(false);
    expect(inReminderHours(new Date("2026-12-20T21:00:00+05:30"))).toBe(false);
    expect(inReminderHours(new Date("2026-12-20T02:00:00+05:30"))).toBe(false);
  });
});
