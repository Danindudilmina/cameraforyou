import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { alreadyThere, stableId } from "@/lib/stable-id";

/*
 * Customers book with name and WhatsApp number; email is optional (owner decision, 16 Dec 2026).
 * There is no customer login: the private booking link (and this phone's saved list) is the access.
 * Entering the phone number opens the same on any device (canViewBooking).
 */
export type Customer = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  whatsappOptIn: boolean;
  verification: "unverified" | "pending" | "verified" | "rejected";
  flag: "none" | "needs_approval" | "do_not_rent";
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isEmail = (s: string) => EMAIL.test(s) && s.length <= 254;

const COLS = "id, full_name, phone, email, whatsapp_opt_in, verification, flag";
type Row = { id: string; full_name: string; phone: string; email: string | null; whatsapp_opt_in: boolean; verification: Customer["verification"]; flag: Customer["flag"] };
const toCustomer = (r: Row): Customer => ({
  id: r.id,
  fullName: r.full_name,
  phone: r.phone,
  email: r.email,
  whatsappOptIn: r.whatsapp_opt_in,
  verification: r.verification,
  flag: r.flag,
});

/** The customer with this WhatsApp number (stored form, e.g. +94767003456), if we know them. */
export async function findCustomerByPhone(phone: string): Promise<Customer | null> {
  const { data } = await createAdminClient().from("customers").select(COLS).eq("phone", phone).order("created_at").limit(1).maybeSingle();
  return data ? toCustomer(data as Row) : null;
}

/** Another customer already has this email. */
export async function emailTaken(email: string): Promise<boolean> {
  const { count } = await createAdminClient().from("customers").select("id", { count: "exact", head: true }).eq("email", email.toLowerCase());
  return Boolean(count);
}

/**
 * The customer record for these details: found by WhatsApp number only, or created. Never found by
 * email: anyone can type somebody else's address, and would then see that person's bookings.
 * Details already on file are never overwritten from the form (anyone can type a number), except
 * that a missing email is filled in and a ticked WhatsApp box switches WhatsApp on.
 * An email that belongs to someone else is left off the new record; a block the owner set on that
 * person is carried over, so a new number is no way around it.
 */
export async function findOrCreateCustomer(v: { fullName: string; phone: string; email: string | null; whatsapp: boolean }): Promise<Customer> {
  const db = createAdminClient();
  const email = v.email?.toLowerCase() || null;
  let { data: row } = await db.from("customers").select(COLS).eq("phone", v.phone).order("created_at").limit(1).maybeSingle();

  if (row) {
    const update: Record<string, unknown> = {};
    if (!row.email && email) {
      const { count } = await db.from("customers").select("id", { count: "exact", head: true }).eq("email", email);
      if (!count) update.email = email;
    }
    if (v.whatsapp && !row.whatsapp_opt_in) Object.assign(update, { whatsapp_opt_in: true, whatsapp_opt_in_at: new Date().toISOString(), whatsapp_opt_in_source: "checkout" });
    if (Object.keys(update).length) {
      const { data, error } = await db.from("customers").update(update).eq("id", row.id).select(COLS).single();
      if (error) throw new Error(error.message);
      row = data;
    }
    return toCustomer(row as Row);
  }

  const sameEmail = async () => (email ? (await db.from("customers").select("flag").eq("email", email).maybeSingle()).data : null);
  const add = (id: string, other: { flag: Customer["flag"] } | null) =>
    db
      .from("customers")
      .insert({
        id,
        full_name: v.fullName,
        phone: v.phone,
        email: other ? null : email,
        flag: other?.flag ?? "none",
        flag_reason: other && other.flag !== "none" ? "Same email as a customer with this block" : null,
        whatsapp_opt_in: v.whatsapp,
        whatsapp_opt_in_at: v.whatsapp ? new Date().toISOString() : null,
        whatsapp_opt_in_source: v.whatsapp ? "checkout" : null,
      })
      .select(COLS)
      .single();
  // One id per number: two taps at the same moment make one customer.
  let made = await add(stableId("customer", v.phone), await sameEmail());
  if (alreadyThere(made.error)) {
    const now = await findCustomerByPhone(v.phone);
    if (now) return now;
    // The number's first record has another number now, or the email was taken a moment ago.
    made = await add(randomUUID(), await sameEmail());
  }
  if (made.error) throw new Error(made.error.message);
  return toCustomer(made.data as Row);
}
