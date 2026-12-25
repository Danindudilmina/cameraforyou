import { z } from "zod";
import { DEFAULT_LATE_STEPS } from "@/lib/booking/counter";

/*
 * Every business rule from spec section 7: its shape (checked on the server before saving),
 * the group it appears in, and how the admin edits it. Labels live in the language files.
 */

const hours = z.number().int().min(0).max(24 * 30);
const percent = z.number().int().min(0).max(100);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:00");
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-25");

/** Days of rent a late line can cost. */
export const LATE_DAY_CHOICES = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7];

export const settingSchemas = {
  opening_hours: z
    .object({ open: time, close: time, days: z.array(z.number().int().min(1).max(7)).min(1) })
    .refine((v) => v.open < v.close, "Closing time must be after opening time"),
  branch_hours: z.record(
    z.string().regex(/^[a-z0-9-]+$/),
    z
      .object({ all_day: z.boolean(), days: z.array(z.number().int().min(1).max(7)), open: time, close: time })
      .refine((v) => v.all_day || v.open < v.close, "Closing time must be after opening time"),
  ),
  closed_dates: z.array(dateKey),
  rental_day_hours: z.number().int().min(1).max(72),
  late_grace_hours: hours,
  min_notice_hours_verified: hours,
  min_notice_hours_new: hours,
  max_days_ahead: z.number().int().min(1).max(365),
  prep_gap_hours: hours,
  long_rental_discounts: z
    .array(z.object({ min_days: z.number().int().min(2), percent }))
    .refine((rows) => new Set(rows.map((r) => r.min_days)).size === rows.length, "Each 'from day' must be different"),
  advance: z.object({ percent: percent.min(1), round_up_to: z.number().int().min(1).max(10000) }),
  balance_and_deposit_due: z.literal("pickup"),
  deposit_methods: z.array(z.enum(["cash", "bank_transfer"])).min(1),
  checkout_hold_minutes: z.number().int().min(5).max(120),
  review_hold: z.object({ hours, until_hours_before_pickup: hours }),
  payment_window: z.object({ hours, until_hours_before_pickup: hours }),
  cancellation_by_customer: z.array(z.object({ min_hours_before: hours, refund_percent: percent })).min(1),
  cancellation_by_us: z.object({ refund_percent: percent }),
  // The other values are from the older rule (a whole day at a time) and no longer used.
  late_return: z.object({
    steps: z
      .array(z.object({ up_to_hours: z.number().int().min(1).max(24 * 30), by: z.enum(["rupees", "days"]), amount: z.number().min(0).max(1_000_000) }))
      .min(1, "Add at least one line")
      .max(12)
      .refine((rows) => new Set(rows.map((r) => r.up_to_hours)).size === rows.length, "Each line needs different hours")
      .refine((rows) => rows.every((r) => (r.by === "rupees" ? Number.isInteger(r.amount) : LATE_DAY_CHOICES.includes(r.amount))), "Choose a price for every line")
      .default(DEFAULT_LATE_STEPS),
    per_started_hours: z.number().int().min(1).optional(), after_grace: z.boolean(), rate: z.literal("daily"),
  }),
  id_image_retention_days: z.number().int().min(1).max(3650),
  payhere_enabled: z.boolean(),
  bank_details: z.object({
    bank: z.string().max(80),
    branch: z.string().max(80),
    account_name: z.string().max(120),
    account_number: z.string().max(40).regex(/^[0-9 -]*$/, "Account number can only contain numbers"),
  }),
} as const;

export type SettingKey = keyof typeof settingSchemas;
export const settingKeys = Object.keys(settingSchemas) as SettingKey[];

export type FieldDef =
  | { kind: "number"; path: string; label: string; unit?: "hours" | "days" | "minutes" | "percent" | "rupees" }
  | { kind: "time"; path: string; label: string }
  | { kind: "text"; path: string; label: string; inputMode?: "numeric" | "text" };

export type Editor =
  | { kind: "number"; unit: "hours" | "days" | "minutes" | "percent" }
  | { kind: "boolean" }
  | { kind: "object"; fields: FieldDef[]; weekdays?: string }
  | { kind: "rows"; fields: FieldDef[]; newRow: Record<string, number> }
  | { kind: "dates" }
  | { kind: "choices"; options: string[] }
  | { kind: "branchHours" }
  | { kind: "lateFee" }
  | { kind: "fixed" };

