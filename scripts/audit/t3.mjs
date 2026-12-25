// Money when something changes after booking: kits, own discounts, coupons, dates, settings.
import * as S from "./site.mjs"; const { check, bk, sql, group } = S;
const own = await S.staff("owner"), st = await S.staff("staff");
const zv = await S.product("Sony ZV-E10"), r6 = await S.product("Canon EOS R6"), xt = await S.product("Fujifilm X-T4"), cam = await S.product("test camera"), sig = await S.product("Sigma 35mm f/1.4 DG DN"), bat = await S.product("Sony NP-FZ100 Battery"), nik = await S.product("Nikon Z6 II");
const [kit] = await sql("select id, daily_price, (select string_agg(p.name||' x'||ki.quantity||' @'||p.daily_price, ' + ') from kit_items ki join products p on p.id=ki.product_id where ki.kit_id=k.id) inside, (select sum(p.daily_price*ki.quantity)::int from kit_items ki join products p on p.id=ki.product_id where ki.kit_id=k.id) parts from kits k limit 1"); console.log("kit", JSON.stringify(kit));
const slot = S.slots(6), sums = (b) => (b.pays ?? []).map((p) => `${p.kind} ${p.amount} ${p.status}`).join(", ");
const make = async (pay, items, n = 2, o = {}) => { const v = new S.Visitor("c"); if (o.coupon) console.log("  coupon:", JSON.stringify((await v.act("applyCoupon", [o.coupon], "/cart")).value)); const [a, b] = o.dates ?? slot(n); S.choose(v, a, b, items); const p = S.person(); return { v, p, a, b, n, ...(await S.book(v, p, pay)) }; };
const plus = (l, d) => S.at(d, l.slice(11), S.iso(l));
const longer = async (r, d) => (await own.act("changeDates", [r.code, r.a, plus(r.b, d), "Customer asked"], `/admin/bookings/${r.code}`)).value;

