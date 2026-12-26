// "Change item" on the booking page (owner, 26 Dec 2026), tried on the private test website with real pages and buttons.
//   node scripts/audit/run.mjs scripts/audit/change-item.mjs
import * as S from "./site.mjs";
const { check, bk, sql, group } = S;
const st = await S.staff("staff"), own = await S.staff("owner"), slot = S.slots(20);
const ok = (test, expected, found) => check("Change item", test, expected, found);
const P = async (n) => S.product(n), r6 = await P("Canon EOS R6"), nik = await P("Nikon Z6 II"), a7 = await P("Sony A7 III"), cam = await P("test camera"), xt = await P("Fujifilm X-T4");
const make = async (items, pay = "pickup", days = 1, dates) => { const v = new S.Visitor("c"), [a, b] = dates ?? slot(days); S.choose(v, a, b, items); const r = await S.book(v, S.person({ whatsapp: true }), pay); if (!r.code) throw new Error(r.error); return { v, a, b, ...r }; };
const page = (c) => `/admin/bookings/${c}`;
const choices = async (c, item, who = st) => (await who.act("gearToChange", [c, item], page(c))).value;
const change = async (c, item, product, why, fee, who = st) => (await who.act("changeGear", [c, item, product, why, fee], page(c))).value;
const pays = (b) => (b.pays ?? []).map((p) => `${p.kind} ${p.amount} ${p.status}`).sort().join(", ");
const unitOn = async (c) => (await sql("select i.unit_id=r.unit_id and u.product_id=i.product_id same, u.short_code code from booking_items i join unit_reservations r on r.booking_item_id=i.id and r.active join units u on u.id=i.unit_id where i.booking_id=(select id from bookings where code=$1)", [c]));

