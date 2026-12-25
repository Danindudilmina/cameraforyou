import { getMessages } from "@/i18n";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { cn } from "@/lib/cn";
import { formatDayTime, formatRs } from "@/lib/format";
import { shownPayments } from "@/lib/booking/counter";
import type { BookingView } from "@/lib/booking/service";

const SHOWN = ["advance", "balance", "refund"];

/** Every rental payment on a booking: how, when, how much and whether we have checked it. */
export function PaymentList({ payments }: { payments: BookingView["payments"] }) {
  const t = getMessages().booking.payments;
  // A refund that was dropped or replaced was never sent: only staff need to see it.
  const rows = shownPayments(payments).filter((p) => SHOWN.includes(p.kind) && !(p.kind === "refund" && p.status === "rejected"));
  if (!rows.length) return null;
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <h3 className="font-semibold">{t.title}</h3>
      <ul className="flex flex-col divide-y divide-line">
        {rows.map((p) => {
          const back = p.kind === "refund";
          const words = back ? t.refundStatus : t.status;
          return (
            <li key={p.id} className="flex items-start justify-between gap-3 py-2">
              <span className="flex min-w-0 flex-col items-start gap-1">
                <span>{back ? t.refund : (t.methods[p.method] ?? p.method)}</span>
                <span className="text-sm text-muted tabular">{formatDayTime(new Date(p.createdAt))}</span>
                <StatusLabel size="tag" tone={p.notFound ? "danger" : p.status === "confirmed" ? "success" : p.status === "pending" ? "info" : "danger"}>{p.notFound ? t.notFound : (words[p.status] ?? p.status)}</StatusLabel>
              </span>
              <span className={cn("tabular shrink-0 font-medium", p.notFound && "text-muted line-through")}>{formatRs(back ? -p.amount : p.amount)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
