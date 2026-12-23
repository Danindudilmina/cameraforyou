import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { parseCalParams, shortUnitName } = await import("./calendar-data");

describe("admin calendar", () => {
  it("unit names drop the repeated product name", () => {
    expect(shortUnitName("Canon EOS R6 (DEMO)", "Canon EOS R6 #1", "SN1")).toBe("#1");
    expect(shortUnitName("Sony A7 III", "Body B", "SN2")).toBe("Body B");
    expect(shortUnitName("Sony A7 III", null, "SN3")).toBe("SN3");
    expect(shortUnitName("Sony A7 III", "Sony A7 III", "SN4")).toBe("Sony A7 III");
  });

  it("one week by default; bad values are ignored", () => {
    expect(parseCalParams({}, "2026-12-20")).toEqual({ from: "2026-12-20", day: "2026-12-20", span: 7, place: null, busyOnly: false, showFree: false });
    expect(parseCalParams({ span: "14", place: "galle", busy: "1", from: "2027-01-01" }, "2026-12-20")).toMatchObject({ span: 14, place: "galle", busyOnly: true, from: "2027-01-01" });
    expect(parseCalParams({ span: "99", place: "<x>", from: "junk" }, "2026-12-20")).toMatchObject({ span: 7, place: null, from: "2026-12-20" });
    expect(parseCalParams({ span: "10" }, "2026-12-20").span).toBe(10);
    expect(parseCalParams({ span: "42" }, "2026-12-20").span).toBe(42);
    expect(parseCalParams({ span: "0" }, "2026-12-20").span).toBe(7);
    expect(parseCalParams({ span: "43" }, "2026-12-20").span).toBe(7);
  });
});
