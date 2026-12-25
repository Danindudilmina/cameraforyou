# Build prompt: cameraforyou.lk

You are a senior product engineer working with a UX architect's specification. Build a camera rental website with a catalogue, live availability, online reservations and an admin system for **Camera For You**, a new rental business in Moratuwa, Sri Lanka.

**Most customers will use mobile phones. Design, build and test every screen for a 360px wide phone first, then adapt it to tablet and desktop.** If a choice helps desktop but makes the phone version worse, choose the phone. Section 3A is the most important design section.

Read this whole document before writing code. If two parts disagree, stop and ask me. Then:

1. Look at the two images in `/brand`: `profile.jpg` (camera icon) and `cover.jpg` (wordmark, icon and tagline). They are the approved brand. Section 3 was written from them.
2. Save the lasting rules from this document in `CLAUDE.md`, and save this document as `docs/spec.md`.
3. Show me a short plan for Phase 1, then build one phase at a time (section 14). Stop after each phase, tell me what to test, and wait for my go-ahead.

I am not a developer. Explain things in plain English, and give exact click-by-click steps whenever I must do something myself.

---

## 1. Business facts

| Item | Value |
|---|---|
| Name | Camera For You (short form: CFY) |
| Tagline | **Capture it your way.** |
| Idea | The customer is at the centre of the lens: the logo is a camera with "you" inside the lens. Never use hearts. |
| Rents | Cameras, lenses, flashes, batteries and accessories |
| Location | Moratuwa now. A Galle partner pickup point joins in month 4. |
| Phone / WhatsApp | 076 700 3456 (+94 76 700 3456) |
| Email | cameraforyou.lk@gmail.com |
| Website | https://cameraforyou.lk |
| Social | @cameraforyou.lk on Instagram and TikTok; "Camera For You – Sri Lanka" on Facebook |
| Currency | LKR, shown as `Rs 4,500` with no cents |
| Time zone | Asia/Colombo for every date and time |

"Studio For You" (a bookable shoot space) is a long-term plan. Do not build it, but do not name things in a way that blocks it.

## 2. Who uses it

| Person | Situation | What they need |
|---|---|---|
| Hobbyist or student | On a phone, comparing prices, nervous about deposits | Full cost up front, simple words |
| Working photographer | Needs a second body or lens for a wedding on Saturday | Is it free on my dates? Book in two minutes. Repeat last order. |
| Content creator | Does not know which camera to pick | Guidance by type of shoot, ready-made kits |
| Tourist | No NIC, has a passport, staying near Galle | Passport accepted, clear pickup point |
| Owner (admin) | Alone, on a phone, at the counter with a customer | Today's pickups and returns, fast handover, no double bookings |

**The three things the design must get right**
1. Customers choose dates early, and every page then shows availability and total price for those dates.
2. Rental fee, refundable deposit, amount due now and amount due at pickup are always shown as separate lines. No surprises at the counter.
3. The same physical item can never be booked twice for overlapping times. The database enforces this, not only the interface.

## 3. Look and feel

**Mood:** bold, simple and confident. Black, white and one strong magenta, with flat shapes and plenty of empty space, like the logo. The photos of the gear are the heroes. It should feel like a modern creative brand, not a discount electronics store.

### Logo
- **Wordmark:** `cameraforyou.` in lowercase, one word, ending with a full stop. "camera" is white on black, or black on light backgrounds. "foryou." is always magenta.
- **Icon:** flat magenta camera, a thick black ring, and a magenta lens with "you" in white.
- Redraw both as clean SVG files that match the images exactly, because the supplied files are small JPGs with a black background. Make versions for dark and light backgrounds. Show them to me beside the originals before using them.
- On light backgrounds, keep the black ring around the lens.
- Header: wordmark on every screen size. App icon, favicon and social picture: icon on black. Below 32px, leave out the word "you" because it cannot be read, and keep the lens circle.
- Tagline in capitals only as a short line beside or under the logo. In sentences, write "Capture it your way."
- Do not stretch, recolour, outline, tilt or add effects to the logo.

### Colours

| Token | Value | Use |
|---|---|---|
| `black` | `#000000` | Header, hero and footer background, matching the logo images |
| `ink` | `#141414` | Text on light backgrounds, dark cards on black |
| `magenta` | `#BF3C7E` | Brand colour taken from the logo. Main button, selected dates, focus ring, links. |
| `magenta-dark` | `#A52F6B` | Button hover and pressed |
| `magenta-light` | `#E06AA3` | Small magenta text and links on black only |
| `magenta-tint` | `#FBEAF2` | Background of the chosen date range and selected filters, with `ink` text |
| `off-white` | `#FAF8F9` | Page background |
| `surface` | `#FFFFFF` | Cards, forms |
| `line` | `#E6E1E4` | Borders |
| `muted` | `#5C565A` | Secondary text |
| `success` / `danger` / `info` | `#1E7A46` / `#B3261E` / `#1F5FA8` | Status only, always with a word or icon |

