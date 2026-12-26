// "Change dates" on the booking page (found by the owner, 26 Dec 2026): a booking could be moved to a past day.
//   node scripts/audit/run.mjs scripts/audit/change-dates.mjs
import * as S from "./site.mjs";
const { bk, group } = S, own = await S.staff("owner"), st = await S.staff("staff"), slot = S.slots(45), cam = await S.product("Sony ZV-E10");
const ok = (test, expected, found) => S.check("Change dates", test, expected, found);
const make = async (days = 1) => { const v = new S.Visitor("c"), [a, b] = slot(days); S.choose(v, a, b, [[cam.id, 1]]); const r = await S.book(v, S.person({ whatsapp: true })); if (!r.code) throw new Error(r.error); return { v, a, b, ...r }; };
const act = async (name, r, from, to, why = []) => (await own.act(name, [r.code, from, to, ...why], `/admin/bookings/${r.code}`)).value;
const move = (r, from, to) => act("changeDates", r, from, to, ["The customer asked for other dates"]);
const iso = (d) => new Date(d).toISOString(), yearBack = (l) => `${Number(l.slice(0, 4)) - 1}${l.slice(4)}`;
await group("dates", async () => {
  const r = await make(), before = await bk(r.code);
  const x = await move(r, yearBack(r.a), yearBack(r.b)), after = await bk(r.code);
  ok("The same days a year back are refused, nothing changed", `false ${iso(before.pickup_at)} 1`, `${x.ok} ${iso(after.pickup_at)} ${after.held}`);
  ok("The reason is said", true, /passed/.test(x.error ?? "")); ok("The price shown before saving says it too", false, (await act("previewDates", r, yearBack(r.a), yearBack(r.b))).ok);
  const y = S.at(-1); ok("Pickup moved to yesterday is refused, for that reason", true, /passed/.test((await move(r, y, r.b)).error ?? ""));
  const [f, t] = slot(2); ok("Later dates still work", "true 2", `${(await move(r, f, t)).ok} ${(await bk(r.code)).rental_fee / cam.daily_price}`);
  const page = (await own.get(`/admin/bookings/${r.code}`)).plain; ok("The booking page shows the year when it is not this year", true, f.slice(0, 4) === S.at(0).slice(0, 4) || page.includes(f.slice(0, 4)));
  const now = S.at(0, "23:30"); ok("Pickup can move to today", true, (await move(r, now, S.at(1, "23:30"))).ok);
});
await group("missed and out", async () => {
  const m = await make(); await S.shift(m.code, (await bk(m.code).then((b) => Math.ceil((new Date(b.pickup_at) - Date.now()) / 36e5))) + 30); const b = await bk(m.code), local = (d) => new Date(new Date(d).getTime() + 5.5 * 36e5).toISOString().slice(0, 16);
  ok("A missed pickup: only the return moves, the old pickup day stays allowed", true, (await move(m, local(b.pickup_at), S.at(2))).ok);
  const o = await make(); await S.started(o.code, 30); await S.pickup(st, o.code); const c = await bk(o.code); ok("Gear that is out can still get a later return", true, (await move(o, local(c.pickup_at), S.at(3))).ok);
});
console.log(S.tally);
