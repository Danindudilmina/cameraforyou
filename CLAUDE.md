@AGENTS.md

# Camera For You (cameraforyou.lk)

Camera rental website, booking system and admin for Camera For You, Moratuwa, Sri Lanka.
The full specification is `docs/spec.md`. Read it before starting any phase. If two parts disagree, stop and ask the owner.

## Working with the owner
- The owner is not a developer. Explain in plain English and give exact click-by-click steps when they must do something.
- Build one phase at a time (spec section 14). Stop after each phase, say what to test, and wait for a go-ahead.
- Business rules in spec section 7 are **not confirmed** until the owner says so. Do not choose between conflicting rules from older business documents; ask.
- Older documents from Camera-Rental-Project.zip: `brand-and-contact-details.md` is out of date (amber colours are wrong). Documents 01, 02 and 05 are reference only. Never copy business documents into the site or code. Launch has three pickup places, each with its own gear: Moratuwa, Bambalapitiya (own branch) and Galle, same hours, one common staff login (owner decisions, 16–17 Dec 2026).

## Product rules that never change
- **Mobile first.** Design and test every screen at 360px first. If a choice helps desktop but hurts the phone, choose the phone. No sideways scrolling ever.
- Customers choose dates first; every page then shows availability and total price for those dates.
- Rental fee, refundable deposit (when deposits are on), amount due now and amount due at pickup are always separate lines.
- The database (PostgreSQL exclusion constraint on `unit_reservations`) prevents the same unit being booked twice. Never rely on the interface alone.
- Prices are calculated in whole rupees on the server. Never trust a price from the browser. Save prices, discounts, deposit and terms version on the booking.
- Deposits are money owed back. Never count them as income.
- Payments ledger: never edit or delete an entry; correct with a new entry.
- A booking becomes paid only from a verified server notification (PayHere), an uploaded bank slip (owner decision, 23 Dec 2026: no admin check) or money taken by staff.
- Features not built yet are invisible: no empty pages, no "coming soon".
- All interface text lives in language files (`src/i18n/`). English now, Sinhala and Tamil ready.
- Currency `Rs 4,500` (no cents). Time zone Asia/Colombo for every date and time.
- Demo data is marked `DEMO`, removable with one command, and blocks launch while present.

## Brand
- Name: Camera For You (CFY). Tagline: "Capture it your way." (capitals only as a short line beside or under the logo).
- Logo files are in `public/brand/` (redrawn from `brand/profile.jpg` and `brand/cover.jpg`). The logo is always SVG, never live text. Never stretch, recolour, outline, tilt or add effects. Below 32px use the icon without "you". On light backgrounds keep the black ring.
- Wordmark: `cameraforyou.` lowercase; "camera" white on dark or black on light; "foryou." always magenta. Redrawn from Montserrat Regular. The icon's "you" is redrawn from Hind Regular.
- Colours (Tailwind tokens in `src/app/globals.css`): black #000000, ink #141414, magenta #BF3C7E, magenta-dark #A52F6B, magenta-light #E06AA3 (small magenta text on black only), magenta-tint #FBEAF2, off-white #FAF8F9, surface #FFFFFF, line #E6E1E4, muted #5C565A, success #1E7A46, danger #B3261E, info #1F5FA8, warning #8A5300 (amber, status keys only: owner decision 20 Dec 2026).
- Booking status colours (owner, 23 Dec 2026) are the same in admin, the customer side and the calendar, set only in `src/lib/booking/status-look.ts`: amber = waiting, green = booked, blue = with the customer, red = overdue, grey = ended / maintenance / out of use. Always with an icon and a word.
- Magenta text on black is only for the logo, icons and headings 24px+. Magenta is never an error colour: errors, overdue, delete and cancel use `danger` with an icon and a word.
- About 70% light, 20% black, 10% magenta. One solid magenta button per view. Catalogue, product, checkout and admin pages are light by default.
- Dark mode (owner decision, 17 Dec 2026): whole site and admin follow the phone's setting, with a Light / Dark / Auto choice on Account and admin More, and a one-tap sun/moon button in both headers (23 Dec). Use the colour tokens (they switch in `globals.css`); never fixed colour codes in components. Hover on rows and outlined buttons is `bg-hover`, never `bg-off-white` (that is the page colour, so they seem to disappear). Small magenta text on dark uses magenta-light. QR codes and the signature pad stay black on white.
- Type: Archivo (wide) for headings, Inter for body, Noto Sans Sinhala loaded only for Sinhala. Body 16px minimum; inputs 16px minimum. Prices use tabular numbers.
- 8px corners, thin borders not heavy shadows, 8px spacing grid, max width 1200px.
- Type and spacing scale (25 Dec), the same on every page of an app. **Page title:** customer `text-3xl font-bold` (Home hero is the only exception), admin and staff sign-in `text-2xl font-bold md:text-3xl`. **Section title** (outside a card, or naming a form or settings group): `text-xl font-bold`. **Card title:** `font-semibold` (16px), never with `[font-stretch:100%]`. Status sentence under a title or wizard step `text-lg`; page intro 16px muted; small print `text-sm`; tags and picture names `text-xs`, nothing smaller except the count bubbles. Title to its intro `gap-1`.
- Gaps: between blocks on a page `gap-4 md:gap-6` (customer pages with headed sections outside cards `gap-6`; Home `gap-8 md:gap-12`); section title to content `gap-3` customer, `gap-2` admin; label to field `gap-1.5`; never `gap-5`, `p-5`, `gap-10` for new work. Cards `p-4`; item cards, notices and small tiles `p-3`; list rows `px-3 sm:px-4`. Customer page top `pt-4 md:pt-8`, or `pt-2 md:pt-6` when it starts with a back link; bottom `pb-10`.
- The lens ring means "this is your choice" only: calendar pickup/return days, shoot-type selection, progress steps, booking confirmed, loading. Product cards get a 2px magenta outline on hover/focus. Respect reduced motion.
- Never use: gradients, neon glows, glass effects, viewfinder corner brackets, hearts (use a bookmark), emoji as icons, auto-playing carousels, pop-ups, countdowns, fake reviews or invented numbers.

