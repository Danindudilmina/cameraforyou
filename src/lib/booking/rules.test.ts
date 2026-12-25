import { describe, expect, it } from "vitest";
import { advanceAmount, customerRefundPercent, displayPhone, normalizePhone, refundAmount, replyDeadline, windowDeadline } from "./rules";
import { isOpenAt, nextOpenAt } from "@/lib/catalogue/dates";

const tiers = [
  { min_hours_before: 48, refund_percent: 100 },
  { min_hours_before: 24, refund_percent: 50 },
  { min_hours_before: 0, refund_percent: 0 },
];

describe("advance", () => {
  it("is 30% rounded up to the next Rs 100", () => {
    expect(advanceAmount(10_000, { percent: 30, round_up_to: 100 })).toBe(3_000);
    expect(advanceAmount(8_000, { percent: 30, round_up_to: 100 })).toBe(2_400);
    expect(advanceAmount(52_500, { percent: 30, round_up_to: 100 })).toBe(15_800); // 15,750 -> 15,800
    expect(advanceAmount(1_250, { percent: 30, round_up_to: 100 })).toBe(400); // 375 -> 400
  });
  it("is never more than the fee", () => {
    expect(advanceAmount(150, { percent: 90, round_up_to: 100 })).toBe(150);
    expect(advanceAmount(0, { percent: 30, round_up_to: 100 })).toBe(0);
  });
});

describe("deadlines", () => {
  const now = new Date("2026-12-17T04:00:00Z");
  it("uses the hours when pickup is far away", () => {
    const pickup = new Date("2026-12-20T04:00:00Z");
    expect(windowDeadline(now, pickup, { hours: 24, until_hours_before_pickup: 3 }).toISOString()).toBe("2026-12-18T04:00:00.000Z");
  });
  it("stops earlier when pickup is close", () => {
    const pickup = new Date("2026-12-17T14:00:00Z");
    expect(windowDeadline(now, pickup, { hours: 12, until_hours_before_pickup: 2 }).toISOString()).toBe("2026-12-17T12:00:00.000Z");
  });
  it("is never in the past", () => {
    const pickup = new Date("2026-12-17T05:00:00Z");
    expect(windowDeadline(now, pickup, { hours: 12, until_hours_before_pickup: 2 }).getTime()).toBe(now.getTime());
  });
});

describe("cancellation refund", () => {
  it("follows the tiers", () => {
    expect(customerRefundPercent(tiers, 72)).toBe(100);
    expect(customerRefundPercent(tiers, 48.5)).toBe(100);
    expect(customerRefundPercent(tiers, 47)).toBe(50);
    expect(customerRefundPercent(tiers, 24.1)).toBe(50);
    expect(customerRefundPercent(tiers, 23)).toBe(0);
    expect(customerRefundPercent(tiers, 1)).toBe(0);
  });
  it("exactly 48 hours and exactly 24 hours are both half; a minute less than 24 is nothing", () => {
    expect([48 + 1 / 60, 48, 24, 24 - 1 / 60, 0].map((h) => customerRefundPercent(tiers, h))).toEqual([100, 50, 50, 0, 0]);
    expect(customerRefundPercent([{ min_hours_before: 0, refund_percent: 100 }], 0)).toBe(100);
  });
  it("rounds the amount down to whole rupees", () => {
    expect(refundAmount(2_450, 50)).toBe(1_225);
    expect(refundAmount(2_451, 50)).toBe(1_225);
    expect(refundAmount(3_000, 100)).toBe(3_000);
  });
});

describe("phone numbers", () => {
  it("stores Sri Lankan mobiles in one format", () => {
    for (const v of ["0767003456", "+94767003456", "94767003456", "767003456", "+94 76 700 3456", "076-700-3456", "0094767003456"]) {
      expect(normalizePhone(v)).toBe("+94767003456");
    }
  });
  it("keeps foreign numbers with a +", () => {
    expect(normalizePhone("+44 7700 900123")).toBe("+447700900123");
  });
  it("refuses things that are not phone numbers", () => {
    for (const v of ["", "12345", "0112345678", "abc", "+94 11 234 5678"]) expect(normalizePhone(v)).toBeNull();
  });
  it("shows local numbers the local way", () => {
    expect(displayPhone("+94767003456")).toBe("076 700 3456");
    expect(displayPhone("+447700900123")).toBe("+447700900123");
  });
});

describe("replyDeadline (never promise a reply while closed)", () => {
  const rules = { opensAt: 540, closesAt: 1140, openDays: [1, 2, 3, 4, 5, 6], closedDates: [], maxDaysAhead: 90 };
  const open = (t: Date) => isOpenAt(t, rules);
  const next = (t: Date) => nextOpenAt(t, rules);
  const rule = { hours: 24, until_hours_before_pickup: 3 };
  it("keeps 24 hours when that is inside opening hours", () => {
    const now = new Date("2026-12-21T10:00:00+05:30"); // Mon
    expect(replyDeadline(now, new Date("2026-12-28T09:00:00+05:30"), rule, next, open).toISOString()).toBe(new Date("2026-12-22T10:00:00+05:30").toISOString());
  });
  it("moves a night-time deadline to 2 hours after opening", () => {
    const now = new Date("2026-12-21T02:30:00+05:30"); // Mon 2:30 am -> Tue 2:30 am is closed
    expect(replyDeadline(now, new Date("2026-12-28T09:00:00+05:30"), rule, next, open).toISOString()).toBe(new Date("2026-12-22T11:00:00+05:30").toISOString());
  });
  it("skips a closed Sunday", () => {
    const now = new Date("2026-12-26T12:00:00+05:30"); // Sat noon -> Sun noon closed -> Mon 11 am
    expect(replyDeadline(now, new Date("2026-12-30T09:00:00+05:30"), rule, next, open).toISOString()).toBe(new Date("2026-12-28T11:00:00+05:30").toISOString());
  });
  it("is never later than 3 hours before pickup", () => {
    const now = new Date("2026-12-21T02:30:00+05:30");
    expect(replyDeadline(now, new Date("2026-12-22T12:00:00+05:30"), rule, next, open).toISOString()).toBe(new Date("2026-12-22T09:00:00+05:30").toISOString());
  });
  it("open 24 hours: the plain 24-hour hold", () => {
    const all = { ...rules, opensAt: 0, closesAt: 1410, allDay: true, openDays: [1, 2, 3, 4, 5, 6, 7] };
    const now = new Date("2026-12-21T02:30:00+05:30");
    expect(replyDeadline(now, new Date("2026-12-28T09:00:00+05:30"), rule, (t) => nextOpenAt(t, all), (t) => isOpenAt(t, all)).toISOString()).toBe(new Date("2026-12-22T02:30:00+05:30").toISOString());
  });
});
