# UX audit: Camera For You

23 December 2026. The audit came first; the owner then said "start all the fixes", in one commit.

# Result: what was fixed

**All 58 findings (C1 to C27, A1 to A31) are fixed**, with the notes below. Steps, their order, booking statuses, prices, page addresses and the database did not change. The five questions for the owner are answered at the end of this part.

## Fixed, but not exactly as first written

| ID | Difference |
| --- | --- |
| C9, A18 | At double-size text on a 360px phone, the pages checked fit the screen. The words in the bottom menu grow only a little, so they stay inside it |
| A17 | QR labels has branch groups and "Select all" for each, and Print stays in view. No search field was added |
| A19 | If the database does not answer, the real admin shows "Something went wrong. Try again". No admin page is shown until the sign-in is checked |
| A21 | The code box closes after a good scan. Without a camera it stays open, because then every code is typed |
| A5 | After the fixes the owner chose to fold "New features" too. It is now the last section of Settings, called "Features on or off" (second commit) |
| A28 | "Deposit accepted as" is hidden while deposits are off, but only once it is confirmed: the launch checklist still needs it confirmed |
| A29 | Gear finder, Reviews, Unit and Staff use two columns on a computer. A group with one review leaves the other half empty |

## Your five answers

| Question | Answer | Done |
| --- | --- | --- |
| Require at least one pickup or return photo? | No | Photos stay optional |
| Ask "Is this the right picture?" before a slip is sent? | No | Not added |
| Skip the Deposit step while deposits are off? | No | The step stays and is now called "Payment" |
| May an overdue customer ask online to keep the gear longer? | Yes | "Need it longer?" is near the top of their booking page |
| Show an overdue customer the late fee so far? | Yes | Shown under the heading, from the same late-fee rule staff use |

## How the fixes were checked

- Every customer and admin page opened again at 360, 768 and 1440px in the test copy: no sideways scrolling and no page errors. The changed pages were then looked at next to the audit: phone and computer pages one by one, tablet pages by sample (cart, booking, product, Today, Bookings, Settings, slip check, gear form, pickup).
- In the test copy, from start to finish: one full booking with a bank slip (phone), pickup (phone and computer) and return (phone and tablet). Same steps, same order, same statuses.
- Type check, code check, all unit tests and a full production build pass.
- **The admin was seen only as samples,** in the test copy with made-up data. The real admin was not opened, and nothing was written to the live database.
- The tests that write to the live database were not run.
- Not checked: real phones, the real camera, the real Netlify site, and the points under "What I could not test".

## How to undo

Everything is in one commit called "UX audit fixes", except the folded "Features on or off" section (A5) and the Back link on Change password, which are in a small second commit. To go back to the old version, undo the second commit first, then this one. No database change needs undoing.

---

# The audit, as first written

Written before the fixes. No code, database, price or live booking was changed for it.

## How this was checked

- **Where:** a separate copy of the project on this computer, with its own empty database filled with made-up customers, gear and 25 bookings in every state. The copy uses the same code as the site.
- **Admin was seen only as samples.** I cannot sign in to the real admin, so every admin screen below was opened in that copy with made-up data. Customer screens were opened in the same copy.
- **Sizes:** phone (360px), tablet (768px) and computer (1440px). 34 customer screens and 32 admin screens, plus the steps in between.
- **Tasks completed from start to finish in the copy:**

| Task | Size | Result |
| --- | --- | --- |
| Choose dates, select gear, pay by bank transfer, upload slip | Phone | Finished. Stuck point: C1 |
| Known customer books, pays at pickup | Computer | Finished |
| New customer fills in details, reaches Review | Phone | Reached Review. Stuck point: C1 |
| Pickup, all 5 steps, item code typed by hand | Phone | Finished. Stuck point: A1 |
| Return, all 5 steps, item code typed by hand | Phone | Finished. Stuck points: A8, A9 |
| Approve a request, confirm a bank slip, find a booking | Phone | Worked |
| Add a product | Phone | Error messages checked. Not saved to the end |

**Severity:** 4 = blocks the task, 3 = major, 2 = minor, 1 = cosmetic.
**Effort:** S = up to about an hour, M = a few hours, L = a day or more (rough size for comparison).

---

## The 5 most serious problems: customer website

