import { createHash, timingSafeEqual } from "node:crypto";

/*
 * PayHere Checkout (support.payhere.lk, Checkout API, read 2026-12-16).
 * The hash and signature use the merchant secret, so they are only ever made on the server.
 */

export type PayHereConfig = { merchantId: string; secret: string; sandbox: boolean };

export function payhereConfig(): PayHereConfig | null {
  const merchantId = process.env.PAYHERE_MERCHANT_ID?.trim();
  const secret = process.env.PAYHERE_MERCHANT_SECRET?.trim();
  if (!merchantId || !secret) return null;
  return { merchantId, secret, sandbox: process.env.PAYHERE_SANDBOX !== "false" };
}

export const checkoutUrl = (c: PayHereConfig) => (c.sandbox ? "https://sandbox.payhere.lk/pay/checkout" : "https://www.payhere.lk/pay/checkout");

const md5 = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();

/** Whole rupees as PayHere wants them: "4500.00". */
export const amountText = (rupees: number) => rupees.toFixed(2);

/** hash = UPPER(MD5(merchant_id + order_id + amount + currency + UPPER(MD5(secret)))) */
export function checkoutHash(c: PayHereConfig, orderId: string, rupees: number, currency = "LKR"): string {
  return md5(c.merchantId + orderId + amountText(rupees) + currency + md5(c.secret));
}

export type Notification = {
  merchant_id: string;
  order_id: string;
  payment_id: string;
  payhere_amount: string;
  payhere_currency: string;
  status_code: string;
  md5sig: string;
  method?: string;
  status_message?: string;
};

/** md5sig = UPPER(MD5(merchant_id + order_id + payhere_amount + payhere_currency + status_code + UPPER(MD5(secret)))) */
export function signatureValid(c: PayHereConfig, n: Notification): boolean {
  const expected = md5(n.merchant_id + n.order_id + n.payhere_amount + n.payhere_currency + n.status_code + md5(c.secret));
  const given = Buffer.from((n.md5sig ?? "").toUpperCase());
  const want = Buffer.from(expected);
  return given.length === want.length && timingSafeEqual(given, want);
}

/** Read the notification form; card details PayHere sends (masked number, name, expiry) are dropped here. */
export function readNotification(form: FormData): Notification | null {
  const get = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v.trim() : "";
  };
  const n: Notification = {
    merchant_id: get("merchant_id"),
    order_id: get("order_id"),
    payment_id: get("payment_id"),
    payhere_amount: get("payhere_amount"),
    payhere_currency: get("payhere_currency"),
    status_code: get("status_code"),
    md5sig: get("md5sig"),
    method: get("method").slice(0, 20),
    status_message: get("status_message").slice(0, 200),
  };
  if (!n.merchant_id || !n.order_id || !n.payment_id || !n.payhere_amount || !n.status_code || !n.md5sig) return null;
  return n;
}

/** "4500.00" → 4500; anything that isn't exactly whole rupees → null. */
export function wholeRupees(text: string): number | null {
  return /^\d+(\.00?)?$/.test(text) ? Number.parseInt(text, 10) : null;
}