**Readability rules (measured contrast):**
- White text on magenta buttons: 5.0 to 1, passes.
- Magenta text on white or off-white: 5.0 and 4.7 to 1, passes.
- Magenta text on black: 4.2 to 1, fails for small text. Use it only for the logo, icons and headings of 24px or more. For anything smaller, use `magenta-light` (6.8 to 1).

**Balance:** about 70% light surfaces, 20% black, 10% magenta. Use one solid magenta button per view. Catalogue, product, checkout and admin pages stay light so gear and forms are easy to see; black is for the header, hero and footer.

**Magenta is not an error colour.** It sits close to red, so errors and overdue labels always use `danger` with an icon and a word. Delete and cancel buttons are outlined in `danger`, never magenta.

### Type and shape
- Headings: a slightly wide, clean grotesque close to the wordmark. Try Archivo at a wider width first. Body: a very readable sans-serif that pairs with it. Self-host both. The logo itself is always SVG, never live text. Include a matching Sinhala font (Noto Sans Sinhala is a safe choice).
- Body text 16px minimum. Prices use tabular numbers so they line up.
- Corners 8px on cards and controls. Thin borders rather than heavy shadows.
- Spacing on an 8px grid, generous white space, maximum content width 1200px.

### Signature detail: the lens ring
The thick ring around "you" in the logo is the one memorable element. Use it only to mean "this is your choice":
- in the calendar, the pickup and return days are solid magenta circles with a black ring, joined by a `magenta-tint` band
- choosing a shoot type closes a magenta ring around its round picture (about 180ms)
- the booking progress steps are small lenses that fill with magenta when done
- on the booking confirmed screen, the ring closes like a lens focusing and the tick appears in the centre, where "you" sits in the logo
- the loading indicator is the same ring turning

Product cards on hover or keyboard focus get a 2px magenta outline, not a circle. Do not scatter rings as decoration. Turn motion off when the device asks for reduced motion.

### Avoid
Gradients of any kind, neon glows, glass effects, viewfinder corner brackets, heart icons (use a bookmark for saved gear), emoji used as icons, auto-playing carousels, pop-ups, countdown pressure, fake reviews, fake "12 people viewing" messages, and invented customer numbers.

### Photos
Product images: 4:3, gear centred on an off-white background. Show a neutral placeholder with the product name if a photo is missing. Never take images from camera manufacturers or other shops.

## 3A. Mobile first (highest priority)

### Screen sizes

| Size | Width | Layout |
|---|---|---|
| Small phone | 320 to 359px | Everything still works, nothing cut off |
| **Phone (design here first)** | **360 to 639px** | One column, 16px side margins, bottom bar |
| Tablet | 640 to 1023px | Two or three columns, 24px margins |
| Desktop | 1024px and up | Full header, side filters, booking panel beside the product |

Write base styles for phones and add to them for larger screens. No page may ever scroll sideways. Wide tables become stacked rows or cards on phones.

### Phone navigation
- **Header (56px, black):** wordmark on the left; WhatsApp, search and menu icons on the right, each with a 44px touch area. It hides when scrolling down and returns when scrolling up.
- **Bottom bar (white, thin top border):** Home, Gear, Booking (with item count), Account. Icon and word for each. The current page is magenta and has a filled icon.
- **Only one bar at the bottom at a time.** On product, cart, checkout and admin handover screens, the main action bar replaces the bottom bar.
- **Menu:** full-screen black panel with large links, English / සිංහල switch, opening hours, phone and WhatsApp.
- No floating chat button, because it covers prices and buttons.

### Thumb and touch rules
- The main action sits at the bottom, full width, 52px high. One main action per screen.
- Touch targets at least 44 × 44px with 8px between them.
- Filters, sorting, dates and price details open as **bottom sheets** with a handle, title, close button and fixed action at the bottom. The phone's back button closes the sheet first and does not leave the page.
- Nothing depends on hover. Swiping is always optional; there is also a visible button.
- Leave space for the iPhone home bar and notch (safe-area insets). Use dynamic viewport height so the browser's address bar never hides a button.

### Typing on a phone
- Inputs use at least 16px text so iPhones do not zoom in.
- Show the correct keyboard: number pad for phone and codes, email keyboard for email.
- Support autofill for name, phone, email and one-time code. One field per row, label always visible above.
- When the keyboard opens, the active field and the main button remain reachable.
- Save typed details on the device as the customer goes, except ID images. A phone call or app switch must not lose the booking.
- Check a field when the customer leaves it, not on every letter. After a failed submit, scroll to the first problem and focus it.

