import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as fontkit from "fontkit";

/*
 * Sinhala and Tamil for the agreement PDF. The PDF's own fonts only know Western letters, and these
 * scripts join letters together, so each word is shaped here and drawn as outlines.
 * Fonts: Noto Sans Sinhala and Noto Sans Tamil (Open Font License, src/assets/fonts/OFL.txt).
 */

type Script = "sinhala" | "tamil";
export type Run = { text: string; script: Script | null };

const JOINERS = "\\u200C\\u200D";
const RUNS = new RegExp(`([\\u0D80-\\u0DFF][\\u0D80-\\u0DFF${JOINERS}]*)|([\\u0B80-\\u0BFF][\\u0B80-\\u0BFF${JOINERS}]*)|([^\\u0D80-\\u0DFF\\u0B80-\\u0BFF]+)`, "g");

/** The text in pieces of one script each. */
export function scriptRuns(text: string): Run[] {
  return [...text.matchAll(RUNS)].map((m) => ({ text: m[0], script: m[1] ? "sinhala" : m[2] ? "tamil" : null }));
}

const loaded = new Map<Script, fontkit.Font>();
function fontFor(script: Script): fontkit.Font {
  const had = loaded.get(script);
  if (had) return had;
  // Written out in full, so the build sees both files and takes them along.
  const file = script === "sinhala" ? join(process.cwd(), "src/assets/fonts/NotoSansSinhala_400Regular.ttf") : join(process.cwd(), "src/assets/fonts/NotoSansTamil_400Regular.ttf");
  const font = fontkit.create(readFileSync(file)) as fontkit.Font;
  loaded.set(script, font);
  return font;
}

/** The outlines of a word at this size: its width, and each letter as an SVG path with its place. */
export function outline(text: string, script: Script, size: number): { width: number; scale: number; paths: { d: string; x: number; y: number }[] } {
  const font = fontFor(script);
  const scale = size / font.unitsPerEm;
  const run = font.layout(text);
  let pen = 0;
  const paths = run.glyphs.flatMap((g, n) => {
    const p = run.positions[n];
    const at = { x: (pen + p.xOffset) * scale, y: p.yOffset * scale };
    pen += p.xAdvance;
    const d = g.path.scale(1, -1).toSVG();
    return d ? [{ d, ...at }] : [];
  });
  return { width: pen * scale, scale, paths };
}
