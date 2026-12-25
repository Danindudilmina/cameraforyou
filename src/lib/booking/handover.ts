import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import type { StaffSession } from "@/lib/auth";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { depositText, formatRs } from "@/lib/format";
import { sendEmail } from "@/lib/messages/send";
import { customerEmails, reviewInvite } from "@/lib/messages/templates";
import { getFeatures } from "@/lib/features";
import { displayPhone } from "./rules";
import { getBookingSettings } from "./quote";
import { facts, type BookingView } from "./service";
import { agreedLateRule, lateFee, moneyState, settleDeposit, type Charge, type LedgerLine } from "./counter";
import { buildAgreementPdf } from "./agreement";
import { alertLostBooked } from "./lost-gear";
import { confirmedScans } from "@/lib/scan/service";
import { freeAlertsSoon } from "@/lib/alerts";
import { alreadyThere, stableId } from "@/lib/stable-id";

/*
 * Pickup and return (spec 11). The browser sends what was ticked, photographed and signed;
 * every amount is worked out again here from the booking and the payments ledger.
 * Both are safe to retry: amounts already paid are not asked for twice.
 */

export type Done = { ok: true } | { ok: false; error: string };

const BUCKETS = { photo: "handover-photos", signature: "signatures", slip: "slips" } as const;
export type UploadTarget = keyof typeof BUCKETS;

export async function handoverUploadLink(b: BookingView, kind: "pickup" | "return", target: UploadTarget) {
  const path = `${b.id}/${kind}/${randomUUID()}.${target === "signature" ? "png" : "jpg"}`;
  const { data, error } = await createAdminClient().storage.from(BUCKETS[target]).createSignedUploadUrl(path);
  if (error || !data) return null;
  return { bucket: BUCKETS[target], path: data.path, token: data.token };
}

const ledger = (b: BookingView): LedgerLine[] => b.payments.map((p) => ({ kind: p.kind, method: p.method, amount: p.amount, status: p.status, corrects: p.corrects }));

/** What the counter must take at pickup, from the server's own numbers. */
export function pickupDue(b: BookingView) {
  const m = moneyState(b.rentalFee, ledger(b));
  return { balance: m.rentalOwed, deposit: Math.max(0, b.depositTotal - m.depositHeld), paidBefore: m.rentalPaid };
}

const method = z.enum(["cash", "bank_transfer"]);
const photo = z.object({ path: z.string().max(300), itemId: z.uuid().nullable() });

export const pickupInput = z.object({
  idChecked: z.literal(true),
  idNumber: z.string().trim().max(40).optional(),
  ticks: z.record(z.string(), z.boolean()),
  marks: z.string().trim().max(1000).optional(),
  photos: z.array(photo).max(60),
  balanceMethod: method,
  depositMethod: method,
  /** Photo of a bank transfer made at the counter. Optional: it never holds up the pickup. */
  slipPath: z.string().max(300).nullable().default(null),
  lowerDeposit: z.object({ amount: z.number().int().min(0), reason: z.string().trim().min(3).max(300) }).nullable(),
  signaturePath: z.string().max(300),
  /** Owner only: a unit handed over without a scan, with the reason. */
  skips: z.record(z.string(), z.string().trim().min(3).max(300)).default({}),
  /** Accessories the customer did not take (item id -> names from its "in the box" list). */
  notGiven: z.record(z.string(), z.array(z.string().max(120)).max(30)).default({}),
});

/** What went out in each box at pickup: the "in the box" list minus what the customer didn't take. */
export function givenInBox(b: BookingView, notGiven: Record<string, string[]>): Record<string, string[]> {
  return Object.fromEntries(b.items.map((i) => [i.id, i.inBox.filter((x) => !(notGiven[i.id] ?? []).includes(x))]));
}

/** Accessories the customer left at pickup, by booking item. Needs only the booking number. */
export async function notGivenAtPickup(code: string): Promise<Record<string, string[]>> {
  const { data } = await createAdminClient().from("handovers").select("checklist, bookings!inner (code)").eq("bookings.code", code).eq("kind", "pickup").maybeSingle();
  return (data?.checklist as { notGiven?: Record<string, string[]> } | null)?.notGiven ?? {};
}

