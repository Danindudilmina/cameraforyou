import { policyValues } from "@/lib/policies";
import { agreedTerms } from "@/lib/terms";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffAnd } from "@/lib/auth";
import { one } from "@/lib/cn";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { loadBooking } from "@/lib/booking/service";
import { pickupDue } from "@/lib/booking/handover";
import { handoverMoney } from "@/lib/booking/handover-money";
import { getBookingSettings } from "@/lib/booking/quote";
import { formatDayTime } from "@/lib/format";
import { confirmedScans } from "@/lib/scan/service";
import { PickupWizard } from "@/components/admin/counter/PickupWizard";

export const instant = false;
export const metadata: Metadata = { title: "Pickup" };

const FIVE_MIN = 300;

/** The customer's newest ID on file and the terms of this booking, in one question. */
async function readIdAndTerms(code: string) {
  const { data } = await createAdminClient()
    .from("bookings")
    .select("price_snapshot, policy_versions (version, body_md, is_draft), customers (identity_documents (id, doc_type, front_path, back_path, selfie_path))")
    .eq("code", code)
    .is("customers.identity_documents.deleted_at", null)
    .order("created_at", { referencedTable: "customers.identity_documents", ascending: false })
    .limit(1, { referencedTable: "customers.identity_documents" })
    .maybeSingle();
  return { doc: one(one(data?.customers)?.identity_documents), terms: one(data?.policy_versions), snapshot: data?.price_snapshot };
}

export default async function PickupPage({ params, searchParams }: PageProps<"/admin/bookings/[code]/pickup">) {
  const code = (await params).code.toUpperCase();
  // Everything that needs only the booking number is read at the same time, so the page opens fast.
  const [me, [b, scans, { doc, terms, snapshot }, { bank }, values]] = await requireStaffAnd(["owner", "staff"], () => Promise.all([loadBooking(code), confirmedScans({ code }, "pickup"), readIdAndTerms(code), getBookingSettings(), policyValues()]));
  if (!b) notFound();
  const t = getMessages();
  if (b.status !== "confirmed") {
    return (
      <div className="flex flex-col gap-4 md:gap-6">
        <h1 className="text-2xl font-bold md:text-3xl">{t.admin.counter.pickupTitle}</h1>
        <p>{t.admin.bookings.status[b.status]}</p>
        <Link href={`/admin/bookings/${b.code}`} className="flex min-h-11 items-center font-medium underline underline-offset-4">
          {t.admin.today.open} {b.code}
        </Link>
      </div>
    );
  }
  const db = createAdminClient();

  // ID images: owner only (staff check the original ID without downloads), short links, logged.
  let photos: { label: string; url: string }[] = [];
  if (doc && me.role === "owner") {
    const a = t.admin.bookings;
    const parts = [
      { label: a.front, path: doc.front_path },
      { label: a.back_, path: doc.back_path },
      { label: a.selfie, path: doc.selfie_path },
    ].filter((x): x is { label: string; path: string } => Boolean(x.path));
    const [{ data: signed }] = await Promise.all([
      db.storage.from("identity").createSignedUrls(
        parts.map((x) => x.path),
        FIVE_MIN,
      ),
      db.from("audit_log").insert({ actor_id: me.userId, action: "id.view", entity: "identity_documents", entity_id: doc.id, details: { booking: b.code, at: "pickup" } }),
    ]);
    photos = parts.map((x, i) => ({ label: x.label, url: signed?.[i]?.signedUrl ?? "" })).filter((x) => x.url);
  }

  const due = pickupDue(b);
  const scan = (await searchParams).scan;

  return (
    <PickupWizard
      code={b.code}
      customerName={b.customer.fullName}
      items={b.items.map((i) => ({ id: i.id, name: i.name, serial: i.serial, shortCode: i.shortCode, unitId: i.unitId, inBox: i.inBox, added: i.addedAtPickup && scans.some((x) => x.added && x.booking_item_id === i.id) }))}
      scannedIds={b.items.filter((i) => scans.some((x) => x.booking_item_id === i.id && x.unit_id === i.unitId)).map((i) => i.id)}
      initialScan={typeof scan === "string" && scan.length <= 40 ? scan : null}
      id={doc ? { type: t.admin.bookings.idType[doc.doc_type as "nic" | "passport"], photos } : null}
      money={{ balance: due.balance, deposit: due.deposit, depositTotal: b.depositTotal }}
      bank={bank.account_number ? { bank: bank.bank, branch: bank.branch, name: bank.account_name, number: bank.account_number } : null}
      isOwner={me.role === "owner"}
      summary={{
        customer: b.customer.fullName,
        place: b.location.name,
        pickup: formatDayTime(new Date(b.pickupAt)),
        ret: formatDayTime(new Date(b.returnAt)),
        items: b.items.map((i) => (i.shortCode ? `${i.name} · ${i.shortCode}` : i.name)),
        money: handoverMoney(b),
      }}
      terms={{ version: terms?.version ?? 1, body: agreedTerms(terms?.body_md ?? "", snapshot, values), draft: terms?.is_draft ?? true }}
    />
  );
}
