import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { CAMERA_PATH, FORYOU_PATH } from "@/components/brand/Logo";
import { labelUrl } from "./codes";

/*
 * QR labels as a PDF at exact size (docs/addon-qr-whatsapp.md, Part A).
 * The QR is black on white with a clear white margin and nothing inside it, so small labels
 * scan easily. Beside it: the wordmark and the short code staff can type if the label is scratched.
 * Until cameraforyou.lk is live every label says TEST.
 */

export type LabelSize = "standard" | "small";
export type LabelItem = { code: string; shortCode: string; name: string };

const MM = 72 / 25.4;
const BLACK = rgb(0, 0, 0);
const MAGENTA = rgb(0xbf / 255, 0x3c / 255, 0x7e / 255);
const GUIDE = rgb(0.8, 0.8, 0.8);
const A4 = { w: 210, h: 297 };

/**
 * Sizes in mm. `qr` is the printed QR itself. `quiet` is the white margin around it, about four
 * QR squares wide: the label must carry it, because what is around the label may be a black camera.
 */
export const LABEL_SPECS = {
  standard: { w: 64, h: 33, qr: 25, quiet: 4, pad: 3, code: 15, name: 6.5, test: 9 },
  small: { w: 40, h: 20, qr: 15, quiet: 2.5, pad: 2, code: 10, name: 0, test: 7 },
} as const;

/** How many labels fit on one A4 sheet (8 mm side and 10 mm top margins for home printers). */
export function sheetGrid(size: LabelSize) {
  const s = LABEL_SPECS[size];
  const cols = Math.floor((A4.w - 16) / s.w);
  const rows = Math.floor((A4.h - 20) / s.h);
  return { cols, rows, perPage: cols * rows, left: (A4.w - cols * s.w) / 2, top: (A4.h - rows * s.h) / 2 };
}

const safe = (s: string) => s.replace(/[^\x20-\x7E]/g, "?");

