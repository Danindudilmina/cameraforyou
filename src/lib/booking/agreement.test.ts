import { describe, expect, it, vi } from "vitest";
import { inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";

vi.mock("server-only", () => ({}));
const { buildAgreementPdf } = await import("./agreement");
const { outline, scriptRuns } = await import("./script-font");

/** The words the PDF prints with its own font (outlines are not words). */
async function words(v: { name: string; terms: string }): Promise<string> {
  const t = new Date("2027-01-25T04:30:00Z");
  const bytes = await buildAgreementPdf({
    code: "CFY-TEST", customer: { name: v.name, phone: "077 123 4567", email: null }, id: { type: "nic", number: null, checked: true }, pickupAt: t, returnAt: t, place: "Moratuwa", items: [],
    money: { rentalFee: 1000, paidBefore: 0, balancePaid: 1000, balanceMethod: "cash", deposit: 0, depositMethod: null, depositNote: null },
    condition: { marks: null, photos: 0 }, terms: { version: 1, body: v.terms, draft: false }, signaturePng: null, signedAt: t, staffName: "Staff",
  });
  const raw = Buffer.from(bytes).toString("latin1");
  const open = [...raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].flatMap((m) => {
    try {
      return [inflateSync(Buffer.from(m[1], "latin1")).toString("latin1")];
    } catch {
      return [];
    }
  });
  return [...open.join("\n").matchAll(/<([0-9A-Fa-f]+)> Tj/g)].map((m) => Buffer.from(m[1], "hex").toString("latin1")).join("|");
}

describe("buildAgreementPdf", () => {
  it("builds a PDF even with long terms and characters the font can't show", async () => {
    const bytes = await buildAgreementPdf({
      code: "CFY-TEST",
      customer: { name: "නිමල් Perera", phone: "077 123 4567", email: "test@example.invalid" },
      id: { type: "nic", number: "200012345678", checked: true },
      pickupAt: new Date("2027-01-25T04:30:00Z"),
      returnAt: new Date("2027-01-27T04:30:00Z"),
      place: "Moratuwa",
      items: [{ name: "Canon EOS R6 “body”", serial: "SN123", inBox: ["Battery", "Charger", "Strap"] }],
      money: { rentalFee: 19000, paidBefore: 9500, balancePaid: 9500, balanceMethod: "cash", deposit: 30000, depositMethod: "cash", depositNote: null },
      condition: { marks: "Small scratch on the base → left side", photos: 6 },
      terms: { version: 1, body: "## Terms\n\n" + "You look after the gear. ".repeat(400), draft: true },
      signaturePng: null,
      signedAt: new Date("2027-01-25T04:35:00Z"),
      staffName: "Owner",
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    if (process.env.PDF_OUT) (await import("node:fs")).writeFileSync(process.env.PDF_OUT, bytes);
  });
  it("draws Sinhala and Tamil names, in the same line as English", () => {
    expect(scriptRuns("නිමල් Perera, கவிதா")).toEqual([
      { text: "නිමල්", script: "sinhala" },
      { text: " Perera, ", script: null },
      { text: "கவிதா", script: "tamil" },
    ]);
    for (const [word, script] of [["නිමල්", "sinhala"], ["ශ්‍රී", "sinhala"], ["கவிதா", "tamil"]] as const) {
      const w = outline(word, script, 10);
      expect(w.width).toBeGreaterThan(5);
      expect(w.paths.length).toBeGreaterThan(0);
    }
    // Joined letters really are joined: fewer shapes than characters typed.
    expect(outline("ශ්‍රී", "sinhala", 10).paths.length).toBeLessThan([..."ශ්‍රී"].length);
  });
  it("nothing in the name or the terms is printed as question marks", async () => {
    const text = await words({ name: "නිමල් Perera", terms: "First line\nSecond line" });
    expect(text).not.toContain("?");
    expect(text).toContain("First line");
    expect(text).toContain("Perera");
  });
});
