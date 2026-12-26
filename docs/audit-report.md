# Audit report: cameraforyou.lk

26 December 2026. Version tested: `1b61330` (newest work, not live yet). Test files: branch `audit`.

**How it was tested.** The real website was built and run on the Dell with a private test database: your rules, prices and gear were copied in, and every customer was made up. Nothing was changed on the live site. File storage, sign-in, email and phone browsers were imitated, not real.

**My mistake.** I told you the shop's bank details were left out of the copy. They were in one private file on this laptop, and were shown in my own working output. They were never saved to GitHub. I removed them and corrected the copying script.

## Update: problems 1 to 13 are fixed (26 December 2026)

**On the `audit` branch only. Nothing is live, and problems 14 to 23 are not fixed.** The sections below describe the site as it was before the fixes.

| Problem | Now |
|---|---|
| 1. Someone else's email | Customers are found by WhatsApp number only. An email that belongs to somebody else is left off, and WhatsApp must then be ticked |
| 2. Slip sent twice | One payment |
| 3. Cancelled twice | One refund, one email |
| 4. Pickup finished twice | Rental and agreement once |
| 5. Return finished twice | Late fee, damage and receipt once |
| 6. Price after new dates | Keeps the kit price, the item's own discounts and the coupon of that booking |
| 7. Paid too much after a shorter booking | The extra shows on Today as money to send back, and the customer sees it |
| 8. Cancellation rule | Each booking keeps the rule agreed when it was made |
| 9. Slip after the time ran out | Kept. The customer is told, and staff see it on Today and in the bell |
| 10. Sinhala and Tamil names | Readable on the signed agreement |
| 11. Book tapped twice for a caller | One booking (the same request within 2 minutes) |
| 12. Lost gear that is booked | On Today, in the bell, by email and on the item's page |
| 13. Exactly 24 hours | Half back. Exactly 48 hours is also half |

**Tests.** `scripts/audit/fixes.mjs` has 55 checks for problems 1 to 9, 11 and 12: all pass now, and each of those problems failed on the old version. Problems 10 and 13 have unit tests. All the older suites were run again. What still fails there:
- known problems from 14 to 23 (two booking emails after a double tap, a discount on a cancelled booking, a fake photo accepted as a slip, an impossible date in Settings, repeated reminders while email is down, the first late price never charged);
- one database test (`wa-first-hello`) that needs a demo booking which exists only in the live data.

**Your answers:** 4 free late hours stay. The first late price is Rs 500. Cancelling exactly 24 hours before pickup gives half back. The Rs 500 covers later than 4 and up to 6 hours (owner: option B); it still has to be entered in the live Settings.

**Added on request:** "Change item" on the booking page: different free gear in place of one item, until pickup. 27 checks in `scripts/audit/change-item.mjs` and unit tests, all pass.

**Found by the owner while testing, now fixed on this branch:** in "Change dates" on the booking page, the calendar opened a year back, past days could be saved, and the year was not shown. Two test bookings went to January 2026 instead of 2027. Now it opens at the booking's own month, a pickup can't move to a day that has passed (checked on the server too), and the year shows when it is not this year. 9 checks in `scripts/audit/change-dates.mjs` (on fresh data): 4 failed before, all pass now. The live site still has the old calendar.

## 1. Verdict (before the fixes)

**No, do not take real bookings yet.** One privacy problem can show a customer's booking and phone number to somebody else, and in eight cases money is recorded or worked out wrongly.

The main flow is good: booking, paying, pickup, scanning and return worked from start to finish, and the same unit could not be booked twice.

**The live site has the same code for problem 1**, and the same functions behind problems 2 to 7 and 9. I compared the code and did not test on the live site.

Also still open before launch: demo gear is showing, the policies are drafts, and customer emails need your domain connected.

## 2. Count

| Pass | Fail | Partly works | Not tested | Not built |
|---|---|---|---|---|
| 72 | 17 | 10 | 9 | 5 |

## 3. Problems, worst first

Problems 2 to 5, 11 and 18 need two tabs, two phones or two staff **at the same moment**. I tried a fast double tap on "Yes, cancel booking" on one phone, and it was safe.

### Critical

**1. A new customer who types another customer's email is booked as that person.**
- **Where:** `/checkout`, Email field.
- **Expected:** a booking in the new person's name. **Found:** a booking in the other person's name.
- **Repeat:** A books with an email. B books with a new WhatsApp number and A's email.
- **Proof:** B's booking was saved under A. The WhatsApp message was addressed to A's phone, A could open B's booking, and B's page held A's phone number in its hidden data.
- **Effect:** a typing mistake or a shared family email mixes two customers. With A's number, B can open all of A's bookings.
- **Fix:** find customers by WhatsApp number only (`src/lib/customer.ts`).

**2. The same payment is counted twice.**
- **Where:** `/booking/[code]`, slip upload.
- **Expected:** Rs 4,000. **Found:** Rs 4,000 twice.
- **Repeat:** send the slip from two tabs at once.
- **Proof:** two confirmed payment records.
- **Effect:** income too high, and a later refund could be too big.
- **Fix:** let the database accept one advance per booking step.

