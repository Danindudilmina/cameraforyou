import { describe, expect, it } from "vitest";
import { anotherGearDates } from "./another-gear";

const at = (s: string) => new Date(`${s}:00+05:30`);

describe("another gear for a customer who hands one back", () => {
  it("before the return time: from the next half hour until the planned return", () => {
    expect(anotherGearDates(at("2026-12-28T09:00").toISOString(), at("2026-12-26T18:12"))).toEqual({ from: "2026-12-26T18:30", to: "2026-12-28T09:00" });
  });
  it("late gear: one day", () => {
    expect(anotherGearDates(at("2026-12-25T09:00").toISOString(), at("2026-12-25T18:12"))).toEqual({ from: "2026-12-25T18:30", to: "2026-12-26T18:30" });
  });
  it("just before midnight it starts the next day, never in the past", () => {
    expect(anotherGearDates(at("2026-12-25T09:00").toISOString(), at("2026-12-25T23:45"))).toEqual({ from: "2026-12-26T00:00", to: "2026-12-27T00:00" });
  });
});
