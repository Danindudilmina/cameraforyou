import "server-only";
import { getMessages } from "@/i18n";

/** Every email the owner can reword in Settings → Messages, with its built-in wording. */
export function emailCatalogue() {
  const e = getMessages().emails;
  const o = e.owner;
  const list: { id: string; label: string; to: "customer" | "owner"; subject: string; body: string }[] = [
    { id: "request_received", label: "Request received", to: "customer", ...e.requestReceived },
    { id: "reserved", label: "Booked, pays at pickup", to: "customer", ...e.reserved },
    { id: "approved", label: "Approved: pay to confirm", to: "customer", ...e.approved },
    { id: "awaiting_payment", label: "Pay now by bank", to: "customer", ...e.awaitingPayment },
    { id: "confirmed", label: "Booking confirmed", to: "customer", ...e.confirmed },
    { id: "slip_received", label: "Slip received, booking confirmed", to: "customer", ...e.slipReceived },
    { id: "slip_not_matched", label: "Payment not found, pay at pickup", to: "customer", ...e.slipNotMatched },
    { id: "slip_rejected", label: "Payment not found", to: "customer", ...e.slipRejected },
    { id: "rejected", label: "Not approved", to: "customer", ...e.rejected },
    { id: "cancelled", label: "Cancelled", to: "customer", ...e.cancelled },
    { id: "pickup_tomorrow", label: "Pickup reminder (day before)", to: "customer", ...e.pickupTomorrow },
    { id: "picked_up", label: "Picked up (agreement attached)", to: "customer", ...e.pickedUp },
    { id: "return_soon", label: "Return reminder (3 hours before)", to: "customer", ...e.returnSoon },
    { id: "overdue", label: "Overdue", to: "customer", ...e.overdue },
    { id: "items_back", label: "Gear back, being checked", to: "customer", ...e.itemsBack },
    { id: "part_return", label: "Part of the gear back", to: "customer", ...e.partReturn },
    { id: "returned", label: "Deposit settled", to: "customer", ...e.returned },
    { id: "deposit_sent", label: "Deposit sent back", to: "customer", ...e.depositSent },
    { id: "refund_sent", label: "Refund sent", to: "customer", ...e.refundSent },
    { id: "extension_approved", label: "More time approved", to: "customer", ...e.extensionApproved },
    { id: "extension_declined", label: "More time declined", to: "customer", ...e.extensionDeclined },
    { id: "owner_new_request", label: "New request (to you)", to: "owner", ...o.newRequest },
    { id: "owner_new_booking", label: "New booking, paying now (to you)", to: "owner", ...o.newBooking },
    { id: "owner_new_booking_pay_later", label: "New booking, pays at pickup (to you)", to: "owner", ...o.newBookingPayLater },
    { id: "owner_slip_uploaded", label: "Slip uploaded (to you)", to: "owner", ...o.slipUploaded },
    { id: "owner_slip_to_check", label: "Slip uploaded, gear not free (to you)", to: "owner", ...o.slipToCheck },
    { id: "owner_cancelled", label: "Customer cancelled (to you)", to: "owner", ...o.cancelled },
    { id: "owner_overdue", label: "Overdue (to you)", to: "owner", ...o.overdue },
    { id: "owner_lost_scanned", label: "Lost item scanned (to you)", to: "owner", ...o.lostScanned },
    { id: "owner_lost_booked", label: "Lost item is booked by someone (to you)", to: "owner", ...o.lostBooked },
    { id: "owner_extension_request", label: "More time asked (to you)", to: "owner", ...o.extensionRequest },
  ];
  return list.map((t) => ({ ...t, placeholders: [...new Set([...`${t.subject} ${t.body}`.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))] }));
}
