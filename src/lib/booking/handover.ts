import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import type { StaffSession } from "@/lib/auth";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { sendEmail } from "@/lib/messages/send";
import { customerEmails } from "@/lib/messages/templates";
import { displayPhone } from "./rules";
import { getBookingSettings } from "./quote";
import { facts, type BookingView } from "./service";
import { lateFee, moneyState, settleDeposit, type Charge, type LedgerLine } from "./counter";
import { buildAgreementPdf } from "./agreement";
import { parseRange } from "./range";

/*
 * Pickup and return (spec 11). The browser sends what was ticked, photographed and signed;
 * every amount is worked out again here from the booking and the payments ledger.
 * Both are safe to retry: amounts already paid are not asked for twice.
 */

export type Done = { ok: true } | { ok: false; error: string };

const BUCKETS = { photo: "handover-photos", signature: "signatures" } as const;

export async function handoverUploadLink(b: BookingView, kind: "pickup" | "return", target: "photo" | "signature") {
  const path = `${b.id}/${kind}/${randomUUID()}.${target === "photo" ? "jpg" : "png"}`;
  const { data, error } = await createAdminClient().storage.from(BUCKETS[target]).createSignedUploadUrl(path);
  if (error || !data) return null;
  return { bucket: BUCKETS[target], path: data.path, token: data.token };
}

const ledger = (b: BookingView): LedgerLine[] => b.payments.map((p) => ({ kind: p.kind, method: p.method, amount: p.amount, status: p.status }));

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
  lowerDeposit: z.object({ amount: z.number().int().min(0), reason: z.string().trim().min(3).max(300) }).nullable(),
  signaturePath: z.string().max(300),
});

async function audit(actor: string, action: string, code: string, details: Record<string, unknown>) {
  await createAdminClient().from("audit_log").insert({ actor_id: actor, action, entity: "bookings", entity_id: code, details });
}

