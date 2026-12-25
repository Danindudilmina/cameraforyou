import { describe, expect, it } from "vitest";
import { leftToPay } from "./counter";

const line = (kind: string, amount: number, status = "confirmed", method = "bank_transfer") => ({ kind, amount, status, method });

describe("leftToPay", () => {
  it("is the whole rental before any payment", () => expect(leftToPay(9500, [])).toBe(9500));
  it("is 0 once paid", () => expect(leftToPay(9500, [line("advance", 9500)])).toBe(0));
  it("is the rest after a part payment", () => expect(leftToPay(9500, [line("advance", 6000), line("deposit_in", 5000)])).toBe(3500));
  it("is unknown while a slip is being checked", () => expect(leftToPay(9500, [line("advance", 9500, "pending")])).toBeNull());
  it("is due again when the slip's money was not found", () => expect(leftToPay(9500, [line("advance", 9500), line("refund", 9500, "confirmed", "adjustment")])).toBe(9500));
});
