import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { whatsappLink } from "@/config/business";
import { getFeatures } from "@/lib/features";
import { getFinderRules } from "@/lib/finder-data";
import { FINDER_TYPES, finderResults, isFinderType, readBudget } from "@/lib/finder";
import { getCatalogue } from "@/lib/catalogue/data";
import { DateBar } from "@/components/site/DateBar";
import { FinderChoices } from "@/components/site/FinderChoices";
import { GearGrid, GearGridSkeleton } from "@/components/site/GearGrid";

export async function generateMetadata(): Promise<Metadata> {
  const t = getMessages().finder;
  return { title: t.title, description: t.intro };
}

/** Gear finder: plain rules the owner edits. Hidden (404) until switched on in Settings. */
export default async function FinderPage({ searchParams }: PageProps<"/finder">) {
  const f = getMessages().finder;
  const [features, rules] = await Promise.all([getFeatures(), getFinderRules()]);
  if (!features.gear_finder || !FINDER_TYPES.some((k) => rules.types[k].on)) notFound();

  return (
    <>
      <DateBar />
      <div className="mx-auto flex max-w-content flex-col gap-6 px-4 pt-5 pb-10 sm:px-6 md:pt-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold md:text-4xl">{f.title}</h1>
          <p className="max-w-[60ch] text-muted">{f.intro}</p>
        </div>
        <Suspense fallback={<GearGridSkeleton count={3} />}>
          <FinderBody searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function FinderBody({ searchParams }: { searchParams: PageProps<"/finder">["searchParams"] }) {
  const t = getMessages();
  const f = t.finder;
  const [rules, catalogue, sp] = await Promise.all([getFinderRules(), getCatalogue(), searchParams]);
  const types = FINDER_TYPES.filter((k) => rules.types[k].on);
  const shoot = isFinderType(sp.shoot) && rules.types[sp.shoot].on ? sp.shoot : null;
  const budget = shoot ? readBudget(sp.budget, rules) : null;
  const groups = shoot ? finderResults(catalogue.products, catalogue.categories, rules, shoot, budget) : [];
  const tip = shoot ? rules.types[shoot].tip : "";

  return (
    <>
      <FinderChoices types={types} budgets={rules.budgets} shoot={shoot} budget={budget} />
      {shoot && (
        <section aria-labelledby="finder-results" className="flex flex-col gap-5 border-t border-line pt-6">
          <h2 id="finder-results" className="text-2xl font-bold">
            {fill(f.resultsTitle, { shoot: t.shootTypes[shoot] })}
          </h2>
          {tip && <p className="max-w-[60ch] rounded-card border border-line bg-surface p-4 whitespace-pre-line">{tip}</p>}
          {groups.length === 0 ? (
            <p className="text-muted">{budget ? f.noneInBudget : f.none}</p>
          ) : (
            groups.map((g) => (
              <div key={g.category.slug} className="flex flex-col gap-3">
                <h3 className="text-xl font-bold">{g.category.name}</h3>
                <Suspense fallback={<GearGridSkeleton count={Math.min(g.products.length, 4)} />}>
                  <GearGrid products={g.products} keepOrder limit={8} />
                </Suspense>
              </div>
            ))
          )}
          <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted">
            {f.notSure}
            <a href={whatsappLink(fill(f.whatsapp, { shoot: t.shootTypes[shoot] }))} className="inline-flex min-h-11 items-center gap-2 font-semibold text-ink underline underline-offset-4">
              <MessageCircle aria-hidden className="size-5" />
              {f.ask}
            </a>
            <Link href={`/gear?shoot=${shoot}`} className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4">
              {f.seeAll}
            </Link>
          </p>
        </section>
      )}
    </>
  );
}
