/*
 * Auto-framing for gear photos (owner request, 20 Dec 2026): every card photo shows the gear the same
 * size, centred, on its own plain background, in the same 4:3 frame. Works only on photos taken on a
 * plain background (a table with white paper or a sheet); otherwise the photo is kept as taken.
 * Pure maths on pixels, so it is tested without a browser; photo-upload.ts does the drawing.
 */

/** The output frame: 4:3, the shape of every product card. */
export const FRAME = { width: 1600, height: 1200 } as const;
/** How much of the frame the gear fills (the rest is even space round it). */
export const FILL = 0.8;

type Rgb = [number, number, number];
export type Box = { x: number; y: number; w: number; h: number };
export type Subject = { ok: true; box: Box; bg: Rgb } | { ok: false; reason: "busy" | "empty" | "full" };

const dist = (d: Uint8ClampedArray, i: number, c: Rgb) => Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2]);

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}

/**
 * Finds the gear in a (small) RGBA image: the background colour is taken from the edges, the gear is
 * everything clearly different from it. Thin specks and soft shadows are ignored.
 */
export function findSubject(data: Uint8ClampedArray, w: number, h: number): Subject {
  const edge = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  const border: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= edge && x < w - edge && y >= edge && y < h - edge) continue;
      border.push((y * w + x) * 4);
    }
  }
  const bg: Rgb = [median(border.map((i) => data[i])), median(border.map((i) => data[i + 1])), median(border.map((i) => data[i + 2]))];
  // A plain background: most of the edge is close to one colour.
  const plain = border.filter((i) => dist(data, i, bg) < 40).length / border.length;
  if (plain < 0.7) return { ok: false, reason: "busy" };

  const rows = new Array<number>(h).fill(0);
  const cols = new Array<number>(w).fill(0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (dist(data, (y * w + x) * 4, bg) > 48) {
        rows[y]++;
        cols[x]++;
      }
    }
  }
  // A row or column counts only if enough of it is gear (ignores dust and stray threads).
  const minRow = Math.max(2, Math.round(w * 0.01));
  const minCol = Math.max(2, Math.round(h * 0.01));
  const top = rows.findIndex((n) => n >= minRow);
  const left = cols.findIndex((n) => n >= minCol);
  if (top < 0 || left < 0) return { ok: false, reason: "empty" };
  const bottom = h - 1 - [...rows].reverse().findIndex((n) => n >= minRow);
  const right = w - 1 - [...cols].reverse().findIndex((n) => n >= minCol);
  const box = { x: Math.max(0, left - 1), y: Math.max(0, top - 1), w: Math.min(w, right + 2) - Math.max(0, left - 1), h: Math.min(h, bottom + 2) - Math.max(0, top - 1) };
  if (box.w * box.h < w * h * 0.01) return { ok: false, reason: "empty" };
  // Gear touching three or more edges: it already fills the photo (or the background isn't separate).
  const touches = [box.x <= 1, box.y <= 1, box.x + box.w >= w - 1, box.y + box.h >= h - 1].filter(Boolean).length;
  if (touches >= 3) return { ok: false, reason: "full" };
  return { ok: true, box, bg };
}

/**
 * Where to draw the whole photo on the frame so the gear (box, in the photo's own pixels) sits in the
 * middle and fills FILL of the frame.
 */
export function placeInFrame(box: Box, frame: { width: number; height: number } = FRAME, fill = FILL) {
  const scale = Math.min((frame.width * fill) / box.w, (frame.height * fill) / box.h);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return { scale, dx: frame.width / 2 - cx * scale, dy: frame.height / 2 - cy * scale };
}

export function rgbCss([r, g, b]: Rgb): string {
  return `rgb(${r} ${g} ${b})`;
}