### Opening from Instagram, Facebook and TikTok
Many customers will arrive inside these apps' own browsers. The whole booking, including photo upload and payment, must work there.
- Use full-page moves, not pop-ups or new windows, for login and payment.
- Do not require Google or Facebook login. These often fail inside app browsers.
- The private booking link must work when it is opened in a different browser.
- If a camera upload is blocked, say so and offer "Open in your browser" and "Send later from your booking page".
- Shared links show the product photo, name and price in WhatsApp.

### Photos from phones
- Buttons say "Take photo" and "Choose from gallery".
- Accept iPhone HEIC and large Android photos, correct the rotation, and reduce to about 2000px before upload. Text on the ID must remain readable.
- Show a preview, upload progress and "Retake". If the connection fails, retry without starting again.

### Mobile data and speed
Test as a mid-range Android phone on slow 4G.
- Main content visible within 2.5 seconds; taps respond within 200ms; layout shift below 0.1.
- JavaScript on public pages below 170KB compressed. Load the calendar only when it is opened.
- Home page below 800KB on first load. Use AVIF or WebP at the right size for the phone. Load images below the screen only when needed, and always reserve their space.
- No background video. Subset the fonts, and load Sinhala only when it is used.
- If the connection drops, keep the page visible with a clear "You're offline" line and a retry button. Never show old availability as if it were current.

### Phone screen layouts
Follow these for order and priority. Names and prices are examples only.

**Home**
```
+--------------------------------+
| cameraforyou.     [wa] [s] [=] |  black header
|                                |
|  Capture it                    |  black hero, white text
|  your way.          (camera)   |
|  Cameras, lenses and lighting  |
|  to rent in Moratuwa.          |
| +----------------------------+ |
| | Pickup       Sat 19 Dec 9am| |  white date panel
| | Return       Mon 21 Dec 9am| |
| | From         Moratuwa      | |
| | [   See available gear   ] | |  magenta button
| +----------------------------+ |
+--------------------------------+
| [Cameras]       [Lenses]       |  2 x 2 category tiles
| [Flash & light] [Batteries]    |
| What are you shooting?         |
| (Wedding)(Portrait)(Travel) -> |  swipe row
| Popular gear                   |
| [card]          [card]         |
| How it works   1  2  3         |
| Deposits in plain words        |
| Location, hours, map           |
+--------------------------------+
| Home    Gear   Booking  Account|
+--------------------------------+
```
The date panel and its button must be visible without scrolling on a 360 × 640 screen.

**Catalogue**
```
| cameraforyou.     [wa] [s] [=] |
| 19 Dec - 21 Dec, 2 days [Edit] |  stays at top
| All  Cameras  Lenses  Flash -> |
| [Filters (2)]      [Sort]      |
| +------------+ +------------+  |
| |   photo    | |   photo    |  |
| | Sony A7 III| | Canon R6   |  |
| | Full frame | | Full frame |  |
| | Rs 8,000   | | Rs 9,500   |  |
| | a day      | | a day      |  |
| | Rs 16,000  | | Not free   |  |
| | for 2 days | | Next: 22 Dec| |
| +------------+ +------------+  |
```
Two cards per row from 360px, one per row below that. The whole card is tappable. Show 12 products, then "Show more". Going back returns to the same place in the list.

**Product**
```
| <- Back              [save][^] |
| [     photo, swipe, 1 / 5     ]|
| Sony A7 III                    |
| Full frame, Sony E mount       |
| Rs 8,000 a day                 |
| Free on your dates             |
| [19 Dec 9am -> 21 Dec 9am]     |
| Rental, 2 days       Rs 16,000 |
| Refundable deposit   Rs 25,000 |
| What's in the box              |
| Key specs                      |
| Works with this ->             |
| If it gets damaged         v   |
+--------------------------------+
| Rs 16,000          [Add to     |  fixed action bar
| 2 days              booking]   |
+--------------------------------+
```
With no dates chosen, the button says "Choose dates" and opens the date sheet.

**Date sheet (almost full screen)**
```
| Choose your dates          [x] |
| Pickup Sat 19  ->  Return Mon 21|
|   M   T   W   T   F   S   S    |
|  14  15  16  17  18 (19) 20    |
| (21) 22  23  24  25  26  27    |
|        months scroll down      |
| Pickup time  [ 9:00 am   v ]   |
| Return time  [ 9:00 am   v ]   |
| 2 days                         |
| [        Use these dates     ] |
```
Each day is at least 44px high. Tap pickup, then return. Past and closed days are disabled. On a product page, days when it is not free are struck through, with the reason in words when tapped. Keep the calendar usable by keyboard and screen reader.

