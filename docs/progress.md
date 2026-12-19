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

## Task 6: "Tell me when it's free" alerts — done (switch OFF)

**Done**
- When gear is **not free on the customer's dates**, the gear page shows **Tell me when it's free**. A bottom sheet asks for a WhatsApp number and/or an email, for the dates and place they chose.
  - The WhatsApp tick **starts unticked**; the customer must tick it.
  - It says plainly that the gear is not held for them.
  - At most 10 waiting alerts per number/email. Asking twice for the same thing doesn't make a second alert.
- **Checked straight away when gear frees up**, without waiting for the daily job:
  - customer cancels
  - owner rejects or cancels
  - no-show
  - items checked in
  - return finished
  - repair/block ended
- The daily job checks again as a safety net (e.g. bookings that ran out of time).
- Each alert is sent **once**:
  - by email straight away, if they gave one
  - by WhatsApp: it appears on **Today → "Gear free again: tell these customers"** with **Open in WhatsApp**, **Mark sent** and **Not needed**. Free one-tap wa.me only, nothing automatic.
- The message only says the item, dates, place and a link. No customer details.
- **Reports** now has **Wanted but booked out**: gear people asked about, how often, and how often it freed up. Comes with a CSV.

**Tested**
- New database test on DEMO gear (cleans up after itself):
  - booked out: nothing sent
  - repair ended: one email + one WhatsApp waiting on Today
  - run again: nothing sent twice
- All 18 database tests pass. One older scan test was made sturdier: it had assumed its own booking was the only one on that camera.
- In the browser at 360px (switch on, then off again):
  - The button appears under "Not free on your dates".
  - Number without the tick: red message asking to tick it.
  - With the tick: "Done. We'll tell you…"
