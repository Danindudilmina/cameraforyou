import { formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";

export type PriceLine = {
  label: string;
  amount: number;
  /** "emphasis" is the amount due now: the largest number on screen. */
  kind?: "normal" | "emphasis" | "sub";
};

/**
 * Rental fee, amount due now, balance and refundable deposit are always separate lines.
 * Amounts are tabular so they line up.
 */
export function PriceLines({ lines, className }: { lines: (PriceLine | { heading: string } | "divider")[]; className?: string }) {
  return (
    <dl className={cn("flex flex-col gap-2", className)}>
      {lines.map((line, i) => {
        if (line === "divider") return <hr key={i} className="my-1 border-line" />;
        if ("heading" in line)
          return (
            <dt key={i} className="pt-1 font-semibold">
              {line.heading}
            </dt>
          );
        const emphasis = line.kind === "emphasis";
        return (
          <div key={i} className={cn("flex items-baseline justify-between gap-4", line.kind === "sub" && "pl-3")}>
            <dt className={cn(emphasis ? "font-semibold" : "text-ink")}>{line.label}</dt>
            <dd className={cn("tabular text-right", emphasis ? "font-heading text-2xl font-bold" : "font-medium")}>
              {formatRs(line.amount)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