**Review and pay**
```
| <- Your booking      Step 4/4  |
| Sony A7 III                    |
| Sat 19 Dec 9am - Mon 21 Dec 9am|
| Rental, 2 days       Rs 16,000 |
| ------------------------------ |
| Pay now (30%)         Rs 4,800 |  largest number
| At pickup                      |
|   Balance            Rs 11,200 |
|   Refundable deposit Rs 25,000 |
| ( ) Bank transfer  ( ) Card    |
| [ ] I agree to the rental terms|
+--------------------------------+
| [        Pay Rs 4,800        ] |
+--------------------------------+
```
New customers see "Send booking request" and "Nothing to pay until we check your ID".

**Bank transfer:** each detail has its own Copy button (account number, amount, reference), because customers will switch to their banking app. The upload step waits for them when they return.

**Booking status:** one large status at the top, one next action, then timeline, price, map and "Message us on WhatsApp".

**Admin Today**
```
| Today, Wed 16 Dec         [+]  |
| Needs you (3)                  |
|  Check ID - Nimal P.   [Check] |
|  Slip - CFY-7K4M       [Check] |
|  Overdue 2h - CFY-3B9T [Call]  |
| Pickups (2)                    |
|  9:00  Kasun S., 3 items [Start]|
| Returns (1)                    |
|  5:00  Dilani F.        [Start]|
+--------------------------------+
| Today Calendar Bookings  More  |
+--------------------------------+
```
Tapping a phone number calls it. Handover shows one step per screen with a large button. The customer signs on a full-width signature area with Clear and Done.

### Desktop version
Use the extra space, not a stretched phone layout: header links instead of the bottom bar, filters on the left, four cards per row, booking panel beside the photos, price summary beside checkout.

### Test on these before calling anything finished
- Widths: 320, 360, 390, 430, 768, 1024 and 1440px, and phone landscape.
- Browsers: Chrome on Android, Safari on iPhone, Samsung Internet. If you can only simulate a browser, say so and tell me what to check on a real phone.
- Inside Instagram, Facebook and TikTok: give me a test link and a short list, because I must do this on my phone.
- Text enlarged to 200%, and Sinhala text, which is longer and taller than English.

## 4. Site map

**Public**
- `/` Home
- `/gear` Catalogue, and `/gear/[category]`
- `/gear/[category]/[product]` Product page
- `/kits` and `/kits/[kit]`
- `/cart` Your booking
- `/checkout`
- `/booking/[code]` Booking status
- `/how-it-works`, `/pricing-and-deposits`, `/faq`, `/about`, `/contact`
- `/terms`, `/privacy`, `/cancellation-policy`

**Customer account:** `/account` with bookings, ID verification, saved gear and details

**Admin:** `/admin` with Today, Calendar, Bookings, Gear, Kits, Customers, Payments, Reports, Content, Settings

**Header:** logo, Gear, Kits, How it works, date selector, cart, account.
**On phones:** use the header, bottom bar and menu described in section 3A.

## 5. Public pages

### Home
1. Black hero built in code in the style of the cover. Do not place `cover.jpg` itself: it is only 820 × 360 pixels and would look blurred. Headline "Capture it your way.", one short line ("Cameras, lenses and lighting to rent in Moratuwa."), the camera icon large and partly cropped at the right edge on desktop and small on phones, and the **date bar** on a white panel: pickup date and time, return date and time, pickup location, and a "See available gear" button.
2. Categories: Cameras, Lenses, Flash & lighting, Batteries & accessories.
3. "What are you shooting?": Wedding, Portrait, Travel, Video & reels, Wildlife, Events. Each opens a filtered catalogue.
4. Popular gear (chosen by admin) with price per day.
5. How it works in three steps: choose dates, verify and pay the advance, collect and shoot.
6. Deposit explained in plain words, with a link to details.
7. Location, opening hours, map link and WhatsApp.

### Catalogue
- Search accepts model names and common spellings ("sony a7iii", "a7 3", "50mm"), and tolerates small typing mistakes.
- Filters: category, brand, lens mount, sensor size, shoot type, price per day, available on my dates. Filters live in the URL so a filtered page can be shared. On phones they open as a bottom sheet that shows the result count.
- Sort: recommended, price low to high, price high to low, newest.
- **Card:** photo, name, one useful line ("Full frame, Sony E mount"), price per day, availability label.
- With dates chosen, the card also shows the total for those dates, and unavailable gear moves to the end with "Next free: 22 Dec". It is never hidden without explanation.
- With no dates chosen, show "Choose dates to see availability", not a false "Available".

