import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WaQueue } from "@/components/admin/WaQueue";
import { FreeAgainQueue } from "@/components/admin/FreeAgainQueue";
import { WaPhoneSheet } from "@/components/admin/WaPhoneSheet";

export const metadata: Metadata = { title: "WhatsApp preview", robots: { index: false, follow: false } };

/** Development only: the admin's "WhatsApp to send" box with made-up messages (buttons do nothing useful). */
export default function WhatsAppPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const body =
    "Hi Nimal, booking CFY-AB12 is confirmed. Collect Canon EOS R6 on Mon 28 Dec 9am at Moratuwa. Bring your original NIC or passport. Due at pickup: Rs 13,300 plus the Rs 50,000 refundable deposit. Details: https://cameraforyou.lk/booking/CFY-AB12?k=…";
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6">
      <WaQueue
        customerId="x"
        code="CFY-AB12"
        optedIn
        waiting
        phone="+94771234567"
        rows={[
          {
            id: "1",
            label: "Booking confirmed",
            status: "queued",
            error: null,
            href: `https://wa.me/94771234567?text=${encodeURIComponent(body)}`,
            when: "Thu 17 Dec 9:00am",
            body,
          },
          {
            id: "2",
            label: "Pickup reminder (day before)",
            status: "opened",
            error: null,
            href: "https://wa.me/94771234567?text=hi",
            when: "Sun 27 Dec 9:00am",
            body: "Hi Nimal, this is Camera For You. A reminder that your pickup…",
          },
          {
            id: "demo1",
            label: "Return reminder",
            status: "queued",
            error: null,
            href: "https://wa.me/94770000006?text=hi",
            when: "Mon 28 Dec 9:00am",
            body: "Hi Test, this is Camera For You…",
            blocked: "demo",
          },
          {
            id: "quiet1",
            label: "Overdue",
            status: "queued",
            error: null,
            href: "https://wa.me/94771234567?text=hi",
            when: "Mon 28 Dec 10:30pm",
            body: "Hi Nimal, this is Camera For You…",
            blocked: "quiet",
          },
          {
            id: "wait1",
            label: "Booking confirmed",
            status: "queued",
            error: null,
            href: "https://wa.me/94771234567?text=hi",
            when: "Mon 28 Dec 11:00am",
            body: "Hi Nimal, this is Camera For You…",
            blocked: "notYet",
          },
          {
            id: "3",
            label: "Pay the advance (verified customer)",
            status: "queued",
            error: null,
            href: null,
            when: "Wed 16 Dec",
            body: "Hi Nimal, to confirm booking CFY-AB12, please pay …",
          },
          { id: "4", label: "Request received", status: "sent", error: null, href: null, when: "Tue 15 Dec 4:10pm", body: "" },
        ]}
      />
      <WaQueue customerId="x" code="CFY-AB13" optedIn={false} rows={[]} />
      <FreeAgainQueue
        rows={[
          {
            id: "f1",
            phone: "+94770000009",
            opened: false,
            href: "https://wa.me/94770000009",
            body: "Hi, this is Camera For You. You asked us to tell you when Canon EOS R6 (DEMO) is free for Mon 28 Dec 9am to Wed 30 Dec 9am at Moratuwa. It's free now (not held for you). Reply here if you'd like to book it.",
          },
          {
            id: "f2",
            phone: "+94770000010",
            opened: true,
            href: "https://wa.me/94770000010",
            body: "Hi, this is Camera For You. You asked us to tell you when Sony A7 III (DEMO) is free. It's free now (not held for you).",
          },
        ]}
      />
      <WaPhoneSheet />
    </main>
  );
}
