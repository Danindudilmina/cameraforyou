import Link from "next/link";
import { Clock, Phone } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { ButtonLink } from "@/components/ui/Button";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { WhatsAppIcon } from "@/components/layout/icons";
import { cn } from "@/lib/cn";
import { TONE_TEXT, type STATUS_LOOK } from "@/lib/booking/status-look";

export type Job = {
  key: string;
  code: string;
  name: string;
  demo: boolean;
  place?: string;
  /** What is needed (or the booking's status), in the shared status colours. */
  tag?: (typeof STATUS_LOOK)[keyof typeof STATUS_LOOK] & { text: string };
  /** "3 hours late": in the tag's colour, before the date. */
  late?: string;
  /** When, or how much. Without a tag it is the row's first word (a time today). */
  when?: string;
  /** Under the name: the gear, or the messages to send. */
  about?: string;
  /** Gear with serial numbers, one per line. */
  items?: string[];
  /** Other jobs on the same booking. */
  also?: string[];
  warn?: string;
  packed?: { n: number; total: number };
  phone?: string;
  href: string;
  button: string;
  whatsapp?: boolean;
};

/** One row: the words stacked on the left (JobText), then one more cell for the right side, which drops to the bottom on phones. */
export const jobRow = "relative flex flex-col gap-1.5 px-3 py-3 hover:bg-hover sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-x-4 sm:gap-y-1 sm:px-4";

/**
 * The words of a booking card in admin (Today and Bookings). One stack from the left edge (owner, 25 Dec), in the order
 * staff ask: what is needed, how late, when and where; then who (the largest words); then which gear.
 */
export function JobText({ j }: { j: Omit<Job, "button" | "key"> }) {
  const a = getMessages().admin.today;
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {j.tag && (
          <StatusLabel tone={j.tag.tone} Icon={j.tag.Icon} className="whitespace-nowrap max-sm:px-1.5 max-sm:py-0.5 max-sm:text-xs">
            {j.tag.text}
          </StatusLabel>
        )}
        {j.late && j.tag && <span className={cn("text-sm font-semibold whitespace-nowrap tabular", TONE_TEXT[j.tag.tone])}>{j.late}</span>}
        <span className="text-sm text-muted">
          {j.when && <span className={j.tag ? "tabular" : "text-lg leading-6 font-semibold text-ink tabular"}>{j.when}</span>}
          {j.place && ` · ${j.place}`}
        </span>
        {j.packed && (
          <StatusLabel tone={j.packed.n === j.packed.total ? "success" : "neutral"} Icon={j.packed.n === j.packed.total ? undefined : Clock}>
            {j.packed.n === j.packed.total ? a.packed : fill(a.packedSome, j.packed)}
          </StatusLabel>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link href={`/admin/bookings/${j.code}`} className="flex min-w-0 flex-wrap items-baseline gap-x-2 outline-offset-[-2px] after:absolute after:inset-0">
          <span className="min-w-0 text-lg leading-6 font-semibold break-words">{j.name}</span>
          <span className="text-sm text-muted">
            <span className="tracking-wide whitespace-nowrap">{j.code}</span>
            {j.demo && " · DEMO"}
          </span>
        </Link>
        {j.about && <span className="line-clamp-2">{j.about}</span>}
        {j.items && (
          <ul className="tabular">
            {j.items.map((i, n) => (
              <li key={n}>{i}</li>
            ))}
          </ul>
        )}
        {j.also?.map((x) => (
          <span key={x} className="text-sm text-muted">
            {fill(a.also, { job: x })}
          </span>
        ))}
        {j.warn && <span className="text-sm font-medium text-danger">{j.warn}</span>}
      </div>
    </>
  );
}

/** Rows on admin Today: the words, and the buttons on the right (on phones, one row at the bottom of the card). */
export function JobList({ jobs }: { jobs: Job[] }) {
  const a = getMessages().admin.today;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
      {jobs.map((j) => (
        // The name's link covers the whole row; the buttons sit above it.
        <li key={j.key} className={jobRow}>
          <JobText j={j} />
          <div className="flex flex-wrap items-center gap-2 max-sm:pt-1.5 sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:flex-nowrap">
            <ButtonLink href={j.href} variant="secondary" className="relative z-1 whitespace-nowrap max-sm:flex-1 sm:min-w-32">
              {j.whatsapp && <WhatsAppIcon className="size-5" />}
              {j.button}
            </ButtonLink>
            {j.phone && (
              <a href={`tel:${j.phone}`} aria-label={`${a.call} ${j.name}`} className="relative z-1 order-first flex min-h-11 items-center justify-center gap-2 rounded-card border border-line bg-surface px-3 font-medium hover:bg-hover max-sm:flex-1">
                <Phone aria-hidden className="size-5" />
                {a.call}
              </a>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