### Product page
- Photo gallery with zoom, name, short description, shoot-type tags.
- **Booking panel** (right side on desktop, sticky bottom bar on phones): dates, quantity, price breakdown, refundable deposit, "Add to booking".
- Availability calendar for two months. Unavailable days are struck through as well as dimmed.
- What's in the box: battery, charger, cap, strap, bag and so on.
- Key specs in a table, then the full list collapsed.
- "Works with this": lenses with the same mount, matching batteries, memory cards. Warn if the cart holds a lens whose mount does not match the camera body, and let the customer continue.
- Replacement value and what happens if the item is damaged.
- "Ask about this on WhatsApp", pre-filled with product name, dates and page link.
- If unavailable: show the next free dates, up to three similar items, and "Tell me if it becomes free".

### Kits
Bundles such as a wedding kit or travel kit, sold at one price. A kit is available only when every item inside is available. Show what it saves compared with booking items separately.

### Help for beginners
A four-question gear finder: what are you shooting, photo or video, experience, budget per day. It suggests up to three options and says why each one fits. Use clear rules that admin can edit. Do not use AI for this.

## 6. Booking flow

**Cart → Details → Review → Done.** (Owner decision, 19 Dec 2026: no online ID step; ID is checked in person at pickup.) Show progress. The browser back button must work, and nothing typed may be lost.

1. **Cart.** One set of dates for the whole booking. Changing dates rechecks every item and names any conflict with a replacement suggestion. Suggest a memory card or spare battery only if it is missing.
2. **Details.** WhatsApp number first. A number we already know goes straight to Review. A new number also asks for full name, email (optional) and WhatsApp consent (unticked). Accept `0767003456` and `+94767003456`, and store one format. No password.
3. **Review.** Full price summary, cancellation rules in two lines, rental terms with a tick box, and **when to pay**: "Pay now by bank transfer" (the whole rental fee; confirmed and counted as paid as soon as the slip is uploaded: owner, 23 Dec 2026) or "Pay when I collect" (confirmed at once, nothing paid until pickup). No advance for at least a year (owner, 19 Dec 2026): Settings → Advance is 100%.
5. **Done.** Booking code such as `CFY-7K4M`, pickup date, map, what to bring (original ID, deposit), add-to-calendar, WhatsApp link.

### ID at pickup (owner decision, 19 Dec 2026; replaces "verify first, pay second")
- Customers never upload ID online. At pickup, staff photograph the original NIC (front and back) or passport photo page in the first pickup step; the photos go to private storage and only the owner can view them. The customer then counts as checked in person (shorter minimum notice next time).
- Customers the owner marked "approve each time" still send a request and wait for approval.

### Booking statuses

| Status | Meaning | Next |
|---|---|---|
| `held` | Checkout in progress, items held for a short time | confirmed (pay at pickup), awaiting payment (pay now), awaiting review (approve-each-time customers), expired |
| `awaiting_review` | Owner is checking the booking (approve-each-time customers only) | awaiting payment, rejected, cancelled, expired |
| `awaiting_payment` | Approved, payment due by a stated time | payment review, confirmed, expired, cancelled |
| `payment_review` | Bank slip uploaded but the gear is no longer free: staff decide | confirmed, awaiting payment, cancelled |
| `confirmed` | Rental paid, or the customer chose to pay at pickup | picked up, cancelled, no show |
| `picked_up` | Gear is with the customer | returned |
| `returned` | Gear is back, being inspected | closed |
| `closed` | Deposit settled, finished | none |
| `expired`, `rejected`, `cancelled`, `no_show` | Ended | none |

"Overdue" is not a stored status. It is worked out when a `picked_up` booking passes its return time. Allow only the moves in this table, and record who made each one and when.

### Booking status page
A private link with a long random token; the booking code alone must not open it. Show a timeline, what to do next, price summary, pickup details, and buttons to pay, upload a bank slip, request an extension or cancel. Before a cancellation is confirmed, show the exact refund.

## 7. Business rules

All of these are stored in **Settings** and editable by admin without code. The values are starting points that **I must confirm before launch**. List any I have not confirmed in the Phase 1 plan.

