import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { amountText, checkoutHash, signatureValid, wholeRupees, readNotification } from "./payhere";

const md5 = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();
const c = { merchantId: "1211149", secret: "test-secret", sandbox: true };

describe("PayHere", () => {
  it("formats amounts with two decimals", () => {
    expect(amountText(4500)).toBe("4500.00");
  });
  it("makes the checkout hash in PayHere's order", () => {
    expect(checkoutHash(c, "CFY-ABCD", 4500)).toBe(md5("1211149CFY-ABCD4500.00LKR" + md5("test-secret")));
  });
  it("accepts a correct signature and rejects a changed amount", () => {
    const n = { merchant_id: "1211149", order_id: "CFY-ABCD", payment_id: "320025", payhere_amount: "4500.00", payhere_currency: "LKR", status_code: "2", md5sig: "" };
    n.md5sig = md5(n.merchant_id + n.order_id + n.payhere_amount + n.payhere_currency + n.status_code + md5(c.secret));
    expect(signatureValid(c, n)).toBe(true);
    expect(signatureValid(c, { ...n, payhere_amount: "1.00" })).toBe(false);
    expect(signatureValid({ ...c, secret: "other" }, n)).toBe(false);
  });
  it("reads whole rupees only", () => {
    expect(wholeRupees("4500.00")).toBe(4500);
    expect(wholeRupees("4500.50")).toBeNull();
    expect(wholeRupees("abc")).toBeNull();
  });
  it("drops card details from the notification", () => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ merchant_id: "1", order_id: "CFY-A", payment_id: "9", payhere_amount: "1.00", payhere_currency: "LKR", status_code: "2", md5sig: "X", card_no: "************4564", card_holder_name: "A" })) f.set(k, v);
    const n = readNotification(f)!;
    expect(JSON.stringify(n)).not.toContain("4564");
  });
});