**3. Two refunds for one cancellation.**
- **Where:** `/booking/[code]`, "Yes, cancel booking".
- **Expected:** one refund of Rs 4,000. **Found:** two.
- **Repeat:** cancel from two tabs at once.
- **Proof:** two refunds waiting to be sent.
- **Effect:** you could pay the customer back twice.
- **Fix:** record the refund only if this tap is the one that cancelled the booking.

**4. Rental recorded twice at pickup.**
- **Where:** `/admin/bookings/[code]/pickup`, last step, finish button.
- **Expected:** Rs 4,000 once. **Found:** twice, and the agreement was emailed twice.
- **Repeat:** two staff finish the same pickup at once.
- **Proof:** two payment records.
- **Effect:** the day's cash looks short.
- **Fix:** change the booking's status first, then record money.

**5. Late fee and damage recorded twice at return.**
- **Where:** `/admin/bookings/[code]/return`, "Finish return".
- **Expected:** 4,000 late and 1,500 damage. **Found:** both twice, and two damage reports.
- **Repeat:** two staff finish the same return at once.
- **Proof:** payment records.
- **Effect:** the customer appears to have been charged double.
- **Fix:** as problem 4.

**6. Wrong price after dates are changed.**
- **Where:** `/admin/bookings/[code]`, "Change dates".
- **Repeat:** change the dates of the bookings below.
- **Proof:** saved price after the change.
- **Effect:** customers are charged too much or too little.
- **Fix:** use the same price calculation as a new booking.

| Booking | Expected | Found |
|---|---|---|
| Kit, 1 day to 2 days | 12,000 x 2 = **24,000** | 22,000 |
| Item with its own 20% discount, 3 days | 8,500 x 3 less 20% = **20,400** | 22,950 |
| Battery with a 10% coupon, 2 to 3 days | 1,200 less 10% less 10% = **972** | 1,080 |

**7. Money owed back is not recorded when a paid booking is shortened.**
- **Where:** the same button.
- **Expected:** paid 17,550, new price 6,500, so 11,050 owed back. **Found:** nothing.
- **Repeat:** pay for a longer booking, then shorten it to 1 day.
- **Proof:** no refund in the records or in admin.
- **Effect:** the customer loses money unless somebody notices.
- **Fix:** record the difference as a refund to send.

**8. A new cancellation rule also changes old bookings.**
- **Where:** `/admin/settings`, cancellation rules.
- **Expected:** the rule agreed at booking, 100% of 19,000. **Found:** Rs 0 back.
- **Repeat:** book and pay, change the rule, then cancel.
- **Proof:** no refund recorded.
- **Effect:** the customer agreed to something different.
- **Fix:** use the rule already saved on each booking.

**9. A customer who paid too late can be lost.**
- **Where:** `/booking/[code]`, slip upload after the hold ran out, when the gear has gone to someone else.
- **Expected:** staff are told. **Found:** the customer sees an error and cannot try again, and staff see nothing.
- **Repeat:** let the hold run out, book the gear as someone else, then upload the slip.
- **Proof:** booking stays "Expired", with no alert and nothing on Today.
- **Effect:** you may hold money you do not know about.
- **Fix:** save the slip and show it under "Needs you".

### High

**10. Sinhala and Tamil names print as "?????" on the signed agreement.**
- **Where:** `/booking/[code]/agreement`.
- **Expected:** the customer's name. **Found:** "Signed by ????? ??????".
- **Repeat:** book with a Sinhala name and finish the pickup.
- **Proof:** text read from the PDF.
- **Effect:** the signed paper does not name the customer.
- **Fix:** add a Sinhala and a Tamil font to the PDF.

**11. Two bookings for one caller.**
- **Where:** `/admin/bookings/new`, "Book".
- **Expected:** 1. **Found:** 2, when sent twice at once with 2 units free.
- **Repeat:** two staff, or two tabs, book the same caller at once.
- **Proof:** CFY-YLPA and CFY-FLAA (test bookings).
- **Effect:** gear is blocked for nobody.
- **Fix:** refuse a second identical booking within a minute.

**12. No warning when the only unit is lost and already booked.**
- **Where:** `/admin/units/[id]`, "Report lost or stolen".
- **Expected:** the booking appears on Today. **Found:** only the unit's own page names it.
- **Repeat:** book the only unit for later, then report it lost.
- **Proof:** Today page checked.
- **Effect:** the customer arrives and there is no gear.
- **Fix:** list it under "Needs you" and alert you.

**13. Cancelling exactly 24 hours before pays nothing back.**
- **Where:** `/booking/[code]`, "Cancel booking".
- **Expected:** half. **Found:** 0%.
- **Repeat:** cancel exactly 24 hours before pickup.
- **Proof:** calculation test.
- **Effect:** rare, but the customer loses half.
- **Fix:** count 24 hours exactly as "half".

### Medium

**14. The first late price is never charged.**
- **Where:** `/admin/settings`, Late return.
- **Expected:** Rs 200 for up to 4 hours late. **Found:** Rs 0, because the first 4 hours are free.
- **Repeat:** return 1 to 4 hours late.
- **Proof:** every lateness up to 4 hours gives Rs 0.
- **Effect:** the rule does nothing.
- **Fix:** your decision (section 7).

