"use server";

import { cookies } from "next/headers";
import { COUPON_COOKIE } from "@/lib/booking/quote";
import { cleanCode, CODE_PATTERN } from "@/lib/coupons";
import { getFeatures } from "@/lib/features";
import { getMessages } from "@/i18n";

/**
 * Keeps the typed coupon code in a cookie. Only the code is stored: the server works out the
 * discount itself on every page and again when the booking is made.
 */
export async function applyCoupon(raw: string): Promise<{ ok: boolean; error?: string }> {
  if (!(await getFeatures()).coupons) return { ok: false };
  const code = cleanCode(String(raw ?? ""));
  if (!CODE_PATTERN.test(code)) return { ok: false, error: getMessages().cart.couponFormat };
  (await cookies()).set(COUPON_COOKIE, code, { path: "/", maxAge: 60 * 60 * 24 * 7, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  return { ok: true };
}

export async function removeCoupon(): Promise<void> {
  (await cookies()).delete(COUPON_COOKIE);
}
