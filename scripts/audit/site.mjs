// Drives the private test website the way a phone's browser does: real pages, real buttons (server actions), real cookies.
import { readFileSync, appendFileSync } from "node:fs";
import { createServerClient } from "@supabase/ssr";
import { createHmac, randomUUID } from "node:crypto";
import { PORT, SECRET, PUBLISHABLE, STAFF, env } from "./local-env.mjs";

export const SITE = "http://127.0.0.1:3100", DB = `http://127.0.0.1:${PORT}`;
const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
export const actions = Object.fromEntries(Object.entries(manifest).map(([id, v]) => [v.exportedName, id]));
export const sql = async (q, p = []) => { const r = await fetch(`${DB}/_test/sql`, { method: "POST", headers: { apikey: SECRET }, body: JSON.stringify({ q, p }) }); const b = await r.json(); if (!r.ok) throw new Error(b.message); return b; };
export const fail = (o) => fetch(`${DB}/_test/fail`, { method: "POST", body: JSON.stringify(o) });
export const uuid = randomUUID;

const esc = (v) => typeof v === "string" ? (v.startsWith("$") ? `$${v}` : v) : v === undefined ? "$undefined" : Array.isArray(v) ? v.map(esc) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, esc(x)])) : v;
let n = 0;
export class Visitor {
  constructor(name = "visitor") { this.name = name; this.jar = new Map(); this.ip = `10.${(process.pid >> 8) & 255}.${process.pid & 255}.${++n}`; }
  clone() { const v = new Visitor(this.name); v.jar = new Map(this.jar); return v; }
  cookies() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "); }
  take(res) { for (const c of res.headers.getSetCookie()) { const [kv, ...o] = c.split(";"); const i = kv.indexOf("="); const gone = o.some((x) => /max-age=0\b/i.test(x) || /expires=thu, 01 jan 1970/i.test(x)); if (gone) this.jar.delete(kv.slice(0, i)); else this.jar.set(kv.slice(0, i), kv.slice(i + 1)); } }
  async get(path, o = {}) { const r = await fetch(SITE + path, { redirect: "manual", headers: { cookie: this.cookies(), "x-nf-client-connection-ip": this.ip, "x-forwarded-for": this.ip, ...o.headers } }); this.take(r); const text = o.raw ? await r.arrayBuffer() : await r.text(); return { status: r.status, to: r.headers.get("location"), text, plain: o.raw ? "" : plain(text), headers: r.headers }; }
  async act(name, args = [], path = "/") {
    const id = actions[name]; if (!id) throw new Error(`no action ${name}`);
    const r = await fetch(SITE + path, { method: "POST", redirect: "manual", headers: { cookie: this.cookies(), "next-action": id, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: SITE, "x-nf-client-connection-ip": this.ip, "x-forwarded-for": this.ip }, body: JSON.stringify(esc(args)) });
    this.take(r); const text = await r.text(); const to = r.headers.get("x-action-redirect")?.split(";")[0] ?? r.headers.get("location");
    let value; if (to) return { status: r.status, to, value, text }; const rows = new Map([...text.matchAll(/^([0-9a-f]+):([[{"\dtfn].*)$/gm)].map((m) => [m[1], m[2]]));
    try { const a = JSON.parse(rows.get("0") ?? "null")?.a; const ref = /^\$@([0-9a-f]+)$/.exec(a ?? "")?.[1]; if (ref && rows.has(ref)) value = JSON.parse(rows.get(ref), (k, x) => x === "$undefined" ? undefined : x); } catch { /* not plain data */ }
    return { status: r.status, to, value, text };
  }
}
export const plain = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<template[\s\S]*?<\/template>/g, " ").replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;| /g, " ").replace(/\s+/g, " ").trim();

const b32 = (s) => { let bits = ""; for (const c of s) bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"); return Buffer.from(bits.match(/.{8}/g).map((b) => Number.parseInt(b, 2))); };
const totp = (secret) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = createHmac("sha1", b32(secret)).update(b).digest(); const o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0"); };
/** Signs in a made-up staff member. second: false stops before the 6-digit code. */
export async function staff(role, second = true) {
  const who = STAFF.find((s) => s.role === role), v = new Visitor(role);
  const c = createServerClient(DB, PUBLISHABLE, { cookies: { getAll: () => [...v.jar].map(([name, value]) => ({ name, value })), setAll: (l) => { for (const x of l) x.value ? v.jar.set(x.name, x.value) : v.jar.delete(x.name); } } });
  const a = await c.auth.signInWithPassword({ email: who.email, password: who.password }); if (a.error) throw a.error; v.userId = a.data.user.id;
  if (second) { const f = await c.auth.mfa.listFactors(); const m = await c.auth.mfa.challengeAndVerify({ factorId: f.data.totp[0].id, code: totp(who.secret) }); if (m.error) throw m.error; }
  return v;
}

// ---- customers
export const at = (days, hhmm = "09:00", from = new Date()) => { const d = new Date(from.getTime() + days * 864e5 + 5.5 * 36e5); return `${d.toISOString().slice(0, 10)}T${hhmm}`; };
export const iso = (l) => new Date(`${l}:00+05:30`);
export const product = async (name) => (await sql("select id, name, daily_price, deposit from products where (name=$1 or name=$1||' (DEMO)') and archived_at is null", [name]))[0] ?? (() => { throw new Error(name); })();
export function choose(v, from, to, items) { v.jar.set("cfy_dates", `${from}~${to}`); v.jar.set("cfy_cart", items.map(([id, q]) => `${id}:${q}`).join(",")); return v; }
let ph = Number(process.env.PHONE ?? Math.floor(Math.random() * 8e6));
export const phone = () => `077${String(1_000_000 + (ph++ % 8_000_000)).padStart(7, "0")}`;
export const person = (o = {}) => ({ fullName: "Test Person", phone: phone(), email: `t${uuid().slice(0, 8)}@example.invalid`, whatsapp: false, purpose: "", note: "", ...o });
export const codeOf = (r) => /[?&]b=(CFY-[A-Z2-9]+)/.exec(r.to ?? "")?.[1] ?? /booking\/(CFY-[A-Z2-9]+)/.exec(r.to ?? "")?.[1];
export async function book(v, p, pay = "pickup") {
  const s = await v.act("startCheckout", [p], "/checkout"); const code = codeOf(s); if (!code) return { error: s.value?.error ?? `HTTP ${s.status}`, s };
  const f = await v.act("sendBooking", [code, true, pay], `/checkout/review?b=${code}`); return { code, k: /[?&]k=([\w-]+)/.exec(f.to ?? "")?.[1], error: f.value?.error, f };
}
export const bk = async (code) => (await sql("select b.*, (select json_agg(p order by p.created_at) from payments p where p.booking_id=b.id) pays, (select json_agg(json_build_object('id',i.id,'unit',i.unit_id,'status',i.item_status,'product',i.product_id,'price',i.daily_price,'line',i.line_total)) from booking_items i where i.booking_id=b.id) items, (select json_agg(json_build_object('t',m.template,'c',m.channel,'s',m.status,'to',m.recipient,'body',m.body,'subject',m.subject) order by m.created_at) from message_log m where m.booking_id=b.id) msgs, (select count(*)::int from unit_reservations r where r.booking_id=b.id and r.active) held from bookings b where code=$1", [code]))[0];
export const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
export const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from("JFIF\0"), Buffer.alloc(200), Buffer.from([0xff, 0xd9])]);
export async function upload(bucket, path, token, body = jpg, type = "image/jpeg") { const r = await fetch(`${DB}/storage/v1/object/upload/sign/${bucket}/${path}?token=${token}`, { method: "PUT", headers: { apikey: PUBLISHABLE, "content-type": type }, body }); return { ok: r.ok, status: r.status, text: await r.text() }; }
export async function slip(v, code, k, o = {}) { const l = (await v.act("slipUploadLink", [code, k ?? null, o.type ?? "image/jpeg"], `/booking/${code}`)).value; if (!l?.ok) return { l }; const u = await upload("slips", l.path, l.token, o.body, o.as ?? o.type ?? "image/jpeg"); return { l, u, c: o.confirm === false ? null : (await v.act("confirmSlip", [code, k ?? null, l.path], `/booking/${code}`)).value }; }

// ---- counter
export const label = async (unit) => `http://localhost:3100/q/${(await sql("select code from unit_labels where unit_id=$1 and active", [unit]))[0].code}`;
export const scan = (raw, method = "camera") => ({ raw, method, clientId: uuid(), scannedAt: new Date().toISOString() });
export async function scanAll(s, code, purpose, only) { const b = await bk(code); const out = []; for (const i of b.items.filter((i) => i.status === "active" && (!only || only.includes(i.id)))) out.push((await s.act("scanForBooking", [code, purpose, scan(await label(i.unit))], `/admin/bookings/${code}/${purpose}`)).value); return out; }
export async function pickupInput(s, code, o = {}) {
  const b = await bk(code), sig = (await s.act("counterUploadLink", [code, "pickup", "signature"], `/admin/bookings/${code}/pickup`)).value;
  await upload("signatures", sig.path, sig.token, png, "image/png");
  return { idChecked: true, idNumber: "TEST-ID-1", ticks: Object.fromEntries(b.items.map((i) => [i.id, true])), marks: "", photos: [], balanceMethod: "cash", depositMethod: "cash", slipPath: null, lowerDeposit: null, signaturePath: sig.path, skips: {}, notGiven: {}, ...o };
}
export async function pickup(s, code, o) { await scanAll(s, code, "pickup"); return (await s.act("finishPickup", [code, await pickupInput(s, code, o)], `/admin/bookings/${code}/pickup`)).value; }
export const checkIn = async (s, code, o = {}, only) => { await scanAll(s, code, "return", only); return (await s.act("finishCheckIn", [code, { ticks: {}, missingAccessories: {}, returnedAt: null, lost: {}, ...o }], `/admin/bookings/${code}/return`)).value; };
export async function closeInput(code, o = {}) { const b = await bk(code); return { photos: [], damages: [], lateFeeOverride: null, backMethod: "cash", payMethod: "cash", slipPath: null, units: Object.fromEntries(b.items.map((i) => [i.id, { to: "available" }])), notes: "", ...o }; }
export const close = async (s, code, o) => (await s.act("finishReturn", [code, await closeInput(code, o)], `/admin/bookings/${code}/return`)).value;
/** Pretend time passed: moves a test booking's dates (test database only). */
export const shift = async (code, hours) => {
  // Clear the way first: other test bookings on the same units at the new time.
  await sql("update unit_reservations o set active=false from unit_reservations m where m.booking_id=(select id from bookings where code=$1) and m.active and o.active and o.unit_id=m.unit_id and o.booking_id is distinct from m.booking_id and o.period && tstzrange(least(lower(m.period),lower(m.period)-make_interval(hours=>$2::int)),greatest(upper(m.period),upper(m.period)-make_interval(hours=>$2::int)))", [code, hours]);
  await sql("update bookings set pickup_at=pickup_at-make_interval(hours=>$2::int), return_at=return_at-make_interval(hours=>$2::int) where code=$1", [code, hours]); await sql("update unit_reservations set period=tstzrange(lower(period)-make_interval(hours=>$2::int),upper(period)-make_interval(hours=>$2::int),'[)') where booking_id=(select id from bookings where code=$1) and active", [code, hours]); };
/** Moves a booking so its pickup was h hours ago. */
export const started = async (code, h = 1) => { const [r] = await sql("select extract(epoch from pickup_at-now())/3600 h from bookings where code=$1", [code]); await shift(code, Math.ceil(Number(r.h)) + h); };
/** Dates that miss the shop's closed days. */
export function slots(from = 5) { let d = from; const shut = ["2027-01-16", "2027-01-23"]; return (n = 2) => { for (;;) { const a = at(d), b = at(d + n); d += n + 1; if (d > 84) d = from; if (!shut.includes(a.slice(0, 10)) && !shut.includes(b.slice(0, 10))) return [a, b]; } }; }
export const cron = () => fetch(`${SITE}/api/cron/reminders`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } }).then((r) => r.json());
export const setting = (key, value) => sql("update settings set value=$2::jsonb where key=$1", [key, JSON.stringify(value)]);

// ---- results
const FILE = "audit-data/results.jsonl";
export const tally = { pass: 0, fail: 0 };
export function check(area, test, expected, found, ok = String(expected) === String(found), result) { const r = result ?? (ok ? "Pass" : "Fail"); tally[ok ? "pass" : "fail"]++; appendFileSync(FILE, JSON.stringify({ area, test, expected, found, result: r, at: new Date().toISOString() }) + "\n"); console.log(`${r.padEnd(5)} ${area} | ${test}${ok ? ` = ${String(found).slice(0, 90)}` : `\n        expected ${expected}\n        found    ${String(found).slice(0, 400)}`}`); }
export const group = async (name, fn) => { try { await fn(); } catch (e) { check(name, "test itself stopped", "no error", e.stack?.split("\n").slice(0, 3).join(" "), false, "Broken test"); } };
