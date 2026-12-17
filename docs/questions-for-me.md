# Questions for the owner

Small questions found while working on my own. For each one I chose the safest option and carried on. Tell me if you want any of them changed.

## Task 1: checking the finished work

1. **Admin screens were tested by automatic tests, not by tapping.** I can't sign in to the admin (I never type passwords), so pickup, scanning, return and deposit refund were checked by the database tests (`npm run test:rental`, `npm run test:scan`), not in a browser. Please do one test rental on your phone with a TEST label.
2. **Test booking CFY-GV5B** (customer "Test Customer (DEMO)", 077 000 0009) was made through the website to test booking at phone size. It is marked DEMO, so `npm run demo:remove` removes it with the other demo data. It holds the demo Canon EOS R6 for 28–30 Dec until its hold runs out. You also got one "new request" email for it. You can ignore it.
3. **Hold time wording.** The WhatsApp text says "we will reply by Fri 18 Dec 2:32am" because the hold lasts 24 hours from the booking. A reply time in the middle of the night may look odd. I left it as it is (it is a business rule, see business rules list).
4. **Move between places.** A unit with any booking still to come at its current place cannot be moved. I chose this because customers collect gear at the place they booked. Tell me if you want moving to be allowed and the booking moved with it.

## Task 2: business rules

5. **Saturday is closed in Settings.** The original plan said open daily. I did not change it. Please check it in the business rules list.

## Task 3: Reports

6. **Reports include DEMO bookings** while they exist (a note says so). They disappear when you remove the demo data.
7. **"Most searched but unavailable gear"** isn't in Reports yet, because the site doesn't save what people search for. I chose not to start saving searches without asking you. Instead, Reports will show which gear customers asked to be told about (from the "Tell me when it's free" feature, task 6).

## Task 4: Kits

8. **Kit discount for long rentals.** A kit uses the shop-wide long-rental discount (3+ days 10%, 7+ days 25%), not the discounts of the items inside. Tell me if kits should have their own.
9. **Review screen shows the items** inside a kit one by one (not the kit name). Each item is what the customer collects, so I left it that way.
10. **Test booking CFY-UNTM** (DEMO kit) was left on hold and runs out by itself after 20 minutes.

## Task 5: Coupons

11. **Coupon and long-rental discount together.** A coupon comes off the price *after* the long-rental discount, and the minimum spend is checked on that price. Tell me if coupons should not combine with the long-rental discount.
12. **Coupon codes are letters and numbers only** (no dashes). Customers can type spaces or dashes and it still works.
13. **Test coupon DEMOTEST10** is in your list, switched off. You can leave it or ignore it.

## Task 6: "Tell me when it's free"

14. **Email alerts go out at any hour** (they're triggered by a cancellation or return, not a reminder). WhatsApp ones wait on Today for staff to send. Tell me if emails should also wait until 8 am.
15. **Alerts stop an hour before the pickup time** the customer asked for: there's no point telling them later.

## Task 7: Gear finder

16. **The budget is per item, per day** (e.g. "up to Rs 10,000" hides a Rs 12,000 lens), not a total for the whole kit. That is simpler to understand on a phone. Tell me if you want a total budget instead.

## Task 8: Reviews

17. **Customers aren't sent a "please review us" message.** The form just waits on their booking page once it's closed. Tell me if you'd like a line added to the "deposit sent back" message with the link.
18. **Reviews appear on the home page only**, not on each gear page (a review is about the whole rental). I didn't add star ratings for search engines, because Google ignores or penalises reviews a business shows about itself.

## Your answers (17 Dec 2026): what I did

- **1. Admin browser tests: on hold (your answer on 17 Dec 2026: "Not now").** They need a local test database and a test browser on this computer: Docker Desktop, Supabase's local database (downloaded through Docker) and Playwright's Chromium. None is installed, and I don't download or install anything without your OK. Once you say yes, I'll build the tests: pickup, scan, return, part return, damage and deposit refund at 360px, with a test-only admin on the local database. They will never use the live database or your password.
- **3. Reply time:** done. If the 24-hour hold would end while the branch is closed, it ends 2 hours after the branch next opens, never later than 3 hours before pickup. The customer sees this time ("We'll reply by …"). All branches are now open 24 hours, so this only matters on closed dates.
- **5. Opening hours:** done, as you chose: **all three branches open 24 hours, 7 days**, for pickup and return. Each branch's hours can be changed on its own in Settings → Opening hours by branch. Closed dates still apply to every branch. A branch with no open days is hidden from customers. Existing bookings were not changed.
- **7. Searches:** done. Only the search words, dates and number of results are saved: no name, phone, account or IP address. Phone numbers and email addresses typed into search are removed. Searches are saved only while Reports is switched on and are deleted after 12 months. The draft privacy notice now has a version 2 with these two lines. Reports shows "Most searched but unavailable", with a spreadsheet download.
- **8. Kits:** done. Each kit has "Long-rental discount": same as the shop, the kit's own levels, or none.
- **9. Review screen:** done. A kit shows as one line with its name and price, and its items listed underneath.
- **11. Coupons:** done. "Can combine with the long-rental discount" is a switch on each coupon, off by default. When it is off, the customer gets whichever saves more, and the booking page says which one we used and why.
- **13. DEMOTEST10:** stays off. `npm run demo:remove` now also deletes it, plus any DEMO reviews. DEMO bookings and kits were already removed by it. I haven't run it, because your DEMO gear is still in use for testing.
- **15. Alerts:** done. A known customer is told up to 3 hours before pickup and a new customer up to 24 hours, both with a booking link. A new customer with 3 to 24 hours left is told "Message us on WhatsApp" instead. With under 3 hours left, nothing is sent.
- **17. Reviews:** done. One polite line with the review link is added to the message that closes the booking: "deposit sent back", or "deposit settled" when it was given back at the counter. It is added only when Reviews is on, worded the same for every customer, with no reward.
