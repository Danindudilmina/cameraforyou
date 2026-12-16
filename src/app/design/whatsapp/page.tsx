import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WaQueue } from "@/components/admin/WaQueue";

export const metadata: Metadata = { title: "WhatsApp preview", robots: { index: false, follow: false } };

/** Development only: the admin's "WhatsApp to send" box with made-up messages (buttons do nothing useful). */
export default function WhatsAppPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const body = "Hi Nimal, booking CFY-AB12 is confirmed. Collect Canon EOS R6 on Mon 28 Dec 9am at Moratuwa. Bring your original NIC or passport. Due at pickup: Rs 13,300 plus the Rs 50,000 refundable deposit. Details: https://cameraforyou.lk/booking/CFY-AB12?k=…";
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6">
      <WaQueue
        customerId="x"
        code="CFY-AB12"
        optedIn
        rows={[
          { id: "1", label: "Booking confirmed", status: "queued", error: null, href: "https://wa.me/94771234567?text=hi", when: "Thu 17 Dec 9:00am", body },
          { id: "2", label: "Pickup reminder (day before)", status: "opened", error: null, href: "https://wa.me/94771234567?text=hi", when: "Sun 27 Dec 9:00am", body: "Hi Nimal, see you tomorrow! …" },
          { id: "3", label: "Pay the advance (verified customer)", status: "queued", error: null, href: null, when: "Wed 16 Dec", body: "Hi Nimal, to confirm booking CFY-AB12, please pay …" },
          { id: "4", label: "Request received", status: "sent", error: null, href: null, when: "Tue 15 Dec 4:10pm", body: "" },
        ]}
      />
      <WaQueue customerId="x" code="CFY-AB13" optedIn={false} rows={[]} />
    </main>
  );
}