await group("Kit dates", async () => {
  const r = await make("pickup", [[`k${kit.id}`, 1]], 1); let b = await bk(r.code); check("Prices", "Kit, 1 day: kit price", kit.daily_price, b.rental_fee);
  const x = await longer(r, 1); b = await bk(r.code); check("Prices", `Kit moved from 1 to 2 days: 2 x ${kit.daily_price} (the parts alone cost ${kit.parts} a day)`, 2 * kit.daily_price, b.rental_fee); if (!x?.ok) console.log(x);
});
await group("Own discount", async () => {
  const [t] = await sql("select discount_tiers from products where id=$1", [nik.id]); await sql("update products set discount_tiers='[{\"min_days\":2,\"percent\":20}]' where id=$1", [nik.id]);
  const r = await make("pickup", [[nik.id, 1]], 2); const b0 = await bk(r.code); check("Prices", "Item with its own 20% from 2 days: 8,500 x 2 less 20%", 13600, b0.rental_fee);
  await longer(r, 1); check("Prices", "Same booking made 3 days: 8,500 x 3 less its own 20%", 20400, (await bk(r.code)).rental_fee); await sql("update products set discount_tiers=$2::jsonb where id=$1", [nik.id, JSON.stringify(t.discount_tiers)]);
});
await group("Coupon", async () => {
  await own.act("saveCoupon", [{ code: "TEST10", kind: "percent", value: "10", validFrom: "", validTo: "", maxUses: "1", minSpend: "0", active: true, canCombine: true }], "/admin/coupons/new").then((r) => console.log("  save:", JSON.stringify(r.value), r.to));
  if (!(await sql("select 1 from coupons where code='TEST10'")).length) await sql("insert into coupons (code,kind,value,max_uses,min_spend,active,can_combine) values ('TEST10','percent',10,1,0,true,true)");
  await sql("insert into coupons (code,kind,value,max_uses,min_spend,active,can_combine) values ('HUGE','amount',50000,null,0,true,true),('OLD','percent',50,null,0,true,true) on conflict do nothing"); await sql("update coupons set valid_to=now()-interval '1 day' where code='OLD'");
  const [a, b] = slot(2), [c, d] = slot(2);
  const two = await Promise.all([make("pickup", [[bat.id, 1]], 2, { dates: [a, b], coupon: "TEST10" }), make("pickup", [[bat.id, 1]], 2, { dates: [c, d], coupon: "TEST10" })]);
  const fees = []; for (const t of two) fees.push(t.code ? (await bk(t.code)).rental_fee : t.error); check("Prices", "Coupon with 1 use, two customers at the same moment: one gets 10% off (720), the other does not", true, fees.filter((f) => f === 720).length === 1 && fees.length === 2 && !fees.every((f) => f === 720)); console.log("  ", fees);
  const w = two.find((t, i) => fees[i] === 720); if (w) { await longer(w, 1); check("Prices", "Coupon booking moved from 2 to 3 days: 400 x 3 less 10% less coupon 10%", 972, (await bk(w.code)).rental_fee); const pg = await w.v.get(`/booking/${w.code}?k=${w.k}`); console.log("   page after change shows coupon:", /TEST10/.test(pg.plain)); }
  const h = await make("pickup", [[bat.id, 1]], 1, { coupon: "HUGE" }); const hb = h.code && await bk(h.code); check("Prices", "Coupon of Rs 50,000 on a Rs 400 rental: pays 0, never below", 0, hb?.rental_fee ?? h.error);
  const o = await make("pickup", [[bat.id, 1]], 1, { coupon: "OLD" }); check("Prices", "Expired coupon takes nothing off", 400, (await bk(o.code))?.rental_fee);
  const m = await make("pickup", [[bat.id, 1]], 1, { coupon: "NOSUCH" }); check("Prices", "Made-up coupon takes nothing off", 400, (await bk(m.code))?.rental_fee);
});
await group("Shorter after paying", async () => {
  const r = await make("now", [[xt.id, 1]], 3); await S.slip(r.v, r.code, r.k); const b0 = await bk(r.code); check("Prices", "3 days at 6,500 less 10%", 17550, b0.rental_fee);
  const x = await longer(r, -2); const b = await bk(r.code); console.log("  ", JSON.stringify(x), b.rental_fee, sums(b)); const adm = await own.get(`/admin/bookings/${r.code}`); console.log("   admin mentions money to give back:", /give back|owed back|refund|overpaid/i.test(adm.plain));
  check("Payments", "Paid 17,550, then shortened to 1 day (6,500): 11,050 is recorded as owed back", true, (b.pays ?? []).some((p) => p.kind === "refund" && p.amount === 11050));
});
await group("Settings change", async () => {
  const r = await make("now", [[r6.id, 1]], 2); await S.slip(r.v, r.code, r.k); const [o] = await sql("select value from settings where key='cancellation_by_customer'"); console.log("   rule at booking:", JSON.stringify(o.value));
  await S.setting("cancellation_by_customer", [{ hours: 48, percent: 0, ...o.value[0], ...(o.value[0].refund_percent !== undefined ? { refund_percent: 0 } : { percent: 0 }) }]); await sql("update products set daily_price=99999 where id=$1", [r6.id]);
  const b = await bk(r.code); check("Prices", "Gear price raised after booking: this booking keeps its price", 19000, b.rental_fee);
  await r.v.act("cancelBooking", [r.code, r.k], `/booking/${r.code}`); const c = await bk(r.code); check("Prices", "Cancellation rule changed after booking: this booking keeps the rule agreed when booked (100% back)", "advance 19000 confirmed, refund 19000 pending", sums(c));
  await S.setting("cancellation_by_customer", o.value); await sql("update products set daily_price=$2 where id=$1", [r6.id, r6.daily_price]);
});
await group("Staff discount", async () => {
  const r = await make("pickup", [[sig.id, 1]], 1); const p = `/admin/bookings/${r.code}`;
  const z = await Promise.all([own.act("addDiscount", [r.code, 500, "Regular customer"], p), own.act("addDiscount", [r.code, 500, "Regular customer"], p)]); const b = await bk(r.code); check("Prices", "Discount of 500 tapped twice at once on Rs 3,000", 2500, b.rental_fee); console.log("  ", JSON.stringify(z.map((x) => x.value)));
  check("Prices", "Discount larger than the rental is refused", false, (await own.act("addDiscount", [r.code, 5000, "Too much"], p)).value.ok);
  check("Security", "Staff (not owner) can't give a discount", undefined, (await st.act("addDiscount", [r.code, 100, "Trying"], p)).value?.ok);
  await own.act("cancelByUs", [r.code, "Test over"], p); const d = await own.act("addDiscount", [r.code, 100, "After cancel"], p); check("Prices", "Discount on a cancelled booking is refused", false, d.value?.ok);
});
await group("Price changed in cart", async () => {
  const v = new S.Visitor("c"), [a, b] = slot(1); S.choose(v, a, b, [[zv.id, 1]]); const c1 = await v.get("/cart"); await sql("update products set daily_price=4200 where id=$1", [zv.id]);
  const s = await v.act("startCheckout", [S.person()], "/checkout"); const code = S.codeOf(s); const rv = await v.get(`/checkout/review?b=${code}`); check("Prices", "Price raised 4,000 to 4,200 while in the cart: Review shows the price that will be charged", true, rv.plain.includes("4,200") && (await bk(code)).rental_fee === 4200); console.log("   customer told it changed:", /changed|new price/i.test(rv.plain));
  await sql("update products set daily_price=4000 where id=$1", [zv.id]); await sql("update products set published=false where id=$1", [zv.id]); const w = new S.Visitor("d"); S.choose(w, a, b, [[zv.id, 1]]); const h = await w.act("startCheckout", [S.person()], "/checkout"); check("Admin", "Gear hidden while in a cart can't be booked", undefined, S.codeOf(h)); console.log("  ", JSON.stringify(h.value)); await sql("update products set published=true where id=$1", [zv.id]);
  const q = new S.Visitor("e"); S.choose(q, a, b, [[cam.id, 5]]); const qq = await q.act("startCheckout", [S.person()], "/checkout"); check("Dates", "5 of an item that has 3 units: refused", undefined, S.codeOf(qq)); console.log("  ", JSON.stringify(qq.value));
});
console.log(S.tally);
