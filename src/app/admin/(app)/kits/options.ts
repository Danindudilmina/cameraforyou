import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Gear that can go in a kit (not archived), with prices to compare against. */
export async function kitProductOptions() {
  const db = await createClient();
  const { data } = await db.from("products").select("id, name, daily_price, deposit").is("archived_at", null).order("name");
  return (data ?? []).map((p) => ({ id: p.id, name: p.name, dailyPrice: p.daily_price, deposit: p.deposit }));
}
