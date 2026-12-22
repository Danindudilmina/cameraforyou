import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { business } from "@/config/business";
import { formatDayTime, formatRs } from "@/lib/format";

/*
 * The rental agreement PDF signed at pickup (spec 11). Built on the server from the booking,
 * the terms version shown to the customer and the signature they drew. Stored privately and
 * emailed to the customer.
 */

export type AgreementInput = {
  code: string;
  customer: { name: string; phone: string; email: string | null };
  id: { type: string; number: string | null; checked: boolean };
  pickupAt: Date;
  returnAt: Date;
  place: string;
  items: { name: string; serial: string | null; inBox: string[] }[];
  money: { rentalFee: number; paidBefore: number; balancePaid: number; balanceMethod: string | null; deposit: number; depositMethod: string | null; depositNote: string | null };
  condition: { marks: string | null; photos: number };
  terms: { version: number; body: string; draft: boolean };
  signaturePng: Uint8Array | null;
  signedAt: Date;
  staffName: string;
};

const MAGENTA = rgb(0xbf / 255, 0x3c / 255, 0x7e / 255);
const INK = rgb(0x14 / 255, 0x14 / 255, 0x14 / 255);
const MUTED = rgb(0x5c / 255, 0x56 / 255, 0x5a / 255);
const DANGER = rgb(0xb3 / 255, 0x26 / 255, 0x1e / 255);

/** Standard PDF fonts only know Western characters: replace anything else so nothing breaks. */
const safe = (s: string) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/→/g, "->")
    .replace(/[^\x20-\x7E -ÿ–—•·×]/g, "?");

class Writer {
  page!: PDFPage;
  y = 0;
  constructor(
    private doc: PDFDocument,
    private font: PDFFont,
    private bold: PDFFont,
  ) {
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage([595, 842]); // A4
    this.y = 790;
  }
  ensure(h: number) {
    if (this.y - h < 60) this.newPage();
  }
  wrap(text: string, size: number, width: number, f: PDFFont): string[] {
    const out: string[] = [];
    for (const para of safe(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(next, size) > width && line) {
          out.push(line);
          line = word;
        } else line = next;
      }
      out.push(line);
    }
    return out;
  }
  text(text: string, o: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; x?: number; width?: number; gap?: number } = {}) {
    const size = o.size ?? 10;
    const f = o.bold ? this.bold : this.font;
    for (const l of this.wrap(text, size, o.width ?? 495, f)) {
      this.ensure(size + 4);
      this.page.drawText(l, { x: o.x ?? 50, y: this.y, size, font: f, color: o.color ?? INK });
      this.y -= size + 4;
    }
    this.y -= o.gap ?? 0;
  }
  row(left: string, right: string, boldRow = false) {
    this.ensure(16);
    const f = boldRow ? this.bold : this.font;
    this.page.drawText(safe(left), { x: 50, y: this.y, size: 10, font: f, color: INK });
    const r = safe(right);
    this.page.drawText(r, { x: 545 - f.widthOfTextAtSize(r, 10), y: this.y, size: 10, font: f, color: INK });
    this.y -= 15;
  }
  rule() {
    this.ensure(10);
    this.page.drawLine({ start: { x: 50, y: this.y + 4 }, end: { x: 545, y: this.y + 4 }, thickness: 0.5, color: rgb(0.9, 0.88, 0.89) });
    this.y -= 8;
  }
  heading(s: string) {
    this.y -= 6;
    this.text(s, { size: 12, bold: true, gap: 2 });
  }
}

const method = (m: string | null) => (m === "bank_transfer" ? "bank transfer" : m === "cash" ? "cash" : "");

export async function buildAgreementPdf(a: AgreementInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Rental agreement ${a.code}`);
  doc.setAuthor(business.name);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const w = new Writer(doc, font, bold);

  w.page.drawText("camera", { x: 50, y: w.y, size: 18, font, color: INK });
  w.page.drawText("foryou.", { x: 50 + font.widthOfTextAtSize("camera", 18), y: w.y, size: 18, font, color: MAGENTA });
  w.y -= 30;
  w.text("Rental agreement", { size: 18, bold: true, gap: 2 });
  w.text(`Booking ${a.code} · ${business.name}, ${a.place}`, { color: MUTED, gap: 4 });
  if (a.terms.draft) w.text("DRAFT TERMS: not yet checked by a lawyer.", { bold: true, color: DANGER, gap: 4 });

  w.heading("Customer");
  w.text([a.customer.name, a.customer.phone, a.customer.email].filter(Boolean).join(" · "));
  w.text(`ID: original ${a.id.type.toUpperCase()} ${a.id.checked ? "checked at pickup" : "NOT checked"}${a.id.number ? `, number ${a.id.number}` : ""}`);

  w.heading("Rental");
  w.row("Pickup", formatDayTime(a.pickupAt));
  w.row("Return by", formatDayTime(a.returnAt));
  w.row("Place", a.place);

  w.heading("Gear");
  for (const i of a.items) {
    w.text(`${i.name}${i.serial ? ` · serial ${i.serial}` : ""}`, { bold: true });
    if (i.inBox.length) w.text(`In the box: ${i.inBox.join(", ")}`, { color: MUTED, x: 62, width: 483 });
  }
  w.text(`Condition at pickup: ${a.condition.marks?.trim() || "no marks noted"}. ${a.condition.photos} photo(s) taken.`, { gap: 2 });

  w.heading("Money");
  w.row("Rental fee", formatRs(a.money.rentalFee));
  w.row("Paid before pickup", formatRs(a.money.paidBefore));
  w.row(`Paid at pickup${a.money.balanceMethod ? ` (${method(a.money.balanceMethod)})` : ""}`, formatRs(a.money.balancePaid));
  // No deposit (deposits switched off, or lowered to 0): the deposit lines are left out.
  if (a.money.deposit > 0) {
    w.rule();
    w.row(`Refundable deposit held${a.money.depositMethod ? ` (${method(a.money.depositMethod)})` : ""}`, formatRs(a.money.deposit), true);
    if (a.money.depositNote) w.text(a.money.depositNote, { color: MUTED });
    w.text("The deposit is returned when the gear comes back complete and undamaged, less any charges shown to you.", { color: MUTED, gap: 2 });
  }

  w.heading(`Rental terms (version ${a.terms.version})`);
  w.text(a.terms.body.replace(/\*\*/g, "").replace(/^#+\s*/gm, ""), { size: 9 });

  w.heading("Signature");
  w.ensure(110);
  if (a.signaturePng) {
    const img = await doc.embedPng(a.signaturePng);
    const scale = Math.min(240 / img.width, 80 / img.height);
    w.page.drawImage(img, { x: 50, y: w.y - img.height * scale, width: img.width * scale, height: img.height * scale });
    w.y -= img.height * scale + 6;
  }
  w.page.drawLine({ start: { x: 50, y: w.y }, end: { x: 300, y: w.y }, thickness: 0.5, color: INK });
  w.y -= 14;
  w.text(`Signed by ${a.customer.name} on ${formatDayTime(a.signedAt)} (Colombo time). Handed over by ${a.staffName}.`, { color: MUTED });

  return doc.save();
}
