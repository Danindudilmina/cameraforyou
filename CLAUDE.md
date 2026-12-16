@AGENTS.md

# Camera For You (cameraforyou.lk)

Camera rental website, booking system and admin for Camera For You, Moratuwa, Sri Lanka.
The full specification is `docs/spec.md`. Read it before starting any phase. If two parts disagree, stop and ask the owner.

## Working with the owner
- The owner is not a developer. Explain in plain English and give exact click-by-click steps when they must do something.
- Build one phase at a time (spec section 14). Stop after each phase, say what to test, and wait for a go-ahead.
- Business rules in spec section 7 are **not confirmed** until the owner says so. Do not choose between conflicting rules from older business documents; ask.
- Older documents from Camera-Rental-Project.zip: `brand-and-contact-details.md` is out of date (amber colours are wrong). Documents 01, 02 and 05 are reference only. Never copy business documents into the site or code. Launch is Moratuwa first; Galle partner pickup from month 4.

## Product rules that never change
- **Mobile first.** Design and test every screen at 360px first. If a choice helps desktop but hurts the phone, choose the phone. No sideways scrolling ever.
- Customers choose dates first; every page then shows availability and total price for those dates.
- Rental fee, refundable deposit, amount due now and amount due at pickup are always separate lines.
- The database (PostgreSQL exclusion constraint on `unit_reservations`) prevents the same unit being booked twice. Never rely on the interface alone.
- Prices are calculated in whole rupees on the server. Never trust a price from the browser. Save prices, discounts, deposit and terms version on the booking.
- Deposits are money owed back. Never count them as income.
- Payments ledger: never edit or delete an entry; correct with a new entry.
- A booking becomes paid only from a verified server notification (PayHere) or admin approval of a bank slip.
- Features not built yet are invisible: no empty pages, no "coming soon".
- All interface text lives in language files (`src/i18n/`). English now, Sinhala and Tamil ready.
- Currency `Rs 4,500` (no cents). Time zone Asia/Colombo for every date and time.
- Demo data is marked `DEMO`, removable with one command, and blocks launch while present.

## Brand
- Name: Camera For You (CFY). Tagline: "Capture it your way." (capitals only as a short line beside or under the logo).
- Logo files are in `public/brand/` (redrawn from `brand/profile.jpg` and `brand/cover.jpg`). The logo is always SVG, never live text. Never stretch, recolour, outline, tilt or add effects. Below 32px use the icon without "you". On light backgrounds keep the black ring.
- Wordmark: `cameraforyou.` lowercase; "camera" white on dark or black on light; "foryou." always magenta. Redrawn from Montserrat Regular. The icon's "you" is redrawn from Hind Regular.
- Colours (Tailwind tokens in `src/app/globals.css`): black #000000, ink #141414, magenta #BF3C7E, magenta-dark #A52F6B, magenta-light #E06AA3 (small magenta text on black only), magenta-tint #FBEAF2, off-white #FAF8F9, surface #FFFFFF, line #E6E1E4, muted #5C565A, success #1E7A46, danger #B3261E, info #1F5FA8.
- Magenta text on black is only for the logo, icons and headings 24px+. Magenta is never an error colour: errors, overdue, delete and cancel use `danger` with an icon and a word.
- About 70% light, 20% black, 10% magenta. One solid magenta button per view. Catalogue, product, checkout and admin pages stay light.
- Type: Archivo (wide) for headings, Inter for body, Noto Sans Sinhala loaded only for Sinhala. Body 16px minimum; inputs 16px minimum. Prices use tabular numbers.
- 8px corners, thin borders not heavy shadows, 8px spacing grid, max width 1200px.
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

## Tech
- Next.js (App Router, this version has breaking changes: read `node_modules/next/dist/docs/` first), TypeScript, Tailwind CSS v4, Supabase (Postgres, auth, private storage), Resend, Zod, Vitest, Playwright.
- Row-level security on every table; check permissions on the server. Private files open through short-lived links, and every view is logged.
- Secrets only in environment variables; keep `.env.example` current; never commit real keys.
- End of every phase: type check, lint, tests, screenshots at 360, 390, 768 and 1440px, fix what is wrong, commit, preview link, honest list of anything unfinished.

## Commands
- `npm run dev`: local site at http://localhost:3000
- `npm run build`, `npm run lint`, `npm run typecheck`
