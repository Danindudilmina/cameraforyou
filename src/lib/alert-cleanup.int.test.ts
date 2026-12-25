/*
 * Old "tell me when it's free" requests lose their contact details, against the real database.
 * Safe beside real data: the made-up rows are dated 2001 and "now" is March 2001, so nothing real is old enough.
 * Run: npm run test:scan
 */
import { afterAll, beforeAll, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { clearOldAlertContacts } = await import("./alert-cleanup");
const { createAdminClient } = await import("@/lib/supabase/admin");

const db = createAdminClient();
const now = new Date("2001-03-01T06:00:00Z");
const phone = "+94700000001";
const email = `zzq-${Date.now()}@example.com`;
const alerts: string[] = [];
const messages: string[] = [];

const alert = async (row: object) => {
  const { data, error } = await db.from("availability_alerts").insert(row).select("id").single();
  if (error) throw error;
  alerts.push(data.id);
  return data.id as string;
};
const message = async (row: object) => {
  const { data, error } = await db.from("message_log").insert({ channel: "email", status: "sent", recipient: email, template: "free_again", ...row }).select("id").single();
  if (error) throw error;
  messages.push(data.id);
  return data.id as string;
};
const read = async (id: string) => (await db.from("availability_alerts").select("email, phone, from_date, product_id").eq("id", id).single()).data;
const left = async (id: string) => (await db.from("message_log").select("id", { count: "exact", head: true }).eq("id", id)).count;

let productId = "";
beforeAll(async () => {
  // Never run beside anything real this old.
  const { count } = await db.from("availability_alerts").select("id", { count: "exact", head: true }).lt("to_date", "2001-03-01");
  expect(count).toBe(0);
  productId = (await db.from("products").select("id").eq("is_demo", true).limit(1).single()).data!.id;
});
afterAll(async () => {
  await db.from("message_log").delete().in("id", messages);
  await db.from("availability_alerts").delete().in("id", alerts);
});

it("wipes old contacts and their message only, keeps the gear and dates, and does it once", async () => {
  const dates = { product_id: productId, from_date: "2001-01-05", to_date: "2001-01-07" };
  const told = await alert({ ...dates, email, phone, notified_at: "2001-01-02T06:00:00Z" });
  const phoneOnly = await alert({ ...dates, phone, whatsapp: true });
  const recent = await alert({ ...dates, email, to_date: "2001-02-20" });
  const its = await message({ created_at: "2001-01-02T06:00:05Z" });
  const resent = await message({ created_at: "2001-01-03T06:00:00Z", resend_of: its });
  const booking = await message({ created_at: "2001-01-02T06:00:05Z", template: "confirmed" });
  const other = await message({ created_at: "2001-02-10T06:00:00Z" });

  expect(await clearOldAlertContacts(now)).toBe(2);
  expect(await read(told)).toEqual({ email: "removed", phone: null, from_date: "2001-01-05", product_id: productId });
  expect(await read(phoneOnly)).toMatchObject({ email: "removed", phone: null });
  expect(await read(recent)).toMatchObject({ email });
  expect([await left(its), await left(resent), await left(booking), await left(other)]).toEqual([0, 0, 1, 1]);
  expect(await clearOldAlertContacts(now)).toBe(0);
});
