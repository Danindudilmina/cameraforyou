import { describe, expect, it } from "vitest";
import { openForBooking, openForUnit } from "./open";

describe("what a scan opens by itself", () => {
  it("an item: its pickup or return, with the item ticked", () => {
    expect(openForUnit({ kind: "pickup", code: "CFY-7K4M", customer: "", when: "" }, "U-0003")).toBe("/admin/bookings/CFY-7K4M/pickup?scan=U-0003");
    expect(openForUnit({ kind: "return", code: "CFY-7K4M", customer: "", when: "", overdue: true }, "U-0003")).toBe("/admin/bookings/CFY-7K4M/return?scan=U-0003");
    expect(openForUnit({ kind: "inspect", code: "CFY-7K4M" }, "U-0003")).toBe("/admin/bookings/CFY-7K4M/return");
  });
  it("an item with nothing to hand over: stays on the Scan screen", () => {
    expect(openForUnit({ kind: "available", nextBooking: null }, "U-0003")).toBeUndefined();
    expect(openForUnit({ kind: "maintenance", reservationId: "x", reason: "", until: "" }, "U-0003")).toBeUndefined();
    expect(openForUnit({ kind: "lost" }, "U-0003")).toBeUndefined();
  });
  it("a booking: the step that comes next, or the booking", () => {
    const at = (status: string, toCheck = false) => openForBooking({ code: "CFY-7K4M", status, toCheck });
    expect(at("confirmed")).toBe("/admin/bookings/CFY-7K4M/pickup");
    expect(at("picked_up")).toBe("/admin/bookings/CFY-7K4M/return");
    expect(at("returned", true)).toBe("/admin/bookings/CFY-7K4M/return");
    for (const s of ["returned", "closed", "cancelled", "awaiting_review", "no_show"]) expect(at(s)).toBe("/admin/bookings/CFY-7K4M");
  });
});