- The "Gear free again" list is fine at 360px (dev preview page; I can't sign in to the admin).
- Type check, lint, 154 unit tests, security, full rental and double-booking race all pass.

**Not tested**
- The Today list while signed in.
- A real email arriving (email sending isn't connected to a domain yet).

**Left behind on purpose**
- One test alert for Canon EOS R6 (DEMO), number 077 000 0009. It goes away with `npm run demo:remove`.

**Next:** Task 7, Gear finder.

## Task 7: Gear finder — done (switch OFF)

**Done**
- **Customers** (once switched on) see **Help me choose** in the menu and beside "What are you shooting?" on the home page. Two questions:
  1. What are you shooting? (Wedding, Portrait, Travel, Video & reels, Wildlife, Events)
  2. What can you spend a day, per item? (your price steps, or Any price)
- Results are grouped by type (Cameras, Lenses, …), with availability and the total for their dates, like the rest of the site. Under them: "Ask us on WhatsApp" and "See all gear for this".
- **The rules are plain and yours to edit** (Admin → More → Gear finder, owner only). No AI. For each shoot type:
  - show or hide it
  - a short tip shown above the results
  - **Show these first**: your top picks, in your order, with up/down buttons
  - Gear you've marked "Good for" that shoot in the gear form shows automatically after your picks (popular first, then cheapest).
  - Up to four price steps (start at Rs 5,000 / 10,000 / 20,000).

**Bug found and fixed while testing (important)**
- Since task 1 ("move gear between places"), the "which gear is at this place" lookup was failing quietly. On a fresh server, gear lists filtered by place could show **no gear**, and the admin unit page could show "not found".
- Both queries are fixed. I checked every other query that joins units to places against the database: all OK.

**Tested**
- 5 new automatic tests: matching, owner's picks first, budget, hidden shoot type, safe reading of saved rules.
- In the browser at 360px (switch on, then off again):
  - Wedding + up to Rs 10,000 shows 2 cameras, 3 lenses, 1 flash, 1 battery, with prices for the chosen dates.
  - "Not free" shows on the booked camera.
  - The owner's editor is fine at 360px (dev preview).
- Type check, lint, 159 unit tests, security, full rental, double-booking race, 18 database tests all pass.

**Not tested**
- Saving the rules while signed in as owner (I can't sign in). Saving uses the same pattern as the other settings.

**Next:** Task 8, Reviews.

## Task 8: Reviews — done (switch OFF)

**Done**
- **Who can review:** only a customer whose booking is **closed** (gear back, deposit settled), from their private booking page. One review per booking. A booking code without the private link can't be used.
- **The form:** "How was it?" with 1–5 stars and an optional comment. It tells them we show their first name and the gear they rented, after we've read it. Links are removed from the text.
- **Nothing appears until you publish it:** Admin → More → **Reviews** (owner only), in three lists:
  - Waiting for you: **Publish** / **Don't publish**
  - On the site: **Take off the site**
  - Not published: **Publish after all**
  Each shows the booking and the customer's full name (only you see that).
- **Home page:** "What customers say" shows the latest 6 published reviews (stars, comment, first name, month, gear). The section is **not shown at all** until at least one review is published. No invented reviews, no star averages or totals.

**Tested**
- 4 new automatic tests: first name only, gear summary, text tidying/link removal, whole stars only.
- New database test on a DEMO booking (removed afterwards):
  - refused before the booking is closed
  - refused with a wrong link, with 0 stars, or with Reviews switched off
  - accepted once (a second try doesn't make another)
  - waits for approval
  - not public until approved; the public data holds no customer details
- In the browser at 360px, dark mode (switch on, then off again): a closed DEMO booking showed the form → 4 stars + comment → "We'll read it soon" → after approval, it appeared on the home page. The test booking and review were then removed.
- Type check, lint, 163 unit tests, security, full rental, double-booking race, 21 database tests all pass.

**Not tested**
- The admin Reviews screen while signed in (I can't sign in).

**Next:** Task 9, final check.

## Task 9: Final check — done

**Speed** (production build, measured on the server)
- JavaScript per customer page is **133–135 KB** compressed (budget 170 KB).
  - It was 153–157 KB. I removed a second copy of all the site wording (including admin text) that every customer page was downloading.
  - An old-browser fallback file is skipped by modern phones, so it isn't counted.
- Home page is well under 800 KB. Layout shift (CLS) on the home page is **0**.
- **Not measured:** loading time on slow 4G (LCP). That needs Lighthouse, which needs a download I wasn't allowed to make.

**Accessibility and 360px**, checked on every customer page, the admin sign-in pages and "page not found", in dark and light mode:
- no sideways scrolling
- no tap targets under 44px
- every button and field has a name
- inputs are 16px
- every image has a description
- one main heading per page
- Fixed: "Booking not found" had no main heading. The QR scan page's tab title said "Camera For You | Camera For You".
- **Not checked:** signed-in admin pages (I can't sign in). They were checked at 360px in Phases 4–5 and through the dev previews in this run.

**Security**
- Protective headers are present: no framing by other sites, HTTPS only, no content sniffing, strict referrer, camera only for our own pages.
- Admin pages send signed-out visitors to sign-in.
- The database permission check passes (`test:security`).
- No secret keys in the saved code; `.env.local` and backups are not in Git.
- `npm audit`: 0 known vulnerabilities.
- A possible later step (not needed now): a stricter script policy (CSP `script-src`). It needs careful testing with Next.js.

**All tests:** type check, lint 0, 163 unit tests, 21 database tests, security, full rental, double-booking race, all pass. `demo:check` correctly says DEMO data is still present (launch stays blocked until you remove it).

**Test site:** the temporary internet test link was switched off and removed on 19 Dec 2026 (owner's request). Testing now uses home Wi-Fi only: `npm run dev:wifi`.

## Phase 6: where things stand
All six new features are built and **switched OFF**: Reports, Kits, Coupons, "Tell me when it's free", Gear finder, Reviews. Turn each on in **Admin → Settings → New features**. Customers see nothing of a feature until you do.

## Your answers to the questions (17 Dec 2026): done

**Done and tested** (type check, lint, 189 unit tests, 33 database tests, security, full rental and double-booking checks all pass):
- Opening hours by branch: all three open 24 hours, 7 days. Saturday pickups and returns, and a Friday-to-Monday rental, were tested at every branch. Reply-by time never falls while a branch is closed.
- Coupons: whichever saves more, plus a "can combine" switch per coupon (off by default).
- Kits: own long-rental discount per kit. The review screen shows the kit name and price, with its items underneath.
- Alerts follow the minimum notice ("Message us on WhatsApp" for a new customer under 24 hours).
- A review request line goes in the closing message (only when Reviews is on).
- `demo:remove` also clears DEMO reviews and the test coupon.
- Saved searches (words, dates, counts only; 12 months) and "Most searched but unavailable" in Reports. The privacy notice draft is now version 2.

**Not tested:**
- The new admin screens while signed in: opening hours by branch, kit discount, coupon switch.
- Real email delivery.
- The `demo:remove` run itself (it would delete your DEMO test gear).

**Blocked:** the admin browser tests at 360px. They need Docker, a local Supabase and Playwright, downloaded and installed with your OK. See questions-for-me.md, item 1.

**Next step:** your OK to install the test tools, then the admin browser tests.

## New booking flow (19 Dec 2026): done

Your decisions: no online ID check, no advance, and the customer chooses when to pay.
- **Details:** the customer enters the WhatsApp number first. A number we know goes straight to Review. A new number also gets name, email (optional) and the WhatsApp updates tick box.
- **Review:** "Pay now by bank transfer" (the whole rental fee; confirmed when you approve the slip) or "Pay when I collect" (confirmed at once, nothing paid until pickup). The deposit is always at pickup. Settings → Advance is now 100%.
- **Pickup, first step:** if there are no ID photos on file, staff take photos of the NIC (front and back) or the passport page. They're stored privately, and only the owner can view them. The customer then counts as checked, so the shorter notice applies next time.
- Customers marked "approve each time" still send a request.
- Also fixed: on the Wi-Fi test link, Check code and other admin buttons did nothing (an iPhone limit on plain http links).

**Tested:** type check, lint, 191 unit tests, 35 database tests (one new one for pay at pickup), security, full rental and double-booking checks. In the browser at 390px: the cart, the number-first details (new and known number) and the Review pay choice.

**Not tested:** sending a "pay at pickup" booking from the screen (it would email you), and the ID photos at pickup (I can't sign in to the admin). Please try both on your iPhone.

## Pickup changes at the counter (20 Dec 2026)
- **Accessories:** on the Gear step, staff tick what goes out with each item. Anything not ticked isn't given: it's left off the agreement and the return check doesn't ask for it.
- **Add gear at pickup:** tap "Add gear" and the scanner switches to adding mode. Scan the extra item's QR (or type its code) and that unit is added to the booking, already scanned, with its rental (the booking's own discounts) and deposit. The server checks it's at this branch, rentable and free for the whole booking; the database still blocks double booking. "Remove this item" takes off a mistake before the pickup is finished.
- Database changes `20261228000100_pickup_changes` and `20261229000100_pickup_add_by_scan` (add only; backups taken first).
