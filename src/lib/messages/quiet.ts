/**
 * Reminders to customers go out between 8:00 am and 9:00 pm Colombo time only
 * (docs/addon-qr-whatsapp.md, Part C). Outside that, they wait for the next run.
 */
export function inReminderHours(now: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Colombo" }).format(now));
  return hour >= 8 && hour < 21;
}
