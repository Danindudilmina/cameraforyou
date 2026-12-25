import { fill } from "@/i18n/fill";
import type { CancellationTier } from "@/lib/booking/rules";

type Words = { over: string; between: string; under: string; percent: string; none: string; byUs: string; free: string };

/** The customer cancellation rules from Settings as plain lines, matching customerRefundPercent. Null: the cancellation fee is switched off. */
export function cancellationLines(tiers: CancellationTier[] | null, byUsPercent: number, w: Words): string[] {
  if (!tiers) return [`- **${w.free}:** ${fill(w.percent, { percent: 100 })}`, `- **${w.byUs}:** ${byUsPercent > 0 ? fill(w.percent, { percent: byUsPercent }) : w.none}`];
  const sorted = [...tiers].sort((a, b) => b.min_hours_before - a.min_hours_before);
  const back = (p: number) => (p > 0 ? fill(w.percent, { percent: p }) : w.none);
  const lines: string[] = [];
  sorted.forEach((t, i) => {
    const above = sorted[i - 1]?.min_hours_before;
    const when =
      t.min_hours_before === 0
        ? above === undefined
          ? fill(w.over, { hours: 0 })
          : fill(w.under, { hours: above })
        : above === undefined
          ? fill(w.over, { hours: t.min_hours_before })
          : fill(w.between, { from: t.min_hours_before, to: above });
    lines.push(`- **${when}:** ${back(t.refund_percent)}`);
  });
  const lowest = sorted.at(-1)?.min_hours_before;
  if (lowest === undefined) lines.push(`- ${w.none}`);
  else if (lowest > 0) lines.push(`- **${fill(w.under, { hours: lowest })}:** ${w.none}`);
  lines.push(`- **${w.byUs}:** ${back(byUsPercent)}`);
  return lines;
}