**15. Any file named .jpg confirms a booking as paid.**
- **Where:** `/booking/[code]`, slip upload.
- **Expected:** refused. **Found:** confirmed, Rs 1,500 paid.
- **Repeat:** rename a text file to .jpg and send it to the server as a slip.
- **Proof:** payment record.
- **Effect:** small extra risk, because a wrong photo is accepted too (your decision: nobody checks slips).
- **Fix:** check that the file is a real picture or PDF.

**16. Typed details are lost when the connection drops.**
- **Where:** `/checkout`, "Continue".
- **Expected:** a message, with everything still typed in. **Found:** an error page. Only the phone number comes back.
- **Repeat:** fill in the form, turn the internet off, tap Continue.
- **Proof:** form empty after "Try again".
- **Effect:** new customers must type again.
- **Fix:** catch the error and keep the form, as the pickup page is written to do.

**17. Pages too wide on very small phones or with very large text.**
- **Where:** the admin header's account button, every admin page at 320px (342px wide). At 200% text: customer's late booking, Today, Bookings and Return.
- **Expected:** no sideways scrolling. **Found:** sideways scrolling.
- **Repeat:** open them at 320px, or with text at 200%.
- **Proof:** measured widths.
- **Effect:** awkward, still usable.
- **Fix:** let these rows wrap.

**18. Two emails for one booking.**
- **Where:** `/checkout/review`, the final button, sent twice at once.
- **Expected:** 1. **Found:** 2, for one booking.
- **Repeat:** send the same booking from two tabs.
- **Proof:** message list.
- **Effect:** confusing only.
- **Fix:** send only from the request that made the booking.

**19. The customer hears nothing when a booking expires unpaid or becomes a no-show.**
- **Where:** emails.
- **Expected:** one short message. **Found:** none.
- **Repeat:** let the payment time run out, or mark a no-show.
- **Proof:** message list.
- **Effect:** the customer may still come.
- **Fix:** add a message, if you want it.

### Low

**20. An impossible closed date (2027-99-99) is saved** if sent directly to the server, and causes an error on `/admin/settings`. The date picker itself does not offer it. Fix: check the date on the server.

**21. Small wording faults.**
- Paid bookings say "bring ... the Rs 0 balance" in the email.
- A WhatsApp text says "We've received - Sony ZV-E10".
- Asking for 5 when there are 3 says "just booked by someone else".
- History says "Approved, waiting for payment" for bookings nobody had to approve.

**22. A discount can be added to a cancelled booking** (`/admin/bookings/[code]`). Expected: refused. Found: saved.

**23. The design sample pages** `/design` and `/design/logo` open for anyone. Fix: close them before launch.

## 4. The five tables

### Table 1. Business rules

"Code uses" was tested by running it.

| Rule | Documents | Settings now | Code uses | All match? |
|---|---|---|---|---|
| Opening hours | 24 hours, 7 days, all places | Same | Same | Yes. An old hidden 9:00 to 19:00 setting remains, unused |
| Closed dates | None listed | 24 Dec 2026, 16 and 23 Jan 2027 | Same | Settings only |
| Rental day | 24 hours | 24 hours | 24 hours | Yes |
| Free extra or late hours | 2 | **4** | 4 | **No** |
| Notice, known / new customer | 3 h / 24 h | 3 h / 24 h | Same | Yes |
| Furthest booking | 90 days | 90 | 90 | Yes |
| Preparation gap | 2 h | 2 h | 2 h | Yes, but shorter than the 4 free late hours |
| Long rental | 3 days 10%, 7 days 25% | Same | Same | Yes, except after a date change (problem 6) |
| Advance | 30%, up to next Rs 100 | **100%, up to next Rs 1**, switched off | Off: customer pays all or at pickup | **No** |
| Deposits | Off for now | Off | Off | Yes |
| Checkout hold | 20 min | 20 min | 20 min | Yes |
| Reply hold | 24 h, or 3 h before pickup | Same | Same | Yes |
| Payment time | 12 h, or 2 h before pickup | Same | Same | Yes |
| Customer cancels | Over 48 h 100%, 24 to 48 h 50%, under 24 h 0% | Same | Exactly 24 h gives 0% | **No** |
| We cancel | 100% | 100% | 100% | Yes |
| Late up to 4 h | Rs 500 | **Rs 200** | **Rs 0** | **No** |
| Late up to 8 / 24 / 36 h | Half a day / 2 days / 3 days | Same | Same | Yes |
| Late after the last line | One more day per started 24 h | Same | Same | Yes |
| ID photo deletion | 90 days | 90 days | 90 days | Yes |
| Payment methods | Cash, bank transfer | Same; cards off | Same | Yes |

Your examples, recalculated for Rs 10,000 a day with 4 free hours:

| Example | You wrote (2 free hours) | With today's Settings |
|---|---|---|
| 5 hours | 10,000 | 10,000 |
| 26 hours | 10,000 | 10,000 |
| 26 h 1 min | 20,000 | **10,000** (20,000 starts at 28 h 1 min) |
| 3 days | 27,000 | 27,000 |
| 6 and 7 days | 52,500 | 52,500 |
| Late 2 h 1 min | 1 day | **0** |
| Late 26 h, and 26 h 1 min | 1 day, and 2 days | **3 days** (30,000) for both |

### Table 2. Pages, buttons and who can open them

Every page also has the header, footer and bottom menu. Buttons inside a closed window are not all listed.

