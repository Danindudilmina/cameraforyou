"use client";

/*
 * Design system page (internal). The explanatory text on this page is for the owner and developers,
 * so it is written here. Every customer-facing string inside the components comes from the language files.
 * All products and prices on this page are DEMO examples.
 */

import { useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { Bird, CalendarDays, Gem, Plane, SlidersHorizontal, ArrowUpDown, User, Video, PartyPopper, SearchX } from "lucide-react";
import { CameraIcon, Wordmark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Checkbox, RadioCard, SelectField, TextField } from "@/components/ui/Field";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { LensSpinner } from "@/components/ui/LensSpinner";
import { OfflineNotice } from "@/components/ui/OfflineNotice";
import { Sheet } from "@/components/ui/Sheet";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ActionBar, BottomNav } from "@/components/layout/BottomNav";
import { PriceLines } from "@/components/booking/PriceLines";
import { ProductCard } from "@/components/booking/ProductCard";
import { ConfirmedLens, ProgressLenses, ShootTypeChoice } from "@/components/booking/LensRing";
import type { BookingDates } from "@/components/booking/DateSheet";
import { useMessages } from "@/i18n/client";
import { fill, plural } from "@/i18n/fill";
import { addDays, shortDayLabel } from "@/lib/dates";
import { colomboDateKey, colomboDateTime, formatRs, normalizeSriLankanMobile } from "@/lib/format";
import { chargedDays } from "@/lib/rental-days";
import { cn } from "@/lib/cn";

// The calendar loads only when it is opened (keeps public pages light).
const DateSheet = dynamic(() => import("@/components/booking/DateSheet"), { ssr: false });

const noop = () => () => {};
function useColomboToday() {
  return useSyncExternalStore(noop, () => colomboDateKey(new Date()), () => null);
}

