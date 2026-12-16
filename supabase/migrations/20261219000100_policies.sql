-- Phase 5: first drafts of the privacy notice and cancellation policy (marked as drafts until a
-- Sri Lankan lawyer has checked them). {idDays} and {rules} are filled in from Settings when shown.

insert into public.policy_versions (kind, version, body_md, is_draft, published_at) values (
  'privacy', 1,
$p$
Camera For You rents camera gear in Moratuwa, Sri Lanka. This notice explains what we collect, why, and what you can ask us to do. We follow Sri Lanka's Personal Data Protection Act, No. 9 of 2022.

## What we collect
- **Your details:** name, phone number and email address, so we can confirm bookings and contact you.
- **Your ID:** photos of your NIC or passport and a selfie holding it, the first time you book. We use them only to check who you are.
- **Booking records:** the gear, dates, payments, bank transfer slips, photos of the gear at pickup and return, and your signature on the rental agreement.
- **Website use:** basic technical information (such as your browser and pages visited) to keep the site working and safe. We do not use advertising trackers.

## Who can see it
- Only the owner can view ID images. Staff can see your booking, but not your ID. Every view of an ID image is recorded.
- ID images, slips, signatures and gear photos are kept in private storage. They are never emailed or made public.
- We use trusted services to run the site: Supabase (database and storage), Vercel (hosting), Resend (email) and, if you pay by card, PayHere. They process data only for us. We never sell your data.

## How long we keep it
- **ID images are deleted {idDays} days after your last booking closes**, unless there is an open damage or payment dispute. We keep a note that you were verified.
- Booking and payment records are kept as long as the law requires for accounts.

## Your rights
You can ask us for a copy of your data, to correct it, or to delete it (except records we must keep by law). Message us on WhatsApp or email cameraforyou.lk@gmail.com and we will reply as soon as we can.
$p$,
  true, now()
), (
  'cancellation', 1,
$c$
## If you cancel
Cancel from your booking page or message us. The advance you paid is refunded as shown below, counted from your pickup time.

{rules}

Refunds are sent by bank transfer to the account you give us. We tell you when it has been sent.

## If we cancel
If we have to cancel (for example, the gear is damaged before your rental), you get your money back as shown above, or you can choose other gear or other dates.

## Changes
To change your dates, message us. We will check the gear is free and show you any price difference before changing anything.
$c$,
  true, now()
) on conflict (kind, version) do nothing;