async function audit(actor: string, action: string, code: string, details: Record<string, unknown>) {
  await createAdminClient().from("audit_log").insert({ actor_id: actor, action, entity: "bookings", entity_id: code, details });
}

/** Marks a handover as completed. True for one caller only, however many finish it at the same moment. */
async function claimHandover(id: string): Promise<boolean> {
  const { data, error } = await createAdminClient().from("handovers").update({ completed_at: new Date().toISOString() }).eq("id", id).is("completed_at", null).select("id");
  // No answer from the database: better the agreement twice than never.
  return Boolean(error) || Boolean(data?.length);
}

export async function completePickup(b: BookingView, me: StaffSession, raw: unknown): Promise<Done> {
  const c = getMessages().admin.counter;
  const db = createAdminClient();
  if (b.status === "picked_up") return { ok: true };
  if (b.status !== "confirmed") return { ok: false, error: "This booking isn't ready for pickup." };
  const p = pickupInput.safeParse(raw);
  if (!p.success) return { ok: false, error: c.mustSign };
  const v = p.data;
  // Only names from the item's own list are kept.
  const notGiven = Object.fromEntries(
    b.items.map((i) => [i.id, [...new Set((v.notGiven[i.id] ?? []).filter((x) => i.inBox.includes(x)))]]).filter(([, l]) => l.length),
  ) as Record<string, string[]>;
  // Every unit must have been scanned for this booking (or skipped by the owner with a reason).
  const scans = await confirmedScans({ id: b.id }, "pickup");
  const skips = me.role === "owner" ? v.skips : {};
  const unscanned = b.items.filter((i) => (i.unitId ? !scans.some((x) => x.booking_item_id === i.id && x.unit_id === i.unitId) && !skips[i.id] : !v.ticks[i.id]));
  if (unscanned.length) return { ok: false, error: getMessages().admin.scan.allScanned };
  if (!v.signaturePath.startsWith(`${b.id}/pickup/`) || v.signaturePath.includes("..")) return { ok: false, error: c.mustSign };
  if (v.photos.some((x) => !x.path.startsWith(`${b.id}/pickup/`) || x.path.includes(".."))) return { ok: false, error: "Photo upload problem: retry." };

  if (v.slipPath && (!v.slipPath.startsWith(`${b.id}/pickup/`) || v.slipPath.includes(".."))) return { ok: false, error: "Photo upload problem: retry." };

  // Money, from the ledger.
  const due = pickupDue(b);
  let depositTarget = b.depositTotal;
  if (v.lowerDeposit) {
    if (me.role !== "owner") return { ok: false, error: "Only the owner can lower a deposit." };
    if (v.lowerDeposit.amount >= b.depositTotal) return { ok: false, error: "The new deposit must be lower." };
    depositTarget = v.lowerDeposit.amount;
  }
  const depositDue = Math.max(0, depositTarget - (b.depositTotal - due.deposit));

  const { data: h, error: he } = await db
    .from("handovers")
    .upsert(
      {
        booking_id: b.id,
        kind: "pickup",
        performed_by: me.userId,
        checklist: { ticks: v.ticks, idNumber: v.idNumber ?? null, scanned: scans.map((x) => x.booking_item_id), skips, notGiven },
        id_checked: true,
        signature_path: v.signaturePath,
        notes: v.marks || null,
        money: { balance: due.balance, balanceMethod: v.balanceMethod, deposit: depositDue, depositMethod: v.depositMethod },
      },
      { onConflict: "booking_id,kind" },
    )
    .select("id")
    .single();
  if (he || !h) return { ok: false, error: he?.message ?? "Could not save." };
  await db.from("handover_photos").delete().eq("handover_id", h.id);
  if (v.photos.length) await db.from("handover_photos").insert(v.photos.map((x) => ({ handover_id: h.id, unit_id: b.items.find((i) => i.id === x.itemId)?.unitId ?? null, storage_path: x.path })));

  if (v.lowerDeposit) {
    await db.from("bookings").update({ deposit_total: depositTarget, deposit_reduction_reason: v.lowerDeposit.reason }).eq("id", b.id);
    await audit(me.userId, "deposit.lower", b.code, { from: b.depositTotal, to: depositTarget, reason: v.lowerDeposit.reason });
  }
  const lines = [
    due.balance > 0 && { kind: "balance", method: v.balanceMethod, amount: due.balance, note: "Balance at pickup" },
    depositDue > 0 && { kind: "deposit_in", method: v.depositMethod, amount: depositDue, note: "Deposit at pickup" },
  ].filter(Boolean) as { kind: string; method: string; amount: number; note: string }[];
  if (lines.length) {
    // Two staff finishing at the same moment work from the same payments, so they get the same ids:
    // the database keeps the first and refuses the second.
    const { error } = await db.from("payments").insert(lines.map((l) => ({ id: stableId(b.id, "pickup", l.kind, b.payments.length), ...l, slip_path: l.method === "bank_transfer" ? v.slipPath : null, booking_id: b.id, customer_id: b.customer.id, status: "confirmed", reference: b.code, recorded_by: me.userId })));
    if (error && !alreadyThere(error)) return { ok: false, error: error.message };
  }

  const { error: me2 } = await db.rpc("move_booking", { p_booking: b.id, p_to: "picked_up", p_by: me.userId, p_reason: "Picked up" });
  if (me2) return { ok: false, error: me2.message };
  // Only the one who completes the handover writes the agreement and sends the email.
  if (!(await claimHandover(h.id))) return { ok: true };
  await audit(me.userId, "handover.pickup", b.code, { balance: due.balance, deposit: depositDue, photos: v.photos.length, skippedScans: skips, notGiven });
  // Staff saw the original NIC or passport: next time the shorter minimum notice applies.
  if (b.customer.verification !== "verified") await db.from("customers").update({ verification: "verified", verified_at: new Date().toISOString() }).eq("id", b.customer.id);

  // Agreement PDF: built, stored privately, emailed. A failure here never undoes the pickup.
  try {
    const { data: terms } = await db.from("bookings").select("policy_versions (version, body_md, is_draft)").eq("id", b.id).single();
    const tv = Array.isArray(terms?.policy_versions) ? terms.policy_versions[0] : terms?.policy_versions;
    const { data: sig } = await db.storage.from("signatures").download(v.signaturePath);
    const { data: idDoc } = await db.from("identity_documents").select("doc_type").eq("customer_id", b.customer.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const pdf = await buildAgreementPdf({
      code: b.code,
      customer: { name: b.customer.fullName, phone: displayPhone(b.customer.phone), email: b.customer.email },
      id: { type: idDoc?.doc_type ?? "ID", number: v.idNumber || null, checked: true },
      pickupAt: new Date(),
      returnAt: new Date(b.returnAt),
      place: b.location.name,
      items: b.items.map((i) => ({ name: i.name, serial: i.serial, inBox: i.inBox.filter((x) => !(notGiven[i.id] ?? []).includes(x)) })),
      money: {
        rentalFee: b.rentalFee,
        paidBefore: due.paidBefore,
        balancePaid: due.balance,
        balanceMethod: due.balance > 0 ? v.balanceMethod : null,
        deposit: b.depositTotal - due.deposit + depositDue,
        depositMethod: depositDue > 0 ? v.depositMethod : null,
        depositNote: v.lowerDeposit ? `Deposit lowered from ${formatRs(b.depositTotal)}: ${v.lowerDeposit.reason}` : null,
      },
      condition: { marks: v.marks ?? null, photos: v.photos.length },
      terms: { version: tv?.version ?? 1, body: tv?.body_md ?? "", draft: tv?.is_draft ?? true },
      signaturePng: sig ? new Uint8Array(await sig.arrayBuffer()) : null,
      signedAt: new Date(),
      staffName: me.fullName ?? "Camera For You",
    });
    const path = `${b.id}/agreement.pdf`;
    await db.storage.from("agreements").upload(path, pdf, { contentType: "application/pdf", upsert: true });
    await db.from("handovers").update({ agreement_pdf_path: path }).eq("id", h.id);
    await sendEmail({
      ...customerEmails.pickedUp(facts(b), { deposit: depositText(depositTarget) }),
      template: "picked_up",
      to: b.customer.email,
      bookingId: b.id,
      customerId: b.customer.id,
      attachments: [{ filename: `Camera-For-You-agreement-${b.code}.pdf`, content: pdf }],
    });
  } catch (e) {
    console.error("Agreement PDF failed:", e);
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Return
// ---------------------------------------------------------------------------

/** When the gear came back: the latest item's return time (each from its first scan). */
export function returnMoment(b: BookingView): Date {
  const times = b.items.map((i) => i.returnedAt).filter((x): x is string => Boolean(x)).map((x) => new Date(x).getTime());
  return times.length ? new Date(Math.max(...times)) : new Date();
}

/** Late fee and charges as the return screens show them (also used to check the browser). */
export async function returnQuote(b: BookingView, at = returnMoment(b)) {
  const settings = await getBookingSettings();
  const grace = typeof b.priceSnapshot.grace_hours === "number" ? b.priceSnapshot.grace_hours : settings.graceHours;
  const daily = b.items.reduce((n, i) => n + i.dailyPrice, 0);
  const late = lateFee(new Date(b.returnAt), at, grace, daily, agreedLateRule(b.priceSnapshot, settings.lateFeeOn));
  const m = moneyState(b.rentalFee, ledger(b));
  return { late, rentalOwed: m.rentalOwed, depositHeld: m.depositHeld, grace };
}

export function settlementText(s: ReturnType<typeof settleDeposit>, held: number, backMethod: string): string {
  const e = getMessages().emails;
  const m = getMessages().admin.counter.methods[backMethod]?.toLowerCase() ?? backMethod;
  // No deposit on this booking (deposits switched off): only charges, if any, are mentioned.
  if (held === 0) return s.customerPays > 0 ? fill(e.settlementChargesOnly, { charged: formatRs(s.customerPays) }) : "";
  if (s.charged === 0) return fill(e.settlementNone, { back: formatRs(s.depositBack), method: m });
  if (s.customerPays > 0) return fill(e.settlementPays, { charged: formatRs(s.charged), held: formatRs(held), pays: formatRs(s.customerPays) });
  return fill(e.settlementBack, { held: formatRs(held), charged: formatRs(s.charged), back: formatRs(s.depositBack), method: m });
}

async function returnHandover(bookingId: string) {
  const { data } = await createAdminClient().from("handovers").select("id, checklist").eq("booking_id", bookingId).eq("kind", "return").maybeSingle();
  return data as { id: string; checklist: Record<string, unknown> } | null;
}

// Part B, step 1: items come back (scanned), then Finish return. The customer gets a receipt at once.

export const checkInInput = z.object({
  /** Items without a unit (nothing to scan): ticked by hand. */
  ticks: z.record(z.string(), z.boolean()).default({}),
  missingAccessories: z.record(z.string(), z.array(z.string().max(100)).max(30)).default({}),
  /** Staff correct the return time, with a reason. Colombo time "YYYY-MM-DDTHH:mm". */
  returnedAt: z.object({ at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/), reason: z.string().trim().min(3).max(300) }).nullable().default(null),
  /** Owner only: items reported lost or stolen, with what happened. */
  lost: z.record(z.string(), z.string().trim().min(3).max(300)).default({}),
});

export async function completeCheckIn(b: BookingView, me: StaffSession, raw: unknown): Promise<Done> {
  const m = getMessages().admin.scan;
  const db = createAdminClient();
  if (b.status === "returned" || b.status === "closed") return { ok: true };
  if (b.status !== "picked_up") return { ok: false, error: m.notOut };
  const p = checkInInput.safeParse(raw);
  if (!p.success) return { ok: false, error: getMessages().admin.counter.reasonNeeded };
  const v = p.data;
  const out = b.items.filter((i) => i.itemStatus === "active");
  const scans = await confirmedScans({ id: b.id }, "return");
  const scanOf = (i: (typeof out)[number]) => scans.filter((x) => x.booking_item_id === i.id && x.unit_id === i.unitId);
  const back = out.filter((i) => (i.unitId ? scanOf(i).length > 0 : v.ticks[i.id]));
  const lostIds = Object.keys(v.lost).filter((id) => out.some((i) => i.id === id) && !back.some((i) => i.id === id));
  if (lostIds.length && me.role !== "owner") return { ok: false, error: "Only the owner can report gear lost or stolen." };
  if (!back.length && !lostIds.length) return { ok: false, error: m.needOne };

  // Return time: from the first confirmed scan of this visit, unless staff corrected it.
  const now = new Date();
  const firstScan = back.flatMap((i) => scanOf(i).map((x) => new Date(x.scanned_at).getTime()));
  let at = firstScan.length ? new Date(Math.min(...firstScan)) : now;
  if (v.returnedAt) {
    const typed = new Date(`${v.returnedAt.at}:00+05:30`);
    if (Number.isNaN(typed.getTime()) || typed > now || typed < new Date(b.pickupAt)) return { ok: false, error: getMessages().admin.scan.timeWrong };
    at = typed;
  }

  for (const i of back) {
    const { error } = await db.from("booking_items").update({ item_status: "returned", returned_at: at.toISOString() }).eq("id", i.id).eq("item_status", "active");
    if (error) return { ok: false, error: error.message };
  }
  for (const id of lostIds) {
    const i = out.find((x) => x.id === id)!;
    await db.from("booking_items").update({ item_status: "missing" }).eq("id", id).eq("item_status", "active");
    await db.from("unit_reservations").update({ active: false }).eq("booking_item_id", id).eq("active", true);
    if (i.unitId) await db.from("units").update({ lost_at: now.toISOString(), lost_reason: `${b.code}: ${v.lost[id]}`, lost_by: me.userId, active: false }).eq("id", i.unitId).is("lost_at", null);
  }

  const visit = { at: at.toISOString(), by: me.userId, items: back.map((i) => i.id), lost: Object.fromEntries(lostIds.map((id) => [id, v.lost[id]])), missingAccessories: v.missingAccessories, timeCorrected: v.returnedAt };
  const h = await returnHandover(b.id);
  const checkIns = [...(((h?.checklist?.checkIns as unknown[]) ?? []) as unknown[]), visit];
  await db.from("handovers").upsert({ booking_id: b.id, kind: "return", performed_by: me.userId, checklist: { ...(h?.checklist ?? {}), checkIns } }, { onConflict: "booking_id,kind" });

  const remaining = out.filter((i) => !back.includes(i) && !lostIds.includes(i.id));
  if (!remaining.length) {
    const { error } = await db.rpc("move_booking", { p_booking: b.id, p_to: "returned", p_by: me.userId, p_reason: "Returned" });
    if (error) return { ok: false, error: error.message };
  }
  for (const id of lostIds) {
    const unit = out.find((x) => x.id === id)?.unitId;
    if (unit) await alertLostBooked(unit);
  }
  freeAlertsSoon(back.map((i) => i.productId));
  await audit(me.userId, remaining.length ? "handover.part_return" : "handover.check_in", b.code, { at, items: back.length, lost: lostIds.length, still: remaining.map((i) => i.shortCode ?? i.serial), timeCorrected: v.returnedAt });

  const line = (i: (typeof out)[number]) => `- ${i.name}${i.shortCode ? ` (${i.shortCode})` : ""}`;
  const received = back.map(line).join("\n") || "-";
  const f = facts(b);
  await sendEmail(
    remaining.length
      ? { ...customerEmails.partReturn(f, { received, missing: remaining.map(line).join("\n") }), template: "part_return", to: b.customer.email, bookingId: b.id, customerId: b.customer.id }
      : { ...customerEmails.itemsBack(f, { received, deposit: depositText(b.depositTotal) }), template: "items_back", to: b.customer.email, bookingId: b.id, customerId: b.customer.id },
  );
  return { ok: true };
}

// Part B, steps 2 to 6: compare photos, damage, late fee, deposit, units back to stock or maintenance.

export const returnInput = z.object({
  photos: z.array(photo).max(60),
  damages: z.array(z.object({ itemId: z.uuid(), what: z.string().trim().min(3).max(500), charge: z.number().int().min(0).max(10_000_000) })).max(20),
  lateFeeOverride: z.object({ amount: z.number().int().min(0), reason: z.string().trim().min(3).max(300) }).nullable(),
  backMethod: method,
  payMethod: method,
  /** Photo of a bank transfer for the charges. Optional: it never holds up the return. */
  slipPath: z.string().max(300).nullable().default(null),
  units: z.record(z.string(), z.object({ to: z.enum(["available", "maintenance"]), days: z.number().int().min(1).max(60).optional() })),
  notes: z.string().trim().max(1000).optional(),
});

export async function completeReturn(b: BookingView, me: StaffSession, raw: unknown): Promise<Done> {
  const db = createAdminClient();
  if (b.status === "closed") return { ok: true };
  if (b.status !== "returned") return { ok: false, error: getMessages().admin.scan.notOut };
  const p = returnInput.safeParse(raw);
  if (!p.success) return { ok: false, error: "Check the steps: something is missing." };
  const v = p.data;
  if (v.photos.some((x) => !x.path.startsWith(`${b.id}/return/`) || x.path.includes(".."))) return { ok: false, error: "Photo upload problem: retry." };
  if (v.slipPath && (!v.slipPath.startsWith(`${b.id}/return/`) || v.slipPath.includes(".."))) return { ok: false, error: "Photo upload problem: retry." };
  if (v.damages.some((d) => !b.items.some((i) => i.id === d.itemId))) return { ok: false, error: "Damage must name an item on this booking." };

  const now = new Date();
  const q = await returnQuote(b);
  let late = q.late.fee;
  if (v.lateFeeOverride) {
    if (v.lateFeeOverride.amount > late) return { ok: false, error: "The late fee can only be lowered." };
    late = v.lateFeeOverride.amount;
  }
  const charges: Charge[] = [
    { kind: "balance", amount: q.rentalOwed, note: "Rental still owed" },
    { kind: "late_fee", amount: late, note: `Late by ${Math.ceil(q.late.hoursLate - 1e-9)} hours` },
    ...v.damages.map((d) => ({ kind: "damage_charge" as const, amount: d.charge, note: `Damage: ${d.what}` })),
  ];
  const s = settleDeposit(q.depositHeld, charges, v.backMethod, v.payMethod);

  const prev = await returnHandover(b.id);
  const { data: h, error: he } = await db
    .from("handovers")
    .upsert(
      {
        booking_id: b.id,
        kind: "return",
        performed_by: me.userId,
        checklist: { ...(prev?.checklist ?? {}), units: v.units },
        notes: v.notes || null,
        money: { late: q.late, lateCharged: late, lateOverride: v.lateFeeOverride, depositHeld: q.depositHeld, returnedAt: returnMoment(b), ...s },
      },
      { onConflict: "booking_id,kind" },
    )
    .select("id")
    .single();
  if (he || !h) return { ok: false, error: he?.message ?? "Could not save." };
  await db.from("handover_photos").delete().eq("handover_id", h.id);
  if (v.photos.length) await db.from("handover_photos").insert(v.photos.map((x) => ({ handover_id: h.id, unit_id: b.items.find((i) => i.id === x.itemId)?.unitId ?? null, storage_path: x.path })));

  // Retrying after a dropped connection must not add the same charges twice. Neither must two staff
  // finishing at the same moment: a return is settled once, so each line has an id of its own and the
  // database keeps the first.
  const settledBefore = Boolean(prev?.checklist?.settledAt);
  if (!settledBefore) {
    for (const [n, d] of v.damages.entries()) {
      const unit = b.items.find((i) => i.id === d.itemId)?.unitId;
      if (unit) {
        await db.from("damage_reports").insert({
          id: stableId(b.id, "return", "damage", d.itemId, n),
          booking_id: b.id,
          unit_id: unit,
          handover_id: h.id,
          description: d.what,
          charge: d.charge,
          photo_paths: v.photos.filter((x) => x.itemId === d.itemId).map((x) => x.path),
          status: d.charge > 0 ? "charged" : "open",
          created_by: me.userId,
        });
      }
    }
    if (s.entries.length) {
      const { error } = await db.from("payments").insert(
        s.entries.map((e, n) => ({
          id: stableId(b.id, "return", n),
          booking_id: b.id,
          customer_id: b.customer.id,
          kind: e.kind,
          method: e.method,
          amount: e.amount,
          // A deposit sent by bank transfer is owed until the owner marks it sent.
          status: e.kind === "deposit_out" && e.method === "bank_transfer" ? "pending" : "confirmed",
          reference: b.code,
          slip_path: e.kind !== "deposit_out" && e.method === "bank_transfer" ? v.slipPath : null,
          note: e.note,
          recorded_by: me.userId,
        })),
      );
      if (error && !alreadyThere(error)) return { ok: false, error: error.message };
    }
    await db.from("handovers").update({ checklist: { ...(prev?.checklist ?? {}), units: v.units, settledAt: now.toISOString() } }).eq("id", h.id);
  }

  // Each checked unit is free again (or goes to maintenance from now).
  for (const i of b.items) {
    if (i.itemStatus !== "returned") continue;
    await db.rpc("finish_item_inspection", { p_item: i.id, p_by: me.userId });
    const u = v.units[i.id];
    if (i.unitId && u?.to === "maintenance") {
      const to = new Date(now.getTime() + (u.days ?? 3) * 86_400_000);
      const { error } = await db.rpc("add_unit_block", { p_unit: i.unitId, p_kind: "maintenance", p_from: now.toISOString(), p_to: to.toISOString(), p_reason: `After ${b.code}`, p_by: me.userId });
      if (error) console.warn("Maintenance block not added:", error.message, error.details);
    }
  }

  const pendingBack = s.entries.some((e) => e.kind === "deposit_out" && e.method === "bank_transfer") || b.payments.some((x) => x.status === "pending" && (x.kind === "refund" || x.kind === "deposit_out"));
  if (!pendingBack) await db.rpc("move_booking", { p_booking: b.id, p_to: "closed", p_by: me.userId, p_reason: "Deposit settled" });
  // Closed now: ask for a review (if Reviews is on). Otherwise the "deposit sent" message asks.
  const invite = reviewInvite(facts(b), !pendingBack && (await getFeatures()).reviews);

  freeAlertsSoon(b.items.map((i) => i.productId));
  // Only one of them writes it down and sends the receipt.
  if (!(await claimHandover(h.id))) return { ok: true };
  await audit(me.userId, "handover.return", b.code, { late: q.late, lateCharged: late, lateOverride: v.lateFeeOverride, damages: v.damages.length, ...s });
  await sendEmail({
    ...customerEmails.returned(facts(b), { settlement: settlementText(s, q.depositHeld, v.backMethod), deposit: depositText(q.depositHeld), ...invite }),
    template: "returned",
    to: b.customer.email,
    bookingId: b.id,
    customerId: b.customer.id,
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Money sent back (refunds and deposits by bank transfer)
// ---------------------------------------------------------------------------

export async function markMoneySent(b: BookingView, paymentId: string, me: StaffSession): Promise<Done> {
  const db = createAdminClient();
  const p = b.payments.find((x) => x.id === paymentId && x.status === "pending" && (x.kind === "refund" || x.kind === "deposit_out"));
  if (!p) return { ok: false, error: "Nothing waiting to be sent." };
  const { error } = await db.from("payments").update({ status: "confirmed", reviewed_by: me.userId, reviewed_at: new Date().toISOString() }).eq("id", p.id).eq("status", "pending");
  if (error) return { ok: false, error: error.message };
  await audit(me.userId, p.kind === "refund" ? "refund.sent" : "deposit.sent", b.code, { payment: p.id, amount: p.amount });
  const stillOwed = b.payments.some((x) => x.id !== p.id && x.status === "pending" && (x.kind === "refund" || x.kind === "deposit_out"));
  if (b.status === "returned" && !stillOwed) await db.rpc("move_booking", { p_booking: b.id, p_to: "closed", p_by: me.userId, p_reason: "Deposit sent" });
  const m = getMessages().admin.counter.methods[p.method]?.toLowerCase() ?? p.method;
  const invite = reviewInvite(facts(b), p.kind === "deposit_out" && b.status === "returned" && !stillOwed && (await getFeatures()).reviews);
  const tpl = p.kind === "refund" ? customerEmails.refundSent : customerEmails.depositSent;
  await sendEmail({ ...tpl(facts(b), { amount: formatRs(p.amount), method: m, ...invite }), template: p.kind === "refund" ? "refund_sent" : "deposit_sent", to: b.customer.email, bookingId: b.id, customerId: b.customer.id });
  return { ok: true };
}
