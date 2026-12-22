/*
 * Cover photos from free photo libraries, for gear without a photo.
 *   npm run covers -- list                 gear without a photo, and what was decided
 *   npm run covers -- find <folder> "Sony A7 III" "ILCE-7M3"   photos to look at (pictures and a list)
 *   npm run covers -- save [slug ...]      makes the covers chosen in scripts/covers/picks.json
 * Nothing shows to customers until the owner taps "Use this" in admin. Gear that has any photo, or that
 * the owner already decided on, is always left alone. Each photo is checked by eye before it goes in
 * picks.json: the model must match exactly.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { makeCover, FRAME } from "./covers/frame.mjs";

const UA = { "User-Agent": "gear-cover-finder/1.0 (image licence search)" };
/** Business use and editing allowed; never NC (no business) or ND (no editing). */
const ALLOWED = /^(cc0( 1\.0)?|public domain|cc by(-sa)? \d(\.\d)?( [a-z]{2,3})?|pexels licence)$/i;
const MIN_WIDTH = 1200;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (s) => (s ?? "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

async function get(url, headers = {}) {
  let why = "";
  for (let i = 0; i < 4; i++) {
    let pause = 2000 * (i + 1);
    const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(30_000) }).catch((e) => ((why = e.message), null));
    if (r?.ok) {
      if (!/json/.test(r.headers.get("content-type") ?? "")) return Buffer.from(await r.arrayBuffer());
      const d = await r.json();
      if (!d.error) return d;
      why = d.error.code ?? "error";
    } else if (r) {
      why = String(r.status);
      // The library says how long to wait; if that is long, stop and run again later.
      pause = Math.max(pause, (Number(r.headers.get("retry-after")) || 0) * 1000);
      if (pause > 20_000) break;
    }
    await wait(pause);
  }
  throw new Error(`${new URL(url).host} did not answer (${why})`);
}

/** Full-size photos are kept on this computer, so running again does not download them again. */
async function photo(url) {
  const folder = path.join(os.tmpdir(), "cfy-covers");
  const file = path.join(folder, createHash("sha256").update(url.split("?")[0]).digest("hex"));
  if (fs.existsSync(file)) return fs.readFileSync(file);
  const body = await get(url);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(file, body);
  return body;
}

const commonsApi = async (q) => {
  const d = await get("https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({ action: "query", format: "json", prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: "500", ...q }));
  return Object.values(d.query?.pages ?? {}).flatMap((p) => {
    const i = p.imageinfo?.[0];
    if (!i) return [];
    const m = i.extmetadata ?? {};
    return [{ library: "Wikimedia Commons", id: p.title.replace(/^File:/, ""), title: p.title.replace(/^File:/, ""), width: i.width, url: i.url, thumb: i.thumburl, source: i.descriptionurl, creator: strip(m.Attribution?.value) || strip(m.Artist?.value), licence: strip(m.LicenseShortName?.value), licenceUrl: (m.LicenseUrl?.value ?? "").replace(/^http:/, "https:") || null }];
  });
};
const openverseItem = (r) => ({ library: "Openverse", id: r.id, title: r.title, width: r.width, url: r.url, thumb: r.thumbnail, source: r.foreign_landing_url, creator: r.creator ?? "", licence: { cc0: "CC0", pdm: "Public domain" }[r.license] ?? `CC ${r.license.toUpperCase()} ${r.license_version}`, licenceUrl: r.license_url });
const pexelsItem = (p) => ({ library: "Pexels", id: String(p.id), title: p.alt || `Pexels ${p.id}`, width: p.width, url: p.src.original, thumb: p.src.medium, source: p.url, creator: p.photographer, licence: "Pexels licence", licenceUrl: "https://www.pexels.com/license/" });
const pexelsKey = process.env.PEXELS_API_KEY;

const SEARCH = {
  commons: async (q) => [...(await commonsApi({ generator: "search", gsrnamespace: "6", gsrlimit: "30", gsrsearch: `filetype:bitmap ${q}` })), ...(await commonsApi({ generator: "categorymembers", gcmtitle: `Category:${q}`, gcmtype: "file", gcmlimit: "30" }))],
  openverse: async (q) => (await get("https://api.openverse.org/v1/images/?" + new URLSearchParams({ q, license_type: "commercial,modification", page_size: "20" }))).results.map(openverseItem),
  pexels: async (q) => (pexelsKey ? (await get("https://api.pexels.com/v1/search?" + new URLSearchParams({ query: q, per_page: "20" }), { Authorization: pexelsKey })).photos.map(pexelsItem) : []),
};
/** Reads one photo again from its library, so the licence saved is the one shown there today. */
const LOAD = {
  commons: async (id) => (await commonsApi({ titles: `File:${id}` }))[0],
  openverse: async (id) => openverseItem(await get(`https://api.openverse.org/v1/images/${id}/`)),
  pexels: async (id) => pexelsItem(await get(`https://api.pexels.com/v1/photos/${id}`, { Authorization: pexelsKey ?? "" })),
};

function database() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
}
const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};
const key = (id) => `cover:${id}`;