function fit(font: PDFFont, text: string, size: number, maxWidth: number): string {
  let t = safe(text);
  if (font.widthOfTextAtSize(t, size) <= maxWidth) return t;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}...`;
}

/** Draws the QR modules as black squares; `size` is the QR's width in mm. */
function drawQr(page: PDFPage, text: string, x: number, yTop: number, size: number) {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const cell = (size * MM) / n;
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!qr.modules.get(r, c)) {
        c++;
        continue;
      }
      const start = c;
      while (c < n && qr.modules.get(r, c)) c++;
      // A hair wider than the cell so no white seams appear between modules.
      page.drawRectangle({ x: x * MM + start * cell, y: yTop * MM - (r + 1) * cell, width: (c - start) * cell + 0.05, height: cell + 0.05, color: BLACK });
    }
  }
}

/** The wordmark (redrawn outlines, never live text): "camera" black, "foryou." magenta. */
function drawWordmark(page: PDFPage, x: number, yTop: number, width: number) {
  // viewBox 46 -747 7274 945
  const scale = (width * MM) / 7274;
  const ox = x * MM - 46 * scale;
  const oy = yTop * MM - 747 * scale;
  page.drawSvgPath(CAMERA_PATH, { x: ox, y: oy, scale, color: BLACK });
  page.drawSvgPath(FORYOU_PATH, { x: ox, y: oy, scale, color: MAGENTA });
}

type Fonts = { bold: PDFFont; regular: PDFFont };

/** One label with its top-left corner at (x, yTop) in mm, measured from the page's bottom-left. */
function drawLabel(page: PDFPage, fonts: Fonts, site: string, item: LabelItem, size: LabelSize, test: boolean, x: number, yTop: number) {
  const s = LABEL_SPECS[size];
  page.drawRectangle({ x: x * MM, y: (yTop - s.h) * MM, width: s.w * MM, height: s.h * MM, color: rgb(1, 1, 1), borderColor: GUIDE, borderWidth: 0.25 });
  drawQr(page, labelUrl(site, item.code), x + s.quiet, yTop - (s.h - s.qr) / 2, s.qr);

  const tx = x + s.quiet + s.qr + s.pad;
  const tw = s.w - (tx - x) - s.pad;
  let y = yTop - s.pad;
  const markW = Math.min(tw, size === "standard" ? 28 : 19);
  drawWordmark(page, tx, y, markW);
  y -= markW / 7.6974 + (size === "standard" ? 3 : 1.6);

  const codePt = s.code;
  page.drawText(fit(fonts.bold, item.shortCode, codePt, tw * MM), { x: tx * MM, y: y * MM - codePt * 0.8, size: codePt, font: fonts.bold, color: BLACK });
  y -= (codePt * 0.95) / MM + 1;

  if (s.name > 0) {
    page.drawText(fit(fonts.regular, item.name, s.name, tw * MM), { x: tx * MM, y: y * MM - s.name * 0.8, size: s.name, font: fonts.regular, color: BLACK });
  }
  if (test) {
    const pt = s.test;
    const w = fonts.bold.widthOfTextAtSize("TEST", pt) / MM + 2;
    const h = pt / MM + 1.2;
    const bx = x + s.w - s.pad - w;
    const by = yTop - s.h + s.pad * 0.6;
    page.drawRectangle({ x: bx * MM, y: by * MM, width: w * MM, height: h * MM, borderColor: BLACK, borderWidth: 0.8 });
    page.drawText("TEST", { x: (bx + 1) * MM, y: (by + 0.8) * MM, size: pt, font: fonts.bold, color: BLACK });
  }
}

async function start() {
  const doc = await PDFDocument.create();
  doc.setTitle("Camera For You QR labels");
  doc.setCreator("cameraforyou.lk");
  const fonts = { bold: await doc.embedFont(StandardFonts.HelveticaBold), regular: await doc.embedFont(StandardFonts.Helvetica) };
  return { doc, fonts };
}

/** A4 sheets of labels, in the order given. */
export async function buildLabelSheet(site: string, items: LabelItem[], size: LabelSize, test: boolean): Promise<Uint8Array> {
  const { doc, fonts } = await start();
  const g = sheetGrid(size);
  const s = LABEL_SPECS[size];
  for (let i = 0; i < Math.max(items.length, 1); i += g.perPage) {
    const page = doc.addPage([A4.w * MM, A4.h * MM]);
    items.slice(i, i + g.perPage).forEach((item, n) => {
      const col = n % g.cols;
      const row = Math.floor(n / g.cols);
      drawLabel(page, fonts, site, item, size, test, g.left + col * s.w, A4.h - g.top - row * s.h);
    });
  }
  return doc.save();
}

/** One page to check the printer: a TEST label of each size and a 50 mm line to measure. */
export async function buildTestPage(site: string, item: LabelItem): Promise<Uint8Array> {
  const { doc, fonts } = await start();
  const page = doc.addPage([A4.w * MM, A4.h * MM]);
  const line = (text: string, y: number, size = 11, bold = false) =>
    page.drawText(safe(text), { x: 20 * MM, y: y * MM, size, font: bold ? fonts.bold : fonts.regular, color: BLACK });

  line("Printer check: Camera For You QR labels", A4.h - 25, 16, true);
  line("1. Measure the black line with a ruler. It must be exactly 50 mm.", A4.h - 35);
  line("   If not, print again with scale set to 'Actual size' or 100% (not 'Fit to page').", A4.h - 41);
  page.drawRectangle({ x: 20 * MM, y: (A4.h - 52) * MM, width: 50 * MM, height: 1.2 * MM, color: BLACK });
  page.drawText("50 mm", { x: 73 * MM, y: (A4.h - 52) * MM, size: 10, font: fonts.regular, color: BLACK });
  line("2. Scan both labels with the Scan screen. Each should show a green tick.", A4.h - 62);
  line(`Standard label (QR ${LABEL_SPECS.standard.qr} mm): bodies, lenses, flashes, bags`, A4.h - 74, 10, true);
  drawLabel(page, fonts, site, item, "standard", true, 20, A4.h - 78);
  line(`Small label (QR ${LABEL_SPECS.small.qr} mm): batteries, chargers; memory cards on their case`, A4.h - 118, 10, true);
  drawLabel(page, fonts, site, item, "small", true, 20, A4.h - 122);
  return doc.save();
}