export async function completePickup(b: BookingView, me: StaffSession, raw: unknown): Promise<Done> {
  const c = getMessages().admin.counter;
  const db = createAdminClient();
  if (b.status === "picked_up") return { ok: true };
  if (b.status !== "confirmed") return { ok: false, error: "This booking isn't ready for pickup." };
  const p = pickupInput.safeParse(raw);
  if (!p.success) return { ok: false, error: c.mustSign };
  const v = p.data;
  if (!b.items.every((i) => v.ticks[i.id])) return { ok: false, error: c.allTicked };
  if (!v.signaturePath.startsWith(`${b.id}/pickup/`) || v.signaturePath.includes("..")) return { ok: false, error: c.mustSign };
  if (v.photos.some((x) => !x.path.startsWith(`${b.id}/pickup/`) || x.path.includes(".."))) return { ok: false, error: "Photo upload problem: retry." };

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
        checklist: { ticks: v.ticks, idNumber: v.idNumber ?? null },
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
    const { error } = await db.from("payments").insert(lines.map((l) => ({ ...l, booking_id: b.id, customer_id: b.customer.id, status: "confirmed", reference: b.code, recorded_by: me.userId })));
    if (error) return { ok: false, error: error.message };
  }

  const { error: me2 } = await db.rpc("move_booking", { p_booking: b.id, p_to: "picked_up", p_by: me.userId, p_reason: "Picked up" });
  if (me2) return { ok: false, error: me2.message };
  await audit(me.userId, "handover.pickup", b.code, { balance: due.balance, deposit: depositDue, photos: v.photos.length });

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
      items: b.items.map((i) => ({ name: i.name, serial: i.serial, inBox: i.inBox })),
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
    await db.from("handovers").update({ agreement_pdf_path: path, completed_at: new Date().toISOString() }).eq("id", h.id);
    await sendEmail({
      ...customerEmails.pickedUp(facts(b), { deposit: formatRs(depositTarget) }),
      template: "picked_up",
      to: b.customer.email,
      bookingId: b.id,
      customerId: b.customer.id,
      attachments: [{ filename: `Camera-For-You-agreement-${b.code}.pdf`, content: pdf }],
    });
  } catch (e) {
    console.error("Agreement PDF failed:", e);
    await db.from("handovers").update({ completed_at: new Date().toISOString() }).eq("id", h.id);
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Return
// ---------------------------------------------------------------------------

export const returnInput = z.object({
  items: z.record(z.string(), z.enum(["back", "missing"])),
  missingAccessories: z.record(z.string(), z.array(z.string().max(100)).max(30)),
  photos: z.array(photo).max(60),
  damages: z.array(z.object({ itemId: z.uuid(), what: z.string().trim().min(3).max(500), charge: z.number().int().min(0).max(10_000_000) })).max(20),
  lateFeeOverride: z.object({ amount: z.number().int().min(0), reason: z.string().trim().min(3).max(300) }).nullable(),
  backMethod: method,
  payMethod: method,
  units: z.record(z.string(), z.object({ to: z.enum(["available", "maintenance"]), days: z.number().int().min(1).max(60).optional() })),
  notes: z.string().trim().max(1000).optional(),
});

/** Late fee and charges as the return screen shows them (also used to check the browser). */
export async function returnQuote(b: BookingView, now = new Date()) {
  const settings = await getBookingSettings();
  const grace = typeof b.priceSnapshot.grace_hours === "number" ? b.priceSnapshot.grace_hours : settings.graceHours;
  const daily = b.items.reduce((n, i) => n + i.dailyPrice, 0);
  const late = lateFee(new Date(b.returnAt), now, grace, daily);
  const m = moneyState(b.rentalFee, ledger(b));
  return { late, rentalOwed: m.rentalOwed, depositHeld: m.depositHeld, grace };
}

export function settlementText(s: ReturnType<typeof settleDeposit>, held: number, backMethod: string): string {
  const e = getMessages().emails;
  const m = getMessages().admin.counter.methods[backMethod]?.toLowerCase() ?? backMethod;
  if (s.charged === 0) return fill(e.settlementNone, { back: formatRs(s.depositBack), method: m });
  if (s.customerPays > 0) return fill(e.settlementPays, { charged: formatRs(s.charged), held: formatRs(held), pays: formatRs(s.customerPays) });
  return fill(e.settlementBack, { held: formatRs(held), charged: formatRs(s.charged), back: formatRs(s.depositBack), method: m });
}

export async function completeReturn(b: BookingView, me: StaffSession, raw: unknown): Promise<Done> {
  const c = getMessages().admin.counter;
  const db = createAdminClient();
  if (b.status === "returned" || b.status === "closed") return { ok: true };
  if (b.status !== "picked_up") return { ok: false, error: "This booking isn't out with the customer." };
  const p = returnInput.safeParse(raw);
  if (!p.success) return { ok: false, error: "Check the steps: something is missing." };
  const v = p.data;
  if (!b.items.every((i) => v.items[i.id])) return { ok: false, error: c.allTicked };
  if (v.photos.some((x) => !x.path.startsWith(`${b.id}/return/`) || x.path.includes(".."))) return { ok: false, error: "Photo upload problem: retry." };
  if (v.damages.some((d) => !b.items.some((i) => i.id === d.itemId))) return { ok: false, error: "Damage must name an item on this booking." };

  const now = new Date();
  const q = await returnQuote(b, now);
  let late = q.late.fee;
  if (v.lateFeeOverride) {
    if (v.lateFeeOverride.amount > late) return { ok: false, error: "The late fee can only be lowered." };
    late = v.lateFeeOverride.amount;
  }
  const charges: Charge[] = [
    { kind: "balance", amount: q.rentalOwed, note: "Rental still owed" },
    { kind: "late_fee", amount: late, note: q.late.days ? `Late by ${Math.round(q.late.hoursLate)} hours (${q.late.days} day(s))` : "Late fee" },
    ...v.damages.map((d) => ({ kind: "damage_charge" as const, amount: d.charge, note: `Damage: ${d.what}` })),
  ];
  const s = settleDeposit(q.depositHeld, charges, v.backMethod, v.payMethod);

  const { data: h, error: he } = await db
    .from("handovers")
    .upsert(
      {
        booking_id: b.id,
        kind: "return",
        performed_by: me.userId,
        checklist: { items: v.items, missingAccessories: v.missingAccessories, units: v.units },
        notes: v.notes || null,
        money: { late: q.late, lateCharged: late, lateOverride: v.lateFeeOverride, depositHeld: q.depositHeld, ...s },
        completed_at: now.toISOString(),
      },
      { onConflict: "booking_id,kind" },
    )
    .select("id")
    .single();
  if (he || !h) return { ok: false, error: he?.message ?? "Could not save." };
  await db.from("handover_photos").delete().eq("handover_id", h.id);
  if (v.photos.length) await db.from("handover_photos").insert(v.photos.map((x) => ({ handover_id: h.id, unit_id: b.items.find((i) => i.id === x.itemId)?.unitId ?? null, storage_path: x.path })));

  for (const d of v.damages) {
    const unit = b.items.find((i) => i.id === d.itemId)?.unitId;
    if (unit) {
      await db.from("damage_reports").insert({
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
      s.entries.map((e) => ({
        booking_id: b.id,
        customer_id: b.customer.id,
        kind: e.kind,
        method: e.method,
        amount: e.amount,
        // A deposit sent by bank transfer is owed until the owner marks it sent.
        status: e.kind === "deposit_out" && e.method === "bank_transfer" ? "pending" : "confirmed",
        reference: b.code,
        note: e.note,
        recorded_by: me.userId,
      })),
    );
    if (error) return { ok: false, error: error.message };
  }

  for (const i of b.items) {
    await db.from("booking_items").update({ item_status: v.items[i.id] === "missing" ? "missing" : "returned", returned_at: now.toISOString() }).eq("id", i.id);
  }

  const { error: mv } = await db.rpc("move_booking", { p_booking: b.id, p_to: "returned", p_by: me.userId, p_reason: "Returned" });
  if (mv) return { ok: false, error: mv.message };

  // Where each unit goes next.
  for (const i of b.items) {
    if (!i.unitId) continue;
    if (v.items[i.id] === "missing") {
      await db.from("units").update({ condition: "needs_repair", notes: `Missing after ${b.code}` }).eq("id", i.unitId);
      continue;
    }
    const u = v.units[i.id];
    if (u?.to === "maintenance") {
      const { data: r } = await db.from("unit_reservations").select("period").eq("booking_item_id", i.id).eq("active", true).maybeSingle();
      const from = (r && parseRange(r.period as string)?.to) || now;
      const to = new Date(from.getTime() + (u.days ?? 3) * 86_400_000);
      const { error } = await db.rpc("add_unit_block", { p_unit: i.unitId, p_kind: "maintenance", p_from: from.toISOString(), p_to: to.toISOString(), p_reason: `After ${b.code}`, p_by: me.userId });
      if (error) console.warn("Maintenance block not added:", error.message, error.details);
    }
  }

  const pendingBack = s.entries.some((e) => e.kind === "deposit_out" && e.method === "bank_transfer") || b.payments.some((x) => x.status === "pending" && x.kind === "refund");
  if (!pendingBack) await db.rpc("move_booking", { p_booking: b.id, p_to: "closed", p_by: me.userId, p_reason: "Deposit settled" });

  await audit(me.userId, "handover.return", b.code, { late: q.late, lateCharged: late, lateOverride: v.lateFeeOverride, damages: v.damages.length, ...s });
  await sendEmail({
    ...customerEmails.returned(facts(b), { settlement: settlementText(s, q.depositHeld, v.backMethod) }),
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
  const tpl = p.kind === "refund" ? customerEmails.refundSent : customerEmails.depositSent;
  await sendEmail({ ...tpl(facts(b), { amount: formatRs(p.amount), method: m }), template: p.kind === "refund" ? "refund_sent" : "deposit_sent", to: b.customer.email, bookingId: b.id, customerId: b.customer.id });
  return { ok: true };
}
