// A private test database for the audit. Everything runs inside this program on this computer:
// a real PostgreSQL (PGlite) built from supabase/migrations, the data address (@supabase/lite), and
// small stand-ins for sign-in and file storage. It has no address of, and no key to, the live project.
//   node scripts/audit/local-server.mjs           starts it on http://127.0.0.1:55321
import { createServer } from "node:http";
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { btree_gist } from "../../node_modules/@supabase/lite/node_modules/@electric-sql/pglite/dist/contrib/btree_gist.js";
import { citext } from "../../node_modules/@supabase/lite/node_modules/@electric-sql/pglite/dist/contrib/citext.js";
import { pgcrypto } from "../../node_modules/@supabase/lite/node_modules/@electric-sql/pglite/dist/contrib/pgcrypto.js";
import { PUBLISHABLE, SECRET, PORT } from "./local-env.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
// The real Supabase joins two tables through a third one only when that table's main key is made of both links.
// This package joins through any table, so a small corrected copy of it is used here.
const lite = `${root}node_modules/@supabase/lite/dist/`;
const original = readFileSync(`${lite}index.js`, "utf8");
const RULE = "let h=[...f];";
if (original.split(RULE).length !== 2) throw new Error("@supabase/lite changed: check the join rule.");
// It also reads +94700000001 as a plain number and loses the +. Supabase keeps it as text.
const PLUS = String.raw`if(/^-?0\d+$/.test(r)||`;
if (original.split(PLUS).length !== 2) throw new Error("@supabase/lite changed: check the + rule.");
// Sign-in is this program's own stand-in: the signature is still checked here, only its lookup in the package's user list is skipped.
const LOOKUP = "await t.var.authService.repo.find";
if (original.split(LOOKUP).length !== 3) throw new Error("@supabase/lite changed: check the sign-in lookup.");
writeFileSync(`${lite}index.audit.js`, original.replaceAll(LOOKUP, "(!t.var.authService)&&!await t.var.authService?.repo.find").replace(RULE, "let h=f.filter(x=>globalThis.auditJunctions.has(x.junctionTable));").replace(PLUS, () => String.raw`if(/^\+\d/.test(r)||/^-?0\d+$/.test(r)||`));
// A rule such as "one active label per item" does not make a link one-to-one.
const pgFile = `${lite}db/postgres/pglite/PgliteConnection`;
const pgText = readFileSync(`${pgFile}.js`, "utf8");
if (pgText.split("idx.indisunique = true").length !== 2) throw new Error("@supabase/lite changed: check the unique rule.");
writeFileSync(`${pgFile}.audit.js`, pgText.replace("idx.indisunique = true", "idx.indisunique = true AND idx.indpred IS NULL"));
const asUrl = (p) => `file:///${p.replace(/\\/g, "/")}`;
const { createPgliteConnection } = await import(asUrl(`${pgFile}.audit.js`));
const { App } = await import(`file:///${lite.replace(/\\/g, "/")}index.audit.js`);
const JWT = "audit-only-" + "x".repeat(40);
const fail = { rest: false, storage: false }; // switched on by tests to imitate a broken connection

const connection = await createPgliteConnection({ url: "memory://", pgliteOptions: { extensions: { btree_gist, citext, pgcrypto } } });
const pg = connection.driver;
const sql = async (q, p = []) => (await pg.query(q, p)).rows;

await pg.exec(`
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
alter role service_role bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create schema if not exists auth; create schema if not exists storage; create schema if not exists cron;
grant usage on schema auth, storage to anon, authenticated, service_role;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, encrypted_password text, raw_user_meta_data jsonb default '{}', banned_until timestamptz, created_at timestamptz default now(), last_sign_in_at timestamptz);
create table auth.factors (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, secret text, friendly_name text, status text default 'unverified', created_at timestamptz default now());
create table auth.refresh (token text primary key, user_id uuid references auth.users(id) on delete cascade, aal text);
create table auth.links (hash text primary key, user_id uuid references auth.users(id) on delete cascade, at timestamptz default now());
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub','')::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb, body bytea, created_at timestamptz default now(), unique(bucket_id, name));
alter table storage.objects enable row level security;
grant all on storage.objects, storage.buckets to service_role, authenticated;
create table cron.jobs (name text primary key, schedule text, command text);
create or replace function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.jobs values (n,s,c) on conflict (name) do update set schedule=excluded.schedule, command=excluded.command; select 1::bigint $$;
create or replace function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.jobs where name=n; select true $$;
`);
const files = readdirSync(`${root}supabase/migrations`).sort();
for (const f of files) {
  const text = readFileSync(`${root}supabase/migrations/${f}`, "utf8").replace(/create extension if not exists pg_cron[^;]*;/i, "");
  try {
    await pg.exec(text);
  } catch (e) {
    console.error(`MIGRATION ${f}: ${e.message}`);
    process.exit(1);
  }
}