const COLOURS = [
  ["black", "#000000", "Header, hero, footer"],
  ["ink", "#141414", "Text on light backgrounds"],
  ["magenta", "#BF3C7E", "Main button, selected dates, focus, links"],
  ["magenta-dark", "#A52F6B", "Button hover and pressed"],
  ["magenta-light", "#E06AA3", "Small magenta text on black only"],
  ["magenta-tint", "#FBEAF2", "Chosen date range, selected filters"],
  ["off-white", "#FAF8F9", "Page background"],
  ["surface", "#FFFFFF", "Cards, forms"],
  ["line", "#E6E1E4", "Borders"],
  ["muted", "#5C565A", "Secondary text"],
  ["success", "#1E7A46", "Status only, with a word or icon"],
  ["danger", "#B3261E", "Errors, overdue, delete, cancel"],
  ["info", "#1F5FA8", "Status only, with a word or icon"],
] as const;

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 border-t border-line pt-8">
      <h2 id={`${id}-h`} className="text-2xl font-bold">
        {title}
      </h2>
      {intro && <p className="mt-2 max-w-prose text-muted">{intro}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function DesignSystem() {
  const t = useMessages();
  const today = useColomboToday();

  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dates, setDates] = useState<BookingDates | null>(null);
  const [shoot, setShoot] = useState<string[]>(["wedding"]);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [bar, setBar] = useState<"nav" | "action">("nav");
  const [confirmKey, setConfirmKey] = useState(0);
  const [pay, setPay] = useState("bank");

  const days =
    dates &&
    chargedDays(
      colomboDateTime(dates.start, Math.floor(dates.pickupMinutes / 60), dates.pickupMinutes % 60),
      colomboDateTime(dates.end, Math.floor(dates.returnMinutes / 60), dates.returnMinutes % 60),
    );
  const daysLabel = days ? plural(t.common.days, days) : "";

  const cardLabels = {
    perDay: t.common.perDay,
    chooseDates: t.availability.chooseDates,
    forDays: fill(t.common.forDays, { days: daysLabel }),
    notFree: t.availability.notFree,
    demo: t.common.demo,
  };
  const nextFree = today ? fill(t.availability.nextFree, { date: shortDayLabel(addDays(dates?.end ?? today, 1)).slice(4) }) : "";

  // DEMO products: names and prices are examples only.
  const demo = [
    { name: "Sony A7 III", summary: "Full frame, Sony E mount", price: 8000, free: true },
    { name: "Canon EOS R6", summary: "Full frame, Canon RF mount", price: 9500, free: false },
    { name: "Sigma 24–70mm f/2.8 DG DN Art", summary: "Zoom lens, Sony E mount", price: 4500, free: true },
    { name: "Godox V1 flash", summary: "Round-head flash, Sony", price: 2000, free: true },
  ];

  const unavailableDemo = new Set(today ? [addDays(today, 4), addDays(today, 5), addDays(today, 12)] : []);
  const closedDemo = new Set(today ? [addDays(today, 9)] : []);

  const shootTypes = [
    { key: "wedding", label: t.shootTypes.wedding, icon: <Gem aria-hidden className="size-7" /> },
    { key: "portrait", label: t.shootTypes.portrait, icon: <User aria-hidden className="size-7" /> },
    { key: "travel", label: t.shootTypes.travel, icon: <Plane aria-hidden className="size-7" /> },
    { key: "video", label: t.shootTypes.video, icon: <Video aria-hidden className="size-7" /> },
    { key: "wildlife", label: t.shootTypes.wildlife, icon: <Bird aria-hidden className="size-7" /> },
    { key: "events", label: t.shootTypes.events, icon: <PartyPopper aria-hidden className="size-7" /> },
  ];

  const steps = [
    { key: "cart", label: t.progress.steps.cart },
    { key: "details", label: t.progress.steps.details },
    { key: "verify", label: t.progress.steps.verify },
    { key: "pay", label: t.progress.steps.pay },
  ];

  return (
    <>
      <SiteHeader
        links={[
          { href: "#cards", label: t.nav.gear },
          { href: "#dates", label: t.nav.howItWorks },
        ]}
        onSearch={() => setFiltersOpen(true)}
      />

      <main id="main" className={cn("mx-auto flex max-w-content flex-col gap-10 px-4 pt-6 pb-32 sm:px-6 md:pb-16")}>
        <div className="flex flex-col gap-3">
          <span className="w-fit rounded bg-ink px-2 py-0.5 text-xs font-bold tracking-wide text-surface">INTERNAL · {t.common.demo} CONTENT</span>
          <h1 className="text-4xl font-bold leading-tight">Design system</h1>
          <p className="max-w-prose text-muted">
            Every building block of cameraforyou.lk, designed for a 360px phone first. Products and prices on this page are demo examples.
          </p>
        </div>

        <Section id="logo" title="Logo">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex min-h-32 items-center justify-center rounded-card bg-black p-6">
              <Wordmark on="dark" className="h-7 w-auto" />
            </div>
            <div className="flex min-h-32 items-center justify-center rounded-card border border-line bg-surface p-6">
              <Wordmark on="light" className="h-7 w-auto" />
            </div>
            <div className="flex min-h-32 items-center justify-center gap-6 rounded-card bg-black p-6">
              <CameraIcon className="w-28" title={t.brand.name} />
              <p className="text-sm font-bold tracking-wide text-white [font-stretch:125%]">{t.brand.taglineShort}</p>
            </div>
            <div className="flex min-h-32 items-end justify-center gap-6 rounded-card border border-line bg-surface p-6">
              <CameraIcon size={48} />
              <CameraIcon size={32} />
              <CameraIcon size={24} />
              <CameraIcon size={16} />
            </div>
          </div>
        </Section>

        <Section id="colours" title="Colours" intro="About 70% light, 20% black, 10% magenta. Magenta is never used for errors.">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {COLOURS.map(([name, hex, use]) => (
              <li key={name} className="overflow-hidden rounded-card border border-line bg-surface">
                <div className="h-14 border-b border-line" style={{ background: hex }} />
                <div className="p-2">
                  <p className="font-semibold">{name}</p>
                  <p className="text-sm text-muted tabular">{hex}</p>
                  <p className="mt-1 text-sm">{use}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-card bg-black p-4">
            <p className="font-heading text-2xl font-bold text-magenta">Magenta heading on black (24px+)</p>
            <p className="mt-1 text-magenta-light">Small magenta text on black uses magenta-light.</p>
          </div>
        </Section>

        <Section id="type" title="Type">
          <div className="flex flex-col gap-3">
            <p className="font-heading text-4xl font-bold leading-tight">Capture it your way.</p>
            <p className="font-heading text-2xl font-bold">Heading two, Archivo wide</p>
            <p className="font-heading text-xl font-semibold">Heading three</p>
            <p>
              Body text is Inter at 16px or larger. It stays easy to read on a small phone in bright sun, and pairs with the wide headings.
            </p>
            <p className="text-sm text-muted">Small secondary text, 14px, for hints and labels under prices.</p>
            <div className="w-fit rounded-card border border-line bg-surface p-3 tabular">
              <p>{formatRs(16000)}</p>
              <p>{formatRs(4800)}</p>
              <p>{formatRs(125000)}</p>
            </div>
            <p lang="si" className="text-lg">
              ඔබට අවශ්‍ය කැමරාව කුලියට ගන්න.
            </p>
            <p className="text-sm text-muted">Sinhala sample (font check only, not final wording). Noto Sans Sinhala loads only when Sinhala text appears.</p>
          </div>
        </Section>

        <Section id="buttons" title="Buttons" intro="One solid magenta button per screen. Delete and cancel are outlined in red, never magenta.">
          <div className="flex flex-wrap gap-3">
            <Button>Add to booking</Button>
            <Button variant="secondary">Change dates</Button>
            <Button variant="danger">Cancel booking</Button>
            <Button variant="ghost">See details</Button>
            <Button disabled>Not available</Button>
            <Button
              variant="secondary"
              loading={loadingDemo}
              loadingLabel={t.common.loading}
              onClick={() => {
                setLoadingDemo(true);
                setTimeout(() => setLoadingDemo(false), 1800);
              }}
            >
              Tap to see loading
            </Button>
          </div>
          <div className="mt-4 rounded-card bg-black p-4">
            <Button variant="on-dark">Button on black</Button>
          </div>
          <div className="mt-4 max-w-sm">
            <Button size="lg">Main action, full width, 52px</Button>
          </div>
        </Section>

        <Section id="forms" title="Forms" intro="Label always above. Checked when you leave a field, not on every letter. Try a wrong phone number.">
          <form className="flex max-w-md flex-col gap-5" onSubmit={(e) => e.preventDefault()} noValidate>
            <TextField label="Full name" name="name" autoComplete="name" autoCapitalize="words" />
            <TextField
              label="WhatsApp number"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              hint="For example 076 700 3456"
              validate={(v) => (v.trim() === "" ? "Enter your WhatsApp number." : normalizeSriLankanMobile(v) ? null : "Enter a Sri Lankan mobile number, for example 076 700 3456.")}
            />
            <TextField
              label="Email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              validate={(v) => (/^\S+@\S+\.\S+$/.test(v) ? null : "Enter an email address like name@example.com.")}
            />
            <TextField label="Six-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} />
            <SelectField label="Pickup location" name="location" defaultValue="moratuwa">
              <option value="moratuwa">Moratuwa</option>
            </SelectField>
            <TextField label="Purpose of shoot" name="purpose" optional />
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-medium">Payment</legend>
              <RadioCard name="pay" value="bank" label="Bank transfer" description="Upload your slip after paying" checked={pay === "bank"} onChange={() => setPay("bank")} />
              <RadioCard name="pay" value="card" label="Card" description="Visa, Mastercard and local wallets" checked={pay === "card"} onChange={() => setPay("card")} />
            </fieldset>
            <Checkbox label="I agree to the rental terms" name="terms" />
          </form>
        </Section>

        <Section id="status" title="Status labels" intro="Always an icon and a word, never colour alone.">
          <div className="flex flex-wrap gap-2">
            <StatusLabel tone="success">{t.status.confirmed}</StatusLabel>
            <StatusLabel tone="danger">{t.status.overdue} 2h</StatusLabel>
            <StatusLabel tone="info">{t.status.awaitingReview}</StatusLabel>
            <StatusLabel tone="neutral">Held 20 min</StatusLabel>
          </div>
        </Section>

        <Section id="price" title="Price summary" intro="Rental fee, amount due now, balance and refundable deposit are always separate lines.">
          <div className="max-w-md rounded-card border border-line bg-surface p-4">
            <p className="font-semibold">Sony A7 III</p>
            <p className="mb-3 text-sm text-muted">Sat 19 Dec 9am – Mon 21 Dec 9am</p>
            <PriceLines
              lines={[
                { label: fill(t.price.rental, { days: plural(t.common.days, 2) }), amount: 16000 },
                "divider",
                { label: fill(t.price.payNow, { percent: 30 }), amount: 4800, kind: "emphasis" },
                { heading: t.price.atPickup },
                { label: t.price.balance, amount: 11200, kind: "sub" },
                { label: t.price.deposit, amount: 25000, kind: "sub" },
              ]}
            />
          </div>
        </Section>

        <Section id="dates" title="Choosing dates" intro="Customers choose dates first. Every page then shows availability and the total for those dates.">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface px-3 py-2">
              <p className="flex items-center gap-2 text-sm">
                <CalendarDays aria-hidden className="size-5 text-muted" />
                {dates ? (
                  <span className="tabular">
                    <strong>{shortDayLabel(dates.start).slice(4)}</strong> – <strong>{shortDayLabel(dates.end).slice(4)}</strong>, {daysLabel}
                  </span>
                ) : (
                  <span className="text-muted">{t.availability.chooseDates}</span>
                )}
              </p>
              <Button variant="secondary" onClick={() => setDateSheetOpen(true)} disabled={!today}>
                {dates ? "Edit" : "Choose dates"}
              </Button>
            </div>
            <div>
              <Button variant="secondary" onClick={() => setProductSheetOpen(true)} disabled={!today}>
                Product calendar (some days not free)
              </Button>
              <p className="mt-2 text-sm text-muted">Shows struck-through days and a closed day. Tap one to see the reason.</p>
            </div>
          </div>
        </Section>

        <Section id="cards" title="Product cards" intro="Two per row on phones, four on desktop. The whole card is tappable. Hover or focus shows a magenta outline.">
          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 md:gap-4">
            {demo.map((p, i) => (
              <ProductCard
                key={p.name}
                href="#cards"
                name={p.name}
                summary={p.summary}
                pricePerDay={p.price}
                isDemo
                labels={cardLabels}
                availability={
                  !dates || !days
                    ? { kind: "no-dates" }
                    : p.free || i > 1
                      ? { kind: "available", total: p.price * days, daysLabel }
                      : { kind: "unavailable", nextFreeLabel: nextFree }
                }
              />
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">Choose dates above to see totals and a &ldquo;Not free&rdquo; card. Totals here skip discounts; real prices come from the server.</p>
        </Section>

        <Section id="sheets" title="Bottom sheets" intro="Filters, sort, dates and price details open as bottom sheets. The phone's back button closes the sheet first.">
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal aria-hidden className="size-5" /> Filters (2)
            </Button>
            <Button variant="secondary" onClick={() => setFiltersOpen(true)}>
              <ArrowUpDown aria-hidden className="size-5" /> Sort
            </Button>
          </div>
        </Section>

        <Section id="lens" title="The lens ring" intro="Used only to mean “this is your choice”.">
          <div className="flex flex-col gap-8">
            <div className="max-w-md">
              <p className="mb-3 font-semibold">Booking progress</p>
              <ProgressLenses
                steps={steps}
                current={2}
                labels={{ nav: t.progress.label, done: t.progress.done, current: t.progress.current, stepOf: fill(t.progress.step, { n: 3, total: 4 }) }}
              />
            </div>
            <div>
              <p id="shoot-label" className="mb-3 font-semibold">
                {t.shootTypes.label}
              </p>
              <div role="group" aria-labelledby="shoot-label" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">
                {shootTypes.map((s) => (
                  <ShootTypeChoice
                    key={s.key}
                    label={s.label}
                    icon={s.icon}
                    selected={shoot.includes(s.key)}
                    onToggle={() => setShoot((cur) => (cur.includes(s.key) ? cur.filter((k) => k !== s.key) : [...cur, s.key]))}
                  />
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-8">
              <div className="flex flex-col items-center gap-2">
                <ConfirmedLens key={confirmKey} />
                <p className="font-heading text-xl font-bold">{t.confirmed.title}</p>
                <Button variant="ghost" onClick={() => setConfirmKey((k) => k + 1)}>
                  Play again
                </Button>
              </div>
              <div className="flex flex-col items-center gap-2">
                <LensSpinner size={40} label={t.common.loading} className="text-magenta" />
                <p className="text-sm text-muted">Loading</p>
              </div>
            </div>
          </div>
        </Section>

        <Section id="states" title="Screen states" intro="Every screen has loading, empty, error, offline and success states.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex items-center gap-3 rounded-card border border-line bg-surface p-4">
              <LensSpinner size={24} className="text-magenta" label={t.common.loading} />
              <p>Checking availability for your dates…</p>
            </div>
            <div className="flex flex-col items-start gap-2 rounded-card border border-line bg-surface p-4">
              <SearchX aria-hidden className="size-6 text-muted" />
              <p className="font-semibold">No gear matches these filters</p>
              <p className="text-sm text-muted">Remove a filter or try other dates.</p>
              <Button variant="secondary">Clear filters</Button>
            </div>
            <div className="flex flex-col items-start gap-2 rounded-card border border-danger/40 bg-surface p-4">
              <StatusLabel tone="danger">Could not load</StatusLabel>
              <p className="text-sm">We couldn&rsquo;t reach the server. Your booking is safe. Check your connection and try again.</p>
              <Button variant="secondary">{t.common.retry}</Button>
            </div>
            <div className="flex flex-col items-start gap-2 rounded-card border border-success/40 bg-surface p-4">
              <StatusLabel tone="success">Saved</StatusLabel>
              <p className="text-sm">Your details are saved on this phone.</p>
            </div>
          </div>
          <div className="mt-4">
            <OfflineNotice forceShow onRetry={() => {}} />
          </div>
        </Section>

        <Section id="bars" title="Bottom bars" intro="Only one bar at the bottom at a time. On product, cart and checkout screens the main action bar replaces the menu bar. On desktop, links move to the header.">
          <div className="flex flex-wrap gap-3">
            <Button variant={bar === "nav" ? "primary" : "secondary"} aria-pressed={bar === "nav"} onClick={() => setBar("nav")}>
              Menu bar
            </Button>
            <Button variant={bar === "action" ? "primary" : "secondary"} aria-pressed={bar === "action"} onClick={() => setBar("action")}>
              Action bar
            </Button>
          </div>
        </Section>
      </main>

      {bar === "nav" ? (
        <BottomNav bookingCount={2} currentOverride="/gear" withBooking />
      ) : (
        <ActionBar>
          <div className="flex-1 tabular">
            <p className="font-heading text-xl font-bold">{formatRs(16000)}</p>
            <p className="text-sm text-muted">{plural(t.common.days, 2)}</p>
          </div>
          <Button size="lg" className="w-auto flex-1">
            Add to booking
          </Button>
        </ActionBar>
      )}

      {today && (dateSheetOpen || dates) && (
        <DateSheet
          open={dateSheetOpen}
          onClose={() => setDateSheetOpen(false)}
          onConfirm={(d) => {
            setDates(d);
            setDateSheetOpen(false);
          }}
          initial={dates ?? undefined}
          today={today}
          maxDay={addDays(today, 90)}
        />
      )}
      {today && productSheetOpen && (
        <DateSheet
          open={productSheetOpen}
          onClose={() => setProductSheetOpen(false)}
          onConfirm={() => setProductSheetOpen(false)}
          today={today}
          maxDay={addDays(today, 90)}
          unavailableDays={unavailableDemo}
          closedDays={closedDemo}
          productName="Sony A7 III"
        />
      )}

      <Sheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        footer={
          <Button size="lg" onClick={() => setFiltersOpen(false)}>
            Show 12 results
          </Button>
        }
      >
        <div className="flex flex-col gap-5">
          <fieldset>
            <legend className="mb-2 font-semibold">Category</legend>
            <div className="flex flex-wrap gap-2">
              {["Cameras", "Lenses", "Flash & light", "Batteries"].map((c, i) => (
                <label
                  key={c}
                  className="flex min-h-11 cursor-pointer items-center rounded-card border border-line px-3 has-checked:border-magenta has-checked:bg-magenta-tint has-focus-visible:outline-2 has-focus-visible:outline-magenta"
                >
                  <input type="checkbox" className="sr-only" defaultChecked={i < 2} />
                  {c}
                </label>
              ))}
            </div>
          </fieldset>
          <Checkbox label="Only show gear free on my dates" defaultChecked />
          <SelectField label="Lens mount" defaultValue="e">
            <option value="">Any</option>
            <option value="e">Sony E</option>
            <option value="rf">Canon RF</option>
          </SelectField>
        </div>
      </Sheet>
    </>
  );
}