1. **The main button on Review can seem broken (C1).** If a customer taps "Choose when to pay" before choosing, nothing visible happens. The message appears about 300px below the bottom of a phone screen. This is the last step before a booking.
2. **The pickup place disappears (C2).** Each place has its own gear, but on a computer the place is not shown in the header, gear list, product or kit panel. On a phone it is missing from the product and kit price panels. Someone can choose Galle gear while thinking of Moratuwa.
3. **On a computer, booking pages use one narrow strip (C3).** Cart, checkout and booking status sit in a column about 530px wide on a 1440px screen. The price and the main button are pushed below the first screen while both sides stay empty.
4. **The booking page puts other things before what the customer must do (C4, C5).** "Keep your booking link" comes before the bank details when payment is due. When a return is overdue, a WhatsApp sign-up card comes first, and nothing says what to do.
5. **The round WhatsApp button covers important things (C6).** On a phone it sits on top of the Copy button for the bank amount, and on gear prices.

## The 5 most serious problems: admin

1. **Pickup and other counter steps refuse without saying why (A1).** Tapping Next too early shows the reason about 200px below the visible screen. At a busy counter it looks frozen.
2. **Edit gear is wider than the phone (A2).** The page is 80px too wide, so Remove, some fields and Save are cut off.
3. **"Swap unit" offers gear that cannot be used (A3).** It lists units from other branches, already picked, without naming the branch. The system then always refuses them.
4. **Returned gear waiting for its check is easy to forget (A4).** "Back, to check" is not on Today, and in Bookings it sits under "Ended in the last 30 days".
5. **Long pages hide the important parts (A5, A6).** Settings is almost 16 phone screens, with bank details near the end. On a booking, Cancel comes before dates and gear, and the customer's phone number is about two screens down, even when the gear is overdue.

---

## Findings: customer website

| ID | Page | Size | Problem | What it does to people | Sev. | Fix | Effort |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C1 | Review | Phone | Message for a missing choice (when to pay, terms) appears below the screen | Customer thinks the button is broken and may leave | 4 | Move to the missing choice and show the message there, as the Details form already does | S |
| C2 | Header, gear list, product, kit | All | Chosen pickup place missing (computer: everywhere; phone: price panels) | Books from the wrong place | 3 | Show place with the dates in every date button and price panel | S |
| C3 | Cart, checkout, booking status | Computer, tablet | One narrow column; summary and button below the first screen | Extra scrolling, total not visible | 3 | Two columns: content left, price and main button right and always visible. Phone unchanged | M |
| C4 | Booking: pay by bank | Phone | "Keep your booking link" comes before the bank details | Payment details start near the bottom of the first screen | 3 | Payment card first, link card after it | S |
| C5 | Booking: overdue | All | WhatsApp sign-up first; no instruction, no call or place near the top; "Need it longer?" is the only action and it is at the bottom | Customer does not know what to do; gear stays out | 3 | Under the heading: due time, return place, Call and the existing "Need it longer?" | M |
| C6 | Most pages | Phone | Floating WhatsApp button covers Copy, prices and "Browse gear" | Wrong taps, hidden prices | 3 | Keep the button, but hide it where the page already has a WhatsApp button, and keep it off prices and Copy | M |
| C7 | Booking status | All | When our database does not answer, a real booking shows "Booking not found" | A customer who paid thinks the booking is lost | 3 | Show the normal "Something went wrong, your booking is safe" page | S |
| C8 | Cart | All | Gear that is not free is still counted in the total; the reason Continue is missing is at the very bottom | Wrong total, stuck customer | 3 | Leave it out of the total with a clear line; put the reason beside the missing button | M |
| C9 | Whole site | Phone, text at 200% | Page becomes 107 to 213px too wide; headings and buttons are cut | People who use large text cannot read or reach everything | 3 | Let the header, filters and title rows wrap | M |
| C10 | Gear list | Phone | About 400px of controls before the first card; search is in the header and again on the page | Few items visible, slow to browse | 3 | Put search, Filters and Sort in one row | M |
| C11 | Product | Phone, computer | On a phone, price and availability start at about 530px. On a computer, name and price are below the photo at about 730px, while the right side is empty under the panel | Key facts are late | 3 | Smaller photo area; name and price at the top of the right column on a computer | M |
| C12 | Kits | All | No bar with dates and place, unlike Gear, Finder and Cart | Prices with no dates beside them | 2 | Use the same date bar | S |
| C13 | Product, not free | Phone, computer | Similar gear is squeezed inside the price panel | Hard to compare alternatives | 2 | Give similar gear its own row under the panel | M |
| C14 | Gear list | All | Cards have uneven heights; "for 2 days" breaks over two lines; before dates every card repeats "Choose dates to see availability" | Harder to scan | 2 | Fixed line for total; say it once above the list | S |
| C15 | Cart, Review, booking | All | "Rental total" and "Rental: pay now or at pickup" show the same number twice | Looks like two charges | 2 | One line when both are equal. Keep them separate when deposits or part payments apply | S |
| C16 | Booking: cancelled | All | Refund is not mentioned at the top | Customer worries and calls | 2 | Say the refund amount and state under the heading | S |
| C17 | Booking: pay by bank | Phone | Account name, bank and branch have no Copy button, but amount and account number do | Typing mistakes | 2 | Same Copy button on every line | S |
| C18 | Booking status | Phone | Bottom menu highlights nothing | Lost sense of place | 2 | Highlight "Booking" | S |
| C19 | Booking: ready to collect | All | The counter QR code is far down | Customer searches for it at the counter | 2 | Move it above the gear and price cards | S |
| C20 | Booking status | All | WhatsApp appears up to 4 times | Noise around the real action | 2 | One WhatsApp action in the page, one in the footer | S |
| C21 | Account | Phone | For a known customer it shows Full name "–", Email "Not given" and WhatsApp updates "No", even though the shop has them | Customer thinks their details are lost | 2 | Show only what this phone knows, with one short explanation | S |
| C22 | Saved gear, empty pages | All | Saved gear repeats a section of Account and has no back arrow; empty pages come in three styles | Feels unfinished | 2 | One empty-page style; add the back link | S |
| C23 | All pages | Phone | The full black footer (about 470px) is also shown in checkout | Leads away from finishing | 2 | Short footer in checkout: phone, WhatsApp and terms | S |
| C24 | Cart | All | "You may need" has no visible Add button; a dead minus button sits beside Remove | Extras are missed | 2 | Show Add; hide minus at quantity 1 | S |
| C25 | Product | Phone | "If it gets damaged" and "Read the rental terms" look like empty boxes with no arrow | Nobody opens them | 2 | Add the arrow used in "What's happened" | S |
| C26 | Home | All | "Find us" repeats the footer's "Visit us"; popular gear leaves 2 empty places on a computer | Repeated content | 1 | One place for branch details; complete rows only | S |
| C27 | Product, kits | All | "1 / 1" counter for a single photo; kit parts with no photo leave a gap | Looks unfinished | 1 | Hide the counter for one photo; show the gear name in the gap | S |

