/*
 * The first WhatsApp a customer ever gets is a short hello; later ones carry the details.
 * Uses a DEMO customer on the DEMO booking CFY-6SUK and removes its own messages afterwards.
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

vi.mock("server-only", () => ({}));
const { createAdminClient } = await import("@/lib/supabase/admin");
const { queueWhatsApp, waGuard, WA_NEW_CHATS_PER_DAY } = await import("@/lib/messages/whatsapp");

const db = createAdminClient();
// +94 0… is not a real Sri Lankan number, so a leftover test row can never reach a stranger.
const phone = `+9400${String(Date.now()).slice(-7)}`;
let customerId = "";

const others: string[] = [];

afterAll(async () => {
  await db.from("message_log").delete().eq("channel", "whatsapp").eq("recipient", phone);
  if (others.length) await db.from("message_log").delete().eq("channel", "whatsapp").in("recipient", others);
  if (customerId) await db.from("customers").delete().eq("id", customerId);
});

describe("first WhatsApp is a short hello", () => {
  it("first message is the hello, the next one is the full message", async () => {
    const { data: b } = await db.from("bookings").select("id").eq("code", "CFY-6SUK").eq("is_demo", true).single();
    const { data: c, error } = await db
      .from("customers")
      .insert({ full_name: "Hello Test (DEMO)", phone, email: `hello-${randomUUID()}@example.invalid`, whatsapp_opt_in: true, is_demo: true })
      .select("id")
      .single();
    if (error) throw error;
    customerId = c.id;
    const vars = {
      name: "Hello",
      code: "CFY-6SUK",
      items: "Sony A7 III",
      pickup: "Fri 1 Jan 8:30pm",
      place: "Moratuwa",
      balance: "Rs 8,000",
      deposit: "Rs 50,000",
      link: "http://192.168.8.112:3000/booking/CFY-6SUK",
    };
    await queueWhatsApp({ template: "reserved", bookingId: b!.id, customerId, vars });
    await queueWhatsApp({ template: "reserved", bookingId: b!.id, customerId, vars }); // the same step again: no second message
    await queueWhatsApp({ template: "pickup_tomorrow", bookingId: b!.id, customerId, vars });
    const { data: rows } = await db.from("message_log").select("template, body").eq("channel", "whatsapp").eq("recipient", phone).order("created_at");
    expect(rows).toHaveLength(2);
    expect(rows![0].template).toBe("reserved");
    expect(rows![0].body).toBe(
      "Hi Hello, this is Camera For You. Thank you for your booking CFY-6SUK. We'll send your booking updates here. Reply here with any questions, or STOP for email only.",
    );
    expect(rows![1].body).toContain("your pickup for booking CFY-6SUK is Fri 1 Jan 8:30pm at Moratuwa");
    expect(rows![1].body).not.toContain("192.168");
  });

  it("stops new chats at the daily limit, but never blocks a customer already chatting", async () => {
    const before = await waGuard();
    const fresh = `+9401${String(Date.now()).slice(-7)}`;
    expect(before.block(fresh)).toBeNull();
    expect(before.block("+94770000006")).toBe("demo");
    const need = Math.max(0, WA_NEW_CHATS_PER_DAY - before.newToday);
    const rows = Array.from({ length: need }, (_, i) => {
      const p = `+9402${String(Date.now() + i).slice(-7)}`;
      others.push(p);
      return { channel: "whatsapp", template: "free_again", recipient: p, status: "opened", opened_at: new Date().toISOString(), body: "test" };
    });
    if (rows.length) await db.from("message_log").insert(rows);
    const after = await waGuard();
    expect(after.newToday).toBeGreaterThanOrEqual(WA_NEW_CHATS_PER_DAY);
    expect(after.block(fresh)).toBe("limit");
    if (others[0]) expect(after.block(others[0])).toBeNull();
  });
});
