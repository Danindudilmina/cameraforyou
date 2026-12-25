import { describe, expect, it } from "vitest";
import { agreedLateDayHours, feeForDays, lateFee, moneyState, settleDeposit, shownPayments, bankPayments, type LedgerLine } from "./counter";

const at = (h: number) => new Date(Date.UTC(2026, 11, 22, 4, 30) + h * 3_600_000);

describe("lateFee", () => {
  it("is free inside the grace period", () => {
    expect(lateFee(at(0), at(2), 2, 8000).fee).toBe(0);
    expect(lateFee(at(0), at(-5), 2, 8000).fee).toBe(0);
  });
  it("charges each started hour after the grace at the daily price ÷ 24", () => {
    expect(lateFee(at(0), at(2.1), 2, 8000)).toMatchObject({ charged: 1, fee: 333 });
    expect(lateFee(at(0), at(5), 2, 8000)).toMatchObject({ charged: 3, fee: 1000 });
    expect(lateFee(at(0), at(12), 2, 8000)).toMatchObject({ charged: 10, fee: 3333 });
    expect(lateFee(at(0), at(24), 2, 8000)).toMatchObject({ charged: 22, fee: 7333 });
    expect(lateFee(at(0), at(26), 2, 8000)).toMatchObject({ charged: 24, fee: 8000 });
  });
  it("is never more than the old rule of a day for each started 24 hours", () => {
    for (let h = 0; h <= 200; h += 0.5) expect(lateFee(at(0), at(h), 2, 8500).fee).toBeLessThanOrEqual(h <= 2 ? 0 : Math.ceil((h - 2) / 24) * 8500);
  });
  it("uses the rate from Settings, as saved on the booking", () => {
    expect(lateFee(at(0), at(5), 2, 8000, 12)).toMatchObject({ charged: 3, fee: 2000 });
    expect(agreedLateDayHours({ late_day_hours: 12 })).toBe(12);
    expect(agreedLateDayHours({ late_hours: 5 })).toBe(24);
    expect(agreedLateDayHours(null)).toBe(24);
  });
  it("adds up all items on the booking", () => {
    expect(lateFee(at(0), at(14), 2, 8000 + 400).fee).toBe(4200);
  });
});

