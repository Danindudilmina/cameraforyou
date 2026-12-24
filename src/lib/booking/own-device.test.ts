import { describe, expect, it } from "vitest";
import { provesOwner } from "./own-device";

const since = "2026-12-01T10:00:00Z";

describe("which bookings show that a device is the customer's own", () => {
  it("the one made as they signed up", () => {
    expect(provesOwner({ status: "confirmed", createdAt: "2026-12-01T10:00:02Z" }, since)).toBe(true);
    expect(provesOwner({ status: "cancelled", createdAt: "2026-12-01T10:00:02Z" }, since)).toBe(true);
  });
  it("one collected with ID", () => {
    for (const status of ["picked_up", "returned", "closed"] as const) expect(provesOwner({ status, createdAt: "2026-12-20T10:00:00Z" }, since)).toBe(true);
  });
  it("never a later booking anyone could have made with the number", () => {
    for (const status of ["held", "confirmed", "awaiting_payment", "cancelled", "no_show"] as const) expect(provesOwner({ status, createdAt: "2026-12-20T10:00:00Z" }, since)).toBe(false);
  });
});
