/* Audit: the hourly reminders at different times of day. Private test database only (scripts/audit/run.mjs). */
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, revalidatePath: () => {}, updateTag: () => {} }));
const { createAdminClient } = await import("@/lib/supabase/admin");
const { runReminders } = await import("@/lib/messages/reminders");
const db = createAdminClient();
if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("127.0.0.1")) throw new Error("Private test database only.");
const HOUR = 36e5;
async function make(status: "confirmed" | "picked_up" | "cancelled", pickup: Date, ret: Date, whatsapp = false) {
  const { data: c } = await db.from("customers").insert({ full_name: "Reminder Person", phone: `+9471${Math.floor(1e6 + Math.random() * 8e6)}`, email: `r${Math.random().toString(36).slice(2)}@example.invalid`, whatsapp_opt_in: whatsapp }).select("id").single();
  const { data: l } = await db.from("locations").select("id").eq("slug", "moratuwa").single();
  const { data: o } = await db.from("profiles").select("id").eq("role", "owner").single();
  const code = `CFY-${Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("")}`;
  const { data: b, error } = await db.from("bookings").insert({ code, access_token_hash: Math.random().toString(36), customer_id: c!.id, location_id: l!.id, status, created_by: o!.id, pickup_at: pickup.toISOString(), return_at: ret.toISOString(), charged_days: 1, rental_fee: 1000, advance_amount: 0, deposit_total: 0, created_at: new Date(pickup.getTime() - 72 * HOUR).toISOString() }).select("id").single();
  if (error) throw error;
  return b!.id as string;
}
const sent = async (id: string, channel = "email") => (((await db.from("message_log").select("template").eq("booking_id", id).eq("channel", channel).order("created_at")).data ?? []).map((x) => x.template));
const ten = new Date(new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10) + "T10:00:00+05:30");
const night = new Date(ten.getTime() + 12 * HOUR); // 10 pm

describe("reminders", () => {
  it("pickup tomorrow, return in 3 hours, overdue; none for a cancelled booking", async () => {
    const a = await make("confirmed", new Date(ten.getTime() + 20 * HOUR), new Date(ten.getTime() + 44 * HOUR), true), b = await make("picked_up", new Date(ten.getTime() - 40 * HOUR), new Date(ten.getTime() + 2 * HOUR)), c = await make("picked_up", new Date(ten.getTime() - 40 * HOUR), new Date(ten.getTime() - 5 * HOUR)), x = await make("cancelled", new Date(ten.getTime() + 20 * HOUR), new Date(ten.getTime() + 44 * HOUR)), g = await make("picked_up", new Date(ten.getTime() - 40 * HOUR), new Date(ten.getTime() - 3.9 * HOUR));
    await runReminders(ten);
    expect(await sent(a)).toEqual(["pickup_tomorrow"]); expect(await sent(a, "whatsapp")).toEqual(["pickup_tomorrow"]); expect(await sent(b)).toEqual(["return_soon"]); expect((await sent(c)).sort()).toEqual(["overdue", "owner_overdue"]); expect(await sent(x)).toEqual([]); expect(await sent(g)).toEqual([]);
  });
  it("at 10 pm the customer hears nothing; the owner is still alerted", async () => {
    const a = await make("confirmed", new Date(night.getTime() + 20 * HOUR), new Date(night.getTime() + 44 * HOUR)), c = await make("picked_up", new Date(night.getTime() - 40 * HOUR), new Date(night.getTime() - 5 * HOUR));
    await runReminders(night); expect(await sent(a)).toEqual([]); expect(await sent(c)).toEqual(["owner_overdue"]);
  });
  it("a reminder that was sent is not sent again an hour later", async () => {
    const a = await make("confirmed", new Date(ten.getTime() + 22 * HOUR), new Date(ten.getTime() + 44 * HOUR)); await runReminders(ten);
    await db.from("message_log").update({ status: "sent" }).eq("booking_id", a); await runReminders(new Date(ten.getTime() + HOUR)); expect(await sent(a)).toEqual(["pickup_tomorrow"]);
  });
  it("while email is not working, the same reminder is not piled up in the log every hour", async () => {
    const a = await make("confirmed", new Date(ten.getTime() + 23 * HOUR), new Date(ten.getTime() + 44 * HOUR)); for (let i = 0; i < 3; i++) await runReminders(new Date(ten.getTime() + i * HOUR)); expect(await sent(a)).toEqual(["pickup_tomorrow"]);
  });
});