## Findings: admin

| ID | Page | Size | Problem | What it does to staff | Sev. | Fix | Effort |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | Pickup and return steps | Phone | The reason a step is refused appears below the visible screen | Looks frozen in front of a customer | 4 | Show the message just above the Next button, which is always visible | S |
| A2 | Edit gear | Phone | 80px too wide; Remove, fields and Save cut off | Editing on a phone is very hard | 4 | Let the photo row wrap | S |
| A3 | Booking, Swap unit | All | Offers units from other branches, first one already chosen, no branch named; always refused | Staff try something that can never work | 3 | List only units at the booking's branch; keep it closed until "Swap unit" is tapped | S |
| A4 | Today, Bookings | All | Gear "Back, to check" is missing from Today and filed under "Ended" | Gear is never put back on rent | 3 | Show it under "Needs you" on Today and in its own Bookings group | S |
| A5 | Settings | All | 15.7 phone screens (7.9 on a computer); jump links come after 3 screens; bank details and launch checklist are near the end | Slow; settings hard to find | 3 | Jump links at the very top; group sections and fold them, each with a one-line summary. "New features" stays on this page | M |
| A6 | Booking | All | "Cancel booking" comes before dates and gear; Call is about 1,500px down on a phone; notes at the end | Wrong things first, danger of a wrong tap | 3 | Order: status and main action, customer with Call, dates and gear, money, notes, history, Cancel last | M |
| A7 | Today | All | The same booking appears again for each WhatsApp job; order is by pickup date, not urgency; an overdue booking has no Call button | Long list, urgent things mixed in | 3 | One row per booking; overdue first, then slips and requests, then refunds, then messages; add the existing Call link to overdue rows | M |
| A8 | Return, step 1 | All | Red "Missing: …" and "Finish part return" are shown before anything is scanned | Looks like an error; easy to finish a part return by mistake | 3 | Say "Still to scan" in a neutral colour. Turn red only when finishing with items missing | S |
| A9 | Return, all steps | All | Deposits are off, but there is a "Deposit" step, a "Save and settle deposit" button and a "deposit settled" message | Staff look for a deposit that does not exist | 2 | Use neutral words when there is no deposit ("Payment", "Finish return"). Steps stay the same | S |
| A10 | Pickup, return | Computer | One very wide column; no booking summary | Wasted width; staff go back to check facts | 3 | Step on the left; customer, gear, dates and money on the right | M |
| A11 | Bookings list | All | "Booked" mixes overdue, with customer and booked; only an unnamed pickup date; no return date, place, gear or paid state | Must open each booking | 3 | Split into Overdue, With customer and Booked. Show the date that matters ("Return …"), place and unpaid amount. Computer: use table columns | M |
| A12 | Bookings | All | "Needs you: Nothing waiting for you" while Today showed 8 | Two screens disagree | 3 | Use the same rule on both, or rename this group "Requests and slips" | S |
| A13 | Slip check | Computer | Slip picture is about 840px high and pushes "Money arrived" below the screen | Scrolling between slip and button | 2 | Picture beside the amount and buttons; click to enlarge | S |
| A14 | Edit and add gear | Computer | 5.8 screens in one wide column; Save only at the bottom; Published at the very end | Slow; people forget to publish or save | 3 | Two columns; Save and Published always visible on the right | M |
| A15 | Add gear | All | A message says "Too small: expected string to have >=2 characters" | Not understandable | 3 | "Enter the gear name" | S |
| A16 | Calendar | Phone | 5.3 screens because every free unit is listed; "Only gear with bookings" is off | Bookings are hard to find | 3 | Turn it on by default on a phone; one compact row of date controls | S |
| A17 | QR labels | All | Print is 5 to 6 screens down; no search | Hard to print one label | 3 | Keep Print visible at the bottom; add branch groups and "Select all" per group | M |
| A18 | Today, Bookings, pickup | Phone, text at 200% | Page 323px too wide; names show one letter per line | Unusable with large text | 3 | Put the button under the text when there is no room | M |
| A19 | All admin | All | If the database does not answer, staff are sent to the sign-in page | Staff think they were signed out and keep trying passwords | 2 | Show "Can't load. Try again" | S |
| A20 | Pickup, step 5 | Phone | Heading, steps and notices leave only half of the signing box visible | Customer signs in a cut box | 2 | Shorter heading area in the steps; show the "Saved on this phone" note once | S |
| A21 | Scan steps | Phone | After typing a code, the empty field stays open and pushes the gear list down | Hard to see what is left | 2 | Close the field after a good code; keep "1 of 3 scanned" visible | S |
| A22 | Menu | Computer | Five tabs with lots of free space, while Gear and 13 other pages are hidden in More | Extra clicks every day | 3 | Show the main pages in the computer menu (see below) | M |
| A23 | Menu | All | Nothing is highlighted on Staff and Notifications. Some pages have a Back link and others do not | Lost sense of place | 2 | Highlight More there; same Back link on every page under More | S |
| A24 | Booking | All | "Paid" is repeated 4 times; Money and Payments are separate cards; two pink buttons when an extension is waiting | Too much to read, unclear first action | 2 | One money card; one pink button | M |
| A25 | Booking, cancel box | All | Closed with a bare ✕; "Cancel and refund in full" even when nothing was paid | Unclear | 2 | "Keep booking" button; "Cancel booking" when nothing was paid | S |
| A26 | Requests | All | Status "Check ID" is left over from online ID checks, which were removed | Staff look for an ID that is not there | 2 | Rename to "To approve" | S |
| A27 | Reports | All | "Busy gear" lists items rented 0 times; Deposits held is shown while deposits are off | Noise | 2 | Hide zero lines and deposit sections while off | S |
| A28 | Settings | All | "Discount %" label on Advance payment; card payment switch is a tick box labelled "Off"; deposit choices shown while deposits are off | Wrong settings by mistake | 3 | Correct labels; use the normal switch; hide deposit choices while off | S |
| A29 | Finder, Reviews, Unit, Staff | Computer | Long repeated blocks or mostly empty wide cards | More scrolling | 2 | Two columns; coloured status on Unit bookings, as everywhere else | M |
| A30 | Pickup, blocks | All | "ID number (optional) (optional)" and "Repair cost (optional) (optional)" | Looks careless | 1 | Remove one | S |
| A31 | Approve request | All | After approving, only the small status changes, with no message | Unsure if it worked | 2 | Same green message as after pickup | S |

