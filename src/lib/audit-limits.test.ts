/* Audit, 26 Dec 2026: every price and time limit just below, exactly at and just above it, with the owner's live Settings. */
import { describe, expect, it } from "vitest";
import { chargedDays } from "./rental-days";
import { rentalPrice } from "./pricing";
import { lateFee, agreedLateRule, type LateStep } from "./booking/counter";
import { customerRefundPercent, normalizePhone, replyDeadline, windowDeadline, advanceAmount } from "./booking/rules";
import { checkDates, type DateRules } from "./catalogue/dates";
import { inReminderHours } from "./messages/quiet";

const GRACE = 4, TIERS = [{ min_days: 3, percent: 10 }, { min_days: 7, percent: 25 }];
const start = new Date("2027-01-10T09:00:00+05:30"), after = (h: number, m = 0) => new Date(start.getTime() + h * 36e5 + m * 6e4);
const price = (h: number, m = 0) => rentalPrice(10000, chargedDays(start, after(h, m), GRACE), TIERS).total;

describe("price for an item at Rs 10,000 a day", () => {
  it.each([
    [5, 0, 10000], [24, 0, 10000], [27, 59, 10000], [28, 0, 10000], [28, 1, 20000], [52, 0, 20000], [52, 1, 27000], [72, 0, 27000], [96, 0, 36000],
    [120, 0, 45000], [144, 0, 52500], [168, 0, 52500], [172, 0, 52500], [172, 1, 60000],
  ])("%i h %i min = Rs %i", (h, m, want) => expect(price(h, m)).toBe(want));
  it("26 h and 26 h 1 min are both one day with 4 free hours", () => { expect(price(26)).toBe(10000); expect(price(26, 1)).toBe(10000); });
  it("a longer rental never costs less than a shorter one, 1 to 90 days, for every real price", () => {
    for (const d of [400, 1500, 2000, 2500, 2800, 3000, 4000, 5000, 6000, 6500, 8000, 8500, 9500, 10000, 12000]) for (let n = 1; n < 90; n++) expect(rentalPrice(d, n + 1, TIERS).total).toBeGreaterThanOrEqual(rentalPrice(d, n, TIERS).total);
  });
  it("advance for 6 days with the 30% in the documents = Rs 15,800", () => expect(advanceAmount(52500, { percent: 30, round_up_to: 100 })).toBe(15800));
});

describe("late fee, live list, everything on the booking Rs 10,000 a day", () => {
  const STEPS: LateStep[] = [{ up_to_hours: 4, by: "rupees", amount: 200 }, { up_to_hours: 8, by: "days", amount: 0.5 }, { up_to_hours: 24, by: "days", amount: 2 }, { up_to_hours: 36, by: "days", amount: 3 }];
  const late = (h: number, m = 0) => lateFee(start, after(h, m), GRACE, 10000, agreedLateRule({ late_steps: STEPS })).fee;
  it.each([[0, 0, 0], [2, 0, 0], [2, 1, 0], [4, 0, 0], [4, 1, 5000], [8, 0, 5000], [8, 1, 20000], [24, 0, 20000], [24, 1, 30000], [26, 0, 30000], [26, 1, 30000], [36, 0, 30000], [36, 1, 40000], [60, 0, 40000], [60, 1, 50000]])("%i h %i min late = Rs %i", (h, m, want) => expect(late(h, m)).toBe(want));
  it("the first line (up to 4 hours, Rs 200) is charged at some lateness", () => { const fees = new Set<number>(); for (let m = 0; m <= 48 * 60; m++) fees.add(late(0, m)); expect([...fees]).toContain(200); });
});

describe("cancelling by the customer", () => {
  const T = [{ min_hours_before: 48, refund_percent: 100 }, { min_hours_before: 24, refund_percent: 50 }, { min_hours_before: 0, refund_percent: 0 }];
  it.each([[72, 100], [48 + 1 / 60, 100], [48, 50], [24 + 1 / 60, 50], [24, 50], [24 - 1 / 60, 0], [1, 0], [0, 0], [-1, 0]])("%d h before pickup = %i%% back", (h, want) => expect(customerRefundPercent(T, h)).toBe(want));
});