## Phone rules
- Touch targets at least 44 × 44px with 8px gaps. Main action at the bottom, full width, 52px high, one per screen.
- Only one bar at the bottom at a time. Filters, sort, dates and price details open as bottom sheets; the back button closes the sheet first.
- Nothing depends on hover. Swiping is optional, with a visible button too.
- Safe-area insets and dynamic viewport height (`dvh`).
- Correct keyboards and autofill; one field per row with the label above; validate on leaving a field.
- Full-page redirects (no pop-ups) for login and payment, so in-app browsers (Instagram, Facebook, TikTok) work. No Google/Facebook login.
- Speed budget: public-page JS under 170KB compressed, home under 800KB, LCP 2.5s on slow 4G, CLS under 0.1.

## QR scanning and WhatsApp add-on (`docs/addon-qr-whatsapp.md`)
Where it differs from `docs/spec.md`, the add-on wins: it replaces the QR label in spec 11, the pickup and return steps in spec 11, spec 10 (Messages), and cancels "no official WhatsApp API" in spec 12. Build it in its three steps, stopping after each for the owner to test on a phone.
- QR holds only `https://cameraforyou.lk/q/<random code>`: never serial numbers, prices or customer details. Black on white, no logo inside. Final labels print only once cameraforyou.lk is live; before that, `TEST` labels only. Replacing a label switches off the old code; history stays.
- Signed-out scans see only "This item belongs to Camera For You" with contact details.
- A scan only ticks an item. Booking status changes and messages go out only on **Finish pickup** / **Finish return**. Every scan is checked on the server and saved; scan history cannot be edited. Unit swaps must pass the database double-booking check.
- QR records handovers; it is not GPS. Never suggest tracking on the site.
- Database changes for the add-on only add, and must be reversible. Customers who booked before WhatsApp consent existed get email only.
- WhatsApp: official platform only (wa.me links, Meta Cloud API). Never unofficial WhatsApp Web or phone automation. Business-started messages use Meta-approved **utility** templates. WhatsApp only with the customer's ticked consent (unticked by default); "STOP" turns it off, email continues. One message per event; re-check status just before sending; reminders only 8:00 am to 9:00 pm Colombo. Never send ID images, full ID numbers, bank slips or login codes. A failed WhatsApp falls back to email plus a one-tap link and never blocks pickup, return or payment.
- Owner decision (17 Dec 2026): WhatsApp stays at one-tap wa.me links (free). Do not build step 3 (automatic sending, Meta Cloud API) unless the owner asks again.
- Number +94 76 700 3456 stays on the WhatsApp Business app: coexistence only, never full migration, never ask the owner to delete their account. Get the owner's written yes on number and monthly cost before connecting Meta.

