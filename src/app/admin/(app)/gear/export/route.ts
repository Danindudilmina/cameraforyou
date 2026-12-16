import { getStaffSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { one } from "@/lib/cn";

/** CSV of all gear with its units, for the owner (opens in Excel or Google Sheets). */
export async function GET() {
  const auth = await getStaffSession();
  if (!auth.ok || auth.session.role !== "owner") return new Response("Not allowed", { status: 403 });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("name, slug, summary, mount, sensor, daily_price, deposit, replacement_value, published, archived_at, is_demo, categories (name), brands (name), units (serial_number, label, condition, active, archived_at, purchase_date, purchase_cost)")
    .order("name");
  if (error) return new Response(error.message, { status: 500 });

  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    // Stop spreadsheet formulas from running; quote everything.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const header = ["Product", "Slug", "Category", "Brand", "Summary", "Mount", "Sensor", "Price a day (Rs)", "Deposit (Rs)", "Replacement value (Rs)", "Status", "Demo", "Unit serial", "Unit name", "Condition", "Unit available", "Purchase date", "Purchase cost (Rs)"];
  const lines = [header.map(cell).join(",")];
  for (const p of data) {
    const status = p.archived_at ? "Archived" : p.published ? "Published" : "Hidden";
    const base = [p.name, p.slug, one(p.categories)?.name, one(p.brands)?.name, p.summary, p.mount, p.sensor, p.daily_price, p.deposit, p.replacement_value, status, p.is_demo ? "DEMO" : ""];
    const units = (p.units ?? []).filter((u) => !u.archived_at);
    if (!units.length) lines.push([...base, "", "", "", "", "", ""].map(cell).join(","));
    for (const u of units) lines.push([...base, u.serial_number, u.label, u.condition, u.active ? "Yes" : "No", u.purchase_date, u.purchase_cost].map(cell).join(","));
  }
  const date = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="cameraforyou-gear-${date}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
