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
