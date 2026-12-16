import "server-only";
import { redirect } from "next/navigation";
import { getSignedInCustomer } from "@/lib/customer";
import { loadBooking } from "./service";
import { bookingToken } from "./token";

/**
 * The unfinished booking for a checkout step. Only its own signed-in customer may open it.
 * A booking already sent goes to its status page instead.
 */
export async function getCheckoutBooking(code: string | string[] | undefined) {
  const c = typeof code === "string" ? code : "";
  const [me, b] = await Promise.all([getSignedInCustomer(), loadBooking(c)]);
  if (!me || !b || b.customer.id !== me.id) redirect("/cart");
  if (b.status !== "held") redirect(`/booking/${b.code}?k=${bookingToken(b.id)}`);
  const expired = b.holdExpiresAt ? new Date(b.holdExpiresAt).getTime() <= Date.now() : false;
  return { me, b, expired };
}
