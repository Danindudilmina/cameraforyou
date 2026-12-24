"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { one } from "@/lib/cn";
import { createAdminClient } from "@/lib/supabase/admin";
import { CART_COOKIE, MAX_CART_LINES, parseCart, serializeCart } from "@/lib/booking/cart";
import { COUPON_COOKIE } from "@/lib/booking/quote";
import { keepNumber, mineKey, putMineAway, readNumber, rememberMine } from "@/lib/booking/mine";
import { normalizePhone } from "@/lib/booking/rules";
import { deviceTag, hashToken, tokenMatches } from "@/lib/booking/token";

/** "Book again": the same gear joins whatever is already being chosen; the customer then picks new dates. */
export async function bookAgain(code: string): Promise<void> {
  if (!/^CFY-[A-Z2-9]{4,6}$/.test(code)) redirect("/cart");
  const k = await mineKey(code);
  const db = createAdminClient();
  const { data: b } = await db
    .from("bookings")
    .select("id, access_token_hash, customers (phone), booking_items (product_id, products (published, archived_at))")
    .eq("code", code)
    .maybeSingle();
  if (!b) redirect("/cart");
  const number = await readNumber();
  if (!tokenMatches(k, b.access_token_hash) && !(number && one(b.customers)?.phone === number)) redirect("/cart");
  const counts = new Map<string, number>();
  for (const i of b.booking_items ?? []) {
    const p = Array.isArray(i.products) ? i.products[0] : i.products;
    if (p?.published && !p.archived_at) counts.set(i.product_id, (counts.get(i.product_id) ?? 0) + 1);
  }
  const jar = await cookies();
  const lines = parseCart(jar.get(CART_COOKIE)?.value);
  for (const [id, qty] of counts) {
    const there = lines.find((l) => l.id === id);
    if (there) there.qty = Math.max(there.qty, qty);
    else if (lines.length < MAX_CART_LINES) lines.push({ id, qty });
  }
  jar.set(CART_COOKIE, serializeCart(lines), { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax" });
  redirect("/cart");
}

/** A booking opened from its private link is saved on this phone, so the Booking tab lists it. */
export async function saveToPhone(code: string, k: string): Promise<void> {
  if (!/^CFY-[A-Z2-9]{4,6}$/.test(code) || k.length > 100) return;
  const { data: b } = await createAdminClient().from("bookings").select("id, access_token_hash").eq("code", code).maybeSingle();
  if (b && b.access_token_hash === hashToken(k)) await rememberMine(code, b.id);
}

/** For a shared device: stop listing the saved bookings here (nothing is deleted on our side). The rest is done in the browser. */
export async function forgetPhone(rawPhone: string): Promise<{ tag: string | null }> {
  await putMineAway();
  await keepNumber(null);
  (await cookies()).delete(COUPON_COOKIE);
  const phone = normalizePhone(String(rawPhone).slice(0, 30));
  // The browser keeps the saved gear aside under this tag.
  return { tag: phone && deviceTag(phone) };
}
