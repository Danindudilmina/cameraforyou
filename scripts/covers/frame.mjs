import sharp from "sharp";

/*
 * Makes a 4:3 cover from a photo of gear on a plain background: the gear is found, centred, and the
 * background becomes the site's off-white. Loose things at the edge (a table line) are painted out.
 */
export const FRAME = { width: 1600, height: 1200 };
const TARGET = [0xfa, 0xf8, 0xf9];
const FILL = 0.8;
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];

/** Draw a shape (points in % of the photo) as a mask, 0 to 255. */
const shape = async (polys, w, h) =>
  new Uint8Array(
    await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#000"/>${polys.map((p) => `<polygon fill="#fff" points="${p.map(([x, y]) => `${(x * w) / 100},${(y * h) / 100}`).join(" ")}"/>`).join("")}</svg>`))
      .extractChannel(0)
      .raw()
      .toBuffer(),
  );

/** Blur a one-channel mask (0 to 255). */
const blur = async (mask, width, height, sigma) => new Uint8Array(await sharp(Buffer.from(mask), { raw: { width, height, channels: 1 } }).blur(sigma).extractChannel(0).raw().toBuffer());

/**
 * `exclude`: shapes to paint out (something touching the gear). `outline`: the gear's own edge, checked by
 * eye, for photos where the background is not plain.
 */
export async function makeCover(input, { outline, exclude } = {}) {
  const { data: px, info } = await sharp(input).rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const k = Math.min(1, 600 / Math.max(W, H));
  const w = Math.round(W * k);
  const h = Math.round(H * k);
  const small = await sharp(px, { raw: { width: W, height: H, channels: 3 } }).resize(w, h, { fit: "fill" }).blur(0.8).raw().toBuffer();

  const e = Math.max(2, Math.round(Math.min(w, h) * 0.02));
  const edge = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < e || x >= w - e || y < e || y >= h - e) edge.push(y * w + x);
  const bg = [0, 1, 2].map((c) => median(edge.map((i) => small[i * 3 + c])));
  const light = Math.min(...bg) >= 170;
  const far = (i, r) => Math.hypot(small[i * 3] - r[0], small[i * 3 + 1] - r[1], small[i * 3 + 2] - r[2]);
  const plain = edge.filter((i) => far(i, bg) < 60).length / edge.length;
  if (plain < 0.7 && !outline) return { ok: false, reason: "background not plain" };

  const cutOut = exclude ? await shape(exclude, w, h) : null;
  // Background: grows in from the edges through soft changes of tone.
  const back = new Uint8Array(w * h);
  const queue = edge.filter((i) => far(i, bg) < 45);
  cutOut?.forEach((v, i) => {
    if (v > 127) back[i] = 1;
  });
  queue.forEach((i) => (back[i] = 1));
  const limit = light ? 95 : 55;
  while (queue.length) {
    const i = queue.pop();
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= w * h || back[j]) continue;
      const step = Math.hypot(small[i * 3] - small[j * 3], small[i * 3 + 1] - small[j * 3 + 1], small[i * 3 + 2] - small[j * 3 + 2]);
      if (step < 7 && far(j, bg) < limit) {
        back[j] = 1;
        queue.push(j);
      }
    }
  }
  // The gear is the biggest piece left; everything else is painted out.
  const label = new Int32Array(w * h);
  let best = 0;
  let bestSize = 0;
  let n = 0;
  for (let s = 0; s < w * h; s++) {
    if (back[s] || label[s]) continue;
    n++;
    let size = 0;
    const st = [s];
    label[s] = n;
    while (st.length) {
      const i = st.pop();
      size++;
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || back[j] || label[j]) continue;
        label[j] = n;
        st.push(j);
      }
    }
    if (size > bestSize) {
      bestSize = size;
      best = n;
    }
  }
  if (bestSize < w * h * 0.03) return { ok: false, reason: "no gear found" };
  let gear = Uint8Array.from(label, (l) => (l === best ? 255 : 0));
  // Close small gaps, drop thin threads.
  const grown = (await blur(gear, w, h, 3)).map((v) => (v > 40 ? 255 : 0));
  const closed = (await blur(grown, w, h, 3)).map((v) => (v > 215 ? 255 : 0));
  gear = gear.map((v, i) => (v && closed[i] ? 255 : closed[i]));
  if (outline) gear = (await shape([outline], w, h)).map((v) => (v > 127 ? 255 : 0));
  const rows = new Uint32Array(h);
  const cols = new Uint32Array(w);
  gear.forEach((v, i) => {
    if (!v) return;
    rows[(i / w) | 0]++;
    cols[i % w]++;
  });
  const first = (a, min) => a.findIndex((v) => v >= min);
  const last = (a, min) => a.length - 1 - [...a].reverse().findIndex((v) => v >= min);
  const box = { l: first(cols, 3), r: last(cols, 3) + 1, t: first(rows, 3), b: last(rows, 3) + 1 };

  const other = Uint8Array.from(label, (l, i) => ((l && l !== best && !gear[i]) || cutOut?.[i] > 127 ? 255 : 0));
  // Light background: keep the soft shadow round the gear. Dark background: cut the gear out.
  const near = light ? await blur((await blur(gear, w, h, 5)).map((v) => (v > 12 ? 255 : 0)), w, h, 8) : await blur(gear, w, h, 0.8);
  const keep = Uint8Array.from(near, (v, i) => (other[i] ? 0 : v));
  const big = outline ? await blur(await shape([outline], W, H), W, H, 1.6) : await sharp(Buffer.from(await blur(keep, w, h, 1)), { raw: { width: w, height: h, channels: 1 } }).resize(W, H, { fit: "fill", kernel: "cubic" }).extractChannel(0).raw().toBuffer();
  const gain = light ? bg.map((v) => 252 / v) : [1, 1, 1];
  const out = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    const a = big[i] / 255;
    for (let c = 0; c < 3; c++) {
      const v = px[i * 3 + c] * gain[c];
      const lit = light ? Math.min(1, v / 250) * TARGET[c] : v;
      out[i * 3 + c] = Math.round(TARGET[c] + (Math.min(255, lit) - TARGET[c]) * a);
    }
  }

  const bw = (box.r - box.l) / k;
  const bh = (box.b - box.t) / k;
  const scale = Math.min((FRAME.width * FILL) / bw, (FRAME.height * FILL) / bh);
  const sw = Math.round(W * scale);
  const sh = Math.round(H * scale);
  const left = Math.round(FRAME.width / 2 - ((box.l + box.r) / 2 / k) * scale);
  const top = Math.round(FRAME.height / 2 - ((box.t + box.b) / 2 / k) * scale);
  const cut = { left: Math.max(0, -left), top: Math.max(0, -top) };
  const cw = Math.min(sw - cut.left, FRAME.width - Math.max(0, left));
  const ch = Math.min(sh - cut.top, FRAME.height - Math.max(0, top));
  const photo = await sharp(out, { raw: { width: W, height: H, channels: 3 } }).resize(sw, sh, { fit: "fill" }).png().toBuffer();
  const piece = await sharp(photo).extract({ ...cut, width: cw, height: ch }).png().toBuffer();
  const cover = await sharp({ create: { ...FRAME, channels: 3, background: { r: TARGET[0], g: TARGET[1], b: TARGET[2] } } })
    .composite([{ input: piece, left: Math.max(0, left), top: Math.max(0, top) }])
    .png()
    .toBuffer();
  return { ok: true, cover, scale };
}
