import { colomboLocalInput } from "@/lib/format";

const HALF_HOUR = 1_800_000;
const DAY = 86_400_000;

/**
 * A customer hands gear back and takes other gear instead (owner, 25 Dec 2026): the new booking starts
 * at the next half hour and ends when the first one did. If that has passed (late gear), one day.
 * Staff can change both.
 */
export function anotherGearDates(returnAt: string, now = new Date()): { from: string; to: string } {
  const from = new Date(Math.ceil(now.getTime() / HALF_HOUR) * HALF_HOUR);
  const planned = new Date(returnAt);
  const to = planned > from ? planned : new Date(from.getTime() + DAY);
  return { from: colomboLocalInput(from), to: colomboLocalInput(to) };
}
