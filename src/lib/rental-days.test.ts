import { describe, expect, it } from "vitest";
import { chargedDays } from "./rental-days";

const start = new Date("2026-12-19T03:30:00Z"); // Sat 19 Dec 9:00 am Colombo
const after = (hours: number) => new Date(start.getTime() + hours * 3_600_000);

describe("chargedDays (spec section 7 examples)", () => {
  it("25 hours is 1 day", () => expect(chargedDays(start, after(25))).toBe(1));
  it("27 hours is 2 days", () => expect(chargedDays(start, after(27))).toBe(2));
  it("3 days is 3 days", () => expect(chargedDays(start, after(72))).toBe(3));
  it("6 days is 6 days", () => expect(chargedDays(start, after(144))).toBe(6));
  it("7 days is 7 days", () => expect(chargedDays(start, after(168))).toBe(7));
  it("exactly 26 hours is still 1 day (2 hours ignored)", () => expect(chargedDays(start, after(26))).toBe(1));
  it("a few hours is the 1-day minimum", () => expect(chargedDays(start, after(4))).toBe(1));
  it("return before pickup is an error", () => expect(() => chargedDays(start, after(-1))).toThrow());
});
