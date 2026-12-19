import { describe, expect, it } from "vitest";
import { FILL, FRAME, findSubject, placeInFrame } from "./photo-frame";

/** A w×h photo with background colour bg and optional rectangles of other colours. */
function photo(w: number, h: number, bg: [number, number, number], rects: { x: number; y: number; w: number; h: number; c: [number, number, number] }[] = [], noise = 0) {
  const d = new Uint8ClampedArray(w * h * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31 - 0.5) * 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = rects.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
      const c = r ? r.c : bg;
      const i = (y * w + x) * 4;
      d[i] = c[0] + rnd() * noise;
      d[i + 1] = c[1] + rnd() * noise;
      d[i + 2] = c[2] + rnd() * noise;
      d[i + 3] = 255;
    }
  return d;
}

describe("auto-framing gear photos", () => {
  it("finds black gear on white paper, off to one side", () => {
    const s = findSubject(photo(200, 150, [245, 244, 240], [{ x: 20, y: 30, w: 60, h: 40, c: [20, 20, 22] }], 6), 200, 150);
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(Math.abs(s.box.x - 20)).toBeLessThanOrEqual(1);
    expect(Math.abs(s.box.y - 30)).toBeLessThanOrEqual(1);
    expect(Math.abs(s.box.w - 60)).toBeLessThanOrEqual(2);
    expect(Math.abs(s.box.h - 40)).toBeLessThanOrEqual(2);
    expect(s.bg[0]).toBeGreaterThan(230);
  });

  it("ignores a speck of dust", () => {
    const s = findSubject(photo(200, 150, [250, 250, 250], [{ x: 80, y: 50, w: 50, h: 50, c: [30, 30, 30] }, { x: 180, y: 10, w: 1, h: 1, c: [0, 0, 0] }]), 200, 150);
    expect(s.ok && s.box.x + s.box.w).toBeLessThanOrEqual(132);
  });

  it("keeps a photo as taken when the background is busy", () => {
    const busy = photo(120, 90, [128, 128, 128], [], 0);
    for (let i = 0; i < busy.length; i += 4) busy[i] = busy[i + 1] = busy[i + 2] = (i * 37) % 256; // stripes and clutter
    expect(findSubject(busy, 120, 90)).toEqual({ ok: false, reason: "busy" });
  });

  it("keeps a photo with no gear, or gear filling the whole photo, as taken", () => {
    expect(findSubject(photo(100, 75, [240, 240, 240]), 100, 75)).toEqual({ ok: false, reason: "empty" });
    expect(findSubject(photo(100, 75, [240, 240, 240], [{ x: 0, y: 4, w: 100, h: 71, c: [10, 10, 10] }]), 100, 75).ok).toBe(false);
  });

  it("puts every gear in the middle of the 4:3 frame at the same size", () => {
    for (const box of [
      { x: 100, y: 900, w: 1200, h: 800 }, // wide camera low in a big photo
      { x: 2000, y: 100, w: 400, h: 1500 }, // tall lens to the right
    ]) {
      const { scale, dx, dy } = placeInFrame(box);
      const left = dx + box.x * scale;
      const top = dy + box.y * scale;
      const w = box.w * scale;
      const h = box.h * scale;
      expect(left + w / 2).toBeCloseTo(FRAME.width / 2);
      expect(top + h / 2).toBeCloseTo(FRAME.height / 2);
      // Fills 80% of the frame on its longer side, never more.
      expect(Math.max(w / FRAME.width, h / FRAME.height)).toBeCloseTo(FILL);
    }
  });
});