---

## Menu structure

### Customer website

| Now | Recommended |
| --- | --- |
| Computer: Gear, Kits, Help me choose, Booking, Account, dates (no place) | Same items and order. Dates button also shows the **place** |
| Phone bottom: Home, Gear, Booking, Account | Same. "Booking" is highlighted on a booking page too |
| Phone menu: same links plus call and WhatsApp | Same |
| Saved gear: its own page and a section in Account | Account shows the first few with "See all" |

The customer menu is already short and clear. Only labels and highlighting need work.

### Admin

| Now | Recommended |
| --- | --- |
| **Phone:** Today, Calendar, Scan, Bookings, More | **Phone: no change** |
| **Computer:** the same 5 tabs | **Computer:** Today, Bookings, Calendar, Scan, Gear, Reports, More |
| **More, Work with gear:** Prepare, Stock check, Move, QR labels | **Gear:** Gear, Kits, QR labels, Stock check, Move, Prepare |
| **More, Gear and offers:** Gear, Kits, Coupons, Finder | **Customers and offers:** Coupons, Reviews, Gear finder, Messages |
| **More, Business:** Reviews, Reports | **Business:** Reports, Policies |
| **More, Settings:** Settings, Staff, Password, Theme. Messages, Policies and Errors are not listed in More | **Shop settings:** Settings, Staff, Website errors. **My account:** Password, Theme |