describe("moneyState", () => {
  const lines: LedgerLine[] = [
    { kind: "advance", method: "bank_transfer", amount: 4800, status: "confirmed" },
    { kind: "advance", method: "bank_transfer", amount: 4800, status: "rejected" },
    { kind: "balance", method: "cash", amount: 11200, status: "confirmed" },
    { kind: "deposit_in", method: "cash", amount: 25000, status: "confirmed" },
  ];
  it("counts rental money and the deposit separately", () => {
    expect(moneyState(16000, lines)).toEqual({ rentalPaid: 16000, rentalOwed: 0, depositHeld: 25000, owedBack: 0 });
  });
  it("lowers the deposit held by charges taken out of it and by deposit given back", () => {
    const after = [
      ...lines,
      { kind: "late_fee", method: "adjustment", amount: 8000, status: "confirmed" },
      { kind: "deposit_out", method: "bank_transfer", amount: 17000, status: "pending" },
    ];
    expect(moneyState(16000, after)).toMatchObject({ depositHeld: 17000, owedBack: 17000 });
    after[after.length - 1] = { ...after[after.length - 1], status: "confirmed" };
    expect(moneyState(16000, after)).toMatchObject({ depositHeld: 0, owedBack: 0 });
  });
  it("owes the rental again when a slip payment never reached the bank", () => {
    const slip = [{ kind: "advance", method: "bank_transfer", amount: 16000, status: "confirmed" }];
    expect(moneyState(16000, slip)).toMatchObject({ rentalPaid: 16000, rentalOwed: 0 });
    const corrected = [...slip, { kind: "refund", method: "adjustment", amount: 16000, status: "confirmed" }];
    expect(moneyState(16000, corrected)).toMatchObject({ rentalPaid: 0, rentalOwed: 16000, depositHeld: 0, owedBack: 0 });
  });
  it("shows a slip whose money never came as one line, marked not found", () => {
    const slip = { id: "s", kind: "advance", method: "bank_transfer", amount: 16000, status: "confirmed", slipPath: "x/slip.jpg", corrects: null };
    const fix = { id: "f", kind: "refund", method: "adjustment", amount: 16000, status: "confirmed", slipPath: null, corrects: "s" };
    const cash = { id: "c", kind: "balance", method: "cash", amount: 16000, status: "confirmed", slipPath: null, corrects: null };
    expect(shownPayments([slip])).toEqual([{ ...slip, notFound: false }]);
    expect(shownPayments([slip, fix, cash])).toEqual([{ ...slip, notFound: true }, { ...cash, notFound: false }]);
  });
  it("a transfer at the counter can be marked not found on its own", () => {
    const slip = { id: "s", kind: "advance", method: "bank_transfer", amount: 16000, status: "confirmed", slipPath: "x/slip.jpg", corrects: null };
    const counter = { id: "t", kind: "balance", method: "bank_transfer", amount: 6000, status: "confirmed", slipPath: null, corrects: null };
    const cash = { ...counter, id: "c", method: "cash" };
    const fix = { id: "f", kind: "refund", method: "adjustment", amount: 6000, status: "confirmed", slipPath: null, corrects: "t" };
    expect(bankPayments([slip, counter, cash]).map((p) => p.id)).toEqual(["s", "t"]);
    expect(bankPayments([slip, counter, fix]).map((p) => p.id)).toEqual(["s"]);
    expect(shownPayments([slip, counter, fix]).map((p) => p.notFound)).toEqual([false, true]);
    expect(moneyState(22000, [slip, counter, fix])).toMatchObject({ rentalPaid: 16000, rentalOwed: 6000 });
  });
  it("shows rental still owed after an extension", () => {
    expect(moneyState(24000, lines).rentalOwed).toBe(8000);
  });
});

describe("settleDeposit", () => {
  it("gives the whole deposit back when nothing is charged", () => {
    const r = settleDeposit(25000, [], "cash");
    expect(r).toMatchObject({ depositBack: 25000, customerPays: 0 });
    expect(r.entries).toEqual([{ kind: "deposit_out", method: "cash", amount: 25000, note: "Deposit back" }]);
  });
  it("takes charges out of the deposit first", () => {
    const r = settleDeposit(25000, [{ kind: "late_fee", amount: 8000, note: "Late" }, { kind: "damage_charge", amount: 2000, note: "Scratch" }], "bank_transfer");
    expect(r).toMatchObject({ depositBack: 15000, customerPays: 0, charged: 10000 });
    expect(r.entries.map((e) => [e.kind, e.method, e.amount])).toEqual([
      ["late_fee", "adjustment", 8000],
      ["damage_charge", "adjustment", 2000],
      ["deposit_out", "bank_transfer", 15000],
    ]);
  });
  it("asks the customer for what the deposit does not cover", () => {
    const r = settleDeposit(5000, [{ kind: "damage_charge", amount: 12000, note: "Cracked screen" }], "cash");
    expect(r).toMatchObject({ depositBack: 0, customerPays: 7000 });
    expect(r.entries.map((e) => [e.method, e.amount])).toEqual([
      ["adjustment", 5000],
      ["cash", 7000],
    ]);
  });
  it("balances: charges + deposit back = deposit held + customer pays", () => {
    for (const held of [0, 3000, 25000]) {
      const r = settleDeposit(held, [{ kind: "balance", amount: 4000, note: "x" }, { kind: "late_fee", amount: 8000, note: "y" }], "cash");
      expect(r.charged + r.depositBack).toBe(held + r.customerPays);
    }
  });
});

describe("feeForDays", () => {
  const tiers = [{ min_days: 3, percent: 10 }, { min_days: 7, percent: 25 }];
  it("prices each item with the booking's discounts", () => {
    expect(feeForDays([8000], 2, tiers)).toBe(16000);
    expect(feeForDays([8000, 400], 3, tiers)).toBe(21600 + 1080);
  });
});
