import Link from "next/link";
import { Clock, Phone } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { ButtonLink } from "@/components/ui/Button";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { WhatsAppIcon } from "@/components/layout/icons";
import type { STATUS_LOOK } from "@/lib/booking/status-look";

export type Job = {
  key: string;
  code: string;
  name: string;
  demo: boolean;
  place?: string;
  /** What is needed (or the booking's status), in the shared status colours. */
  tag?: (typeof STATUS_LOOK)[keyof typeof STATUS_LOOK] & { text: string };
  /** When, or how much: sits with the tag. Without a tag it is the row's first word (a time today). */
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

/**
 * Rows on admin Today. Always in the same order: what and when, then who and which gear, then the button.
 * Wider screens line these up in columns, so the list can be read straight down; on phones the first has its own line.
 */
export function JobList({ jobs }: { jobs: Job[] }) {
  const a = getMessages().admin.today;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
      {jobs.map((j) => (
        // The name's link covers the whole row; the buttons sit above it.
        <li key={j.key} className="relative flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-3 hover:bg-hover sm:flex-nowrap sm:gap-x-4 sm:px-4">
          <div className="flex basis-full flex-wrap items-center gap-x-2 gap-y-1 sm:shrink-0 sm:basis-48 sm:flex-col sm:items-start">
            {j.tag && (
              <StatusLabel tone={j.tag.tone} Icon={j.tag.Icon} className="whitespace-nowrap max-sm:px-1.5 max-sm:py-0.5 max-sm:text-xs">
                {j.tag.text}
              </StatusLabel>
            )}
            {j.when && <span className={j.tag ? "text-sm tabular" : "font-semibold tabular"}>{j.when}</span>}
            {j.packed && (
              <StatusLabel tone={j.packed.n === j.packed.total ? "success" : "neutral"} Icon={j.packed.n === j.packed.total ? undefined : Clock}>
                {j.packed.n === j.packed.total ? a.packed : fill(a.packedSome, j.packed)}
              </StatusLabel>
            )}
          </div>
          {/* On a phone with large text there is no room side by side: the buttons then drop under the words. */}
          <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
            <Link href={`/admin/bookings/${j.code}`} className="flex min-w-0 flex-wrap items-baseline gap-x-2 outline-offset-[-2px] after:absolute after:inset-0">
              <span className="min-w-0 font-semibold break-words">{j.name}</span>
              <span className="text-sm text-muted">
                <span className="tracking-wide whitespace-nowrap">{j.code}</span>
                {j.place && ` · ${j.place}`}
                {j.demo && " · DEMO"}
              </span>
            </Link>
            {j.about && <span className="line-clamp-2 text-sm">{j.about}</span>}
            {j.items && (
              <ul className="text-sm tabular">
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
          <div className="flex items-center gap-2 max-[767px]:flex-col max-[767px]:items-stretch">
            <ButtonLink href={j.href} variant="secondary" className="relative z-1 whitespace-nowrap sm:min-w-32">
              {j.whatsapp && <WhatsAppIcon className="size-5" />}
              {j.button}
            </ButtonLink>
            {j.phone && (
              <a href={`tel:${j.phone}`} aria-label={`${a.call} ${j.name}`} className="relative z-1 flex min-h-11 items-center justify-center gap-2 rounded-card border border-line bg-surface px-3 font-medium hover:bg-hover min-[768px]:order-first">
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
