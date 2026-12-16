import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, LogOut, RotateCcw } from "lucide-react";
import { one } from "@/lib/cn";
import { getMessages } from "@/i18n";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDayTime } from "@/lib/format";
import { getCatalogue } from "@/lib/catalogue/data";
import { getSignedInCustomer, getSignedInUser } from "@/lib/customer";
import { displayPhone } from "@/lib/booking/rules";
import type { BookingStatus } from "@/lib/booking/service";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { AccountSignIn } from "@/components/site/AccountSignIn";
import { PageLoading } from "@/components/site/PageLoading";
import { SavedList, type SavedItem } from "@/components/site/SavedList";
import { productHref } from "@/components/site/GearGrid";
import { accountSignOut, bookAgain } from "./actions";

export const metadata: Metadata = { title: getMessages().account.title, robots: { index: false } };

export default function AccountPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-10 sm:px-6 md:pt-10">
      <Suspense fallback={<PageLoading />}>
        <Account />
      </Suspense>
    </div>
  );
}

async function savedItems(): Promise<SavedItem[]> {
  const { products } = await getCatalogue();
  return products.map((p) => ({
    id: p.id,
    href: productHref(p),
    name: p.name,
    summary: p.summary,
    dailyPrice: p.dailyPrice,
    image: p.images[0]?.srcSet.split(", ")[0]?.split(" ")[0] ?? null,
  }));
}

async function Account() {
  const t = getMessages();
  const a = t.account;
  const [user, customer, items] = await Promise.all([getSignedInUser(), getSignedInCustomer(), savedItems()]);

  if (!user) {
    return (
      <>
        <h1 className="text-3xl font-bold">{a.signInTitle}</h1>
        <p className="text-muted">{a.signInIntro}</p>
        <AccountSignIn />
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">{a.saved}</h2>
          <SavedList items={items} />
        </section>
      </>
    );
  }

  const { data: bookings } = customer
    ? await createAdminClient()
        .from("bookings")
        .select("code, status, pickup_at, booking_items (products (name))")
        .eq("customer_id", customer.id)
        .neq("status", "held")
        .order("pickup_at", { ascending: false })
        .limit(50)
    : { data: [] };

  return (
    <>
      <h1 className="text-3xl font-bold">{a.title}</h1>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">{a.bookings}</h2>
        {!bookings?.length ? (
          <p className="text-muted">{a.noBookings}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {bookings.map((b) => (
              <li key={b.code}>
                <Link href={`/booking/${b.code}`} className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-3 py-2 hover:bg-off-white">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold tracking-wide">{b.code}</span>
                    <span className="text-sm text-muted tabular">{formatDayTime(new Date(b.pickup_at))}</span>
                  </span>
                  <StatusLabel tone="neutral">{t.booking.statusHeading[b.status as BookingStatus]}</StatusLabel>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
                </Link>
                {["closed", "returned", "cancelled", "expired", "no_show"].includes(b.status) && (
                  <form action={bookAgain.bind(null, b.code)} className="mt-1">
                    <button type="submit" className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
                      <RotateCcw aria-hidden className="size-4" />
                      {t.booking.bookAgain}: {[...new Set((b.booking_items ?? []).map((i) => one(i.products)?.name).filter(Boolean))].join(", ")}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {customer && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">{a.details}</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted">{t.checkout.details.name}</dt>
            <dd>{customer.fullName}</dd>
            <dt className="text-muted">{t.checkout.details.phone}</dt>
            <dd className="tabular">{displayPhone(customer.phone)}</dd>
            <dt className="text-muted">{t.checkout.details.email}</dt>
            <dd className="break-all">{customer.email}</dd>
            <dt className="text-muted">{a.idStatus}</dt>
            <dd>{a.idStatusValue[customer.verification]}</dd>
          </dl>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">{a.saved}</h2>
        <SavedList items={items} />
      </section>

      <form action={accountSignOut}>
        <button type="submit" className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
          <LogOut aria-hidden className="size-5" />
          {a.signOut}
        </button>
      </form>
    </>
  );
}
