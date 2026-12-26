import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Banknote, ChevronDown, CircleAlert, CircleCheck, FileText, Phone } from "lucide-react";
import { cn, one } from "@/lib/cn";
import { BookingStatusLabel } from "@/components/admin/BookingStatusLabel";
import { BackBar } from "@/components/admin/BackBar";
import { requireStaffAnd } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { dayLabelWithYear } from "@/lib/dates";
import { colomboDateKey, colomboLocalInput, formatDay, formatDayTime, formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { displayPhone } from "@/lib/booking/rules";
import { getBookingSettings } from "@/lib/booking/quote";
import { agreedLateRule, bankPayments, lateFee, moneyState, shownPayments } from "@/lib/booking/counter";
import { lateBy } from "@/lib/late";
import { ChangeItemForm } from "@/components/admin/ChangeItemForm";
import { AddGearForm, RemoveGearButton } from "@/components/admin/AddGearForm";
import { addGear, changeGear, gearToAdd, gearToChange, removePickupGear } from "../counter-actions";
import { slipNeedsStaff, refundIfWeCancel, loadBooking, paidSlip, pendingSlip } from "@/lib/booking/service";
import { bookingBreakdown, staffDiscount } from "@/lib/booking/breakdown";
import { bookingUrl } from "@/lib/booking/token";
import { waChoices } from "@/lib/admin/whatsapp";
import { stillNeeded, waCleanBody, waGuard, waLink } from "@/lib/messages/whatsapp";
import { emailCatalogue } from "@/lib/messages/catalogue";
import { WaQueue, type WaRow } from "@/components/admin/WaQueue";
import { WaQuickLinks } from "@/components/admin/WaQuickLinks";
import { EventTimeline } from "@/components/booking/EventTimeline";
import { MoneySummary } from "@/components/booking/MoneySummary";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { buttonClass, ButtonLink } from "@/components/ui/Button";
import { BookingDecisions, CancelByUs } from "@/components/admin/BookingDecisions";
import {
  DatesForm,
  DiscountForm,
  RemoveDiscount,
  ExtensionDecision,
  MoneySentButton,
  NoShowButton,
  NotesForm,
  ResendButton,
  SwapUnit,
} from "@/components/admin/BookingTools";

export const instant = false;
export const metadata: Metadata = { title: "Booking" };

const FIVE_MIN = 300;
const BEFORE_PICKUP = ["awaiting_review", "awaiting_payment", "payment_review", "confirmed"];

/** The parts of the page that need only the booking number, in one question. */
async function readExtras(code: string) {
  const { data } = await createAdminClient()
    .from("bookings")
    .select(
      "purpose, customer_note, extension_requests (id, new_return_at, extra_days, extra_fee, customer_note), scan_events (booking_item_id), message_log (id, channel, template, recipient, subject, status, error, created_at, body), handovers (agreement_pdf_path)",
    )
    .eq("code", code)
    .eq("extension_requests.status", "pending")
    .eq("handovers.kind", "pickup")
    .order("created_at", { referencedTable: "message_log", ascending: false })
    .limit(30, { referencedTable: "message_log" })
    .maybeSingle();
  return data;
}

export default async function AdminBookingPage({ params, searchParams }: PageProps<"/admin/bookings/[code]">) {
  const code = (await params).code.toUpperCase();
  const sp = await searchParams;
  const now = new Date();
  // Read together, not one after another: a scan opens this page and staff are waiting for it.
  const [me, [b, settings, guard, extra]] = await requireStaffAnd(["owner", "staff"], () => Promise.all([loadBooking(code), getBookingSettings(), waGuard(now), readExtras(code)]));
  if (!b) notFound();
  const t = getMessages();
  const a = t.admin.bookings;
  const x = t.admin.extra;
  const db = createAdminClient();
  const isOwner = me.role === "owner";

  const refundWaiting = b.payments.some((p) => p.kind === "refund" && p.status === "pending");
  const waitingSlip = pendingSlip(b);
  const slips = waitingSlip ? [waitingSlip] : ["confirmed", "picked_up", "returned"].includes(b.status) || (b.status === "cancelled" && refundWaiting) ? bankPayments(b.payments) : [];
  // Short-lived link to a slip; every view is logged.
  const openSlip = async (slip: { id: string; slipPath: string | null }) => {
    if (!slip.slipPath) return null;
    const [{ data }] = await Promise.all([
      db.storage.from("slips").createSignedUrl(slip.slipPath, FIVE_MIN),
      db.from("audit_log").insert({ actor_id: me.userId, action: "slip.view", entity: "payments", entity_id: slip.id, details: { booking: b.code } }),
    ]);
    return data?.signedUrl ?? null;
  };
  const agreementPath = one(extra?.handovers)?.agreement_pdf_path;
  const openAgreement = async () => {
    if (!agreementPath) return null;
    const { data } = await db.storage.from("agreements").createSignedUrl(agreementPath, FIVE_MIN);
    return data?.signedUrl ?? null;
  };
  // Other free units of the same gear at the same branch, for a swap before pickup.
  const findSwaps = async () => {
    const swaps = new Map<string, { id: string; label: string }[]>();
    if (!BEFORE_PICKUP.includes(b.status)) return swaps;
    const productIds = [...new Set(b.items.map((i) => i.productId))];
    const end = new Date(new Date(b.returnAt).getTime() + settings.prepGapHours * 3_600_000);
    const [{ data: units }, { data: busy }] = await Promise.all([
      db.from("units").select("id, product_id, serial_number, label, condition, locations!units_location_id_fkey (slug)").in("product_id", productIds).eq("active", true).is("archived_at", null),
      db.from("unit_reservations").select("unit_id").eq("active", true).overlaps("period", `[${b.pickupAt},${end.toISOString()})`),
    ]);
    const taken = new Set((busy ?? []).map((r) => r.unit_id));
    for (const i of b.items) {
      swaps.set(
        i.id,
        (units ?? [])
          .filter((u) => u.product_id === i.productId && one(u.locations)?.slug === b.location.slug && u.id !== i.unitId && !taken.has(u.id) && !["retired", "needs_repair"].includes(u.condition))
          .map((u) => ({ id: u.id, label: u.label ? `${u.label} · ${u.serial_number}` : u.serial_number })),
      );
    }
    return swaps;
  };

  const ext = one(extra?.extension_requests);
  const msgs = extra?.message_log;
  // The page doesn't wait for these two: they fill in their own small place a moment later.
  const swaps = findSwaps();
  const agreement = openAgreement();
  for (const later of [swaps, agreement]) later.catch(() => undefined);
  // One photo can cover several charges at a return: opened from the first of them.
  const returnSlips = b.payments.filter((p, n) => p.slipPath?.startsWith(`${b.id}/return/`) && b.payments.findIndex((y) => y.slipPath === p.slipPath) === n);
  const [slipUrls, returnSlipUrls] = await Promise.all([Promise.all(slips.map(openSlip)), Promise.all(returnSlips.map(async (p) => [p.id, await openSlip(p)] as const)).then((l) => new Map(l))]);

  // ID photos: owner only, short-lived links, every view logged.
  let id: { type: "nic" | "passport"; photos: { label: string; url: string }[] } | null = null;
  if (isOwner && b.status === "awaiting_review") {
    const { data: doc } = await db
      .from("identity_documents")
      .select("id, doc_type, front_path, back_path, selfie_path")
      .eq("customer_id", b.customer.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (doc) {
      const parts = [
        { label: a.front, path: doc.front_path },
        { label: a.back_, path: doc.back_path },
        { label: a.selfie, path: doc.selfie_path },
      ].filter((p): p is { label: string; path: string } => Boolean(p.path));
      const { data: signed } = await db.storage.from("identity").createSignedUrls(parts.map((p) => p.path), FIVE_MIN);
      id = { type: doc.doc_type, photos: parts.map((p, i) => ({ label: p.label, url: signed?.[i]?.signedUrl ?? "" })).filter((p) => p.url) };
      await db.from("audit_log").insert({ actor_id: me.userId, action: "id.view", entity: "identity_documents", entity_id: doc.id, details: { booking: b.code } });
    }
  }

  // Gear staff added is removed and added again, never changed (owner, 26 Dec 2026). Once scanned it can't be removed, so then it can be changed.
  const scannedItems = new Set((extra?.scan_events ?? []).map((e) => e.booking_item_id));
  const removable = (i: (typeof b.items)[number]) => i.addedAtPickup && !scannedItems.has(i.id);
  const over = ["expired", "rejected", "cancelled", "no_show"].includes(b.status);
  const money = moneyState(b.rentalFee, b.payments);
  const staffOff = staffDiscount(b);
  const ours = refundIfWeCancel(b, settings);
  const cancelRefund = { paid: ours.paid > 0, refund: ours.amount > 0 ? formatRs(ours.amount) : null };
  const owedBack = b.payments.filter((p) => p.status === "pending" && (p.kind === "refund" || p.kind === "deposit_out"));
  // Quick messages are staff replies: no sending-hours rule, but never to demo numbers or someone who hasn't written to us.
  const quickBlock = guard.block(b.customer.phone, { demo: b.customer.isDemo });
  const wa = b.customer.whatsappOptIn && !quickBlock ? waChoices(b, now, money.owedBack) : [];
  const labels = Object.fromEntries(emailCatalogue().map((c) => [c.id, c.label]));
  const emails = (msgs ?? []).filter((m) => m.channel === "email");
  const waRows: WaRow[] = (msgs ?? [])
    .filter((m) => m.channel === "whatsapp")
    .map((m) => ({
      id: m.id,
      label: labels[m.template] ?? (m.template.startsWith("quick_") ? (m.subject ?? t.admin.wa.choose[m.template.slice(6)] ?? m.template) : m.template),
      status: m.status,
      error: m.error,
      when: formatDayTime(new Date(m.created_at)),
      body: waCleanBody(m.body ?? ""),
      href: stillNeeded(m.template, b.status) ? waLink(m.recipient, waCleanBody(m.body ?? "")) : null,
      blocked: guard.block(m.recipient, { demo: b.customer.isDemo, automatic: true }),
    }));
  const DONE: Record<string, string> = {
    pickup: t.admin.counter.pickupDone,
    return: b.depositTotal > 0 ? t.admin.counter.returnDone : t.admin.counter.returnDonePlain,
    part: t.admin.counter.partDone,
    booked: fill(a.doneBooked, { code: b.code }),
    asked: fill(a.doneAskOwner, { code: b.code }),
    approved: a.doneApproved,
    rejected: a.doneRejected,
    slip: a.doneSlip,
    notfound: a.doneNotFound,
    cancelled: a.doneCancelled,
    extended: a.doneExtended,
    notextended: a.doneNotExtended,
    itemchanged: t.admin.changeItem.done,
  };
  const done = typeof sp.done === "string" ? DONE[sp.done] : undefined;

  // Opened by scanning an item: Start pickup or Start return ticks it, so nobody scans it twice.
  const scanned = typeof sp.scan === "string" && b.items.some((i) => i.shortCode === sp.scan) ? `?scan=${encodeURIComponent(sp.scan)}` : "";
  const main =
    b.status === "confirmed"
      ? { href: `/admin/bookings/${b.code}/pickup${scanned}`, label: t.admin.today.startPickup }
      : b.status === "picked_up"
        ? { href: `/admin/bookings/${b.code}/return${scanned}`, label: t.admin.today.startReturn }
        : b.status === "returned" && b.items.some((i) => i.itemStatus === "returned" && !i.inspectedAt)
          ? { href: `/admin/bookings/${b.code}/return`, label: t.admin.scan.inspectTitle }
          : null;
  // Part return: some gear is back, some still with the customer.
  // Late gear: what the fee is by now, the same sum as at the return.
  const late = b.status === "picked_up" ? lateFee(new Date(b.returnAt), now, b.priceSnapshot.grace_hours ?? settings.graceHours, b.items.reduce((n, i) => n + i.dailyPrice, 0), agreedLateRule(b.priceSnapshot, settings.lateFeeOn)) : null;
  const stillOut = b.status === "picked_up" && b.items.some((i) => i.itemStatus === "returned") ? b.items.filter((i) => i.itemStatus === "active") : [];

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/bookings" label={a.back} />
      {done && (
        <p role="status" className="rounded-card border border-success/30 bg-success-tint p-3 font-semibold text-success">
          {done}
        </p>
      )}
      {/* Header: who and what state on the left; the one main action on the right (full width on phones). */}
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-2xl font-bold md:text-3xl break-words">
            {b.customer.fullName} <span className="tracking-wide whitespace-nowrap text-muted">{b.code}</span>
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <BookingStatusLabel status={b.status} pickupAt={b.pickupAt} returnAt={b.returnAt} graceHours={settings.graceHours} now={now} />
            <span className="rounded bg-surface px-1.5 text-sm font-semibold">{b.location.name}</span>
            {b.isDemo && <span className="rounded bg-surface px-1.5 text-sm font-semibold text-muted">DEMO</span>}
          </div>
        </div>
        <div className="flex flex-col gap-2 md:shrink-0 md:flex-row-reverse">
          {main && (
            <ButtonLink href={main.href} size="lg" className="md:w-auto md:px-10">
              {main.label}
            </ButtonLink>
          )}
          <a href={`tel:${b.customer.phone}`} className={buttonClass("secondary", "lg", "md:w-auto")}>
            <Phone aria-hidden className="size-5" />
            {a.call} {displayPhone(b.customer.phone)}
          </a>
        </div>
      </div>
      {stillOut.length > 0 && (
        <p role="status" className="rounded-card border border-danger/30 bg-danger-tint p-3 font-semibold text-danger">
          {fill(t.admin.scan.partOpen, { list: stillOut.map((i) => `${i.name}${i.shortCode ? ` ${i.shortCode}` : ""}`).join(", ") })}
        </p>
      )}
      {late && late.fee > 0 && (
        <p role="status" className="flex items-start gap-2 rounded-card border border-danger/30 bg-danger-tint p-3 font-semibold text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {fill(x.lateSoFar, { late: lateBy(new Date(b.returnAt), now, t.admin.today.late), fee: formatRs(late.fee) })}
        </p>
      )}
      {b.status === "returned" && main && <p className="text-muted">{t.admin.scan.inspectLater}</p>}
      <BookingDecisions
        code={b.code}
        status={b.status}
        isOwner={isOwner}
        id={id}
        idVerified={b.customer.verification === "verified"}
        slipWaits={waitingSlip !== null && slipNeedsStaff(b.status)}
        slips={slips.map((p, n) => ({ id: p.id, amount: formatRs(p.amount), url: slipUrls[n], isPdf: Boolean(p.slipPath?.endsWith(".pdf")), atPickup: p.kind === "balance" }))}
      />
      {isOwner && b.status === "confirmed" && new Date(b.pickupAt) < now && <NoShowButton code={b.code} />}
      {ext && (
        <section id="extension" className="flex scroll-mt-32 flex-col gap-2 rounded-card border-2 border-info/40 bg-surface p-4">
          <h2 className="font-semibold">{x.extensionTitle}</h2>
          <p>{fill(x.extensionAsk, { when: formatDayTime(new Date(ext.new_return_at)), days: ext.extra_days, fee: formatRs(ext.extra_fee) })}</p>
          {ext.customer_note && <p className="text-muted">{ext.customer_note}</p>}
          {isOwner && <ExtensionDecision code={b.code} requestId={ext.id} />}
        </section>
      )}

      {/* Money still to collect, kept prominent (owner, 22 Dec 2026). */}
      {["awaiting_review", "awaiting_payment", "payment_review", "confirmed", "picked_up", "returned"].includes(b.status) &&
        (money.rentalOwed > 0 ? (
          <a
            href="#money"
            className="flex items-start gap-3 rounded-card border-l-4 border-warning bg-warning-tint p-3 text-warning hover:opacity-90"
          >
            <Banknote aria-hidden className="mt-0.5 size-6 shrink-0" />
            <span className="flex flex-col gap-0.5">
              <span className="text-xl font-bold tabular">{fill(x.owedTitle, { amount: formatRs(money.rentalOwed) })}</span>
              {["awaiting_review", "awaiting_payment", "payment_review", "confirmed"].includes(b.status) && b.depositTotal > 0 && (
                <span className="tabular">{fill(x.owedDeposit, { amount: formatRs(b.depositTotal) })}</span>
              )}
              <span className="font-medium underline underline-offset-4">{x.seeMoney}</span>
            </span>
          </a>
        ) : (
          <p className="flex items-center gap-2 rounded-card border-l-4 border-success bg-success-tint p-3 font-semibold text-success">
            <CircleCheck aria-hidden className="size-5 shrink-0" />
            {x.paidInFull}
          </p>
        ))}

      {/* Key facts at a glance: when, the rental and what is left of it, and the deposit only when there is one. */}
      <dl className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line", b.depositTotal > 0 ? "md:grid-cols-4" : "md:grid-cols-3")}>
        <Fact label={t.calendar.pickup} value={<When at={b.pickupAt} />} />
        <Fact label={t.calendar.return} value={<When at={b.returnAt} />} />
        <Fact label={x.rentalPayment} value={formatRs(b.rentalFee)} className={b.depositTotal > 0 ? undefined : "max-md:col-span-2"}>
          {!over && (
            <span className={cn("text-sm font-medium tabular", money.rentalOwed > 0 ? "text-warning" : "text-success")}>
              {money.rentalOwed > 0 ? fill(x.stillToPay, { amount: formatRs(money.rentalOwed) }) : x.paid}
            </span>
          )}
        </Fact>
        {b.depositTotal > 0 && <Fact label={t.admin.counter.deposit} value={formatRs(b.depositTotal)} />}
      </dl>

      {/* Two independent columns on tablet/computer (no empty gaps under short cards). On phones one column:
          gear, customer, WhatsApp, money, payments, then the history folded away. */}
      <div className="grid gap-4 md:grid-cols-2 md:gap-6 md:items-start">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
            <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
              <h2 className="font-semibold">{t.admin.gear.title}</h2>
              <div className="flex flex-col gap-2">
                {b.items.map((i) => (
                  <div key={i.id} className="flex flex-col gap-1">
                    <span className="tabular">
                      <span className="font-medium">{i.name}</span> · {i.unitLabel ? `${i.unitLabel} · ` : ""}
                      {i.serial ?? t.admin.today.unitNotSet}
                      {i.itemStatus !== "active" && <span className="text-muted"> ({i.itemStatus})</span>}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-4 empty:hidden">
                      {BEFORE_PICKUP.includes(b.status) && (
                        <Suspense fallback={<span aria-hidden className="block h-11" />}>
                          <Swaps code={b.code} itemId={i.id} swaps={swaps} />
                        </Suspense>
                      )}
                      {/* A new key after a change: the form closes and starts fresh on the new gear. */}
                      {b.status === "confirmed" && !removable(i) && <ChangeItemForm key={i.unitId} code={b.code} name={i.name} load={gearToChange.bind(null, b.code, i.id)} change={changeGear.bind(null, b.code, i.id)} />}
                      {b.status === "confirmed" && removable(i) && <RemoveGearButton name={i.name} remove={removePickupGear.bind(null, b.code, i.id)} />}
                    </div>
                  </div>
                ))}
              </div>
              {(b.status === "confirmed" || (isOwner && ["awaiting_review", "awaiting_payment", "payment_review", "picked_up"].includes(b.status))) && (
                <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                  {b.status === "confirmed" && <AddGearForm load={gearToAdd.bind(null, b.code)} add={addGear.bind(null, b.code)} />}
                  {isOwner && <DatesForm code={b.code} pickup={colomboLocalInput(new Date(b.pickupAt))} ret={colomboLocalInput(new Date(b.returnAt))} pickupLocked={b.status === "picked_up"} />}
                  {isOwner && money.rentalOwed > 0 && <DiscountForm code={b.code} />}
                </div>
              )}
              {isOwner && staffOff > 0 && [...BEFORE_PICKUP, "picked_up"].includes(b.status) && (
                <RemoveDiscount code={b.code} amount={formatRs(staffOff)} reason={b.discountReason} from={formatRs(b.rentalFee)} to={formatRs(b.rentalFee + staffOff)} />
              )}
            </section>

            <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
              <h2 className="font-semibold">{a.customer}</h2>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4">
                <dt className="text-muted">{a.customerName}</dt>
                <dd className="py-1 font-medium break-words">{b.customer.fullName}</dd>
                <dt className="text-muted">{a.customerPhone}</dt>
                <dd>
                  <a href={`tel:${b.customer.phone}`} className="inline-flex min-h-11 items-center font-medium tabular underline underline-offset-4">
                    {displayPhone(b.customer.phone)}
                  </a>
                </dd>
                <dt className="text-muted">{a.customerEmail}</dt>
                <dd className="py-1 break-all">{b.customer.email ?? a.noEmail}</dd>
              </dl>
              <p className="text-sm text-muted">{b.customer.whatsappOptIn ? a.waYes : a.waNo}</p>
              {wa.length > 0 && <WaQuickLinks code={b.code} choices={wa} />}
              {b.customer.whatsappOptIn && quickBlock && quickBlock !== "notYet" && (
                <p className="text-sm font-medium text-warning">{t.admin.waQueue.blockDemo}</p>
              )}
              {extra?.purpose && (
                <p>
                  <span className="text-muted">{a.purpose}:</span> {extra.purpose}
                </p>
              )}
              {extra?.customer_note && (
                <p>
                  <span className="text-muted">{a.note}:</span> {extra.customer_note}
                </p>
              )}
            </section>

            <div id="whatsapp" className="scroll-mt-32">
              <WaQueue
                rows={waRows}
                customerId={b.customer.id}
                code={b.code}
                optedIn={b.customer.whatsappOptIn}
                phone={b.customer.phone}
                waiting={!b.customer.isDemo && quickBlock === "notYet"}
              />
            </div>

        </div>
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
            <section id="money" className="flex scroll-mt-32 flex-col gap-3 rounded-card border border-line bg-surface p-4">
              <h2 className="font-semibold">{t.admin.money.title}</h2>
              <MoneySummary
                days={b.chargedDays}
                rentalFee={b.rentalFee}
                discount={b.discount}
                staffDiscount={staffOff}
                advance={b.advance}
                advancePercent={settings.advance.percent}
                depositTotal={b.depositTotal}
                coupon={b.coupon}
                breakdown={bookingBreakdown(b)}
                account={{
                  paid: money.rentalPaid,
                  checking: 0,
                  now: 0,
                  later: over ? 0 : money.rentalOwed,
                  laterLabel: t.admin.counter.rentalOwed,
                  settled: !over && money.rentalOwed === 0,
                }}
              />
              {(b.depositTotal > 0 || money.depositHeld > 0) && (
                <dl className="grid grid-cols-[1fr_auto] gap-x-3 border-t border-line pt-3 tabular">
                  <dt>{t.admin.counter.depositHeld}</dt>
                  <dd className="text-right">{formatRs(money.depositHeld)}</dd>
                </dl>
              )}
              {owedBack.map((p) => (
                <div key={p.id} className="flex flex-col gap-2 rounded-card border border-info/40 bg-info-tint p-3">
                  <span className="font-semibold">
                    {fill(t.admin.money.sendBack, { amount: formatRs(p.amount) })} · {a.paymentKind[p.kind]} · {t.admin.counter.methods[p.method] ?? p.method}
                  </span>
                  {p.kind === "refund" && paidSlip(b) && <p className="font-medium text-warning">{t.admin.money.slipRefundCheck}</p>}
                  <MoneySentButton code={b.code} paymentId={p.id} label={t.admin.money.markSent} />
                </div>
              ))}
              <div className="flex flex-col gap-1 border-t border-line pt-3">
              <h3 className="font-semibold">{a.payments}</h3>
              {b.payments.length === 0 ? (
                <p className="text-muted">{a.noPayments}</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {shownPayments(b.payments).map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-1">
                      <span>
                        {a.paymentKind[p.kind]} · {t.admin.counter.methods[p.method] ?? (p.method === "adjustment" ? t.admin.counter.deposit : p.method)} · {formatDayTime(new Date(p.createdAt))}
                        {returnSlipUrls.get(p.id) && (
                          <a href={returnSlipUrls.get(p.id)!} target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-medium underline underline-offset-4">
                            {a.openSlip}
                          </a>
                        )}
                      </span>
                      <span className="flex items-center gap-2 tabular">
                        <span className={cn(p.notFound && "text-muted line-through")}>{formatRs(p.amount)}</span> {/* Money that came in needs no label; only what is unusual gets one. */}
                        {(p.notFound || p.status !== "confirmed") && <StatusLabel size="tag" tone={p.notFound || p.status === "rejected" ? "danger" : "warning"}>{p.notFound ? a.slipNotInBank : a.paymentStatus[p.status]}</StatusLabel>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              </div>
              {agreementPath && (
                <Suspense fallback={<span aria-hidden className="block h-11" />}>
                  <AgreementLink url={agreement} label={t.admin.counter.agreement} />
                </Suspense>
              )}
            </section>
            <section className="rounded-card border border-line bg-surface p-4">
              <NotesForm code={b.code} notes={b.privateNotes ?? ""} />
            </section>

            <Fold title={t.booking.timeline}>
              <EventTimeline events={b.events} deposit={b.depositTotal} showReasons />
            </Fold>

            {/* Opens by itself when an email didn't go out. */}
            {emails.length > 0 && (
            <Fold title={x.messages} count={emails.length} open={emails.some((m) => m.status === "failed")}>
              <ul className="flex flex-col gap-1">
                {emails.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-1">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{m.subject ?? m.template}</span>
                      <span className="text-sm text-muted tabular">
                        {formatDayTime(new Date(m.created_at))} · {m.status === "sent" ? x.sentOk : m.status === "failed" ? x.failed : x.queued}
                      </span>
                    </span>
                    {m.body && <ResendButton code={b.code} logId={m.id} />}
                  </li>
                ))}
              </ul>
            </Fold>
            )}
        </div>
      </div>
      <a href={bookingUrl(b.code, b.id)} className="flex min-h-11 items-center self-start font-medium underline underline-offset-4">
        {a.openCustomerView}
      </a>
      {isOwner && BEFORE_PICKUP.includes(b.status) && <CancelByUs code={b.code} {...cancelRefund} />}
    </div>
  );
}

async function Swaps({ code, itemId, swaps }: { code: string; itemId: string; swaps: Promise<Map<string, { id: string; label: string }[]>> }) {
  const options = (await swaps).get(itemId);
  return options ? <SwapUnit code={code} itemId={itemId} options={options} /> : null;
}

async function AgreementLink({ url, label }: { url: Promise<string | null>; label: string }) {
  const href = await url;
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 self-start font-medium underline underline-offset-4">
      <FileText aria-hidden className="size-5" />
      {label}
    </a>
  );
}

/** History that is only needed now and then: closed until tapped. */
function Fold({ title, count, open = false, children }: { title: string; count?: number; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group rounded-card border border-line bg-surface">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 [&::-webkit-details-marker]:hidden">
        <h2 className="font-semibold">{title}</h2>
        {count !== undefined && <span className="text-muted">({count})</span>}
        <ChevronDown aria-hidden className="ml-auto size-5 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}

/** Phones: the day, then the time under it, so pickup and return always line up. Wider: one line. */
function When({ at }: { at: string }) {
  const day = formatDay(new Date(at));
  const key = colomboDateKey(new Date(at));
  return (
    <span className="flex flex-wrap gap-x-1.5 max-sm:flex-col">
      <span className="whitespace-nowrap">{dayLabelWithYear(key, colomboDateKey(new Date()))}</span>
      <span>{formatDayTime(new Date(at)).slice(day.length + 1)}</span>
    </span>
  );
}

function Fact({ label, value, className, children }: { label: string; value: React.ReactNode; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col bg-surface px-3 py-2", className)}>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-2 font-semibold tabular">
        {value}
        {children}
      </dd>
    </div>
  );
}
