import { describe, expect, it } from "vitest";
import { DEFAULT_LATE_STEPS as LIST, agreedLateRule, lateFee, moneyState, settleDeposit, shownPayments, bankPayments, type LedgerLine } from "./counter";

const at = (h: number) => new Date(Date.UTC(2026, 11, 22, 4, 30) + h * 3_600_000);

describe("lateFee", () => {
  it("is free inside the grace period", () => {
    expect(lateFee(at(0), at(2), 2, 8000, LIST)).toMatchObject({ fee: 0, how: "in_time" });
    expect(lateFee(at(0), at(-5), 2, 8000, "hourly").fee).toBe(0);
  });
  it("follows the owner's price list, counted from the return time", () => {
    const fee = (h: number) => lateFee(at(0), at(h), 2, 8000, LIST).fee;
    expect([2.1, 4, 4.1, 8, 8.1, 24, 25, 36].map(fee)).toEqual([500, 500, 4000, 4000, 16000, 16000, 24000, 24000]);
  });
  it("adds a day's price for each started 24 hours after the last line", () => {
    expect(lateFee(at(0), at(37), 2, 8000, LIST)).toMatchObject({ fee: 32000, how: "beyond" });
    expect(lateFee(at(0), at(60), 2, 8000, LIST).fee).toBe(32000);
    expect(lateFee(at(0), at(61), 2, 8000, LIST).fee).toBe(40000);
  });
  it("does not mind the order the lines were typed in", () => {
    expect(lateFee(at(0), at(3), 2, 8000, [...LIST].reverse()).fee).toBe(500);
  });
  it("keeps the hourly fee for bookings made before the list, and none while switched off", () => {
    expect(agreedLateRule({})).toBe("hourly");
    expect(agreedLateRule(null)).toBe("hourly");
    expect(lateFee(at(0), at(12), 2, 8000, "hourly").fee).toBe(3333);
    expect(agreedLateRule({ late_steps: LIST })).toEqual(LIST);
    expect(agreedLateRule({ late_steps: LIST }, false)).toBe("off");
    // Booked while the fee was switched off: never charged later.
    expect(agreedLateRule({ late_steps: [] })).toBe("off");
    expect(lateFee(at(0), at(50), 2, 8000, "off")).toMatchObject({ fee: 0, how: "off" });
  });
  it("adds up all items on the booking", () => {
    expect(lateFee(at(0), at(8), 2, 8000 + 400, LIST).fee).toBe(4200);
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

describe("paid too much after the booking got shorter", () => {
  const paid = { kind: "advance", method: "bank_transfer", amount: 17550, status: "confirmed" };
  const back = (status: string) => ({ kind: "refund", method: "bank_transfer", amount: 11050, status, corrects: "p1" });
  it("no longer counts as paid, whether it is waiting or sent", () => {
    for (const s of ["pending", "confirmed"]) expect(moneyState(6500, [paid, back(s)])).toMatchObject({ rentalPaid: 6500, rentalOwed: 0 });
    expect(moneyState(13000, [paid, back("confirmed")]).rentalOwed).toBe(6500);
    expect(moneyState(13000, [paid, back("rejected")]).rentalOwed).toBe(0);
  });
  it("the refund of a cancelled booking leaves what was paid as it is", () => {
    expect(moneyState(17550, [paid, { ...back("pending"), amount: 17550, corrects: null }]).rentalPaid).toBe(17550);
  });
});
