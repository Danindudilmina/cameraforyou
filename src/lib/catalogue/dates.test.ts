import { describe, expect, it } from "vitest";
import { checkDates, parseDates, serializeDates, validDates, type DateRules } from "./dates";

const rules: DateRules = { opensAt: 540, closesAt: 1140, openDays: [1, 2, 3, 4, 5, 6, 7], closedDates: ["2026-12-25"], maxDaysAhead: 90 };
const now = new Date("2026-12-16T10:00:00+05:30");

describe("chosen dates", () => {
  it("round trip", () => {
    const d = { start: "2026-12-19", end: "2026-12-21", pickupMinutes: 540, returnMinutes: 570 };
    expect(serializeDates(d)).toBe("2026-12-19T09:00~2026-12-21T09:30");
    expect(parseDates(serializeDates(d))).toEqual(d);
  });

  it.each([
    ["2026-12-19T09:00~2026-12-21T09:00", null],
    ["2026-12-15T09:00~2026-12-17T09:00", "past"],
    ["2026-12-21T09:00~2026-12-19T09:00", "order"],
    ["2026-12-25T09:00~2026-12-27T09:00", "closed"],
    ["2026-12-19T08:00~2026-12-21T09:00", "hours"],
    ["2026-12-19T09:15~2026-12-21T09:00", "hours"],
    ["2026-12-19T19:30~2026-12-21T09:00", "hours"],
    ["2027-06-01T09:00~2027-06-03T09:00", "too-far"],
  ])("%s -> %s", (raw, reason) => {
    expect(checkDates(parseDates(raw)!, rules, now)).toBe(reason);
  });

  it("rejects junk", () => {
    expect(parseDates("hello")).toBeNull();
    expect(parseDates("2026-12-19T09:00")).toBeNull();
    expect(validDates("x".repeat(100), rules, now)).toBeNull();
  });

  it("closed weekday", () => {
    expect(checkDates(parseDates("2026-12-20T09:00~2026-12-22T09:00")!, { ...rules, openDays: [1, 2, 3, 4, 5, 6] }, now)).toBe("closed");
  });
});
