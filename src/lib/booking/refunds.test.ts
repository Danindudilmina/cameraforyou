import { describe, expect, it, vi } from "vitest";
import { featuresFrom } from "@/lib/features-shared";

vi.mock("server-only", () => ({}));
const { refundIfCancelled, refundIfWeCancel } = await import("./service");

const at = new Date("2026-12-26T04:30:00Z");
const booking = (paid: number, hoursToPickup: number) =>
  ({
    pickupAt: new Date(at.getTime() + hoursToPickup * 3_600_000).toISOString(),
    payments: paid ? [{ id: "p", kind: "advance", method: "bank_transfer", amount: paid, status: "confirmed", slipPath: null, correctsId: null }] : [],
  }) as never;
const tiers = [
  { min_hours_before: 48, refund_percent: 100 },
  { min_hours_before: 24, refund_percent: 50 },
  { min_hours_before: 0, refund_percent: 0 },
];

describe("refunds when a booking is cancelled", () => {
  it("by us: the share in Settings, rounded down, and nothing when nothing was paid", () => {
    expect(refundIfWeCancel(booking(6500, 10), { refundByUs: 100 }).amount).toBe(6500);
    expect(refundIfWeCancel(booking(6501, 10), { refundByUs: 50 }).amount).toBe(3250);
    expect(refundIfWeCancel(booking(0, 10), { refundByUs: 100 })).toMatchObject({ paid: 0, amount: 0 });
  });
  it("by the customer: the rules while the cancellation fee is on, everything while it is off", () => {
    expect(refundIfCancelled(booking(6500, 30), { cancellation: tiers, cancellationFeeOn: true } as never, at).amount).toBe(3250);
    expect(refundIfCancelled(booking(6500, 2), { cancellation: tiers, cancellationFeeOn: true } as never, at).amount).toBe(0);
    expect(refundIfCancelled(booking(6500, 2), { cancellation: tiers, cancellationFeeOn: false } as never, at).amount).toBe(6500);
  });
  it("a rule changed in Settings later is for new bookings: this one keeps what was agreed", () => {
    const agreed = { ...(booking(6500, 30) as object), priceSnapshot: { cancellation: [{ min_hours_before: 24, refund_percent: 100 }, { min_hours_before: 0, refund_percent: 0 }], refund_by_us: 80 } } as never;
    const now = { cancellation: tiers, cancellationFeeOn: true, refundByUs: 50 } as never;
    expect(refundIfCancelled(agreed, now, at).percent).toBe(100);
    expect(refundIfWeCancel(agreed, now).percent).toBe(80);
    const off = { cancellation: tiers, cancellationFeeOn: false, refundByUs: 100 } as never;
    expect([refundIfCancelled(agreed, off, at).percent, refundIfWeCancel(agreed, off).percent]).toEqual([100, 100]);
  });
  it("switches never saved: the late and cancellation fees are on, the advance is off", () => {
    expect(featuresFrom({ kits: true })).toMatchObject({ late_fee: true, cancellation_fee: true, advance: false, deposits: false, kits: true });
    expect(featuresFrom({ cancellation_fee: false }).cancellation_fee).toBe(false);
  });
});
