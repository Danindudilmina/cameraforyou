import { describe, expect, it } from "vitest";
import { en } from "@/i18n/messages/en";
import { SUGGESTED_TERMS, agreedTerms, brokenPlaceholder, fillPolicy, termsValues, type TermsRules } from "./terms";

const off: TermsRules = {
  depositsOn: false,
  advanceOn: false,
  advance: { percent: 100 },
  lateFeeOn: false,
  lateSteps: [
    { up_to_hours: 6, by: "rupees", amount: 500 },
    { up_to_hours: 8, by: "days", amount: 0.5 },
    { up_to_hours: 24, by: "days", amount: 2 },
  ],
  graceHours: 4,
  cancellationFeeOn: false,
  cancellation: [
    { min_hours_before: 48, refund_percent: 100 },
    { min_hours_before: 24, refund_percent: 50 },
  ],
  refundByUs: 100,
  idRetentionDays: 90,
};
const read = (over: Partial<TermsRules>) => fillPolicy(SUGGESTED_TERMS, termsValues({ ...off, ...over }, en.policies));
const numbers = (text: string) => text.split("\n").map((l) => Number(/^(\d+)\./.exec(l)?.[1]));

describe("rental terms follow the switches", () => {
  it("says nothing about a deposit, advance, late fee or part refund while they are off", () => {
    const text = read({});
    expect(text).not.toMatch(/deposit|advance|late fee|%|\{|\}|\|/i);
    expect(text).toContain("pay the rental now by bank transfer, or when you collect");
    expect(text).toContain("cancel any time before pickup and get back everything you paid");
    expect(numbers(text)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("brings each one back when it is on", () => {
    const deposit = read({ depositsOn: true });
    expect(deposit).toContain("3. **Deposit.**");
    expect(numbers(deposit)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(read({ advanceOn: true, advance: { percent: 30 } })).toContain("You pay 30% of the rental by bank transfer to confirm");
    expect(read({ lateFeeOn: true })).toContain("Up to 4 hours after the agreed time is free. After that a late fee is added for the whole booking: up to 6 hours late, Rs 500; up to 8 hours late, half a day's price; up to 24 hours late, 2 days' price.");
    expect(read({ cancellationFeeOn: true })).toContain("More than 48 hours before pickup: 100% of what you paid back; 24 to 48 hours before pickup: 50% of what you paid back; Less than 24 hours before pickup: no refund; If we cancel: 100% of what you paid back.");
  });

  it("leaves no bracket behind for any mix of switches", () => {
    for (let m = 0; m < 16; m++) {
      const text = read({ depositsOn: !!(m & 1), advanceOn: !!(m & 2), lateFeeOn: !!(m & 4), cancellationFeeOn: !!(m & 8) });
      expect(text).not.toMatch(/[{}|]| {2}/);
      expect(numbers(text)).toEqual(Array.from({ length: m & 1 ? 9 : 8 }, (_, i) => i + 1));
    }
  });

  it("leaves out late prices the free hours already cover", () => {
    expect(read({ lateFeeOn: true, graceHours: 6 })).not.toContain("up to 6 hours late");
    expect(read({ lateFeeOn: true, graceHours: 0 })).not.toContain("is free");
  });
});

describe("the wording a customer agreed to", () => {
  const today = termsValues({ ...off, depositsOn: true, lateFeeOn: true }, en.policies);
  it("stays when a switch changes later", () => {
    const booked = termsValues(off, en.policies);
    expect(agreedTerms(SUGGESTED_TERMS, { terms: booked }, today)).toBe(read({}));
  });
  it("uses today's rules only for a booking that saved none", () => {
    expect(agreedTerms(SUGGESTED_TERMS, {}, today)).toBe(read({ depositsOn: true, lateFeeOn: true }));
  });
  it("does not touch older wording without {words}", () => {
    const old = "1. **A.** One.\n2. **B.** Two.";
    expect(agreedTerms(old, null, today)).toBe(old);
  });
});

describe("brokenPlaceholder", () => {
  it("accepts the suggested wording and the other policies' words", () => {
    expect(brokenPlaceholder(SUGGESTED_TERMS)).toBeNull();
    expect(brokenPlaceholder("{rules} and {idDays}")).toBeNull();
  });
  it("finds unknown words and open brackets", () => {
    expect(brokenPlaceholder("Hello {depositt?a|b}")).toBe("{depositt}");
    expect(brokenPlaceholder("{deposit?a|b")).toBe("{");
    expect(brokenPlaceholder("{deposit?only one}")).toBe("{");
  });
});