| Setting | Starting value |
|---|---|
| Opening hours for pickup and return | Each branch has its own hours in Settings. Confirmed 17 Dec 2026: all three branches open 24 hours, 7 days (Saturday included). Closed dates apply to every branch. A branch with no open days is hidden from customers. |
| Rental day | 24 hours from pickup time |
| Late grace period | 2 hours |
| Minimum notice, verified customer | 3 hours |
| Minimum notice, new customer | 24 hours, so there is time to check ID and pay. For anything sooner, show "Message us on WhatsApp". Admin can override. |
| Furthest booking | 90 days ahead |
| Preparation gap after each rental | 2 hours |
| Long-rental discount | 3 or more days: 10%. 7 or more days: 25%. Each product can override. |
| Advance payment | 30% of rental fee, rounded up to the next Rs 100 |
| Balance and deposit | Due at pickup |
| Checkout hold | 20 minutes |
| Request hold while ID is checked | 24 hours, or until 3 hours before pickup if sooner. If it would end while the branch is closed, it ends 2 hours after the branch next opens (still never later than 3 hours before pickup). The customer is shown this reply-by time. Confirmed 17 Dec 2026. |
| Payment window after approval | 12 hours, or until 2 hours before pickup if sooner |
| Cancellation by customer | Over 48 hours before pickup: full advance back. 24 to 48 hours: half. Under 24 hours: none. |
| Cancellation by us | Full refund (share set in Settings; the Cancellation fee switch, 26 Dec 2026, turns both cancellation rules on or off) |
| Late return | A price list set in Settings, by hours late: a fixed amount or a number of days' price (owner, 26 Dec 2026: 4 hours Rs 500, 8 hours half a day, 24 hours 2 days, 36 hours 3 days) |
| ID image deletion | 90 days after the last booking closes, unless there is an open damage or payment dispute |

### Price calculation
- Days charged = total hours ÷ 24, rounded up, after ignoring up to 2 hours of extra time. Minimum 1 day.
- Apply the discount for the number of days to the whole rental.
- **A longer rental must never cost less than a shorter one.** If the next discount level gives a lower total, charge that lower total.
- Calculate in whole rupees on the server. Never trust a price sent from the browser.
- Save the prices, discount, deposit and terms version on the booking, so later price changes do not alter old bookings.

Use these as automated tests, for an item at Rs 10,000 a day:

| Rental | Charged |
|---|---|
| 25 hours | 1 day, Rs 10,000 |
| 27 hours | 2 days, Rs 20,000 |
| 3 days | Rs 27,000 |
| 6 days | Rs 52,500 (the 7-day price, because 6 days at 10% off would be Rs 54,000) |
| 7 days | Rs 52,500 |

### Deposit
- Each product has its own refundable deposit, set by admin. Admin can lower it for a trusted customer, with a reason.
- Accept cash or bank transfer at pickup. Record the amount, method and who took it.
- Card hold is a later option. PayHere's Hold on Card must be captured within 7 days, so offer it only when pickup to inspection fits inside that limit, and place the hold at pickup, not at booking.
- Deposits are money owed back to customers. Never count them as income in reports.

## 8. Availability and double booking

This is the most important technical part.

- A **product** is a model ("Sony A7 III"). A **unit** is one physical item with its own serial number. Customers book products; the system assigns a unit.
- Keep every claim on a unit in one table, `unit_reservations`: rentals, temporary holds, maintenance and owner blocks. Each row has a `tstzrange` that includes the preparation gap.
- Use a PostgreSQL exclusion constraint so overlapping active rows for the same unit are impossible:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE unit_reservations
  ADD CONSTRAINT no_double_booking
  EXCLUDE USING gist (unit_id WITH =, period WITH &&)
  WHERE (active);
