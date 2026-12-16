"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bird, Gem, PartyPopper, Plane, User, Video } from "lucide-react";
import { ShootTypeChoice } from "@/components/booking/LensRing";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { FinderType } from "@/lib/finder";

const ICONS: Record<FinderType, React.ReactNode> = {
  wedding: <Gem aria-hidden className="size-7" />,
  portrait: <User aria-hidden className="size-7" />,
  travel: <Plane aria-hidden className="size-7" />,
  video: <Video aria-hidden className="size-7" />,
  wildlife: <Bird aria-hidden className="size-7" />,
  events: <PartyPopper aria-hidden className="size-7" />,
};

/** Two questions: what are you shooting, and what can you spend a day. Answers live in the address. */
export function FinderChoices({ types, budgets, shoot, budget }: { types: FinderType[]; budgets: number[]; shoot: FinderType | null; budget: number | null }) {
  const t = useMessages();
  const f = t.finder;
  const router = useRouter();
  const [, start] = useTransition();
  const go = (s: FinderType | null, b: number | null) => {
    const q = new URLSearchParams();
    if (s) q.set("shoot", s);
    if (b) q.set("budget", String(b));
    start(() => router.replace(`/finder${q.size ? `?${q}` : ""}`, { scroll: false }));
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 id="finder-shoot" className="mb-3 text-xl font-bold">
          {f.shootQuestion}
        </h2>
        <div role="group" aria-labelledby="finder-shoot" className="grid grid-cols-3 gap-y-2 min-[480px]:flex min-[480px]:flex-wrap min-[480px]:gap-2">
          {types.map((k) => (
            <ShootTypeChoice key={k} label={t.shootTypes[k]} icon={ICONS[k]} selected={shoot === k} onToggle={() => go(shoot === k ? null : k, budget)} />
          ))}
        </div>
      </div>
      {shoot && (
        <div>
          <h2 id="finder-budget" className="mb-3 text-xl font-bold">
            {f.budgetQuestion}
          </h2>
          <div role="group" aria-labelledby="finder-budget" className="flex flex-wrap gap-2">
            {[...budgets.map((b) => ({ value: b as number | null, label: fill(f.upTo, { amount: formatRs(b) }) })), { value: null, label: f.noLimit }].map((o) => {
              const on = budget === o.value;
              return (
                <button
                  key={o.label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => go(shoot, o.value)}
                  className={cn(
                    "flex min-h-11 items-center rounded-full border px-4 font-medium tabular",
                    on ? "border-ink bg-ink text-surface" : "border-line bg-surface hover:border-ink",
                  )}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