**Customer pages** (anyone can open them)

| Address | Main buttons |
|---|---|
| `/` | Pickup Choose a day, Return Choose a day, From Moratuwa, See available gear, Cameras, Lenses, Flash & lighting, Accessories, Help me choose, Wedding, Portrait, Travel, Video & reels, Wildlife, Events |
| `/gear` | Filters, Sort, Clear all, Show 13 items, Recommended, Show them, Show more, Select |
| `/gear/[category]` | Filters, Sort, Clear all, Show 7 items, Recommended, Select |
| `/gear/[category]/[product]` | Cameras, Save, Share, Add to booking, Ask about this on WhatsApp |
| `/kits` | (only the header and footer) |
| `/kits/[kit]` | Kits, Ask about this on WhatsApp, Change dates |
| `/finder` | Wedding, Portrait, Travel, Video & reels, Wildlife, Events |
| `/cart` | See your 10 placed bookings, One more test camera, Remove, Add more gear, Continue, Book again |
| `/checkout` | Your booking, Continue |
| `/checkout/review` | Back, Choose when to pay |
| `/saved` | Account, Browse gear |
| `/account` | See your bookings, Browse gear, Remove your details, Theme, Auto, Light, Dark |
| `/booking/[code] waiting for payment` | Copy, Send us a WhatsApp, Copy link, Send to my WhatsApp, Open map, Add to calendar, Cancel booking, Yes, cancel booking, Keep booking |
| `/booking/[code] booked` | Send us a WhatsApp, Copy link, Send to my WhatsApp, Open map, Add to calendar, Need it longer?, Cancel booking, Yes, cancel booking, Keep booking |
| `/booking/[code] late` | Need it longer?, Send us a WhatsApp, Copy link, Send to my WhatsApp, Open map, Your rental agreement (PDF), Add to calendar |
| `/terms` | (only the header and footer) |
| `/privacy` | (only the header and footer) |
| `/cancellation-policy` | (only the header and footer) |
| `/q/[code]` | (only the header and footer) |

**Admin buttons**

| Address | Main buttons |
|---|---|
| `/admin/login` | Sign in, Forgot your password? |
| `/admin/forgot` | Email me a link, Back to sign in |
| `/admin/today` | New booking, Start return, Call, Check gear, Mark sent, Start pickup, Send |
| `/admin/notifications` | Today |
| `/admin/bookings` | New booking, Status |
| `/admin/bookings/new` | Bookings, Not set, Use these dates, Moratuwa, Book |
| `/admin/bookings/[code]` | All bookings, Start pickup, Call 077 123 4500, Add gear, Change dates, Add a discount, They messaged us, Not needed, Open customer's page, Cancel booking (by us), Save notes, Resend, Swap unit |
| `…/pickup` | Save ID photos, Next |
| `…/return` | Start camera, Type code, Finish return |
| `/admin/calendar` | Block a unit, Clear, Sat 26 Dec, Use these dates, No note, Save block, Only gear with bookings, Previous day, Next day, Earlier, Today, Later, Show these dates |
| `/admin/scan` | Look up, Prepare, Stock check, Move, Start camera, Type code |
| `/admin/more` | Theme, Auto, Light, Dark |
| `/admin/labels` | More, Print a test label first, Select all, Tick the labels to print |
| `/admin/units/[id]` | Scan, Edit gear, Print label, Replace label, Report lost or stolen |
| `/admin/settings` | More, Remove 2026-12-24, Remove 2027-01-16, Remove 2027-01-23, Not set, Add, Remove, Fixed amount, Half a day's price |
| `/admin/settings/errors` | Settings |
| `/admin/settings/messages` | Settings, Request received To the customer, Pay now by bank To the customer, Booking confirmed To the customer, Payment not found To the customer, Not approved To the customer, Cancelled To the customer, Overdue To the customer, Deposit settled To the customer, Deposit sent back To the customer, Refund sent To the customer, New request (to you) To you, Slip uploaded (to you) To you, Overdue (to you) To you, Lost item scanned (to you) To you, More time asked (to you) To you |
| `/admin/settings/policies` | Settings, See it on the site, Publish new version |
| `/admin/gear` | More, Add gear, See the original photo, Use this, Next, None, All categories, All branches, All (not archived), Download CSV, Import CSV, Choose CSV file, Import |
| `/admin/gear/[id]` | All gear, View on site, Cameras, Remove level, Add level, Take photo, Choose photo, Move earlier, Move later, Remove, Moratuwa, Good, Not set, History and income, Print QR label, Add another unit |
| `/admin/kits` | More, Add kit |
| `/admin/kits/[id]` | Kits, Remove, Add another item, Same as the shop (Settings), Save kit, Archive kit |
| `/admin/coupons` | More, Add coupon |
| `/admin/coupons/new` | Coupons, Not set, Save coupon |
| `/admin/finder` | More, See the finder as customers do, Choose gear, Add, Save finder rules |
| `/admin/reports` | More, CSV |
| `/admin/reviews` | More |
| `/admin/staff` | More, Send a new setup link, Remove access, Add and send setup link |

**Who can open each admin page** (each one was requested as every kind of person)

