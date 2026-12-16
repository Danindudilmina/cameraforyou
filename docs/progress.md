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