Page addresses stay the same. Prepare, Stock check and Move also stay inside Scan, because that is where staff use them.

## Things that have more than one version

| What | Versions now | Keep |
| --- | --- | --- |
| Time | "7:00 am", "7am", "at 9:00 am" | **9:00 am** everywhere |
| Midnight | "12am" | **12:00 am (midnight)** where a return is due |
| Where gear is kept | Place, branch, location | Customers: **pickup place**. Admin: **branch** |
| Visible to customers | Published, On the site, Show on the site | **On the site** |
| Money received | Confirmed, Received, Paid | **Paid** |
| Request waiting | Check ID, review, request | **To approve** |
| Error page in admin | Errors, Website errors | **Website errors** |
| Message texts | Messages, Email wording | **Messages** |
| Adding a photo | Camera/Gallery, Take photo, Add photo | **Take photo** and **Choose photo** |
| Search button | Icon on a phone, word on a computer | **Icon inside the field** on both |
| Empty page | Three styles | **Icon, one sentence, one button below** |
| Folding boxes | With and without an arrow | **With arrow** |
| Missed pickup label | Wide red label, unlike other rows | **Normal small status tag**, with the time as text |
| Clock icon | Also on "Owner" and "Switched off" | **Only for waiting** |

## Flow questions for you to decide

These would change steps or rules, so they will **not** be fixed unless you ask.

1. **Pickup and return photos can be skipped.** Staff can press Next with 0 photos. Should at least one photo per item be required?
2. **A slip is sent as soon as a file is chosen,** and the booking becomes "Booked". There is no "Is this the right picture?" step. Add one?
3. **The "Deposit" step stays in returns while deposits are off.** I can only rename it. Should it be skipped?
4. **Late customers can still ask to keep gear longer.** Should an overdue customer do that online, or only by phone?
5. **Late fee before return.** Should an overdue customer see the late fee so far on their booking page?

## What works well: do not touch

- The date picker: place first, clear days, times, and one button with the number of days
- Price lines: each item, days, discount and total, with rental and payments kept apart
- Checkout: phone number first, known customers go straight to Review, clear messages in the Details form
- The bank payment card with Copy buttons and a time limit
- Booking status colours with an icon and a word, the same everywhere
- The scan result sheet: large, green, "Scan next"
- Pickup and return with the main button always at the thumb
- Tap sizes: practically every button is at least 44px
- No sideways scrolling at normal text size, except Edit gear (A2)
- Keyboard: the first 26 stops on the gear list all had a visible outline
- Dark mode on the five screens checked, loading placeholders on the gear list, and the general error page
- "3 more aren't free. Show them", and Back links that name where they go
- The notifications page, booking search by code, name, phone or gear, and the New features section in Settings

## What I could not test

- **The real admin, signed in.** Samples only, as explained at the top. Your real lists may be longer or shorter
- Real phones, real camera scanning, and a real finger signature
- Opening the site inside Instagram, Facebook or TikTok
- Real emails, WhatsApp messages, and the PDF agreement as the customer receives it
- Screen readers (software that reads the page aloud), and a full colour contrast measurement
- Speed on a slow mobile connection, and losing the connection in the middle of a pickup
- Click-through of pickup and return on tablet and computer. Those pages were only looked at, not completed
- Saving a new product to the end, and every possible error message
- Sinhala and Tamil, which come after launch

## Suggested order for Step 2

1. **Quick, serious fixes:** C1, C2, C4, C7, then A1, A2, A3, A4
2. **Customer website:** shared parts (C3, C6, C9, C12), then single pages. Stop for your OK
3. **Admin:** shared parts (A10, A18, A22, A23), then Today, Bookings, booking page, Settings, gear form
