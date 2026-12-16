# Add-on prompt: QR scanning and WhatsApp updates for cameraforyou.lk

I am now in **Phase 5** of `cameraforyou-build-prompt.md`. This one file adds two features to the existing project: QR scanning and WhatsApp updates. Pause other Phase 5 work at a safe point, build this, then continue the rest of Phase 5. If an earlier version of this file was already started, keep the finished work and continue from there. **Do not start the project again and do not rebuild finished pages.** I am not a developer, so explain things in plain English.

## 0. Before building

1. Back up the database and commit the current work.
2. Save this file as `docs/addon-qr-whatsapp.md` and add its lasting rules to `CLAUDE.md`. Where it differs from `docs/spec.md`, this file wins. In particular:
   - section 12 of the old spec says "official WhatsApp API: do not build now". That is cancelled.
   - the simple "QR label that opens the unit's page" in section 11 is replaced by Part A.
   - the pickup and return steps in section 11 are replaced by Part B.
   - section 10 (Messages) is replaced by Part C.
3. Look at what exists now and give me one table: feature, done / partly done / missing, and how you checked it.
4. Show me a short plan, including which Phase 5 work remains afterwards, and wait for my go-ahead.

**Build in this order. Stop after each step so I can test it on my phone.**

| Step | Build | It is done when |
|---|---|---|
| 1 | QR labels, scan screen, pickup and return by scanning (Parts A and B) | I print a TEST label, then complete one test rental on my phone by scanning |
| 2 | One-tap WhatsApp messages, emails and status page (Part C, Level 1) | Each message opens in WhatsApp with the right words and link |
| 3 | Automatic WhatsApp (Part C, Level 2), switched **off** in Settings | Messages work to a test number; I switch it on only after Meta approves |

**Protect what already works**
- Do not delete data or change existing bookings. Database changes only add to what is there, and must be reversible.
- Existing units get a QR code automatically. Existing bookings must still be completable.
- Customers who booked before this change have not agreed to WhatsApp updates, so send them email only.
- Run all existing tests again after each step.

**Add these tables if they do not exist:** `unit_labels`, `scan_events`, `message_templates`, `message_consents`. Use the same access rules as the other tables: checked on the server, with row-level security.

**Change the admin bottom bar to:** Today, Calendar, **Scan** (large, centre), Bookings, More.

---

## Part A. QR labels and scanning

Every physical unit (camera body, lens, flash, battery, charger, memory card, bag) has its own QR label. Staff scan it at pickup and return, and the system updates itself.

### The label
- The QR holds a link: `https://cameraforyou.lk/q/<random code>`. The code is random and not guessable. Never put the serial number, price or customer details in the QR.
- Beside the QR, print the wordmark and a short readable code such as `U-0042`, so staff can type it if the label is scratched.
- Two print sizes: standard (25mm QR) for bodies, lenses, flashes and bags, and small (15mm QR) for batteries and chargers. For items too small for a label, such as memory cards, put the label on the case.
- QR is black on white with a clear white margin. Do not colour it or put a logo inside it, because small labels must scan easily.
- Print one label, or an A4 sheet of selected units, as a PDF at exact size. Include a test label to check before printing a full sheet.
- Block printing of final labels until cameraforyou.lk is live, because the web address is inside every QR. Before that, print only labels marked `TEST`.
- "Replace label" creates a new code and switches off the old one. The unit's history stays.
- Show advice on where to stick it: never on glass, vents, battery contacts, screw mounts or over the maker's serial number.

### Who scans it

| Person | What opens |
|---|---|
| Signed-in staff | The scan screen with the right action for that unit |
| Anyone else | A simple page: "This item belongs to Camera For You. Found it? Call or WhatsApp us." No customer, booking, price or availability details. |

### Scan screen
- Large **Scan** button in the centre of the admin bottom bar. Opens the back camera inside the website; no app to install.
- Keeps scanning item after item without closing. Each good scan gives a short vibration, a sound and a green tick with the item name. A bad scan looks and sounds different, and says why in words.
- Torch button where the phone supports it, and a "Type code" button always.
- Must work in Chrome on Android and Safari on iPhone. Safari has no built-in barcode reader, so use a maintained scanning library and load it only on this screen.
- If camera permission is refused, explain how to turn it on and offer "Type code".

### What a scan offers

| Unit is now | Scan offers |
|---|---|
| Booked for a pickup today | Open that pickup with this item ticked |
| With a customer | Open that customer's return with this item ticked |
| Available | Unit details, next booking, "Start a booking", "Send to maintenance" |
| In maintenance | "Mark ready", with a note |
| Reported lost or stolen | Full-screen warning and owner alert |