await group("lost", async () => {
  const r = await make([[r6.id, 1]]), b = await bk(r.code), it = b.items[0];
  await own.act("reportLost", [it.unit, "Stolen from the shop"], `/admin/units/${it.unit}`);
  const l = await choices(r.code, it.id), n = l.gear.find((g) => g.id === nik.id);
  ok("Only other gear is offered, cameras first", "true false true", `${l.ok} ${l.gear.some((g) => g.id === r6.id)} ${l.gear[0].sameType}`);
  ok("Cheaper camera for a lost one: new total shown", `${nik.daily_price} ${nik.daily_price}`, `${n.ours} ${n.asked}`);
  ok("Today warns first", true, (await own.get("/admin/today")).plain.includes(r.code + " ") );
  ok("Changed", `true ${nik.daily_price}`, await change(r.code, it.id, nik.id, "lost", n.ours).then((x) => `${x.ok} ${x.fee}`));
  const a = await bk(r.code); ok("Same item line, new gear and price", `${it.id} ${nik.id} ${nik.daily_price} ${nik.daily_price}`, `${a.items[0].id} ${a.items[0].product} ${a.items[0].line} ${a.rental_fee}`);
  ok("The reservation is on the new unit, one only", "1 true", await unitOn(r.code).then((u) => `${u.length} ${u[0].same}`));
  ok("Off the lost gear warning on Today", false, new RegExp(`Lost gear on it[^]*${r.code}`).test((await own.get("/admin/today")).plain.split("WhatsApp messages")[0]));
  ok("The customer's page shows the new gear and price", "true false true", await r.v.get(`/booking/${r.code}?k=${r.k}`).then((x) => `${x.plain.includes("Nikon Z6 II")} ${x.plain.includes("Canon EOS R6")} ${x.plain.includes(`Rs ${nik.daily_price.toLocaleString("en-US")}`)}`));
  await own.act("markFound", [it.unit], `/admin/units/${it.unit}`);
  await S.started(r.code); ok("Pickup works with the new unit scanned", "true picked_up", `${(await S.pickup(st, r.code)).ok} ${(await bk(r.code)).status}`);
  ok("Not possible after pickup", "false", (await change(r.code, it.id, a7.id, "lost", nik.daily_price)).ok);
});
await group("money", async () => {
  const r = await make([[xt.id, 1]], "now", 1); await S.slip(r.v, r.code, r.k); let b = await bk(r.code), it = b.items[0], l = await choices(r.code, it.id);
  const dear = l.gear.find((g) => g.id === a7.id); ok("Dearer camera, our problem: old price; customer asked: new price", `${xt.daily_price} ${a7.daily_price}`, `${dear.ours} ${dear.asked}`);
  ok("A total staff did not see is refused, nothing changed", `false ${xt.id}`, `${(await change(r.code, it.id, a7.id, "asked", dear.ours)).ok} ${(await bk(r.code)).items[0].product}`);
  await change(r.code, it.id, a7.id, "broken", dear.ours); b = await bk(r.code); ok("Our problem: total and payment stay", `${xt.daily_price} advance ${xt.daily_price} confirmed`, `${b.rental_fee} ${pays(b)}`);
  l = await choices(r.code, it.id); const c = l.gear.find((g) => g.id === cam.id); await change(r.code, it.id, cam.id, "asked", c.asked); b = await bk(r.code);
  ok("Paid already, then cheaper gear: the rest waits to be sent back", `${cam.daily_price} advance ${xt.daily_price} confirmed, refund ${xt.daily_price - cam.daily_price} pending`, `${b.rental_fee} ${pays(b)}`); ok("…and is on Today", true, (await st.get("/admin/today")).plain.includes(r.code));
});
await group("kit", async () => {
  const [k] = await sql("select id, daily_price from kits where published and archived_at is null limit 1"), r = await make([[`k${k.id}`, 1]]); let b = await bk(r.code); const it = b.items.find((i) => i.product === a7.id), l = await choices(r.code, it.id), n = l.gear.find((g) => g.id === nik.id);
  ok("Kit: price stays; not offered when the customer asks", `true ${k.daily_price} null`, `${l.inKit} ${n.ours} ${n.asked}`); ok("Kit, customer asked: refused", false, (await change(r.code, it.id, nik.id, "asked", n.ours)).ok);
  await change(r.code, it.id, nik.id, "not_back", n.ours); b = await bk(r.code); ok("Kit item changed, kit price kept", `${k.daily_price} ${k.daily_price}`, `${b.rental_fee} ${b.items.reduce((s, i) => s + i.line, 0)}`);
  ok("The booking page still shows the kit's price as one line", true, (await st.get(page(r.code))).plain.includes("× 1 day"));
});
await group("at once", async () => {
  // Two bookings on the same day want the only Nikon at the same moment.
  const x = await make([[cam.id, 1]]), y = await make([[cam.id, 1]], "pickup", 1, [x.a, x.b]); const [bx, by] = [await bk(x.code), await bk(y.code)];
  const said = await Promise.all([change(x.code, bx.items[0].id, nik.id, "asked", nik.daily_price), change(y.code, by.items[0].id, nik.id, "asked", nik.daily_price, own)]);
  ok("Two bookings want the last one at the same moment: one gets it", "false,true", said.map((s) => s.ok).sort()); const all = [await bk(x.code), await bk(y.code)];
  ok("The other booking keeps its own gear and price", `${cam.daily_price},${nik.daily_price}`, all.map((b) => b.rental_fee).sort((a, b) => a - b)); ok("Every reservation matches its item", "true true", `${(await unitOn(x.code))[0].same} ${(await unitOn(y.code))[0].same}`);
  const z = await make([[cam.id, 1]]), i = (await bk(z.code)).items[0].id, both = await Promise.all([change(z.code, i, nik.id, "asked", nik.daily_price), change(z.code, i, a7.id, "asked", a7.daily_price, own)]); const b = await bk(z.code), won = b.items[0].product === nik.id ? nik : a7;
  ok("Two staff change the same item at once: one wins, price and unit match", `1 ${won.daily_price} ${won.daily_price} true`, `${both.filter((s) => s.ok).length} ${b.rental_fee} ${b.items[0].line} ${(await unitOn(z.code))[0].same}`);
  const d = await make([[cam.id, 1]]), j = (await bk(d.code)).items[0].id, tap = await Promise.all([1, 2, 3].map(() => change(d.code, j, nik.id, "asked", nik.daily_price))); ok("Tapped three times: changed once", `1 ${nik.daily_price}`, `${tap.filter((s) => s.ok).length} ${(await bk(d.code)).rental_fee}`);
});
await group("added", async () => {
  // Added gear is taken off and added again; only when scanned (it can't be removed then) can it be changed.
  const r = await make([[cam.id, 1]]); await st.act("addGear", [r.code, nik.id], page(r.code));
  const added = (await bk(r.code)).items.find((i) => i.product === nik.id), links = async () => { const g = await st.get(page(r.code)), h = (g.html ?? g.text).replace(/<script[^]*?<\/script>/g, ""), has = (w, n) => h.includes(`aria-label="${w} ${n}`); return `${has("Change", cam.name)} ${has("Change", nik.name)} ${has("Remove", nik.name)}`; };
  ok("Added gear: Remove only; booked gear keeps Change item", "true false true", await links());
  await S.scanAll(st, r.code, "pickup", [added.id]); ok("Added gear already scanned: Change item, no Remove", "true true false", await links());
});
await group("safe", async () => {
  const r = await make([[cam.id, 1]]), i = (await bk(r.code)).items[0].id, out = new S.Visitor("nobody");
  const x = await out.act("changeGear", [r.code, i, nik.id, "asked", nik.daily_price], "/admin/today"); ok("Someone not signed in can't", `undefined ${cam.id}`, `${x.value?.ok} ${(await bk(r.code)).items[0].product}`);
  ok("An unknown reason is refused", false, (await change(r.code, i, nik.id, "because", nik.daily_price)).ok);
  await r.v.act("cancelBooking", [r.code, r.k], `/booking/${r.code}`); ok("A cancelled booking can't be changed", false, (await change(r.code, i, nik.id, "asked", nik.daily_price)).ok);
});
console.log(S.tally);