| Address | Signed out | Owner without the 6-digit code | Signed in, not staff | Galle partner | Staff | Owner |
|---|---|---|---|---|---|---|
| `/admin/today` | no | no | no | no | yes | yes |
| `/admin/notifications` | no | no | no | no | yes | yes |
| `/admin/bookings` | no | no | no | no | yes | yes |
| `/admin/bookings/new` | no | no | no | no | yes | yes |
| `/admin/bookings/[code]` | no | no | no | no | yes | yes |
| `/admin/bookings/[code]/pickup` | no | no | no | no | yes | yes |
| `/admin/bookings/[code]/return` | no | no | no | no | yes | yes |
| `/admin/calendar` | no | no | no | no | yes | yes |
| `/admin/scan` | no | no | no | yes | yes | yes |
| `/admin/more` | no | no | no | yes | yes | yes |
| `/admin/labels` | no | no | no | no | yes | yes |
| `/admin/labels/pdf?units=[id]` | no | no | no | no | yes | yes |
| `/admin/units/[id]` | no | no | no | no | yes | yes |
| `/admin/settings` | no | no | no | no | yes | yes |
| `/admin/settings/errors` | no | no | no | no | no | yes |
| `/admin/settings/messages` | no | no | no | no | no | yes |
| `/admin/settings/policies` | no | no | no | no | no | yes |
| `/admin/gear` | no | no | no | no | no | yes |
| `/admin/gear/new` | no | no | no | no | no | yes |
| `/admin/gear/[id]` | no | no | no | no | no | yes |
| `/admin/gear/export` | no | no | no | no | no | yes |
| `/admin/kits` | no | no | no | no | no | yes |
| `/admin/kits/new` | no | no | no | no | no | yes |
| `/admin/kits/[id]` | no | no | no | no | no | yes |
| `/admin/coupons` | no | no | no | no | no | yes |
| `/admin/coupons/new` | no | no | no | no | no | yes |
| `/admin/coupons/[id]` | no | no | no | no | no | yes |
| `/admin/finder` | no | no | no | no | no | yes |
| `/admin/reports` | no | no | no | no | no | yes |
| `/admin/reports/csv?kind=income` | no | no | no | no | no | yes |
| `/admin/reviews` | no | no | no | no | no | yes |
| `/admin/staff` | no | no | no | no | no | yes |
| `/admin/notices` | no | no | no | no | yes | yes |


### Table 3. Products

All units are at Moratuwa. Bambalapitiya and Galle have none. "Shop" means the shop's 3 days 10%, 7 days 25%. Units marked lost are not counted.

| Product | Daily (Rs) | Deposit (Rs, off now) | Discounts | Units | Shown to customers? |
|---|---|---|---|---|---|
| Canon EOS R6 (DEMO) | 9,500 | 30,000 | Shop | 1 | Yes |
| Canon RF 70-200mm f/2.8L (DEMO) | 6,000 | 25,000 | Shop | 1 | Yes |
| Fujifilm X-T4 (DEMO) | 6,500 | 20,000 | Shop | 1 | Yes |
| Godox SL60W LED Light (DEMO), no photo | 2,500 | 8,000 | Shop | 1 | Yes |
| Godox V860III Flash (DEMO), no photo | 1,500 | 5,000 | Shop | 2 | Yes |
| Nikon Z6 II (DEMO) | 8,500 | 28,000 | Shop | 1 | Yes |
| Sigma 35mm f/1.4 (DEMO) | 3,000 | 10,000 | Shop | 1 | Yes |
| Sony A7 III (DEMO) | 8,000 | 25,000 | Shop | 2 | Yes |
| Sony FE 24-70mm GM (DEMO) | 5,000 | 20,000 | Shop | 1 | Yes |
| Sony FE 50mm f/1.8 (DEMO) | 1,500 | 5,000 | Shop | 2 | Yes |
| Sony NP-FZ100 Battery (DEMO) | 400 | 2,000 | Shop | 3 | Yes |
| Sony ZV-E10 (DEMO) | 4,000 | 12,000 | Shop | 1, plus 1 lost | Yes |
| **test camera** | 2,000 | 0 | Own: same as shop | 3 | **Yes, and not marked DEMO** |
| **Test camer 2** | 2,800 | 0 | Shop | 2 | **Yes, and not marked DEMO** |
| Test Sony A7 III | 4,500 | 0 | Shop | 0 | No |
| Test Sony A7 III (copy) | 4,500 | 0 | Shop | 2 | No |
| Kit: Sony wedding kit (DEMO) | **12,000** | 50,000 | Shop | made from the two items | Yes. Its parts cost **11,000** separately |

### Table 4. What is built

| Part | State |
|---|---|
| Dates first, gear list, search, filters, kits, help me choose, saved gear, cart | Built |
| Checkout: phone number first, details, review | Built |
| Bank slip, pay at pickup | Built |
| Card payment (PayHere) | Built, switched off, invisible |
| Deposits, advance | Built, switched off, invisible |
| Customer login, online ID upload | Not built (your decision) |
| Sinhala and Tamil | Not built, only prepared; invisible |
| Coupons, reviews, "tell me when it's free" | Built |
| Admin: Today, bookings, caller booking, calendar, scan, labels, gear, kits, coupons, reports, reviews, staff, settings, errors, bell | Built |
| Marking a customer "approve each time" or "do not rent" | Partly built: the rule works, but admin has no button for it |
| Automatic WhatsApp | Not built (your decision: one-tap only) |
| Photo add-on document `docs/addon-cover-images.md` | The file does not exist; photo approval itself is built |

