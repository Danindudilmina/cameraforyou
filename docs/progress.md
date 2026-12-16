# Progress

Work list from the owner (17 Dec 2026). Each task: done, tested, not tested, next step.

## Task 1: check the finished work — done

**Done**
- All tests run: 136 unit tests, full rental test (booking to deposit back), 20-people-at-once test, 15 QR scan tests, security check. All pass.
- Booking at 360px in the browser: gear page → booking → details (WhatsApp only, no email) → ID check (test images) → review → "Request sent". Works.
- QR and WhatsApp add-on checked item by item against `docs/addon-qr-whatsapp.md`. Added what was missing:
  - **Move** scan job: send gear between Moratuwa, Bambalapitiya and Galle. First scan sends it (blocked from bookings while on the way), second scan on arrival changes its place. Refused when it is with a customer, in maintenance, waiting for a return check, or has a booking still to come. Link on More: "Move gear between places".
  - **Start a booking** button when a free unit is scanned (opens its page on the site).
  - Customer reminders now go out only between 8:00 am and 9:00 pm Colombo time. Owner alerts any time.
- Fixed wording that promised an email to customers who gave only a WhatsApp number.

**Tested**
- New tests: Move (refused when booked, sent, blocked, arrived, place changed) and reminder hours.
- Database change backed up first (`backups/`), then only added (new allowed scan purpose, three new unit columns).

**Not tested**
- Admin screens by tapping on a phone (I cannot sign in). Real camera scanning on Android/iPhone.

**Not built on purpose (owner decisions)**
- Automatic WhatsApp (Meta Cloud API), its STATUS replies, monthly cost limit and owner WhatsApp alerts: owner chose one-tap links only.
- Sinhala message wording: Sinhala is on hold.
- Partner-only scanning: no partners now (Galle is our own branch).

**Next:** Task 2, business rules list.

## Task 2: business rules list — done

**Done:** `docs/business-rules-to-confirm.md`: every rule the site uses now, as a tick list with its current value. No values changed.
**Worth your attention:** Saturday is set as **closed** in Settings (the plan said open daily).
**Tested:** values read straight from the live Settings.
**Next:** Task 3, Reports.

## Task 3: Reports — done (switch OFF)

**Done**
- New **Settings → New features** section: one switch each for Reports, Kits, Coupon codes, "Tell me when it's free", Gear finder and Reviews. All **off**. Only the owner can switch them. Each change is written to the activity log. These switches do not count towards "rules confirmed".
- **Reports** (owner only, opens from More once switched on): choose 3, 6 or 12 months.
  - Totals: income, bookings made, cancelled or no-show, deposits held now.
  - Income by month: rental money plus late and damage charges, minus refunds. **Deposits are never counted.**
  - Bookings by month: how many went ahead, were cancelled, were no-shows, or expired/rejected.
  - Busy gear: per unit, rentals, days out, money earned and earned as % of purchase cost.
  - Deposits held now: booking by booking, with a link to each.
  - CSV download for each section. Opens in Excel or Google Sheets; cells cannot run spreadsheet formulas.

**Tested**
- 7 new automatic tests: deposits never income, charges taken from a deposit still count as income, refunds subtract, Colombo month edges, unit use only for rentals that went out, deposits held, safe CSV.
- Screen checked at 360px in light and dark through the dev preview: no sideways scrolling.

**Not tested**
- The real admin page and the CSV download while signed in (I can't sign in).

**Not built**
- "Most searched but unavailable gear" (spec 11): the site doesn't record searches yet. After Task 6, Reports can show which gear people asked to be told about.

**Next:** Task 4, Kits.

## Task 4: Kits — done (switch OFF)

**Done**
- **Admin → More → Kits** (owner, once switched on): add or edit a kit with name, description, what's inside (gear + how many), price per day and deposit, and "show on the site". While you type, it shows what the items would cost one by one. Kits are archived, never deleted.
- **Customer pages** `/kits` and `/kits/<name>`: the kit price for the chosen dates, what's inside, and "Add to booking". "Kits" appears in the top menu only when switched on and at least one kit is on the site. Kits are added to the site map (search engines) only after launch.
- **Kits are free only when every item inside is free** at the chosen place and dates. Gear booked on its own in the same booking is counted too. Example: 2 kits need 2 of each item.
- The booking saves one item per unit inside the kit, tagged with the kit. The kit price and deposit are shared across the items so they add up exactly. The database still holds every unit, so double booking stays impossible.
- A DEMO kit ("Sony wedding kit (DEMO)") was made for testing. `npm run demo:remove` removes it, and demo:check counts it.

**Tested**
- 5 new automatic tests: kit free only when every item is free, gear plus kit counted together, price split adds up exactly, web names, kit lines in the cart.
- In the browser at 360px (switched on for the test, then off again): Kits list, kit page, cart with price/deposit as separate lines. Asking for 2 kits correctly showed "Booked out: Sigma 35mm" and blocked Continue. 1 kit → test booking CFY-UNTM: 2 items tagged to the kit, Rs 24,000 + Rs 50,000 deposit add up, both units held in the database.
- Full rental test and 20-people-at-once test still pass.

**Not tested**
- The admin kit form while signed in (I can't sign in). Kit photos (DEMO gear has none).

**Next:** Task 5, Coupons.

## Task 5: Coupons — done (switch OFF)

**Done**
- **Admin → More → Coupons** (owner, once switched on). Each coupon has:
  - a code
  - % off or Rs off
  - a last day it works (Sri Lanka time)
  - how many bookings can use it
  - a minimum rental
  - on/off, and a private note
- The list shows "Working / Expired / Used up / Switched off" and how many times each coupon was used. Coupons are switched off, never deleted. The code can't change after saving.
- **Customers** type a code in the booking summary. Spaces, dashes and small letters don't matter. The summary shows:
  - Rental
  - Coupon −Rs X
  - Rental after coupon
  - then pay-now, balance and deposit as before.
- The advance (30%) is worked out after the coupon. **The deposit is never discounted.**
- **One coupon per booking.** Only the code is kept in the browser; the server works out the discount every time.
- **Usage limit is enforced by the database** one booking at a time, so two people can't both take the last use. A cancelled or expired booking gives its use back.
- The booking saves the coupon and its amount. The customer's booking page, the review step and the admin booking page show the coupon line.

**Tested**
- 6 new automatic tests: percent rounds down, never more than the rental, minimum spend, usage limit, start and expiry dates (Colombo days), code tidying.
- In the browser at 360px (switched on, then off again), with test code DEMOTEST10 (10%, 1 use, min Rs 5,000):
  - Rs 16,000 → −Rs 1,600 → Rs 14,400; pay now Rs 4,400; deposit Rs 25,000 unchanged.
  - Test booking CFY-72UM saved coupon Rs 1,600.
  - The cart then correctly said "has been used up".
- A wrongly typed code shows "We don't know the code". This led to the fix that ignores dashes and spaces.

**Not tested**
- The admin coupon screens while signed in.

**Left behind on purpose**
- Test coupon DEMOTEST10, now switched off. Coupons have no DEMO marker, so `demo:remove` does not remove it; it is harmless while off.

**Next:** Task 6, "Tell me when it's free" alerts.