```

- Create the booking and reserve all its units in one database transaction. Either everything is reserved or nothing is. If the assigned unit is taken at the last moment, try another free unit before telling the customer.
- Expired holds must be released by a scheduled job every few minutes **and** at the start of each reservation attempt, so a delayed job never blocks a sale.
- If a payment arrives after its hold has expired, try to reserve the gear again. If that fails, alert admin to refund or offer a replacement. Never lose the payment silently.
- If gear is overdue, treat the unit as unavailable until it is returned. Alert admin at once if the next booking is affected, and offer a swap to another free unit.
- Extending a rental must pass the same check.
- Prove it with a test: 20 people try to book the last unit at the same moment, and exactly one succeeds.

## 9. Payments

Support these from the start:
1. **Bank transfer with slip upload.** Show account details from Settings, with the booking code as reference. The upload confirms the booking and counts as paid; no admin check (owner, 23 Dec 2026). Staff can mark the money as not found later, which makes the rental due again.
2. **Cash at pickup**, for the balance and deposit.
3. **PayHere** for cards and local wallets, behind a Settings switch so the site can launch before the merchant account is approved.

PayHere rules:
- Read the current official documentation at support.payhere.lk before coding. Build in sandbox first.
- Create the payment hash on the server. The merchant secret must never reach the browser.
- A booking becomes paid only from PayHere's server notification, after checking the signature, merchant ID, order ID, amount and currency. The customer returning to the site is not proof of payment.
- Processing the same notification twice must have no extra effect.
- Never handle or store card numbers.

Keep a payments ledger with separate entries for advance, balance, deposit in, deposit out, late fee, damage charge and refund. Correct a mistake with a new entry. Never edit or delete an old one.

## 10. Messages

**Automatic email** to the customer: request received, approved with payment link, payment received, booking confirmed, rejected with a polite reason, pickup reminder the day before, return reminder 3 hours before, overdue, deposit returned, cancelled.

**Automatic email** to the owner: new request, slip uploaded, payment received, cancellation, overdue, overdue gear affecting the next booking.

**WhatsApp:** start with free one-tap links. Admin presses "Send on WhatsApp" and WhatsApp opens with the right message already written. Keep message sending in one place in the code so the official WhatsApp Business API can be added later.

Admin can edit templates. Keep a log of every message with its result, and allow resending. A failed email must never undo a booking.

Tone: short, warm and clear. Example: "Your Sony A7 III is booked. Collect it on Sat 19 Dec at 9:00 am from Moratuwa. Bring your original NIC and the Rs 25,000 refundable deposit."

## 11. Admin

Build it phone first. The owner will use it standing at a counter.

### Today (first screen)
Needs action (ID checks, slips, overdue), pickups today, returns today, and gear that must be prepared for tomorrow. Each row has one main button.

### Calendar
Units down the side, days across the top. Colours and labels for rented, held, maintenance and overdue. Tap a bar to open the booking. On phones, show a day list instead. Create a block for maintenance or personal use.

### Bookings
Search by code, name, phone or gear. Filter by status and date. Create a booking by hand for customers who call or message, using the same price and availability rules. Change dates, swap a unit, add a discount with a reason, add private notes.

### Pickup (guided steps)
1. Check the original ID against the uploaded one.
2. Tick each item and accessory, with serial numbers shown.
3. Photograph condition; note existing marks.
4. Record balance and deposit received.
5. Customer signs the rental agreement on screen.
6. Finish: status changes and a PDF agreement is emailed.

### Return (guided steps)
1. Tick each item back. Missing accessories are flagged.
2. Compare with the pickup photos side by side.
3. Record damage with photos and charge, if any.
4. Late fee is suggested automatically. Admin can reduce it with a reason.
5. Show deposit minus charges = amount to return. Record the method.
6. Put each unit back to available, or send it to maintenance.

If the connection drops during pickup or return, keep the entered steps and photos on the device and let admin retry.

### Gear
- Products: photos, description, specs, mount, daily price, discount levels, deposit, replacement value, accessories, shoot types, published or hidden.
- Units: serial number, location, condition, purchase date and cost, maintenance history, income earned, printable QR label that opens the unit's page.
- Duplicate a product. Import and export CSV. Archive instead of deleting anything with booking history.

### Customers
Booking history, verification status, notes, total spent, late returns. Flag as "needs approval" or "do not rent", with a private reason. A flagged customer's booking always goes to manual review.

### Reports
Income by month (deposits excluded), bookings, how often each unit is rented, income against purchase cost per unit, most searched but unavailable gear, deposits currently held, cancellations. CSV export.

### Content and Settings
Edit home page picks, FAQs, policies (with versions), opening hours, closed dates, locations, bank details, message templates, coupons, and the rules in section 7.

### Roles
- **Owner:** everything.
- **Staff:** bookings, pickups, returns. No reports, settings or ID image downloads.
- **Partner (Galle):** only bookings and units at their own location. Build the permission now; add the Galle location when it opens.

Owner and staff sign in with two-step verification. Keep an activity log of price changes, discounts, refunds, ID views and status changes.

## 12. Other features

**Include:** saved gear, "tell me if it becomes free" alerts, extension requests, repeat last booking, coupon codes, English and Sinhala interface (Tamil ready), printable invoice and agreement, installable on a phone's home screen.

**Reviews:** only a customer with a closed booking can write one, and admin approves it. Show no review section until real reviews exist.

**Later, do not build now:** delivery, referral rewards, loyalty levels, official WhatsApp API, card deposit holds, Studio For You.

## 13. Technical requirements

**Stack:** Next.js (App Router) with TypeScript, Tailwind CSS, accessible component primitives, PostgreSQL through Supabase (database, login, private file storage), Resend for email, Zod for validation, Vitest and Playwright for tests. Use current stable versions. If you believe something else is clearly better, say why before starting.

**Main tables:** `profiles`, `locations`, `categories`, `brands`, `products`, `product_images`, `units`, `kits`, `kit_items`, `customers`, `identity_documents`, `bookings`, `booking_items`, `unit_reservations`, `payments`, `handovers`, `handover_photos`, `damage_reports`, `maintenance`, `coupons`, `availability_alerts`, `reviews`, `message_log`, `settings`, `policy_versions`, `audit_log`.

**Security and privacy**
- Row-level security on every table. Check permissions on the server, not only by hiding buttons.
- ID images, selfies, signatures and bank slips go in private storage and open through links that expire in minutes. Log every view. Never attach them to emails or write them in logs.
- Delete ID images automatically by the rule in section 7. Customers can ask for their data or its deletion.
- Limit repeated attempts on login codes, uploads, checkout and coupons. Check uploaded file type and size on the server.
- Keep secrets in environment variables and provide `.env.example`. Never commit real keys.

**Speed:** meet the mobile limits in section 3A. Check them automatically on the home, catalogue and product pages.

**Situations that must be handled**
- The last unit is taken while someone is checking out: name the item, keep the rest of the booking, offer a similar item or other dates.
- The customer pays twice, or the payment page is closed halfway: show the true status and never create a second booking.
- A price changes while an item is in the cart: show the old and new price before payment.
- The customer taps the main button twice: only one booking is created.
- Pickup or return falls outside opening hours or on a closed date: offer the nearest open time.
- The ID photo is unclear: admin asks for a new photo, and the booking stays held.
- Only part of the gear comes back: mark each item separately and keep the booking open.
- The customer swaps or returns early: admin can change it, with the price effect shown first.
- A unit is damaged and has future bookings: list those bookings and suggest replacement units.

**Accessibility:** WCAG 2.2 AA. Full keyboard use including the calendar, visible focus, labels on every field, touch targets at least 44px, errors explained in words beside the field.

**Search engines and sharing:** page titles, descriptions, sitemap, structured data for products and local business, sharing images. Keep account, checkout, booking and admin pages out of search engines.

**Every screen needs these states:** loading, empty, error, offline or slow, success. Error messages say what happened and what to do next.

**Example data:** add about 12 clearly marked demo products so the design can be tested. Mark every demo price and deposit as `DEMO`. Include one command that removes all demo data, and block public launch while any remains.

## 14. Build in phases

| Phase | Build | It is done when |
|---|---|---|
| 1. Foundation | Project setup, design system page, database, settings, login and roles | I can see buttons, cards, calendar and forms in our brand, and sign in as owner |
| 2. Catalogue | Gear admin, home, catalogue, product pages, search, filters | I can add a camera from my phone and see it on the site |
| 3. Booking | Dates, availability, cart, price rules, checkout, ID check, bank transfer, status page, emails | A new customer can book from start to finish; price tests and the 20-person test pass |
| 4. Counter | Today, calendar, pickup, return, deposit, damage, agreement PDF, WhatsApp links | I can run a full rental from pickup to deposit return on my phone |
| 5. Launch | PayHere, policies, Sinhala, search engine setup, backups, error monitoring, security check, domain | The launch checklist is complete |
| 6. Growth | Kits, gear finder, alerts, coupons, reviews, reports, Galle partner access | Each feature is tested and can be switched on separately |

Smaller features belong to these phases: saved gear in 2; repeat last booking and extension requests in 4; home-screen install in 5. From Phase 1, keep all interface text in language files so Sinhala needs no rework.

Any feature that is not built yet must be invisible. For example, Kits stays out of the menu, home page and sitemap until Phase 6. Never show an empty page or a "coming soon" button.

The site can open to customers after Phase 5 even if PayHere is still waiting for approval.

**At the end of every phase:** run type checks, linting and tests; take screenshots of every new page at 360px, 390px, 768px and 1440px, look at them and fix what is wrong; check the phone flow from start to finish; commit the work; then give me a preview link I can open on my own phone and a short test list. Tell me honestly about anything unfinished or not tested.

## 15. Launch checklist

- cameraforyou.lk registered and connected, with HTTPS
- Hosting plan allows business use, and the database has daily backups with one restore tested
- Email sending domain verified
- Real gear, photos, prices, deposits and serial numbers entered; demo data removed
- Section 7 rules confirmed by me
- Rental agreement, privacy and cancellation wording checked by a Sri Lankan lawyer. Write drafts and mark them as drafts.
- One real booking completed from request to deposit return, entirely on a phone
- Booking tested on a real Android phone, a real iPhone, and from links inside Instagram, Facebook and TikTok
- PayHere tested with one small live payment and refund, if switched on

## 16. Start now

Check `/brand` first. Then reply with:
1. confirmation that both logo images opened, and anything in them that does not match section 3
2. your Phase 1 plan in no more than 10 lines
3. only the questions that block Phase 1. For everything else, use the values here and list your assumptions.

Wait for my go-ahead before building.