| Scheduled job | State |
|---|---|
| Every hour: pickup tomorrow, return in 3 hours, overdue, next customer affected, gear free again | Built |
| Every hour: delete old ID photos, clear old contacts, email you about errors | Built |
| Every 5 minutes: release expired holds | Built |

**Booking statuses, all built:** held, waiting for review, waiting for payment, payment check, booked, with the customer, returned, closed, expired, refused, cancelled, no show.

**Messages, all built:**
- **To the customer:** request received, approved, waiting for payment, booked, slip received, money not found, refused, cancelled, picked up, part return, items back, returned, deposit sent, refund sent, pickup tomorrow, return soon, overdue, more time agreed or refused.
- **To you:** new request, new booking, slip uploaded, slip to check, cancelled, overdue, next customer affected, more time asked, lost item scanned, errors, card payment, card problem.

### Table 5. Type sizes and spacing

The number after x is how many times it is used in the code.

| | Customer app | Admin app |
|---|---|---|
| Page title | 30px (Home larger) | 24px, 30px on computers |
| Text sizes | 14px x109, 20px x27, 30px x20, 12px x13, 18px x7, 16px x7 (also the default), 24px x2, 48px and 60px on Home | 14px x159, 24px x41, 30px x37, 20px x31, 12px x19, 18px x17, 16px default |
| Smallest | 11px, count bubble only | 11px, count bubble only |
| Gaps | 8px x105, 12px x67, 16px x49, 4px x45, 24px x34, 6px x11, 32px x4, 48px x1 | 8px x221, 12px x103, 16px x93, 4px x74, 24px x55, 6px x23, 2px x11 |
| Inside cards | 16px x32, 12px x16 | 16px x54, 12px x41 |
| Outside your scale | One 40px gap on Home | None |

## 5. Full checklist


### Journeys

| Test | Result | What happened |
|---|---|---|
| New customer: dates, gear, details, payment, pickup, return | **Pass** | 13 of 13 checks. Customer page, admin, database, payments and messages agreed at each step |
| New customer: ID upload and approval online | **Not built** | Your decision: staff photograph the ID at pickup |
| Deposit back (deposits switched on for the test) | **Pass** | Rs 2,000 deposit, Rs 500 damage: 500 kept, 1,500 owed back |
| Returning customer | **Pass** | One phone number typed three ways is one customer; pays straight away |
| Tourist, foreign number and passport | **Pass** | +44 number booked; one passport photo is enough |
| Booking made by admin for a caller | **Pass** | Booked at once, pays at pickup; out-of-date price corrected |
| Same caller booking sent twice at the same moment | **Fail** | 2 bookings made, expected 1 (problem 11) |
| Customer refused, or ID photo unclear | **Pass** | Refused with a reason; gear freed; reason sent. A refusal without a reason is not allowed |
| Rejected bank slip ("Money not found") | **Pass** | Booking stays, rental is owed again and is taken at pickup |
| Expired payment | **Pass** | Booking expires and gear is free. The customer is not told (problem 19) |
| No show | **Pass** | Refused before pickup time, allowed after. The customer is not told (problem 19) |
| Cancellation by customer and by us | **Pass** | Right refund, gear freed |
| Extension | **Pass** | 1 to 3 days on Rs 5,000: 13,500 in total, 8,500 more; refused when the next customer needs it |
| Early return, late return, part return | **Pass** | Booking stays open until every item is back |
| Damaged item | **Pass** | Charged as its own payment line, separate from the late fee |

### Dates and availability

| Test | Result | What happened |
|---|---|---|
| Same day, past, closed day, outside notice time | **Pass** | Refused with a message. Caller bookings may be the same day |
| Outside opening hours | **Pass** | All places are open 24 hours; times off the half hour are refused |
| Beyond the furthest date | **Pass** | 90 days allowed, 91 refused |
| Month end, year end, 29 February | **Pass** | Right number of days |
| Phone in another time zone | **Partly works** | All date rules gave the same result with the computer set to New York and Auckland. Not checked on a real phone |
| Preparation gap | **Pass** | Pickup exactly 2 hours after: allowed. 1 minute earlier: refused by the database |
| 20 people book the last unit together | **Pass** | Exactly one got it. The test database handles requests one at a time, so the live one still needs this checked on the Mac |
| Hold expires during checkout or payment | **Pass** | Refused with a message; gear free even before the hourly job runs |
| Payment slip after the hold expired and the gear is gone | **Fail** | Customer gets an error, staff are not told (problem 9) |
| Slip after the hold expired, gear still free | **Pass** | Booked and paid |
| Overdue gear with a next booking | **Pass** | Owner alerted, naming both bookings |
| Only unit reported lost while booked for later | **Fail** | Owner not warned on Today (problem 12) |
| Maintenance clash with a booking | **Pass** | Refused, naming the booking |
| Quantity higher than stock | **Pass** | Refused. The wording says "just booked by someone else", which is not true |
| Dates changed on a booking with a kit, own discounts or a coupon | **Fail** | Wrong price (problem 6) |
| Dates changed with items in the cart | **Pass** | New price shown |

