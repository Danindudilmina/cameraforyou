import { describe, expect, it } from "vitest";
import {
  colomboDateKey,
  colomboDateTime,
  formatDay,
  formatDayTime,
  formatRs,
  formatSriLankanMobile,
  formatTime,
  normalizeSriLankanMobile,
} from "./format";
import { addDays, addMonths, daysBetween, monthGrid, shortDayLabel, weekdayMonFirst } from "./dates";

describe("formatRs", () => {
  it("shows whole rupees with commas", () => {
    expect(formatRs(4500)).toBe("Rs 4,500");
    expect(formatRs(25000)).toBe("Rs 25,000");
    expect(formatRs(0)).toBe("Rs 0");
    expect(formatRs(1250000)).toBe("Rs 1,250,000");
  });
  it("never shows cents", () => {
    expect(formatRs(4500.4)).toBe("Rs 4,500");
  });
  it("shows refunds and corrections as negative", () => {
    expect(formatRs(-2500)).toBe("-Rs 2,500");
  });
});

describe("Colombo dates and times", () => {
  // 03:30 UTC = 09:00 in Colombo
  const pickup = new Date("2026-12-19T03:30:00Z");

  it("formats in Colombo time, whatever the device time zone", () => {
    expect(formatDay(pickup)).toBe("Sat 19 Dec");
    expect(formatTime(pickup)).toBe("9:00 am");
    expect(formatTime(pickup, "compact")).toBe("9am");
    expect(formatDayTime(pickup)).toBe("Sat 19 Dec 9:00 am");
  });

  it("handles afternoon and half hours", () => {
    const t = new Date("2026-12-19T12:00:00Z"); // 17:30 Colombo
    expect(formatTime(t)).toBe("5:30 pm");
    expect(formatTime(t, "compact")).toBe("5:30pm");
  });

  it("uses the Colombo calendar day near midnight", () => {
    // 20:00 UTC on 18 Dec is 01:30 on 19 Dec in Colombo
    expect(colomboDateKey(new Date("2026-12-18T20:00:00Z"))).toBe("2026-12-19");
  });

  it("builds a moment from a Colombo day and time", () => {
    expect(colomboDateTime("2026-12-19", 9).toISOString()).toBe("2026-12-19T03:30:00.000Z");
  });
});

describe("Sri Lankan mobile numbers", () => {
  it("accepts local and international formats and stores one", () => {
    for (const input of ["0767003456", "076 700 3456", "+94767003456", "94767003456", "+94 76 700 3456", "767003456"]) {
      expect(normalizeSriLankanMobile(input)).toBe("+94767003456");
    }
  });
  it("rejects numbers that are not Sri Lankan mobiles", () => {
    for (const input of ["0112345678", "12345", "+447700900123", "07670034567", ""]) {
      expect(normalizeSriLankanMobile(input)).toBeNull();
    }
  });
  it("displays in the local style", () => {
    expect(formatSriLankanMobile("+94767003456")).toBe("076 700 3456");
  });
});

describe("calendar arithmetic", () => {
  it("adds days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(daysBetween("2026-12-19", "2026-12-21")).toBe(2);
  });
  it("adds months from the first of the month", () => {
    expect(addMonths("2026-12-19", 1)).toBe("2027-01-01");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-01");
  });
  it("lays out a Monday-first month grid", () => {
    // 1 Dec 2026 is a Tuesday
    expect(weekdayMonFirst("2026-12-01")).toBe(1);
    const grid = monthGrid("2026-12-15");
    expect(grid[0][0]).toBeNull();
    expect(grid[0][1]).toBe("2026-12-01");
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
    expect(grid.every((w) => w.length === 7)).toBe(true);
  });
  it("labels days", () => {
    expect(shortDayLabel("2026-12-19")).toBe("Sat 19 Dec");
  });
});

import { colomboLocalInput } from "./format";
describe("colomboLocalInput", () => {
  it("shows Colombo time for datetime fields", () => {
    expect(colomboLocalInput(new Date("2026-12-22T04:30:00Z"))).toBe("2026-12-22T10:00");
    expect(colomboLocalInput(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01-01T01:30");
  });
});