describe("dates", () => {
  const R: DateRules = { opensAt: 0, closesAt: 1410, allDay: true, openDays: [1, 2, 3, 4, 5, 6, 7], closedDates: ["2027-01-16"], maxDaysAhead: 90 };
  const now = new Date("2026-12-26T10:00:00+05:30"), chk = (s: string, e: string, a = 600, b = 600, r = R) => checkDates({ start: s, end: e, pickupMinutes: a, returnMinutes: b }, r, now);
  it("past, now, order", () => { expect(chk("2026-12-25", "2026-12-28")).toBe("past"); expect(chk("2026-12-26", "2026-12-28")).toBe("past"); expect(chk("2026-12-26", "2026-12-28", 630)).toBeNull(); expect(chk("2026-12-28", "2026-12-28")).toBe("order"); });
  it("closed day at either end", () => { expect(chk("2027-01-16", "2027-01-18")).toBe("closed"); expect(chk("2027-01-14", "2027-01-16")).toBe("closed"); expect(chk("2027-01-15", "2027-01-17")).toBeNull(); });
  it("90 days ahead is the last day", () => { expect(chk("2027-03-25", "2027-03-26")).toBeNull(); expect(chk("2027-03-26", "2027-03-27")).toBe("too-far"); });
  it("outside opening hours", () => { const h = { ...R, opensAt: 540, closesAt: 1140, allDay: false }; expect(chk("2027-01-05", "2027-01-06", 510, 600, h)).toBe("hours"); expect(chk("2027-01-05", "2027-01-06", 540, 1140, h)).toBeNull(); expect(chk("2027-01-05", "2027-01-06", 600, 1170, h)).toBe("hours"); expect(chk("2027-01-05", "2027-01-06", 601)).toBe("hours"); });
  it("month end, year end and 29 February", () => {
    const d = (a: string, b: string) => chargedDays(new Date(`${a}T09:00:00+05:30`), new Date(`${b}T09:00:00+05:30`), GRACE);
    expect(d("2027-01-30", "2027-02-02")).toBe(3); expect(d("2026-12-30", "2027-01-02")).toBe(3); expect(d("2028-02-28", "2028-03-01")).toBe(2); expect(d("2027-02-28", "2027-03-01")).toBe(1);
  });
});

it("reminders 8:00 am to 9:00 pm Colombo", () => { const t = (h: string) => inReminderHours(new Date(`2027-01-10T${h}:00+05:30`)); expect([t("07:59"), t("08:00"), t("20:59"), t("21:00")]).toEqual([false, true, true, false]); });
it("phone numbers typed in different ways", () => { for (const n of ["0767003456", "+94767003456", "94767003456", "076 700 3456", " 076-700-3456 ", "0094767003456", "767003456"]) expect(normalizePhone(n)).toBe("+94767003456"); expect(normalizePhone("+44 7911 123456")).toBe("+447911123456"); for (const n of ["", "abc", "12345", "0112345678", "+94112345678", "07670034567"]) expect(normalizePhone(n)).toBeNull(); });
it("payment window: 12 h, or until 2 h before pickup", () => { const n = new Date("2027-01-10T09:00:00+05:30"); expect(windowDeadline(n, after(48), { hours: 12, until_hours_before_pickup: 2 }).getTime() - n.getTime()).toBe(12 * 36e5); expect(windowDeadline(n, after(5), { hours: 12, until_hours_before_pickup: 2 }).getTime() - n.getTime()).toBe(3 * 36e5); });
it("reply deadline never after 3 h before pickup", () => { expect(replyDeadline(start, after(20), { hours: 24, until_hours_before_pickup: 3 }, (t) => t, () => true).getTime()).toBe(after(17).getTime()); });
