import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, CircleCheck, RotateCcw } from "lucide-react";
import { one } from "@/lib/cn";
import { getMessages } from "@/i18n";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDayTime } from "@/lib/format";
import { getCatalogue } from "@/lib/catalogue/data";
import type { BookingStatus } from "@/lib/booking/service";
import { readMine } from "@/lib/booking/mine";
import { tokenMatches } from "@/lib/booking/token";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { PageLoading } from "@/components/site/PageLoading";
import { SavedList, type SavedItem } from "@/components/site/SavedList";
import { productHref } from "@/components/site/GearGrid";
import { ForgetPhone } from "@/components/site/ForgetPhone";
import { MyDetails } from "@/components/site/MyDetails";
import { ThemeRow } from "@/components/ui/ThemeChoice";
import { bookAgain } from "./actions";

export const metadata: Metadata = { title: getMessages().account.title, robots: { index: false } };

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-10 sm:px-6 md:pt-10">
      <Suspense fallback={<PageLoading />}>
        <Account searchParams={searchParams} />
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

/** The bookings saved on this phone, each checked against its private key. */
async function myBookings() {
  const mine = await readMine();
  if (!mine.length) return [];
  const { data } = await createAdminClient()
    .from("bookings")
    .select("code, status, pickup_at, access_token_hash, booking_items (products (name))")
    .in("code", mine.map((m) => m.code))
    .neq("status", "held")
    .order("pickup_at", { ascending: false });
  return (data ?? [])
    .map((b) => ({ ...b, k: mine.find((m) => m.code === b.code)!.k }))
    .filter((b) => tokenMatches(b.k, b.access_token_hash));
}

async function Account({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  const t = getMessages();
  const a = t.account;
  const [bookings, items, sp] = await Promise.all([myBookings(), savedItems(), searchParams]);

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{a.title}</h1>
        <p className="text-muted">{a.intro}</p>
      </div>
      {sp.done === "forgot" && (
        <p role="status" className="flex items-center gap-2 font-medium text-success">
          <CircleCheck aria-hidden className="size-5" />
          {a.forgotten}
        </p>
      )}
      <MyDetails />

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">{a.bookings}</h2>
        {!bookings.length ? (
          <p className="text-muted">{a.noBookings}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {bookings.map((b) => (
              <li key={b.code}>
                <Link
                  href={`/booking/${b.code}?k=${b.k}`}
                  className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-3 py-2 hover:bg-off-white"
                >
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                    <span className="font-semibold tracking-wide whitespace-nowrap">{b.code}</span>
                    <span className="text-sm text-muted tabular">{formatDayTime(new Date(b.pickup_at))}</span>
                    <StatusLabel tone="neutral">{t.booking.statusHeading[b.status as BookingStatus]}</StatusLabel>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
                </Link>
                {["closed", "returned", "cancelled", "expired", "no_show"].includes(b.status) && (
                  <form action={bookAgain.bind(null, b.code)} className="mt-1">
                    <button type="submit" className="flex min-h-11 items-center gap-2 text-left font-medium underline underline-offset-4">
                      <RotateCcw aria-hidden className="size-4 shrink-0" />
                      {t.booking.bookAgain}: {[...new Set((b.booking_items ?? []).map((i) => one(i.products)?.name).filter(Boolean))].join(", ")}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted">{a.otherPhone}</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">{a.saved}</h2>
        <SavedList items={items} />
      </section>

      {bookings.length > 0 && <ForgetPhone />}

      <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
        <ThemeRow />
      </ul>
    </>
  );
}