globalThis.auditJunctions = new Set((await sql(`select c.conrelid::regclass::text t from pg_constraint c where c.contype='p' and c.connamespace='public'::regnamespace and (select count(*) from pg_constraint f where f.contype='f' and f.conrelid=c.conrelid and f.conkey <@ c.conkey) >= 2`)).map((r) => r.t));

// The copied live rules, gear and prices. No customers, bookings, bank account or serial numbers.
const data = JSON.parse(readFileSync(`${root}audit-data/live-rules.json`, "utf8"));
await pg.exec("delete from public.kit_items; delete from public.kits; delete from public.units; delete from public.product_images; delete from public.products; delete from public.brands; delete from public.categories; delete from public.locations; delete from public.policy_versions;");
async function load(table, rows) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const list = cols.map((c) => `"${c}"`).join(",");
  await sql(`insert into public.${table} (${list}) select ${list} from jsonb_populate_recordset(null::public.${table}, $1::jsonb)`, [JSON.stringify(rows)]);
}
for (const t of ["locations", "categories", "brands", "products", "product_images", "kits", "kit_items", "policy_versions"]) await load(t, data[t]);
await load("units", data.units.map((u, i) => ({ ...u, serial_number: `TEST-${String(i + 1).padStart(4, "0")}` })));
await sql("insert into public.settings (key, value, confirmed) select key, value, confirmed from jsonb_to_recordset($1::jsonb) as x(key text, value jsonb, confirmed boolean) on conflict (key) do update set value = excluded.value, confirmed = excluded.confirmed", [JSON.stringify(data.settings)]);
const bank = JSON.stringify({ bank: "Test Bank", branch: "Test", account_name: "TEST ONLY", account_number: "0000000000" });
await sql("insert into public.settings (key, value, confirmed) values ('bank_details', $1::jsonb, true) on conflict (key) do update set value = excluded.value", [bank]);

