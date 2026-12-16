"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { CART_COOKIE, serializeCart } from "@/lib/booking/cart";
import { MINE_COOKIE, mineKey, rememberMine } from "@/lib/booking/mine";
import { hashToken, tokenMatches } from "@/lib/booking/token";

/** "Book again": the same gear goes back in the booking; the customer then picks new dates. */
export async function bookAgain(code: string): Promise<void> {
  if (!/^CFY-[A-Z2-9]{4,6}$/.test(code)) redirect("/account");
  const k = await mineKey(code);
  const db = createAdminClient();
  const { data: b } = await db
    .from("bookings")
    .select("id, access_token_hash, booking_items (product_id, products (published, archived_at))")
    .eq("code", code)
    .maybeSingle();
  if (!b || !tokenMatches(k, b.access_token_hash)) redirect("/account");
  const counts = new Map<string, number>();
  for (const i of b.booking_items ?? []) {
    const p = Array.isArray(i.products) ? i.products[0] : i.products;
    if (p?.published && !p.archived_at) counts.set(i.product_id, (counts.get(i.product_id) ?? 0) + 1);
  }
  const lines = [...counts].map(([id, qty]) => ({ id, qty }));
  (await cookies()).set(CART_COOKIE, serializeCart(lines), { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax" });
  redirect("/cart");
}

/** A booking opened from its private link is saved on this phone, so the Account tab lists it. */
export async function saveToPhone(code: string, k: string): Promise<void> {
  if (!/^CFY-[A-Z2-9]{4,6}$/.test(code) || k.length > 100) return;
  const { data: b } = await createAdminClient().from("bookings").select("id, access_token_hash").eq("code", code).maybeSingle();
  if (b && b.access_token_hash === hashToken(k)) await rememberMine(code, b.id);
}

/** For a shared phone: forget the saved bookings here (nothing is deleted on our side). */
export async function forgetPhone(): Promise<void> {
  (await cookies()).delete(MINE_COOKIE);
  redirect("/account?done=forgot");
}