### Pickup by scanning
1. Open the booking, or scan the QR on the customer's booking page. That QR only identifies the booking to signed-in staff.
2. The screen lists what must go out: "0 of 4 scanned".
3. Scan each unit. The right unit is ticked automatically. Small accessories without a label (caps, straps) are ticked by hand.
4. Handle mistakes clearly:
   - **Same model, different unit:** if it is free for the whole period, offer "Use this one instead". The swap must pass the double-booking check in section 8 of docs/spec.md.
   - **Wrong model:** "This is a Canon R6. The booking needs a Sony A7 III."
   - **Already with another customer, or in maintenance:** stop, and say why.
   - **Scanned twice:** "Already scanned". Count it once.
5. Continue with photos, balance, deposit and signature. **Finish pickup** works only when every unit is scanned, or the owner skips one with a reason.

### Return by scanning
1. Scan any one item. The system finds the booking and opens the return.
2. Scan the rest: "3 of 4 returned. Missing: Battery U-0042".
3. Save the return time from the first confirmed scan and suggest any late fee from it. Staff can correct the time with a reason.
4. If an item is missing, record a part return and keep the booking open.
5. If an item belongs to a different booking, show which one and never mix them.
6. Inspect, settle the deposit, then mark each unit available or in maintenance.

**A scan alone never changes a booking's status.** It ticks an item. Status changes, and WhatsApp messages go out, only when staff press **Finish pickup** or **Finish return**. This prevents accidents.

### Other scan jobs
- **Prepare:** scan tomorrow's items while packing, so the Today screen shows "Packed".
- **Move:** scan units going between Moratuwa and the Galle partner, and scan again on arrival.
- **Stock check:** scan everything on the shelf. The result lists found, missing and unexpected units.

### Rules
- Save every scan: unit, person, time, location, purpose and result. Scan history cannot be edited.
- Check every scan on the server. If the connection drops, keep the scans on the phone marked "Waiting to confirm", then check them when it returns. Do not allow Finish until they are confirmed.
- Partner staff can scan only units at their location.

QR scanning records handovers. It is not GPS and does not show where an item is while a customer has it. Never suggest otherwise on the site.

---

## Part B. New pickup and return steps

### Pickup (guided steps)
1. Check the original ID against the uploaded one.
2. Scan the QR on each item (Part A). Tick accessories that have no label.
3. Photograph condition; note existing marks.
4. Record balance and deposit received.
5. Customer signs the rental agreement on screen.
6. Press **Finish pickup**: status changes, the PDF agreement is emailed and the WhatsApp update is sent.

### Return (guided steps)
1. Scan each item back (Part A). Tick accessories without a label. Anything missing is flagged.
2. Compare with the pickup photos side by side.
3. Record damage with photos and charge, if any.
4. Late fee is suggested automatically. Admin can reduce it with a reason.
5. Show deposit minus charges = amount to return. Record the method.
6. Put each unit back to available, or send it to maintenance.

**Finish return** comes after step 1, so the customer gets a receipt at once. The booking becomes `returned` only when every item is back; after a part return it stays `picked_up` with the missing items listed. Returned units stay unavailable until step 6. Steps 2 to 6 can then be done straight away or later, and the booking becomes `closed` when the deposit is settled.

If the connection drops during pickup or return, keep the entered steps and photos on the device and let admin retry.

---

## Part C. Messages and WhatsApp

**Automatic email** to the customer: request received, approved with payment link, payment received, booking confirmed, rejected with a polite reason, pickup reminder the day before, return reminder 3 hours before, overdue, deposit returned, cancelled.

**Automatic email** to the owner: new request, slip uploaded, payment received, cancellation, overdue, overdue gear affecting the next booking.

**WhatsApp** has two levels. Build both, with a Settings switch between them.

**Level 1: one-tap links (works from day one).** Admin presses "Send on WhatsApp" and WhatsApp opens the customer's chat with the right message already written. Use the official `https://wa.me/<number>?text=<message>` link, with the customer's number in international format without `+`, spaces or the first 0 (`0771234567` becomes `94771234567`). Keep foreign numbers correct for tourists. I send from the phone that has my WhatsApp Business app. The system cannot know whether I pressed send, so record it as "Opened in WhatsApp" and let me mark it "Sent".

**Level 2: automatic messages through the official WhatsApp Business Platform (Cloud API).** The system sends status updates by itself.

