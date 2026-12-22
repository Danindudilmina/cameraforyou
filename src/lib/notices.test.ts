import { describe, expect, it } from "vitest";
import { countNew, since, toNotice, type Notice, type NoticeRow } from "./notices";

const row = (x: Partial<NoticeRow>): NoticeRow => ({
  id: "1",
  template: "owner_new_booking",
  subject: "New booking",
  body: "",
  created_at: "2026-12-23T04:00:00Z",
  bookings: { code: "CFY-AAAA", is_demo: false, customers: { full_name: "Sample Person" } },
  ...x,
});

describe("bell notices", () => {
  it("links a booking alert to its booking", () => {
    expect(toNotice(row({}), "staff")).toMatchObject({ kind: "new_booking", href: "/admin/bookings/CFY-AAAA", name: "Sample Person", code: "CFY-AAAA" });
    expect(toNotice(row({ template: "owner_extension_request" }), "staff")?.href).toBe("/admin/bookings/CFY-AAAA#extension");
    expect(toNotice(row({ template: "owner_next_affected:CFY-BBBB" }), "staff")?.kind).toBe("next_affected");
  });
  it("shows requests to the owner only", () => {
    expect(toNotice(row({ template: "owner_new_request" }), "owner")).not.toBeNull();
    expect(toNotice(row({ template: "owner_new_request" }), "staff")).toBeNull();
  });
  it("links a lost item to its unit", () => {
    const unit = "11111111-2222-3333-4444-555555555555";
    expect(toNotice(row({ template: "owner_lost_scanned", bookings: null, subject: "Lost or stolen item scanned: A7-01", body: `Button: Open it | https://x.test/admin/units/${unit}` }), "staff")).toMatchObject({ href: `/admin/units/${unit}`, name: "A7-01" });
  });
  it("leaves out customer messages, error reports and removed bookings", () => {
    expect(toNotice(row({ template: "confirmed" }), "owner")).toBeNull();
    expect(toNotice(row({ template: "owner_errors" }), "owner")).toBeNull();
    expect(toNotice(row({ bookings: null }), "owner")).toBeNull();
  });
  it("counts only what arrived after the last look", () => {
    const list = [{ at: "2026-12-23T04:00:00.5+00:00" }, { at: "2026-12-23T03:00:00Z" }] as Notice[];
    expect(countNew(list, "2026-12-23T03:30:00Z")).toBe(1);
    expect(countNew(list, list[0].at)).toBe(0);
    expect(countNew(list, null)).toBe(0);
  });
  it("says how long ago", () => {
    const now = Date.parse("2026-12-23T04:00:00Z");
    expect(since("2026-12-23T03:59:40Z", now)).toEqual({ unit: "now", n: 0 });
    expect(since("2026-12-23T03:55:00Z", now)).toEqual({ unit: "min", n: 5 });
    expect(since("2026-12-23T01:10:00Z", now)).toEqual({ unit: "hour", n: 2 });
    expect(since("2026-12-22T01:10:00Z", now)).toBeNull();
  });
});