### Prices

| Test | Result | What happened |
|---|---|---|
| 5 hours, 28 hours, 28 h 1 min | **Pass** | 10,000 / 10,000 / 20,000 |
| 3 days, 6 days, 7 days | **Pass** | 27,000 / 52,500 / 52,500 |
| Advance for 6 days at 30% | **Pass** | 52,500 x 30% = 15,750, rounded up to 15,800. The advance is switched off now |
| Late 4 h, 4 h 1 min, 8 h 1 min, 24 h 1 min, 36 h 1 min, 60 h 1 min | **Pass** | 0 / 5,000 / 20,000 / 30,000 / 40,000 / 50,000 |
| First late line (up to 4 hours, Rs 200) | **Fail** | Can never be charged, because 4 hours are free (problem 14) |
| Cancel over 48 h, exactly 48 h, under 24 h | **Pass** | 100% / 50% / 0% |
| Cancel exactly 24 h before | **Fail** | 0%, you wrote half (problem 13) |
| Three real products at 1, 3, 6 and 7 days | **Pass** | EOS R6: 9,500 / 25,650 / 49,875 / 49,875. Battery: 400 / 1,080 / 2,100 / 2,100. test camera: 2,000 / 5,400 / 10,500 / 10,500 |
| Price edited in the browser | **Pass** | The server works out its own price |
| Price changed while in the cart | **Pass** | New price shown on Review, but nothing says it changed |
| Coupon misused | **Pass** | Expired, made-up and last-use race all handled |
| Discount larger than the total | **Pass** | Refused; a coupon stops at Rs 0 |
| Old bookings keep their old prices | **Pass** | Yes |
| Old bookings keep their old cancellation rule | **Fail** | No (problem 8) |
| Deposits never count as income | **Pass** | Report total equals the payment records |

### Payments

| Test | Result | What happened |
|---|---|---|
| Fast double tap on one phone (Cancel booking) | **Pass** | Two requests went out, one refund recorded |
| Same slip sent from two tabs at once | **Fail** | Paid twice in the records (problem 2) |
| Cancel from two tabs at once | **Fail** | Two refunds owed (problem 3) |
| Paid booking shortened | **Fail** | Money owed back is not recorded (problem 7) |
| Payment page closed (card payment) | **Not built** | Cards are switched off |
| PayHere notice repeated, fake or wrong amount | **Pass** | Test keys only. Repeated: counted once. Fake: refused. Wrong amount: not confirmed, owner told |
| Huge slip, wrong file type, another booking's slip | **Pass** | Refused |
| A file that is not a photo but is named .jpg | **Fail** | Accepted, and the booking counts as paid (problem 15) |
| Partial refund | **Pass** | 50% rule and deposit part refund are right |
| Damage charge higher than the deposit | **Pass** | 45,000 with no deposit: charged in full |

### Forms and accounts

| Test | Result | What happened |
|---|---|---|
| Empty, very long, Sinhala, Tamil and emoji text | **Pass** | Saved exactly as typed, or refused with a clear message |
| Sinhala or Tamil name on the signed agreement | **Fail** | Printed as "?????" (problem 10) |
| Spaces around the email; 0767003456 and +94767003456 | **Pass** | Cleaned; one customer |
| Customer login code | **Not built** | Your decision: no customer login |
| Admin sign-in code wrong, expired, reused | **Not tested** | The sign-in service is only imitated in the test copy. Test it on the real site (section 6) |
| Back or refresh after sending, two tabs | **Pass** | One booking |
| Lost connection on "Your details" | **Fail** | Page is replaced by an error; name and email are lost (problem 16) |
| Server problem during pickup | **Pass** | File storage failed, then tried again: picked up and paid once |
| App switch | **Not tested** | Needs a real phone |
| HEIC and rotated photos | **Not tested** | Needs a real iPhone. The server refuses HEIC files if the phone does not convert them |

### Security and privacy

| Test | Result | What happened |
|---|---|---|
| Customer A opens customer B's booking or slip by code | **Pass** | Nothing shown |
| New customer types another customer's email | **Fail** | Booked under the other person (problem 1) |
| Booking code without the link | **Pass** | Opens nothing |
| Owner pages and direct requests as 6 kinds of person | **Pass** | All refused as they should be; the database did not change after 107 direct tries |
| ID links expire | **Not tested** | Set to 5 minutes, but file storage is imitated in the test copy |
| ID views are logged; staff cannot see ID photos later | **Pass** | One log line per view |
| ID deletion after 90 days | **Pass** | Kept before, deleted after, files gone |
| No secret keys in the browser | **Pass** | None found |

### Pickup, return and QR

| Test | Result | What happened |
|---|---|---|
| Wrong model, other unit of the same model, scanned twice | **Pass** | Refused, swap offered, "already scanned" |
| Unit with another customer, in maintenance, lost | **Pass** | Warning shown; lost item alerts the owner |
| Replaced label, typed code, foreign QR | **Pass** | Old label refused, typed code works, foreign code refused |
| Camera refused | **Not tested** | Needs a real phone |
| A scan never changes a booking's status | **Pass** | Confirmed; scan history cannot be edited |
| Signed-out scan | **Pass** | Only "belongs to Camera For You" and contact details |
| Two staff finish the same pickup at once | **Fail** | Rental recorded twice (problem 4) |
| Two staff finish the same return at once | **Fail** | Late fee and damage recorded twice (problem 5) |
| Missing item | **Pass** | Named, booking stays open |