export type Group = "hours" | "timing" | "prices" | "holds" | "cancellations" | "privacy" | "bank";

export const settingLayout: { key: SettingKey; group: Group; editor: Editor }[] = [
  { key: "branch_hours", group: "hours", editor: { kind: "branchHours" } },
  // "opening_hours" is no longer shown: it is only the starting hours for a new branch.
  { key: "closed_dates", group: "hours", editor: { kind: "dates" } },
  { key: "rental_day_hours", group: "timing", editor: { kind: "number", unit: "hours" } },
  { key: "min_notice_hours_verified", group: "timing", editor: { kind: "number", unit: "hours" } },
  { key: "min_notice_hours_new", group: "timing", editor: { kind: "number", unit: "hours" } },
  { key: "max_days_ahead", group: "timing", editor: { kind: "number", unit: "days" } },
  { key: "prep_gap_hours", group: "timing", editor: { kind: "number", unit: "hours" } },
  {
    key: "long_rental_discounts",
    group: "prices",
    editor: {
      kind: "rows",
      fields: [
        { kind: "number", path: "min_days", label: "minDays", unit: "days" },
        { kind: "number", path: "percent", label: "percent", unit: "percent" },
      ],
      newRow: { min_days: 14, percent: 30 },
    },
  },
  {
    key: "advance",
    group: "prices",
    editor: {
      kind: "object",
      fields: [
        { kind: "number", path: "percent", label: "advancePercent", unit: "percent" },
        { kind: "number", path: "round_up_to", label: "roundUpTo", unit: "rupees" },
      ],
    },
  },
  { key: "balance_and_deposit_due", group: "prices", editor: { kind: "fixed" } },
  { key: "deposit_methods", group: "prices", editor: { kind: "choices", options: ["cash", "bank_transfer"] } },
  { key: "payhere_enabled", group: "prices", editor: { kind: "boolean" } },
  { key: "checkout_hold_minutes", group: "holds", editor: { kind: "number", unit: "minutes" } },
  {
    key: "review_hold",
    group: "holds",
    editor: {
      kind: "object",
      fields: [
        { kind: "number", path: "hours", label: "hours", unit: "hours" },
        { kind: "number", path: "until_hours_before_pickup", label: "untilHoursBefore", unit: "hours" },
      ],
    },
  },
  {
    key: "payment_window",
    group: "holds",
    editor: {
      kind: "object",
      fields: [
        { kind: "number", path: "hours", label: "payWithin", unit: "hours" },
        { kind: "number", path: "until_hours_before_pickup", label: "untilHoursBefore", unit: "hours" },
      ],
    },
  },
  {
    key: "cancellation_by_customer",
    group: "cancellations",
    editor: {
      kind: "rows",
      fields: [
        { kind: "number", path: "min_hours_before", label: "minHoursBefore", unit: "hours" },
        { kind: "number", path: "refund_percent", label: "refundPercent", unit: "percent" },
      ],
      newRow: { min_hours_before: 72, refund_percent: 100 },
    },
  },
  { key: "cancellation_by_us", group: "cancellations", editor: { kind: "object", fields: [{ kind: "number", path: "refund_percent", label: "refundPercent", unit: "percent" }] } },
  { key: "late_grace_hours", group: "cancellations", editor: { kind: "number", unit: "hours" } },
  { key: "late_return", group: "cancellations", editor: { kind: "lateFee" } },
  { key: "id_image_retention_days", group: "privacy", editor: { kind: "number", unit: "days" } },
  {
    key: "bank_details",
    group: "bank",
    editor: {
      kind: "object",
      fields: [
        { kind: "text", path: "bank", label: "bank" },
        { kind: "text", path: "branch", label: "branch" },
        { kind: "text", path: "account_name", label: "accountName" },
        { kind: "text", path: "account_number", label: "accountNumber", inputMode: "numeric" },
      ],
    },
  },
];

/** Bank details first: they are changed and checked most. */
export const groupOrder: Group[] = ["bank", "hours", "timing", "prices", "holds", "cancellations", "privacy"];