// ---------------------------------------------------------------- tokens
const b64 = (x) => Buffer.from(x).toString("base64url");
const sign = (body) => createHmac("sha256", JWT).update(body).digest("base64url");
const makeToken = (claims) => { const h = `${b64(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${b64(JSON.stringify(claims))}`; return `${h}.${sign(h)}`; };
function readToken(t) {
  const [h, p, s] = String(t ?? "").split(".");
  if (!s) return null;
  const good = Buffer.from(sign(`${h}.${p}`)), got = Buffer.from(s);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  const c = JSON.parse(Buffer.from(p, "base64url"));
  return c.exp > Date.now() / 1000 ? c : null;
}
const hash = (pw, salt = randomBytes(8).toString("hex")) => `${salt}:${scryptSync(pw, salt, 32).toString("hex")}`;
const checkPw = (pw, saved) => saved && hash(pw, saved.split(":")[0]) === saved;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function totp(secret, at = Date.now()) {
  let bits = ""; for (const c of secret) bits += B32.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac("sha1", key).update(n).digest(); const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
async function factorsOf(id) { return (await sql("select id, friendly_name, status, created_at from auth.factors where user_id=$1", [id])).map((f) => ({ ...f, factor_type: "totp", updated_at: f.created_at })); }
async function userJson(u) { return { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.created_at, user_metadata: u.raw_user_meta_data, app_metadata: { provider: "email" }, banned_until: u.banned_until, last_sign_in_at: u.last_sign_in_at, created_at: u.created_at, updated_at: u.created_at, identities: [], factors: await factorsOf(u.id) }; }
async function session(u, aal) {
  const now = Math.floor(Date.now() / 1000); const refresh = randomBytes(16).toString("hex");
  await sql("insert into auth.refresh values ($1,$2,$3)", [refresh, u.id, aal]);
  await sql("update auth.users set last_sign_in_at=now() where id=$1", [u.id]);
  return { access_token: makeToken({ sub: u.id, role: "authenticated", aud: "authenticated", email: u.email, aal, amr: [{ method: "password", timestamp: now }], session_id: randomUUID(), iat: now, exp: now + 3600 }), token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: refresh, user: await userJson(u) };
}

const dbErrors = [];
const keep = (e) => { dbErrors.push({ message: e.message, detail: e.detail, hint: e.hint, code: e.code }); if (dbErrors.length > 200) dbErrors.shift(); throw e; };
for (const o of [pg]) for (const k of ["query", "exec", "transaction"]) { const f = o[k].bind(o); o[k] = (...a) => k === "transaction" ? f(async (tx) => { const q = tx.query.bind(tx); tx.query = (...b) => q(...b).catch(keep); return a[0](tx); }) : f(...a).catch(keep); }
// ---------------------------------------------------------------- the data address
const app = new App({
  connection,
  auth: { enabled: false, jwt_secret: JWT, publishable_key: PUBLISHABLE, secret_key: SECRET },
  api: { schemas: ["public"], max_rows: 1000 },
  options: { server: { admin: false } },
});

// Made-up staff. The password and the two-step secret only work in this private copy.
import { STAFF } from "./local-env.mjs";
for (const p of STAFF) {
  const [u] = await sql("insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1,$2,$3) returning id", [p.email, hash(p.password), JSON.stringify({ full_name: p.name })]);
  await sql("insert into auth.factors (user_id, secret, friendly_name, status) values ($1,$2,'test','verified')", [u.id, p.secret]);
  await sql("update public.profiles set role=$2::public.user_role, full_name=$3, location_id=(select id from public.locations where slug=$4) where id=$1", [u.id, p.role, p.name, p.place]);
}

const err = (status, msg, code) => ({ status, body: { code: status, error_code: code, msg, message: msg } });
async function auth(path, method, q, body, req) {
  const me = readToken((req.headers.authorization ?? "").replace(/^Bearer /, ""));
  const one = async (w, v) => (await sql(`select * from auth.users where ${w}=$1`, [v]))[0];
  if (path === "/.well-known/jwks.json") return { status: 200, body: { keys: [] } };
  if (path === "/token" && q.get("grant_type") === "password") {
    const u = await one("email", String(body.email).toLowerCase());
    if (!u || !checkPw(body.password, u.encrypted_password)) return err(400, "Invalid login credentials", "invalid_credentials");
    if (u.banned_until && new Date(u.banned_until) > new Date()) return err(400, "User is banned", "user_banned");
    return { status: 200, body: await session(u, "aal1") };
  }
  if (path === "/token") {
    const [r] = await sql("delete from auth.refresh where token=$1 returning *", [body.refresh_token]);
    return r ? { status: 200, body: await session(await one("id", r.user_id), r.aal) } : err(400, "Invalid Refresh Token", "refresh_token_not_found");
  }
  if (path === "/verify") {
    const [l] = await sql("delete from auth.links where hash=$1 and at > now() - interval '1 hour' returning *", [body.token_hash]);
    return l ? { status: 200, body: await session(await one("id", l.user_id), "aal1") } : err(403, "Email link is invalid or has expired", "otp_expired");
  }
  if (path.startsWith("/admin")) {
    if (req.headers.apikey !== SECRET) return err(403, "not_admin", "not_admin");
    if (path === "/admin/generate_link") {
      const u = await one("email", body.email); if (!u) return err(404, "User not found", "user_not_found");
      const h = randomBytes(24).toString("hex"); await sql("insert into auth.links values ($1,$2)", [h, u.id]);
      return { status: 200, body: { ...(await userJson(u)), action_link: `http://127.0.0.1:${PORT}/auth/v1/verify?token=${h}`, email_otp: "000000", hashed_token: h, verification_type: "recovery", redirect_to: "" } };
    }
    const m = /^\/admin\/users(?:\/([0-9a-f-]+))?(?:\/factors(?:\/([0-9a-f-]+))?)?$/.exec(path); if (!m) return err(404, "Not found");
    if (path.includes("/factors")) { if (method === "DELETE") { await sql("delete from auth.factors where id=$1", [m[2]]); return { status: 200, body: { id: m[2] } }; } return { status: 200, body: await factorsOf(m[1]) }; }
    if (!m[1] && method === "GET") return { status: 200, body: { users: await Promise.all((await sql("select * from auth.users")).map(userJson)), aud: "authenticated" } };
    if (!m[1]) {
      if (await one("email", body.email.toLowerCase())) return err(422, "already registered", "email_exists");
      const [u] = await sql("insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1,$2,$3) returning *", [body.email.toLowerCase(), body.password ? hash(body.password) : null, JSON.stringify(body.user_metadata ?? {})]);
      return { status: 200, body: await userJson(u) };
    }
    if (method === "PUT") {
      if (body.password) await sql("update auth.users set encrypted_password=$2 where id=$1", [m[1], hash(body.password)]);
      if (body.ban_duration) { await sql("update auth.users set banned_until=$2 where id=$1", [m[1], body.ban_duration === "none" ? null : new Date(Date.now() + 3.15e12).toISOString()]); if (body.ban_duration !== "none") await sql("delete from auth.refresh where user_id=$1", [m[1]]); }
    }
    const u = await one("id", m[1]); return u ? { status: 200, body: await userJson(u) } : err(404, "User not found", "user_not_found");
  }
  if (!me) return err(401, "invalid JWT", "bad_jwt");
  const u = await one("id", me.sub); if (!u) return err(403, "User not found", "user_not_found");
  if (path === "/user") { if (method === "PUT" && body.password) await sql("update auth.users set encrypted_password=$2 where id=$1", [u.id, hash(body.password)]); return { status: 200, body: await userJson(u) }; }
  if (path === "/logout") { await sql("delete from auth.refresh where user_id=$1", [u.id]); return { status: 204 }; }
  const f = /^\/factors(?:\/([0-9a-f-]+)(\/challenge|\/verify)?)?$/.exec(path);
  if (f && !f[1]) { const secret = Array.from(randomBytes(32), (b) => B32[b % 32]).join(""); const [x] = await sql("insert into auth.factors (user_id, secret, friendly_name) values ($1,$2,$3) returning id", [u.id, secret, body.friendly_name]); return { status: 200, body: { id: x.id, type: "totp", friendly_name: body.friendly_name, totp: { qr_code: "<svg xmlns='http://www.w3.org/2000/svg'/>", secret, uri: `otpauth://totp/test?secret=${secret}` } } }; }
  if (f && f[2] === "/challenge") return { status: 200, body: { id: randomUUID(), type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 } };
  if (f && f[2] === "/verify") {
    const [x] = await sql("select * from auth.factors where id=$1 and user_id=$2", [f[1], u.id]);
    if (!x || ![0, -30000, 30000].some((d) => totp(x.secret, Date.now() + d) === body.code)) return err(422, "Invalid TOTP code entered", "mfa_verification_failed");
    await sql("update auth.factors set status='verified' where id=$1", [x.id]); return { status: 200, body: await session(u, "aal2") };
  }
  if (f && method === "DELETE") { await sql("delete from auth.factors where id=$1 and user_id=$2", [f[1], u.id]); return { status: 200, body: { id: f[1] } }; }
  return err(404, `Not found: ${path}`);
}

// ---------------------------------------------------------------- files
const bad = (status, message, error = "error") => ({ status, body: { statusCode: String(status), error, message } });
function formFile(buf, type) {
  const b = /boundary=(.+)$/.exec(type)?.[1]; if (!b) return { body: buf, type };
  const s = buf.toString("latin1");
  for (const part of s.split(`--${b}`)) { const i = part.indexOf("\r\n\r\n"); const head = part.slice(0, i); if (i > 0 && (/filename=/.test(head) || /name=""/.test(head))) return { body: Buffer.from(part.slice(i + 4, -2), "latin1"), type: /content-type: *([^\r\n;]+)/i.exec(head)?.[1] ?? "application/octet-stream" }; }
  return { body: Buffer.alloc(0), type: "" };
}
async function save(bucket, name, raw, type, upsert, owner) {
  const [b] = await sql("select * from storage.buckets where id=$1", [bucket]); if (!b) return bad(404, "Bucket not found");
  const f = formFile(raw, type ?? "");
  if (b.file_size_limit && f.body.length > Number(b.file_size_limit)) return bad(413, "The object exceeded the maximum allowed size", "Payload too large");
  if (b.allowed_mime_types && !b.allowed_mime_types.includes(f.type)) return bad(415, `mime type ${f.type} is not supported`, "invalid_mime_type");
  const [old] = await sql("select 1 from storage.objects where bucket_id=$1 and name=$2", [bucket, name]); if (old && !upsert) return bad(409, "The resource already exists", "Duplicate");
  const [o] = await sql("insert into storage.objects (bucket_id,name,owner,metadata,body) values ($1,$2,$3,$4,$5) on conflict (bucket_id,name) do update set body=excluded.body, metadata=excluded.metadata returning id", [bucket, name, owner, JSON.stringify({ size: f.body.length, mimetype: f.type }), f.body]);
  return { status: 200, body: { Id: o.id, Key: `${bucket}/${name}` } };
}
async function storage(path, method, q, raw, req) {
  const service = req.headers.apikey === SECRET;
  const me = readToken((req.headers.authorization ?? "").replace(/^Bearer /, ""));
  const json = () => { try { return JSON.parse(raw.toString() || "{}"); } catch { return {}; } };
  const send = async (bucket, name) => { const [o] = await sql("select body, metadata from storage.objects where bucket_id=$1 and name=$2", [bucket, name]); return o ? { status: 200, raw: Buffer.from(o.body), type: o.metadata.mimetype } : bad(404, "Object not found", "not_found"); };
  const link = (kind, bucket, name, sec) => makeToken({ url: `${bucket}/${name}`, kind, exp: Math.floor(Date.now() / 1000) + sec });
  let m;
  if ((m = /^\/object\/public\/([^/]+)\/(.+)$/.exec(path))) { const [b] = await sql("select public from storage.buckets where id=$1", [m[1]]); return b?.public ? send(m[1], m[2]) : bad(400, "Bucket not found"); }
  if ((m = /^\/object\/upload\/sign\/([^/]+)\/(.+)$/.exec(path))) {
    if (method === "POST") return service ? { status: 200, body: { url: `/object/upload/sign/${m[1]}/${m[2]}?token=${link("up", m[1], m[2], 7200)}` } } : bad(403, "new row violates row-level security policy", "Unauthorized");
    const t = readToken(q.get("token")); return t?.kind === "up" && t.url === `${m[1]}/${m[2]}` ? save(m[1], m[2], raw, req.headers["content-type"], false, null) : bad(400, "invalid signature", "InvalidSignature");
  }
  if ((m = /^\/object\/sign\/([^/]+)\/(.+)$/.exec(path)) && method === "GET") { const t = readToken(q.get("token")); return t?.kind === "get" && t.url === `${m[1]}/${m[2]}` ? send(m[1], m[2]) : bad(400, "invalid signature or expired", "InvalidJWT"); }
  const owner = !service && me?.aal === "aal2" && (await sql("select 1 from public.profiles where id=$1 and role='owner'", [me.sub])).length;
  if ((m = /^\/object\/sign\/([^/]+)(?:\/(.+))?$/.exec(path)) && method === "POST") {
    if (!service) return bad(403, "Unauthorized", "Unauthorized"); const b = json();
    const one = async (p) => (await sql("select 1 from storage.objects where bucket_id=$1 and name=$2", [m[1], p])).length ? `/object/sign/${m[1]}/${p}?token=${link("get", m[1], p, b.expiresIn)}` : null;
    if (m[2]) { const u = await one(m[2]); return u ? { status: 200, body: { signedURL: u } } : bad(404, "Object not found", "not_found"); }
    return { status: 200, body: await Promise.all(b.paths.map(async (p) => { const u = await one(p); return { path: p, signedURL: u, error: u ? null : "Either the object does not exist or you do not have access to it" }; })) };
  }
  if ((m = /^\/object\/list\/([^/]+)$/.exec(path))) { if (!service) return { status: 200, body: [] }; const p = json().prefix.replace(/\/?$/, "/"); return { status: 200, body: (await sql("select id,name,metadata,created_at from storage.objects where bucket_id=$1 and starts_with(name,$2)", [m[1], p])).map((o) => ({ ...o, name: o.name.slice(p.length) })) }; }
  if ((m = /^\/object\/([^/]+)$/.exec(path)) && method === "DELETE") { if (!service && !(owner && m[1] === "product-images")) return { status: 200, body: [] }; const r = await sql("delete from storage.objects where bucket_id=$1 and name=any($2) returning name", [m[1], json().prefixes]); return { status: 200, body: r }; }
  if ((m = /^\/object\/(?:authenticated\/)?([^/]+)\/(.+)$/.exec(path))) {
    if (method === "GET") return service ? send(m[1], m[2]) : bad(400, "Object not found", "not_found");
    if (!service && !(owner && m[1] === "product-images")) return bad(403, "new row violates row-level security policy", "Unauthorized");
    return save(m[1], m[2], raw, req.headers["content-type"], req.headers["x-upsert"] === "true", me?.sub ?? null);
  }
  return bad(404, `Not found ${path}`);
}

// ---------------------------------------------------------------- one address for all of it
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks);
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const reply = (r) => { res.writeHead(r.status, { ...cors, "content-type": r.type ?? "application/json" }); res.end(r.raw ?? (r.body === undefined ? undefined : JSON.stringify(r.body))); };
  try {
    if (req.method === "OPTIONS") return reply({ status: 204 });
    const p = decodeURIComponent(url.pathname);
    if (p === "/_test/sql") { if (req.headers.apikey !== SECRET) return reply({ status: 403 }); const b = JSON.parse(raw); return reply({ status: 200, body: await sql(b.q, b.p ?? []) }); }
    if (p === "/_test/fail") { Object.assign(fail, JSON.parse(raw)); return reply({ status: 200, body: fail }); }
    if (p.startsWith("/auth/v1")) return reply(await auth(p.slice(8), req.method, url.searchParams, raw.length ? JSON.parse(raw) : {}, req));
    if (p.startsWith("/storage/v1")) return reply(fail.storage ? bad(503, "test: storage is down") : await storage(p.slice(11), req.method, url.searchParams, raw, req));
    if (fail.rest) return reply({ status: 503, body: { message: "test: database is down" } });
    const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (!["host", "connection", "content-length", "transfer-encoding"].includes(k)) headers.set(k, String(v));
    // As on Supabase: a key in Authorization is the same as no person signed in.
    if (/^Bearer sb_/.test(headers.get("authorization") ?? "")) headers.delete("authorization");
    const r = await app.fetch(new Request(url, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : raw }), { peerAddress: null });
    let out = Buffer.from(await r.arrayBuffer()), status = r.status;
    // Supabase passes a database error on with its own words, details and code.
    if (status >= 400) { const m = /"message":"(?:error: )?((?:[^"\\]|\\.)*)"/i.exec(out.toString()); const e = m && dbErrors.findLast((x) => JSON.stringify(x.message).slice(1, -1) === m[1]); if (e) { status = e.code === "23505" ? 409 : e.code === "42501" ? 403 : 400; out = Buffer.from(JSON.stringify({ code: e.code, details: e.detail ?? null, hint: e.hint ?? null, message: e.message })); } }
    const h = Object.fromEntries(r.headers); delete h["content-length"]; res.writeHead(status, { ...h, ...cors }); res.end(out);
  } catch (e) { console.error(req.method, url.pathname, e.message); reply({ status: 500, body: { message: e.message } }); }
}).listen(PORT, "127.0.0.1", () => console.log(`Test database ready on http://127.0.0.1:${PORT} (${files.length} database files)`));

// The same timed jobs as live, every 5 minutes there: here every minute, unless a test pauses them.
setInterval(async () => { if (globalThis.pauseJobs) return; try { await pg.exec("select app.expire_stale_bookings(); select public.extend_overdue();"); } catch (e) { console.error("job", e.message); } }, 60_000).unref();