### Messages

| Test | Result | What happened |
|---|---|---|
| Email and WhatsApp wording: name, dates, amounts, link | **Pass** | English checked for the messages sent in the tests; two small wording faults (problem 21) |
| Sinhala messages | **Not built** | Your decision: after launch |
| No WhatsApp without consent or after STOP | **Pass** | Waiting messages are dropped; email goes on |
| Once per event | **Fail** | Two emails when a booking or pickup is sent twice at once (problems 4 and 18) |
| None for cancelled bookings; reminders 8 am to 9 pm | **Pass** | Checked at 10 am and 10 pm |
| Reminder while email is failing | **Partly works** | Tried again every hour, one "failed" line each time |
| Failed email never blocks anything | **Pass** | Every email failed in this audit and nothing stopped |
| Email really arriving | **Not tested** | Your email domain is not connected yet |

### Admin and content

| Test | Result | What happened |
|---|---|---|
| Searches, filters, reports, export | **Pass** | No errors, also with odd text |
| Import | **Partly works** | A wrong file is refused with reasons. A full import was not tried |
| Archive | **Pass** | Future booking kept |
| Settings | **Partly works** | Bad values refused, but an impossible closed date is accepted if sent directly (problem 20) |
| Report totals match payment records | **Pass** | 314,200 = 144,500 + 172,200 - 2,500 |
| Gear with no photo, long name, no units, hidden while in a cart | **Pass** | All handled |
| Unapproved photos | **Partly works** | Not shown on the site. By design their folder is public, so someone with the exact hidden address could open one |
| Photo credit shown | **Not tested** | The test copy holds no approved library photo |

### Screens and access

| Test | Result | What happened |
|---|---|---|
| Customer pages at 320, 360, 390, 430, 768, 1024, 1440 and landscape | **Pass** | 24 pages, no sideways scrolling, buttons at least 44px |
| Admin pages at the same widths | **Partly works** | 31 pages. Clean from 360px; too wide at 320px (problem 17). Admin was not measured in landscape |
| Text at 200% | **Partly works** | Late booking page, Today, Bookings and Return become too wide (problem 17) |
| Colour contrast | **Pass** | No text below the limit, light and dark |
| Screen reader labels | **Pass** | Every visible button and field has a name |
| Keyboard only | **Partly works** | Skip link and order are right and the dates window takes the focus. A full booking by keyboard was not tried |
| Slow 4G | **Partly works** | About 161 KB of code on a customer page (limit 170). Loading time not measured |
| Loading, empty, error and success states | **Partly works** | Empty search, missing page, error and booked screens are clear. Not every screen was forced into every state |
| Type sizes match between pages | **Pass** | Page titles are the same on every page within each app |
| Chrome Android, Safari iPhone, Samsung Internet, Instagram, Facebook, TikTok | **Not tested** | Only one desktop browser at phone sizes was used |
| Sinhala screens | **Not built** | Your decision: after launch |

### Recovery

| Test | Result | What happened |
|---|---|---|
| Backup can be restored | **Pass** | Every table saved, emptied and put back in the test database, every row identical. There is no ready-made restore command |
| Errors are recorded | **Pass** | Shown in Settings, Errors |
| You are alerted by email when something fails | **Not tested** | Needs the real email service |


## 6. What you must test on real phones

Use the test website link, not the live site. Do steps 1 to 6 on an Android phone and on an iPhone.

1. Open the link in Chrome (Android) or Safari (iPhone). Book one item. Check that nothing jumps or hides behind the bottom bar.
2. Halfway through "Your details", open another app for a minute, then come back.
3. Upload a bank slip photo taken upright, and one taken sideways.
4. Open the link from inside Instagram, Facebook and TikTok, and book.
5. In admin, tap **Scan**, then **Start camera**. Refuse the camera once and check that **Type code** still works. Then allow it and scan a TEST label.
6. Do one pickup with a signature, and one return.
7. Sign out, then sign in with a wrong 6-digit code, then with an old one. Both must be refused.
8. Repeat step 1 in Samsung Internet.
9. After cameraforyou.lk is connected to email, book with your own email and check that it arrives.

## 7. Your decisions

1. **Free late hours:** 4 (Settings) or 2 (documents)? With 4, a late customer can use the whole 2-hour gap and still pay nothing.
2. **First late price:** Rs 200 (Settings) or Rs 500 (documents)? It only works if fewer than 4 hours are free.
3. **Exactly 24 hours before pickup:** half back, as you wrote, or nothing?
4. **Advance, if you switch it on:** 30% (documents) or 100% (Settings)?
5. **Kit price:** the wedding kit costs Rs 1,000 more than its two items. Is that right?
6. **"test camera" and "Test camer 2":** hide them? Customers can book them now.
7. **Rental terms:** the published draft still describes the old daily late fee. The new wording waits for you.
8. **Expired and no-show bookings:** tell the customer?
9. **Any phone number opens that person's bookings** (you accepted this on 24 December). Problem 1 makes it riskier. Keep it after problem 1 is fixed?
