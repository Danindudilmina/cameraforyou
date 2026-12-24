import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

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

/**
 * The customer record for these details: found by WhatsApp number, then by email, or created.
 * Details already on file are never overwritten from the form (anyone can type a number), except
 * that a missing email is filled in and a ticked WhatsApp box switches WhatsApp on. A record found
 * this way keeps its ID check and any block the owner set.
 */
/** The customer with this WhatsApp number (stored form, e.g. +94767003456), if we know them. */
export async function findCustomerByPhone(phone: string): Promise<Customer | null> {
  const { data } = await createAdminClient().from("customers").select(COLS).eq("phone", phone).order("created_at").limit(1).maybeSingle();
  return data ? toCustomer(data as Row) : null;
}

export async function findOrCreateCustomer(v: { fullName: string; phone: string; email: string | null; whatsapp: boolean }): Promise<Customer> {
  const db = createAdminClient();
  const email = v.email?.toLowerCase() || null;
  let { data: row } = await db.from("customers").select(COLS).eq("phone", v.phone).order("created_at").limit(1).maybeSingle();
  if (!row && email) ({ data: row } = await db.from("customers").select(COLS).eq("email", email).maybeSingle());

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

  const { data, error } = await db
    .from("customers")
    .insert({
      full_name: v.fullName,
      phone: v.phone,
      email,
      whatsapp_opt_in: v.whatsapp,
      whatsapp_opt_in_at: v.whatsapp ? new Date().toISOString() : null,
      whatsapp_opt_in_source: v.whatsapp ? "checkout" : null,
    })
    .select(COLS)
    .single();
  if (error) throw new Error(error.message);
  return toCustomer(data as Row);
}
