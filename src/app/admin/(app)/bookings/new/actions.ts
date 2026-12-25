"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { staffBook, staffFindCustomer, staffGear, type StaffBookingInput, type StaffBookingResult, type StaffCustomer, type StaffGear } from "@/lib/booking/staff-booking";

/* Staff book for a caller. Every action checks the role on the server; the rules are in staff-booking.ts. */

const input = z.object({
  dates: z.string().max(40),
  place: z.string().max(60),
  items: z.array(z.object({ id: z.string().max(40), qty: z.number().int().min(1).max(5) })).max(20),
  phone: z.string().max(30),
  name: z.string().max(200),
  expected: z.number().int().min(0),
});

export async function gearForDates(dates: string, place: string): Promise<StaffGear> {
  await requireStaff(["owner", "staff"]);
  return staffGear(String(dates).slice(0, 40), String(place).slice(0, 60));
}

export async function findCaller(phone: string): Promise<StaffCustomer> {
  await requireStaff(["owner", "staff"]);
  return staffFindCustomer(String(phone));
}

export async function bookForCaller(raw: StaffBookingInput): Promise<StaffBookingResult> {
  const me = await requireStaff(["owner", "staff"]);
  const v = input.safeParse(raw);
  if (!v.success) return { ok: false, reason: "generic" };
  const r = await staffBook(v.data, { userId: me.userId, name: me.fullName || "staff", isOwner: me.role === "owner" });
  if (r.ok) {
    await createAdminClient().from("audit_log").insert({ actor_id: me.userId, action: "booking.staff_create", entity: "bookings", entity_id: r.code, details: { place: v.data.place, rental: v.data.expected } });
    for (const p of ["/admin/today", "/admin/calendar", "/admin/bookings"]) revalidatePath(p);
  }
  return r;
}
