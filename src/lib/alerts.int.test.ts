/*
 * "Tell me when it's free" against the real database, on DEMO gear only; everything made is removed.
 * Booked out: no message. Gear frees up: one email and one WhatsApp (queued for one tap), never twice.
 * Needs the "free_alerts" switch on (the test turns it on and puts it back). Emails are captured, not sent.
 * Run: npm run test:scan
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => fn() }));
const sent: { template: string; to: string | null; subject: string; text: string }[] = [];
vi.mock("@/lib/messages/send", () => ({
  sendEmail: async (m: { template: string; to: string | null; subject: string; text: string }) => {
    sent.push(m);
    return { ok: true };
  },
}));

const { createAdminClient } = await import("@/lib/supabase/admin");
const { checkFreeAlerts } = await import("./alerts");

const db = createAdminClient();
const DAY = 86_400_000;
let productId = "";
let productName = "";
let locationId = "";
let featuresBefore: Record<string, boolean> = {};
const blocks: string[] = [];
const alerts: string[] = [];
// A window far ahead, on whole hours, so nothing else is booked then.
const start = new Date(Math.ceil((Date.now() + 200 * DAY) / 3_600_000) * 3_600_000);
const end = new Date(start.getTime() + 2 * DAY);

beforeAll(async () => {
  const { data: f } = await db.from("settings").select("value").eq("key", "features").single();
  featuresBefore = f!.value as Record<string, boolean>;
  await db.from("settings").update({ value: { ...featuresBefore, free_alerts: true } }).eq("key", "features");

  const { data: loc } = await db.from("locations").select("id, slug").eq("slug", "moratuwa").single();
  locationId = loc!.id;
  const { data: units } = await db.from("units").select("id, product_id, products!inner (name, is_demo, published)").eq("location_id", locationId).is("archived_at", null).eq("products.is_demo", true).eq("products.published", true);
  const byProduct = new Map<string, string[]>();
  for (const u of units ?? []) byProduct.set(u.product_id, [...(byProduct.get(u.product_id) ?? []), u.id]);
  const [pid, ids] = [...byProduct.entries()].sort((a, b) => a[1].length - b[1].length)[0];
  productId = pid;
  productName = ((units ?? []).find((u) => u.product_id === pid)!.products as unknown as { name: string }).name;

  // Book it out: every unit blocked for the window.
  for (const unit of ids) {
    const { data, error } = await db.rpc("add_unit_block", { p_unit: unit, p_kind: "block", p_from: new Date(start.getTime() - DAY).toISOString(), p_to: new Date(end.getTime() + DAY).toISOString(), p_reason: "DEMO alert test", p_by: null });
    if (error) throw new Error(error.message);
    blocks.push(data as string);
  }
  const { data: a, error } = await db
    .from("availability_alerts")
    .insert([
      { product_id: productId, email: "alert-test@example.invalid", phone: null, whatsapp: false, location_id: locationId, pickup_at: start.toISOString(), return_at: end.toISOString(), from_date: start.toISOString().slice(0, 10), to_date: end.toISOString().slice(0, 10) },
      { product_id: productId, email: null, phone: "+94770000009", whatsapp: true, location_id: locationId, pickup_at: start.toISOString(), return_at: end.toISOString(), from_date: start.toISOString().slice(0, 10), to_date: end.toISOString().slice(0, 10) },
    ])
    .select("id");
  if (error) throw new Error(error.message);
  alerts.push(...a!.map((x) => x.id));
});

afterAll(async () => {
  await db.from("message_log").delete().eq("template", "free_again").eq("recipient", "+94770000009");
  if (alerts.length) await db.from("availability_alerts").delete().in("id", alerts);
  if (blocks.length) {
    await db.from("maintenance").delete().in("reservation_id", blocks);
    await db.from("unit_reservations").delete().in("id", blocks);
  }
  await db.from("settings").update({ value: featuresBefore }).eq("key", "features");
});

describe("tell me when it's free", () => {
  it("says nothing while the gear is booked out", async () => {
    expect(await checkFreeAlerts([productId])).toBe(0);
    const { data } = await db.from("availability_alerts").select("notified_at").in("id", alerts);
    expect(data!.every((r) => r.notified_at === null)).toBe(true);
    expect(sent).toHaveLength(0);
  });

  it("tells both customers once the gear frees up", async () => {
    for (const b of blocks) await db.rpc("end_unit_block", { p_reservation: b, p_cost: null, p_notes: null });
    expect(await checkFreeAlerts([productId])).toBe(2);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("alert-test@example.invalid");
    expect(sent[0].subject).toContain(productName);
    expect(sent[0].text).toContain("isn't held");
    const { data: wa } = await db.from("message_log").select("status, body, booking_id").eq("template", "free_again").eq("recipient", "+94770000009");
    expect(wa).toHaveLength(1);
    expect(wa![0].status).toBe("queued");
    expect(wa![0].booking_id).toBeNull();
    expect(wa![0].body).toContain(productName);
  });

  it("never tells anyone twice", async () => {
    expect(await checkFreeAlerts([productId])).toBe(0);
    expect(await checkFreeAlerts()).toBeGreaterThanOrEqual(0);
    expect(sent).toHaveLength(1);
    const { count } = await db.from("message_log").select("id", { count: "exact", head: true }).eq("template", "free_again").eq("recipient", "+94770000009");
    expect(count).toBe(1);
  });
});
