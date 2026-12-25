import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { finalLabelsAllowed, labelUrl, parseScan } from "./codes";
import { LABEL_SPECS, buildLabelSheet, buildTestPage, sheetGrid } from "./pdf";

describe("parseScan", () => {
  it("reads a label link from any of our addresses", () => {
    expect(parseScan("https://cameraforyou.lk/q/PWTVDKRK8H")).toEqual({ kind: "label", code: "PWTVDKRK8H" });
    expect(parseScan("https://cameraforyou-abc.vercel.app/q/pwtvdkrk8h")).toEqual({ kind: "label", code: "PWTVDKRK8H" });
  });
  it("reads a booking QR", () => {
    expect(parseScan("https://cameraforyou.lk/admin/bookings/CFY-7K4M")).toEqual({ kind: "booking", code: "CFY-7K4M" });
    expect(parseScan("https://cameraforyou.lk/admin/scan?code=CFY-7K4M")).toEqual({ kind: "booking", code: "CFY-7K4M" });
    expect(parseScan("https://cameraforyou.lk/admin/scan?code=nonsense")).toBeNull();
    expect(parseScan("cfy-7k4m")).toEqual({ kind: "booking", code: "CFY-7K4M" });
  });
  it("forgives how a short code is typed", () => {
    expect(parseScan("U-0042")).toEqual({ kind: "short", code: "U-0042" });
    expect(parseScan("u42")).toEqual({ kind: "short", code: "U-0042" });
    expect(parseScan(" U 0042 ")).toEqual({ kind: "short", code: "U-0042" });
  });
  it("reads a label code typed by hand", () => {
    expect(parseScan("pwtv-dkrk-8h")).toEqual({ kind: "label", code: "PWTVDKRK8H" });
  });
  it("ignores anything else", () => {
    expect(parseScan("")).toBeNull();
    expect(parseScan("https://example.com/somewhere")).toBeNull();
    expect(parseScan("https://cameraforyou.lk/q/SHORT")).toBeNull();
    expect(parseScan("hello world")).toBeNull();
    // I, O, 0 and 1 are never used in label codes.
    expect(parseScan("PWTVDKRK0I")).toBeNull();
  });
});

describe("labels", () => {
  it("puts only the /q/ link in the QR", () => {
    expect(labelUrl("https://cameraforyou.lk/", "PWTVDKRK8H")).toBe("https://cameraforyou.lk/q/PWTVDKRK8H");
  });
  it("blocks final labels until cameraforyou.lk is live", () => {
    expect(finalLabelsAllowed("https://cameraforyou.lk", true)).toBe(true);
    expect(finalLabelsAllowed("https://cameraforyou.lk", false)).toBe(false);
    expect(finalLabelsAllowed("https://cameraforyou-abc.vercel.app", true)).toBe(false);
    expect(finalLabelsAllowed("http://localhost:3000", true)).toBe(false);
  });
  it("fits whole labels on A4", () => {
    for (const size of ["standard", "small"] as const) {
      const g = sheetGrid(size);
      expect(g.cols * LABEL_SPECS[size].w).toBeLessThanOrEqual(210 - 16);
      expect(g.rows * LABEL_SPECS[size].h).toBeLessThanOrEqual(297 - 20);
      // The white margin around the QR fits inside the label.
      expect(LABEL_SPECS[size].qr + 2 * LABEL_SPECS[size].quiet).toBeLessThanOrEqual(LABEL_SPECS[size].h);
    }
    expect(sheetGrid("standard").perPage).toBe(24);
    expect(sheetGrid("small").perPage).toBe(52);
  });
  it("builds A4 pages at exact size", async () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ code: "PWTVDKRK8H", shortCode: `U-${String(i + 1).padStart(4, "0")}`, name: "Sony A7 III with a very long name that will not fit" }));
    const pdf = await PDFDocument.load(await buildLabelSheet("https://cameraforyou.lk", items, "standard", true));
    expect(pdf.getPageCount()).toBe(2);
    const { width, height } = pdf.getPage(0).getSize();
    expect(Math.round((width / 72) * 25.4)).toBe(210);
    expect(Math.round((height / 72) * 25.4)).toBe(297);
    const test = await PDFDocument.load(await buildTestPage("https://cameraforyou.lk", items[0]));
    expect(test.getPageCount()).toBe(1);
  });
});