| When | Message to the customer |
|---|---|
| Request received | Booking code, dates, "we are checking your ID", status link |
| ID photo unclear | What to send again, upload link |
| Approved | Amount to pay, pay-by time, payment link |
| Payment received and confirmed | Pickup date, time, place, what to bring |
| Day before pickup | Reminder with amount due at pickup and map |
| **Finish pickup** pressed | Items taken, return date and time, status link |
| 3 hours before return | Return reminder and "Need more time?" link |
| Overdue | Polite notice, possible late fee, how to contact us |
| **Finish return** pressed, or part return | Items received, anything missing, "we are checking the gear" |
| Deposit settled | Amount returned, any charges with reasons |
| Cancelled, rejected or expired | What happened, refund if any |

Owner alerts also go to WhatsApp: new request, slip uploaded, overdue, next booking at risk.

Rules:
- Use only the official platform. Never use unofficial tools that control WhatsApp Web or a phone, because the number can be banned.
- Messages the business starts must use templates approved by Meta. Write them as **utility** templates in English and Sinhala, with no promotion in them. Prepare the exact wording, variables and sample values for me to submit. A template that is not approved falls back to Level 1.
- At checkout, add an unticked box: "Send my booking updates on WhatsApp". Save when and how they agreed. "STOP" turns messages off; email continues.
- Send each message once per event, even if the server retries. Check the status again just before sending, so nobody gets a reminder for a cancelled booking.
- Record sent, delivered, read and failed for each message and show it on the booking. Delivered and read come from Meta's webhook, whose signature must be checked.
- If WhatsApp fails, send the email, and show admin a one-tap link. A failed message must never block a pickup, return or payment.
- Reminders go out between 8:00 am and 9:00 pm only.
- Never send ID images, full ID numbers, bank slips or login codes.
- **"STATUS" reply:** when a customer sends STATUS, reply with their current booking status and private link. Reply only when the sender's number matches the booking. If there is more than one booking, list the codes. Other messages are left for a person.
- Show messages sent this month and estimated cost. Let the owner set a monthly limit; after it, use email and Level 1.
- Keep the connection behind one interface so the provider can be changed. Access tokens stay on the server.

**Phone number.** +94 76 700 3456 is the business's main line and is **already active on the WhatsApp Business app**.
- Use Meta's "coexistence", so the app keeps working on the same number. Never use full migration.
- Never ask me to delete my WhatsApp account, and never move the number to API-only use.
- If Meta does not accept this number for coexistence, stop and tell me. The fallback is a second number only for automatic messages, which tell customers to contact 076 700 3456.

Before connecting anything, check Meta's current official documentation and tell me:
1. whether +94 numbers can use coexistence
2. whether I can connect directly to Meta or need a provider
3. the total monthly cost, including any provider fee
4. which business documents Meta will ask for
5. what changes in my WhatsApp Business app, and what I must do to keep the connection active

Then wait for my written yes.

Check Meta's current price list for Sri Lanka before launch. Since 1 October 2026 utility templates are charged even inside the 24-hour reply window, so do not assume any automatic update is free.

Admin can edit the wording of emails and Level 1 messages. Changing an approved WhatsApp template needs Meta's approval again, so show its approval state. Keep a log of every message with its result, and allow resending. A failed email must never undo a booking.

Tone: short, warm and clear. Example: "Your Sony A7 III is booked. Collect it on Sat 19 Dec at 9:00 am from Moratuwa. Bring your original NIC and the Rs 25,000 refundable deposit."

---

## Test before saying it is finished

**QR**
- Scan with Chrome on Android and Safari on iPhone. If you can only simulate these, say so and give me the steps to test.
- Correct item, wrong model, same model but different unit, scanned twice, item with another customer, item in maintenance, scratched label typed by hand, camera permission refused, connection lost halfway.
- Part return: one item missing. The booking stays open and the missing item is named.
- Scan a label while signed out: only the "belongs to Camera For You" page appears.

**WhatsApp**
- Every message in Part C, in English and Sinhala, with the correct name, dates, amounts and link.
- Customer did not tick the box, or sent STOP: no WhatsApp is sent, and email still is.
- WhatsApp fails: email is sent, admin sees a one-tap link, and the pickup or return still finishes.
- The same event runs twice: the customer gets one message.
- One-tap opens the correct customer's chat for numbers typed as `0771234567`, `+94771234567` and a foreign number.

**Before launch**
- cameraforyou.lk is live before final labels are printed.
- Every unit is labelled and every label has been scanned once.
- I have approved the WhatsApp number choice and monthly cost in writing.

## Start now

Do section 0 only. Reply with the table, the plan, and only the questions that block step 1. Leave the Meta connection questions until step 3, so they do not delay QR scanning or one-tap messages. Then wait for my go-ahead.
