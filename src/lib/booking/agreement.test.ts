import { describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";

vi.mock("server-only", () => ({}));
const { buildAgreementPdf } = await import("./agreement");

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
  });
});
