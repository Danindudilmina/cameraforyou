import { describe, expect, it } from "vitest";
import { openForUnit } from "./open";

describe("what a scanned item opens by itself", () => {
  it("its booking page, never the pickup or return itself", () => {
    expect(openForUnit({ kind: "pickup", code: "CFY-7K4M", customer: "", when: "" }, "U-0003")).toBe("/admin/bookings/CFY-7K4M?scan=U-0003");
    expect(openForUnit({ kind: "return", code: "CFY-7K4M", customer: "", when: "", overdue: true }, "U-0003")).toBe("/admin/bookings/CFY-7K4M?scan=U-0003");
    expect(openForUnit({ kind: "inspect", code: "CFY-7K4M" }, "U-0003")).toBe("/admin/bookings/CFY-7K4M");
  });
  it("nothing when there is no booking to hand over", () => {
    expect(openForUnit({ kind: "available", nextBooking: null }, "U-0003")).toBeUndefined();
    expect(openForUnit({ kind: "maintenance", reservationId: "x", reason: "", until: "" }, "U-0003")).toBeUndefined();
    expect(openForUnit({ kind: "lost" }, "U-0003")).toBeUndefined();
  });
});
