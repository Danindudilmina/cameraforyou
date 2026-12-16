"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { cookies } from "next/headers";
import { getSignedInCustomer, sendLoginCode, verifyLoginCode } from "@/lib/customer";
import { CART_COOKIE, serializeCart } from "@/lib/booking/cart";

export type Result = { ok: true; devCode?: string } | { ok: false; error: string };

export async function accountSendCode(email: string): Promise<Result> {
  const t = getMessages().checkout.details.errors;
  const r = await sendLoginCode(email);
  if (!r.ok) return { ok: false, error: r.reason === "tooMany" ? t.tooMany : r.reason === "email" ? t.email : t.send };
  return { ok: true, devCode: r.devCode };
}

export async function accountVerify(email: string, code: string): Promise<Result> {
  const userId = await verifyLoginCode(email, code);
  if (!userId) return { ok: false, error: getMessages().checkout.details.errors.code };
  // Someone who booked before signing in: link their customer record by the email they just proved.
  await createAdminClient().from("customers").update({ auth_user_id: userId }).eq("email", email.trim().toLowerCase()).is("auth_user_id", null);
  redirect("/account");
}

export async function accountSignOut() {
  await (await createClient()).auth.signOut();
  redirect("/account");
}

/** "Book again": the same gear goes back in the booking; the customer then picks new dates. */
export async function bookAgain(code: string): Promise<void> {
  const me = await getSignedInCustomer();
  if (!me || !/^CFY-[A-Z2-9]{4,6}$/.test(code)) redirect("/account");
  const db = createAdminClient();
  const { data: b } = await db.from("bookings").select("id, booking_items (product_id, products (published, archived_at))").eq("code", code).eq("customer_id", me.id).maybeSingle();
  if (!b) redirect("/account");
  const counts = new Map<string, number>();
  for (const i of b.booking_items ?? []) {
    const p = Array.isArray(i.products) ? i.products[0] : i.products;
    if (p?.published && !p.archived_at) counts.set(i.product_id, (counts.get(i.product_id) ?? 0) + 1);
  }
  const lines = [...counts].map(([id, qty]) => ({ id, qty }));
  (await cookies()).set(CART_COOKIE, serializeCart(lines), { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax" });
  redirect("/cart");
}
