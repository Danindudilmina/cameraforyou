import type { BookingStatus } from "./service";

/** The customer is made and their first booking sent in the same step; a little room for a slow one. */
const SAME_STEP_MS = 5 * 60_000;
const COLLECTED: BookingStatus[] = ["picked_up", "returned", "closed"];

/**
 * Does holding this booking's private key show that the device is the customer's own? Only a booking
 * where they typed their own name (made as they signed up), or one collected with their ID checked.
 * Any other booking proves nothing: anyone can book with someone else's number.
 */
export function provesOwner(b: { status: BookingStatus; createdAt: string }, customerSince: string): boolean {
  return COLLECTED.includes(b.status) || Math.abs(new Date(b.createdAt).getTime() - new Date(customerSince).getTime()) < SAME_STEP_MS;
}
