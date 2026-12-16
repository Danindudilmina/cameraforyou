import "server-only";
import { redirect } from "next/navigation";
import { loadBooking } from "./service";
import { mineKey } from "./mine";
import { bookingToken, tokenMatches } from "./token";

/**
 * The unfinished booking for a checkout step. Only the phone it was started on may open it
 * (its key is saved in a private cookie). A booking already sent goes to its status page instead.
 */
export async function ownBooking(code: string | string[] | undefined) {
  const c = typeof code === "string" ? code : "";
  const b = await loadBooking(c);
  if (!b || !tokenMatches(await mineKey(b.code), b.accessTokenHash)) return null;
  return b;
}

export async function getCheckoutBooking(code: string | string[] | undefined) {
  const b = await ownBooking(code);
  if (!b) redirect("/cart");
  if (b.status !== "held") redirect(`/booking/${b.code}?k=${bookingToken(b.id)}`);
  const expired = b.holdExpiresAt ? new Date(b.holdExpiresAt).getTime() <= Date.now() : false;
  return { b, expired };
}