## Owner decisions (Dec 2026, binding until the owner changes them)
- Booking: WhatsApp number first; a known number goes straight to Review. New customers give name and WhatsApp number; **email is optional (24 Dec)**, but then WhatsApp updates must be ticked, so there is a way to reach them (checked in the form and on the server). No customer login (private booking link instead). Account works the same way (24 Dec): number first, a known one gets "Welcome back", a new one adds the rest. **The WhatsApp number alone opens everything on any device** (owner, 24 Dec, chosen after hearing that anyone can type a number and cancel or collect in someone's name): full details and all bookings in one plain list under Booking, to open, change and cancel (`canViewBooking` in `src/lib/booking/service.ts`). Only the signed agreement still needs the private link (signature, ID number); the link box on a booking opened by number gives a share link (`shareUrl`) that leaves it closed. Staff therefore check the original ID against the booking's name at pickup ("Remove your details" only puts them and the saved gear aside: the same number on the same device brings both back); one visitor can check 15 different numbers in 10 minutes (`src/lib/number-limit.ts`). No online ID upload: staff photograph the NIC/passport at pickup; ID images owner-only.
- Payment: cash and bank transfer only (PayHere/cards switched off, code kept hidden). No advance: customers choose "Pay now by bank transfer" or "Pay when I collect". A bank slip upload confirms the booking at once; **it counts as paid straight away and nobody has to check it** (23 Dec: it must never block the customer or pickup). Staff may tap "Money not found" later: a correcting entry makes the rental due again and the booking stays. Only a slip whose gear is no longer free waits for staff.
- Deposits (22 Dec): **off for now**, by the switch Settings → Features on or off → Refundable deposits. Off: new bookings save Rs 0 and customers, emails, WhatsApp texts and the agreement never mention a deposit. Keep the deposit code working for when the owner switches it on. Wording uses `{deposit?with|without}` choices.
- Booking tab (22 Dec): shows gear not sent yet and the bookings placed on this phone (moved from Account). The bottom menu hides only when a page's own action bar is on screen, and in checkout. One set of dates and one place per booking; several bookings are made one after another. Prices show each item, discounts and payments. Customers select several items straight in the gear list (Select button, bar with total and Continue) once dates are chosen.
- Places: Moratuwa, Bambalapitiya, Galle. Each has its own gear; return to the same place. All open 24 hours, 7 days (per-branch hours in Settings). One common staff login.
- Dark mode on site and admin (Light / Dark / Auto). Sinhala and Tamil wait until after launch.
- WhatsApp (number restricted twice on 20 Dec): the shop never starts a chat. Customers tap "Send us a WhatsApp" first; staff then tap "They messaged us" and confirm the exact number. No WhatsApp Web: on a computer, admin WhatsApp buttons show a QR code to open the chat on the shop phone, so the number stays on one device. Never put Wi-Fi/localhost links in WhatsApp text. Keep STOP and the demo-number block. No Meta Cloud API unless the owner asks.
- Admin bell (23 Dec): a count in the admin header that opens the page `/admin/notifications`, read from the owner alerts in `message_log` (`src/lib/notices.ts`); a new `owner_` alert needs a kind there. "Seen" is per device. Phone push when admin is closed is a later step (needs a database change, Mac only).
- Admin Today (25 Dec): every row is one stack from the left edge (status, how late, date and place; then name and booking number; then items), with only the buttons on the right, or in one row at the bottom of the card on phones (`src/components/admin/JobList.tsx`). On phones, admin Bookings and the customer's list (`MyBookings.tsx`) end with place and money on one line; admin puts the customer in the largest words, the customer's list the gear. On wider screens the money is on the right. The customer's list reads status, gear, dates, place on every width, with the payment on the right as one plain instruction ("Pay Rs 6,500" + "at pickup" / "by bank transfer" / "now"), and a quiet "Paid Rs 9,500" once paid, never a second coloured status. Late gear says "Return now" with the late fee so far, and a pickup never collected says "Pickup missed" / "Call 076 700 3456" from the next day (a shared kind in `status-look.ts`, so admin and the calendar show it too); dates say Collect / Return by; "New booking" is beside the heading from 768px (owner, 25 Dec) (owner chose this from three drawings, after trying the place under the gear alone and side-by-side cards, all reverted). WhatsApp messages to send are their own list at the bottom, never mixed into "Needs you".
- New booking in admin (25 Dec): staff book for a caller at `/admin/bookings/new` (button on Today and Bookings), one page in the order of the call: dates and place, gear, number (a name only if new), Book. Booked at once, paid at pickup. Short notice is allowed with a warning; no email or WhatsApp tick is needed; customers marked "approve each time" still wait for the owner, "do not rent" is refused. Rules in `src/lib/booking/staff-booking.ts`; it never reads the browser's cookies (dates, place, coupon).
- Scans open the booking page by themselves (owner, 25 Dec): on the Scan screen (Look up), a customer's booking QR, or an item due out today, out now or back unchecked, goes straight to `/admin/bookings/CFY-…`, never on to the pickup or return itself; staff tap Start pickup / Start return there, which ticks the scanned item (`src/lib/scan/open.ts`). Free, in-repair and lost items still show the sheet. An item still out on two bookings (an earlier return never finished) opens the one collected last (`outOn` in `src/lib/scan/service.ts`); on a return page, an item from another booking offers a button to that booking.
- Bank transfer at pickup (owner, 25 Dec): the Money step shows the shop's account, a reminder to check the bank app, and an **optional** slip photo (never required, never blocks the pickup). "Money not found" works for each bank payment on its own (`bankPayments` in `src/lib/booking/counter.ts`; the correcting entry names the payment in `corrects_payment_id`), until the return is closed.
- More gear (owner, 25 Dec): until pickup is finished, always on the same booking: **Add gear** on the booking page (choose from what is free; it is still scanned at pickup) or on the pickup page (scan each extra item). Code in `src/lib/booking/pickup-changes.ts`. The return page has no "another gear" choice: built, then removed the same day.
- Scan speed (owner, 25 Dec): every database question costs a full wait (much longer on Netlify, whose servers are far from the database), so ask together, not one after another: `requireStaffAnd` (`src/lib/auth.ts`) reads while the role is checked, and `Promise.all` for the rest. A booking QR read by the camera opens its page at once and is saved meanwhile. The camera waits only while a problem is on screen, never after a good scan.
- Page speed in admin (owner, 25 Dec): a page asks for everything that needs only the booking number in one go (embedded selects), lets small extras fill in with `Suspense`, and `loading.tsx` (`AdminLoading`) shows an outline on every tap; a folder with pages under it needs its own `loading.tsx`. A scan that opens a booking answers first and is saved right after (`after`); every other scan is saved before the answer.
- Item still out on another booking (owner, 25 Dec): at pickup its scan is ticked with a warning naming that booking and a button to open it; it never blocks the pickup (`outWith` in `src/lib/scan/service.ts`). The warning also offers free ones of the same item ("Use U-0017 instead"): the chosen one goes on the booking and is ticked only when scanned.
- Reasons (owner, 25 Dec): staff pick a ready reason from a list and type only under "Other": use `ReasonField` (`src/components/admin/ReasonField.tsx`) with a list in `admin.reasons`, never a bare text box.
- Back buttons (23 Dec) return to where the person came from and name it: use `BackLink` (`src/components/layout/trail.tsx`) or admin `BackBar`; `href` is only for pages opened from a link. Finished forms use `router.replace`, so back never reopens them.
- Cover photos (23 Dec): `npm run covers` (`scripts/covers.mjs`) finds free-licence photos (Wikimedia Commons, Openverse, Pexels with a key) for gear without one. Check every photo by eye, exact model only, then add it to `scripts/covers/picks.json`. The owner approves in admin Gear; options and credits are in `settings` under `cover:<product id>`. Never replace an approved or uploaded photo, and never show a library photo without its credit.
- Automatic status updates go by **email** (Resend). Customer emails only reach customers once cameraforyou.lk (bought 20 Dec) is verified in Resend and `EMAIL_FROM` uses it.
- Netlify free plan (23 Dec): the "Powered by Netlify" badge must stay and be visible; bottom bars make room with `var(--safe-bottom)` (`globals.css`), never `env(safe-area-inset-bottom)` outside a dialog. Netlify also adds lines inside `<head>`, which broke React on the live site only: `HEAD_SCRIPT` in `src/app/layout.tsx` removes them.
- Hosting: Netlify (owner decision, 22 Dec 2026; Vercel's SMS check fails for +94 and its free plan is non-commercial). Free plan = 300 credits/month; a production deploy costs 15. Production branch is `live`; `main` makes free branch previews. Put updates live only when the owner says (merge `main` into `live`, usually once a week; urgent fixes at once). Reminders: `netlify/functions/reminders.mts` (hourly). Never put `SUPABASE_DB_URL` in Netlify. Don't restart a Cloudflare tunnel unless asked. Keep the GitHub repository private.

## Two laptops (Mac and Dell, Windows)
- GitHub is the shared copy. Start every session with `git pull`; commit and push at the end of each change. Never work on both laptops at the same time.
- Both laptops use the same live Supabase database. Backups and database changes (`npm run backup`, `npm run db:push`) run on the Mac only.
- `.env.local` is copied between laptops by USB stick only, never by chat, email or cloud.
- Step-by-step guide for the owner: `docs/two-laptops.md`.

## Tech
- Next.js (App Router, this version has breaking changes: read `node_modules/next/dist/docs/` first), TypeScript, Tailwind CSS v4, Supabase (Postgres, auth, private storage), Resend, Zod, Vitest, Playwright.
- Row-level security on every table; check permissions on the server. Private files open through short-lived links, and every view is logged.
- Secrets only in environment variables; keep `.env.example` current; never commit real keys.
- End of every phase: type check, lint, tests, screenshots at 360, 390, 768 and 1440px, fix what is wrong, commit, preview link, honest list of anything unfinished.

## Commands
- `npm run dev`: local site at http://localhost:3000
- `npm run build`, `npm run lint`, `npm run typecheck`
