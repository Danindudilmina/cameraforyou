"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireStaff, requireStaffAnd } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { loadBooking } from "@/lib/booking/service";
import { addByScan, bookingScan, lookupScan, moveScan, prepareScan, readBookingScan, readLookup, scanInput, stockResult, stockScan, swapToScanned, type ScanReply } from "@/lib/scan/service";

/*
 * Scanning actions. Each one checks who is signed in, then the scan is checked and saved on the
 * server. A scan never changes a booking's status.
 */

const bad = (title: string): ScanReply => ({ tone: "bad", result: "invalid", title });
const codeOk = (c: string) => /^CFY-[A-Z2-9]{4,6}$/.test(c);

export async function scanLookup(input: unknown): Promise<ScanReply> {
  const p = scanInput.safeParse(input);
  const [me, read] = await requireStaffAnd(["owner", "staff", "partner"], async () => (p.success ? readLookup(p.data) : null));
  if (!p.success || !read) return bad(getMessages().admin.scan.unknown);
  return lookupScan(me, p.data, read, after);
}

export async function scanPrepare(input: unknown): Promise<ScanReply> {
  const me = await requireStaff(["owner", "staff"]);
  const p = scanInput.safeParse(input);
  if (!p.success) return bad(getMessages().admin.scan.unknown);
  const r = await prepareScan(me, p.data);
  if (r.result === "ok") revalidatePath("/admin/today");
  return r;
}

export async function scanStock(session: string, input: unknown): Promise<ScanReply> {
  const me = await requireStaff();
  const p = scanInput.safeParse(input);
  if (!p.success || !z.uuid().safeParse(session).success) return bad(getMessages().admin.scan.unknown);
  return stockScan(me, session, p.data);
}

export async function scanMove(toId: string, input: unknown): Promise<ScanReply> {
  const me = await requireStaff(["owner", "staff"]);
  const p = scanInput.safeParse(input);
  if (!p.success || !z.uuid().safeParse(toId).success) return bad(getMessages().admin.scan.movePickPlace);
  const r = await moveScan(me, toId, p.data);
  if (r.result === "sent" || r.result === "arrived") revalidatePath("/admin/calendar");
  return r;
}

export async function stockSummary(session: string) {
  const me = await requireStaff();
  if (!z.uuid().safeParse(session).success) return null;
  return stockResult(me, session);
}

/** A scan during a pickup or return: ticks the item, never changes the booking. */
export async function scanForBooking(code: string, purpose: "pickup" | "return", input: unknown): Promise<ScanReply> {
  const p = scanInput.safeParse(input);
  const ok = p.success && codeOk(code) && ["pickup", "return"].includes(purpose);
  const [me, read] = await requireStaffAnd(["owner", "staff"], async () => (ok ? Promise.all([loadBooking(code), readBookingScan(code, purpose, p.data)]) : null));
  if (!ok || !read?.[0]) return bad(getMessages().admin.scan.unknown);
  return bookingScan(me, read[0], purpose, p.data, read[1]);
}

export async function swapScannedUnit(code: string, itemId: string, unitId: string, scanned = true): Promise<ScanReply> {
  const me = await requireStaff(["owner", "staff"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b || !z.uuid().safeParse(itemId).success || !z.uuid().safeParse(unitId).success) return bad(getMessages().admin.scan.swapFailed);
  const r = await swapToScanned(me, b, itemId, unitId, scanned !== false);
  if (r.result === "ok" || r.result === "swapped") revalidatePath(`/admin/bookings/${code}`);
  return r;
}

type Done = { ok: true; message: string } | { ok: false; error: string };

const maintInput = z.object({ unitId: z.uuid(), reason: z.string().trim().min(3).max(300), days: z.number().int().min(1).max(60) });

/** From a scan of an available unit: out of service from now. */
export async function sendToMaintenance(input: z.input<typeof maintInput>): Promise<Done> {
  const me = await requireStaff(["owner", "staff"]);
  const m = getMessages().admin;
  const p = maintInput.safeParse(input);
  if (!p.success) return { ok: false, error: m.counter.reasonNeeded };
  const db = createAdminClient();
  const from = new Date();
  const to = new Date(from.getTime() + p.data.days * 86_400_000);
  const { data: id, error } = await db.rpc("add_unit_block", { p_unit: p.data.unitId, p_kind: "maintenance", p_from: from.toISOString(), p_to: to.toISOString(), p_reason: p.data.reason, p_by: me.userId });
  if (error) return { ok: false, error: error.message === "unavailable" ? fill(m.calendar.clash, { what: error.details ?? "" }) : error.message };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "unit.maintenance", entity: "unit_reservations", entity_id: id as string, details: { unit: p.data.unitId, from, to, reason: p.data.reason, via: "scan" } });
  revalidatePath("/admin/calendar");
  return { ok: true, message: m.scan.maintDone };
}

export async function markReady(reservationId: string, note: string): Promise<Done> {
  const me = await requireStaff(["owner", "staff"]);
  if (!z.uuid().safeParse(reservationId).success) return { ok: false, error: "Not found." };
  const db = createAdminClient();
  const text = note.trim().slice(0, 500) || null;
  const { error } = await db.rpc("end_unit_block", { p_reservation: reservationId, p_cost: null, p_notes: text });
  if (error) return { ok: false, error: error.message };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "unit.back_in_service", entity: "unit_reservations", entity_id: reservationId, details: { note: text, via: "scan" } });
  revalidatePath("/admin/calendar");
  return { ok: true, message: getMessages().admin.scan.readyDone };
}

/** "Add gear" at pickup: the scanned unit is added to the booking (server checks everything). */
export async function addGearByScan(code: string, input: unknown): Promise<ScanReply> {
  const me = await requireStaff(["owner", "staff"]);
  const p = scanInput.safeParse(input);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!p.success || !b) return bad(getMessages().admin.scan.unknown);
  const r = await addByScan(me, b, p.data);
  if (r.result === "added") {
    revalidatePath(`/admin/bookings/${code}`);
    revalidatePath(`/admin/bookings/${code}/pickup`);
    revalidatePath("/admin/calendar");
  }
  return r;
}
