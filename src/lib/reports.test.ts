import { describe, expect, it } from "vitest";
import { bookingsByMonth, depositsHeld, incomeByMonth, incomeOf, lastMonths, monthKey, toCsv, unitUse, type PaymentRow } from "./reports";

const p = (kind: string, amount: number, created_at = "2026-12-10T10:00:00+05:30", extra: Partial<PaymentRow> = {}): PaymentRow => ({
  kind,
  amount,
  method: "cash",
  status: "confirmed",
  created_at,
  booking_id: "b1",
  ...extra,
});

describe("reports", () => {
  it("uses Colombo months", () => {
    expect(monthKey("2026-11-30T19:00:00Z")).toBe("2026-12"); // 00:30 on 1 Dec in Colombo
    expect(lastMonths(new Date("2026-02-15T00:00:00+05:30"), 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });

  it("never counts deposits as income", () => {
    expect(incomeOf(p("deposit_in", 30000))).toBe(0);
    expect(incomeOf(p("deposit_out", 30000))).toBe(0);
    expect(incomeOf(p("advance", 5700))).toBe(5700);
    expect(incomeOf(p("refund", 5700))).toBe(-5700);
    expect(incomeOf(p("advance", 5700, undefined, { status: "pending" }))).toBe(0);
  });

  it("adds up income by month: rental + charges − refunds", () => {
    const rows = [
      p("advance", 5700),
      p("balance", 13300),
      p("deposit_in", 30000),
      p("late_fee", 9500, undefined, { method: "adjustment" }), // taken from the deposit: still income
      p("deposit_out", 20500),
      p("refund", 1000),
      p("advance", 9999, "2026-11-05T10:00:00+05:30"),
      p("advance", 777, undefined, { status: "rejected" }),
    ];
    const [nov, dec] = incomeByMonth(rows, ["2026-11", "2026-12"]);
    expect(nov.income).toBe(9999);
    expect(dec).toEqual({ month: "2026-12", rental: 19000, charges: 9500, refunds: 1000, income: 27500 });
  });

  it("counts bookings made and cancellations by month", () => {
    const b = (status: string) => ({ id: status, code: "CFY-AAAA", status, created_at: "2026-12-01T10:00:00+05:30", pickup_at: "", rental_fee: 0 });
    const [m] = bookingsByMonth([b("closed"), b("confirmed"), b("cancelled"), b("no_show"), b("expired"), b("awaiting_review")], ["2026-12"]);
    expect(m).toEqual({ month: "2026-12", made: 6, goingAhead: 2, cancelled: 1, noShow: 1, expiredOrRejected: 1 });
  });

  it("counts unit use only for rentals that went ahead", () => {
    const units = [
      { id: "u1", label: "R6 #1", product: "Canon R6", place: "Moratuwa", purchase_cost: 100000 },
      { id: "u2", label: "R6 #2", product: "Canon R6", place: "Galle", purchase_cost: null },
    ];
    const bookings = new Map([
      ["a", { status: "closed", charged_days: 2 }],
      ["b", { status: "cancelled", charged_days: 5 }],
      ["c", { status: "picked_up", charged_days: 3 }],
    ]);
    const items = [
      { unit_id: "u1", line_total: 19000, booking_id: "a" },
      { unit_id: "u1", line_total: 50000, booking_id: "b" },
      { unit_id: "u1", line_total: 6000, booking_id: "c" },
    ];
    const [u1, u2] = unitUse(units, items, bookings);
    expect(u1).toMatchObject({ id: "u1", rentals: 2, days: 5, earned: 25000, paidBackPercent: 25 });
    expect(u2).toMatchObject({ id: "u2", rentals: 0, paidBackPercent: null });
  });

  it("lists deposits still held", () => {
    const rows = [
      p("deposit_in", 30000, undefined, { booking_id: "a" }),
      p("deposit_in", 20000, undefined, { booking_id: "b" }),
      p("late_fee", 5000, undefined, { booking_id: "b", method: "adjustment" }),
      p("deposit_out", 15000, undefined, { booking_id: "b" }),
    ];
    const bookings = new Map([
      ["a", { code: "CFY-AAAA", customer: "A", status: "picked_up", rental_fee: 0 }],
      ["b", { code: "CFY-BBBB", customer: "B", status: "closed", rental_fee: 0 }],
    ]);
    expect(depositsHeld(rows, bookings)).toEqual([{ booking_id: "a", code: "CFY-AAAA", customer: "A", status: "picked_up", held: 30000 }]);
  });

  it("writes safe CSV", () => {
    const csv = toCsv(["Name", "Amount"], [["=HYPERLINK(\"x\")", 5], ["A, B", null]]);
    expect(csv).toBe('﻿Name,Amount\r\n"\'=HYPERLINK(""x"")",5\r\n"A, B",\r\n');
  });
});
