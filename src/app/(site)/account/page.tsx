import { Suspense } from "react";
import type { Metadata } from "next";
import { CircleCheck } from "lucide-react";
import { getMessages } from "@/i18n";
import { getCatalogue } from "@/lib/catalogue/data";
import { readMine } from "@/lib/booking/mine";
import { ButtonLink } from "@/components/ui/Button";
import { PageLoading } from "@/components/site/PageLoading";
import { SavedList, type SavedItem } from "@/components/site/SavedList";
import { productHref } from "@/components/site/GearGrid";
import { ForgetPhone } from "@/components/site/ForgetPhone";
import { MyDetails } from "@/components/site/MyDetails";
import { ThemeRow } from "@/components/ui/ThemeChoice";

export const metadata: Metadata = { title: getMessages().account.title, robots: { index: false } };

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 pt-4 pb-10 sm:px-6 min-[768px]:max-w-content md:pt-10">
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

async function Account({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  const t = getMessages();
  const a = t.account;
  const [mine, items, sp] = await Promise.all([readMine(), savedItems(), searchParams]);

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{a.title}</h1>
        <p className="text-muted">{a.intro}</p>
      </div>
      {sp.done === "forgot" && (
        <p role="status" className="flex items-center gap-2 font-medium text-success">
          <CircleCheck aria-hidden className="size-5" />
          {a.forgotten}
        </p>
      )}
      {/* Phone: one column. Tablet and computer: details on the left, saved gear and this phone's choices on the right. */}
      <div className="grid gap-5 min-[768px]:grid-cols-2 min-[768px]:items-start md:gap-x-8">
        <div className="flex min-w-0 flex-col gap-5">
          <MyDetails />

          {mine.length > 0 && (
            <ButtonLink href="/cart" variant="secondary" className="self-start">
              {a.seeBookings}
            </ButtonLink>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-bold">{a.saved}</h2>
            <SavedList items={items} limit={3} />
          </section>

          {mine.length > 0 && <ForgetPhone />}

          {/* Not on a computer: the sun/moon button in the header is enough there (owner, 24 Dec). */}
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line bg-surface md:hidden">
            <ThemeRow />
          </ul>
        </div>
      </div>
    </>
  );
}
