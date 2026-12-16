import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle, Phone } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDayTime, formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { displayPhone } from "@/lib/booking/rules";
import { getBookingSettings } from "@/lib/booking/quote";
import { itemLines, loadBooking, paidAdvance, pendingSlip } from "@/lib/booking/service";
import { bookingUrl } from "@/lib/booking/token";
import { MoneySummary } from "@/components/booking/MoneySummary";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { BookingDecisions } from "@/components/admin/BookingDecisions";

export const instant = false;
export const metadata: Metadata = { title: "Booking" };

const FIVE_MIN = 300;

export default async function AdminBookingPage({ params }: PageProps<"/admin/bookings/[code]">) {
  const me = await requireStaff(["owner", "staff"]);
  const { code } = await params;
  const b = await loadBooking(code.toUpperCase());
  if (!b) notFound();
  const t = getMessages();
  const a = t.admin.bookings;
  const db = createAdminClient();
  const settings = await getBookingSettings();
  const { data: extra } = await db.from("bookings").select("purpose, customer_note").eq("id", b.id).single();

  // ID photos: owner only, short-lived links, every view logged.
  let id: { type: "nic" | "passport"; photos: { label: string; url: string }[] } | null = null;
  if (me.role === "owner" && b.status === "awaiting_review") {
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

  const slip = pendingSlip(b);
  let slipUrl: string | null = null;
  if (slip?.slipPath) {
    const { data } = await db.storage.from("slips").createSignedUrl(slip.slipPath, FIVE_MIN);
    slipUrl = data?.signedUrl ?? null;
    await db.from("audit_log").insert({ actor_id: me.userId, action: "slip.view", entity: "payments", entity_id: slip.id, details: { booking: b.code } });
  }
  const wa = `https://wa.me/${b.customer.phone.replace(/^\+/, "")}?text=${encodeURIComponent(fill(t.booking.whatsappMessage, { code: b.code }).replace("About my booking", "About your booking"))}`;

  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/bookings" className="-ml-2 flex min-h-11 items-center gap-2 self-start rounded-card px-2 font-medium hover:bg-off-white">
        <ArrowLeft aria-hidden className="size-5" />
        {a.back}
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">
          {b.customer.fullName} <span className="tracking-wide text-muted">{b.code}</span>
        </h1>
        <div className="flex flex-wrap gap-2">
          <StatusLabel tone="info">{t.booking.statusHeading[b.status]}</StatusLabel>
          {b.isDemo && <StatusLabel tone="neutral">DEMO</StatusLabel>}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
            <h2 className="font-semibold">{a.customer}</h2>
            <p className="break-all">{b.customer.email}</p>
            <div className="flex flex-wrap gap-2">
              <a href={`tel:${b.customer.phone}`} className="flex min-h-11 items-center gap-2 rounded-card border border-line px-3 font-medium hover:bg-off-white">
                <Phone aria-hidden className="size-5" />
                {a.call} {displayPhone(b.customer.phone)}
              </a>
              <a href={wa} className="flex min-h-11 items-center gap-2 rounded-card border border-line px-3 font-medium hover:bg-off-white">
                <MessageCircle aria-hidden className="size-5" />
                {a.whatsapp}
              </a>
            </div>
            {extra?.purpose && <p><span className="text-muted">{a.purpose}:</span> {extra.purpose}</p>}
            {extra?.customer_note && <p><span className="text-muted">{a.note}:</span> {extra.customer_note}</p>}
          </section>

          <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
            <ul className="font-semibold">
              {itemLines(b).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <p className="tabular">
              {formatDayTime(new Date(b.pickupAt))} – {formatDayTime(new Date(b.returnAt))}
            </p>
            <MoneySummary
              className="mt-2"
              days={b.chargedDays}
              rentalFee={b.rentalFee}
              discount={b.discount}
              advance={b.advance}
              advancePercent={settings.advance.percent}
              depositTotal={b.depositTotal}
              paid={paidAdvance(b)}
            />
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">{a.payments}</h2>
            {b.payments.length === 0 ? (
              <p className="text-muted">{a.noPayments}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {b.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-1">
                    <span>
                      {a.paymentKind[p.kind]} · {formatDayTime(new Date(p.createdAt))}
                    </span>
                    <span className="flex items-center gap-2 tabular">
                      {formatRs(p.amount)} <StatusLabel tone={p.status === "confirmed" ? "success" : "neutral"}>{a.paymentStatus[p.status]}</StatusLabel>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">{t.booking.timeline}</h2>
            <ol className="flex flex-col gap-2 border-l-2 border-line pl-4">
              {b.events.map((e, i) => (
                <li key={i} className="flex flex-col">
                  <span className="font-medium">{t.booking.events[e.toStatus]}</span>
                  <span className="text-sm text-muted tabular">
                    {formatDayTime(new Date(e.createdAt))}
                    {e.reason ? ` · ${e.reason}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <a href={bookingUrl(b.code, b.id)} className="flex min-h-11 items-center self-start font-medium underline underline-offset-4">
            {a.openCustomerView}
          </a>
        </div>

        <BookingDecisions
          code={b.code}
          status={b.status}
          isOwner={me.role === "owner"}
          id={id}
          idVerified={b.customer.verification === "verified"}
          slip={slip ? { amount: formatRs(slip.amount), url: slipUrl, isPdf: Boolean(slip.slipPath?.endsWith(".pdf")) } : null}
        />
      </div>
    </div>
  );
}