async function gear(db) {
  const [products, covers] = await Promise.all([
    db.from("products").select("id, slug, name, product_images (id)").is("archived_at", null).order("name").then(must),
    db.from("settings").select("key, value").like("key", "cover:%").then(must),
  ]);
  const by = new Map(covers.map((c) => [c.key, c.value]));
  return products.map((p) => ({ ...p, photos: p.product_images.length, cover: by.get(key(p.id)) ?? null }));
}

async function list() {
  for (const p of await gear(database())) if (!p.photos) console.log(`${p.slug.padEnd(42)} ${p.cover ? `${p.cover.status} (${p.cover.options.length})` : "not looked for"}`);
}

async function find(folder, queries) {
  if (!folder || !queries.length) throw new Error('Use: npm run covers -- find <folder> "Sony A7 III" "ILCE-7M3"');
  if (!pexelsKey) console.log("Pexels skipped: no PEXELS_API_KEY in .env.local");
  fs.mkdirSync(folder, { recursive: true });
  const seen = new Map();
  // One question at a time per library: they turn away anyone who asks too fast.
  await Promise.all(
    Object.entries(SEARCH).map(async ([name, search]) => {
      for (const q of queries) {
        try {
          for (const c of await search(q)) if (c.width >= MIN_WIDTH && ALLOWED.test(c.licence)) seen.set(c.source.toLowerCase(), { from: name, ...c });
        } catch (e) {
          console.log(`${name} "${q}": ${e.message}`);
        }
        await wait(1000);
      }
    }),
  );
  const found = [...seen.values()].slice(0, 40);
  const tiles = [];
  for (const [i, c] of found.entries()) {
    console.log(`${i} | ${c.from} | ${c.id} | ${c.width}px | ${c.licence} | ${c.creator.slice(0, 40)}`);
    try {
      const mark = Buffer.from(`<svg width="60" height="40"><rect width="44" height="32" fill="yellow"/><text x="6" y="24" font-size="22">${i}</text></svg>`);
      tiles.push({ input: await sharp(await get(c.thumb)).resize(300, 225, { fit: "contain", background: "#888" }).composite([{ input: mark, top: 0, left: 0 }]).png().toBuffer(), left: (i % 4) * 304, top: Math.floor(i / 4) * 229 });
    } catch {
      console.log(`  no small picture for ${i}`);
    }
  }
  if (tiles.length) await sharp({ create: { width: 1216, height: 229 * Math.ceil(found.length / 4), channels: 3, background: "#444" } }).composite(tiles).jpeg().toFile(path.join(folder, "found.jpg"));
}

async function save(slugs) {
  const db = database();
  const picks = JSON.parse(fs.readFileSync(new URL("./covers/picks.json", import.meta.url), "utf8"));
  const all = await gear(db);
  for (const slug of slugs.length ? slugs : Object.keys(picks)) {
    const p = all.find((x) => x.slug === slug);
    if (!p || !picks[slug]) {
      console.log(`${slug}: ${p ? "not in picks.json" : "no such gear"}`);
      continue;
    }
    // Never touch a photo the owner uploaded or approved, or a choice already made or waiting.
    if (p.photos || p.cover) {
      console.log(`${slug}: left alone (${p.photos ? "has a photo" : p.cover.status})`);
      continue;
    }
    // First every cover, then the uploads: a gear item is saved with all its options or not at all.
    const made = [];
    try {
      for (const pick of picks[slug].slice(0, 3)) {
        const c = await LOAD[pick.from](pick.id);
        if (!c || !ALLOWED.test(c.licence) || c.width < MIN_WIDTH || !c.source || (!c.creator && !/^(cc0|public)/i.test(c.licence))) {
          console.log(`${slug}: ${pick.id} left out: licence, size or creator not good enough (${c?.licence}, ${c?.width}px)`);
          continue;
        }
        const cover = await makeCover(await photo(c.url), pick);
        if (cover.ok) made.push({ pick, c, cover: cover.cover });
        else console.log(`${slug}: ${pick.id} left out: ${cover.reason}`);
        await wait(500);
      }
    } catch (e) {
      console.log(`${slug}: not saved, run it again later: ${e.message}`);
      continue;
    }
    if (picks[slug].length && !made.length) continue;
    const options = [];
    for (const { pick, c, cover } of made) {
      const base = `products/${p.id}/${randomUUID()}`;
      for (const [end, w] of [["", 1600], ["-960", 960], ["-480", 480]]) {
        const body = await sharp(cover).resize(w).webp({ quality: 85 }).toBuffer();
        must(await db.storage.from("product-images").upload(`${base}${end}.webp`, body, { contentType: "image/webp", cacheControl: "31536000", upsert: false }));
      }
      options.push({ path: `${base}.webp`, width: FRAME.width, height: FRAME.height, note: pick.note ?? null, library: c.library, title: c.title, source: c.source, creator: c.creator, licence: c.licence, licenceUrl: c.licenceUrl, edited: true });
      console.log(`${slug}: option ${options.length}, ${c.licence}, ${c.creator}`);
    }
    must(await db.from("settings").insert({ key: key(p.id), value: { status: options.length ? "choose" : "own_photo", options }, confirmed: true }));
    if (!options.length) console.log(`${slug}: needs my own photo`);
  }
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === "list") await list();
else if (cmd === "find") await find(rest[0], rest.slice(1));
else if (cmd === "save") await save(rest);
else console.log("Use: npm run covers -- list | find <folder> <words...> | save [slug ...]");
