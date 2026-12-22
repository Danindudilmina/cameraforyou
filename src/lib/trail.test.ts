import { describe, expect, it } from "vitest";
import { cleanUrl, previousOf, step } from "./trail";

const walk = (...urls: string[]) => urls.reduce<string[]>((t, u) => step(t, u), []);
const A = "/admin/bookings/CFY-AAAA";

describe("trail", () => {
  it("goes back to where you came from, with the filters", () => {
    expect(previousOf(walk("/admin/notifications", A), A)).toBe("/admin/notifications");
    expect(previousOf(walk("/admin/bookings?status=confirmed", A), A)).toBe("/admin/bookings?status=confirmed");
  });
  it("knows the page before even when the new page is not written down yet", () => {
    expect(previousOf(["/admin/today"], A)).toBe("/admin/today");
  });
  it("never goes round in circles", () => {
    let t = walk("/admin/today", A, "/admin/units/1", A);
    expect(previousOf(t, A)).toBe("/admin/units/1");
    t = step(t, "/admin/units/1", true);
    expect(previousOf(t, "/admin/units/1")).toBe("/admin/today");
  });
  it("opened again another way: goes back to the newest way", () => {
    const p = "/gear/cameras/r6";
    expect(previousOf(walk(p, "/gear/cameras", "/", "/gear?shoot=wedding", p), p)).toBe("/gear?shoot=wedding");
  });
  it("skips finished pickup, return and new forms", () => {
    expect(previousOf(walk("/admin/today", A, `${A}/pickup`, A), A)).toBe("/admin/today");
    expect(previousOf(walk("/admin/gear", "/admin/gear/new", "/admin/gear/7"), "/admin/gear/7")).toBe("/admin/gear");
    expect(previousOf(walk("/admin/scan", `${A}/return`), `${A}/return`)).toBe("/admin/scan");
  });
  it("a changed filter is the same page", () => {
    expect(walk("/gear", "/gear?sort=price")).toEqual(["/gear?sort=price"]);
  });
  it("keeps admin and the customer site apart", () => {
    expect(previousOf(walk("/admin/today", "/gear/lenses/a"), "/gear/lenses/a")).toBeNull();
    expect(previousOf(walk("/gear", "/admin/today"), A)).toBe("/admin/today");
  });
  it("opened from a link: nothing before", () => {
    expect(previousOf(walk(A), A)).toBeNull();
  });
  it("drops one-time messages and scanned codes", () => {
    expect(cleanUrl("/admin/scan", "code=ABC&mode=stock")).toBe("/admin/scan?mode=stock");
    expect(cleanUrl(A, "done=pickup")).toBe(A);
  });
});
