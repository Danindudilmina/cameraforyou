import type { Messages } from "@/i18n";
import { fill } from "@/i18n/fill";
import type { DateRules } from "./dates";

const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function clockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** Shorter form for tight spaces: "9am", "2:30pm". */
export function shortClockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

/** "Every day, 9:00 am to 7:00 pm" or "Mon, Tue, Wed, Thu, Fri, Sat, 9:00 am to 7:00 pm". */
export function hoursLabel(rules: DateRules, t: Messages): string {
  if (rules.allDay) {
    if (rules.openDays.length === 7) return t.site.hoursAllDay;
    return fill(t.site.hoursAllDaySome, { days: [...rules.openDays].sort().map((d) => DAY[d - 1]).join(", ") });
  }
  const open = clockLabel(rules.opensAt);
  const close = clockLabel(rules.closesAt);
  if (rules.openDays.length === 7) return fill(t.site.hoursEveryDay, { open, close });
  const days = [...rules.openDays].sort().map((d) => DAY[d - 1]).join(", ");
  return fill(t.site.hoursSomeDays, { days, open, close });
}

/** One line for every branch when they share hours, otherwise "Moratuwa: …; Galle: …". */
export function placesHoursLabel(rulesFor: (slug: string) => DateRules, places: { slug: string; name: string }[], t: Messages): string {
  const labels = places.map((p) => ({ name: p.name, label: hoursLabel(rulesFor(p.slug), t) }));
  if (labels.length === 0) return "";
  if (labels.every((l) => l.label === labels[0].label)) return labels[0].label;
  return labels.map((l) => `${l.name}: ${l.label}`).join("; ");
}
