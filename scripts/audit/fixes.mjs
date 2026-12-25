// The 13 critical and high problems of the audit (26 Dec 2026), each tried on the private test website the way it went wrong.
//   node scripts/audit/run.mjs scripts/audit/fixes.mjs [problem numbers, e.g. 2 3]
import * as S from "./site.mjs";
const { check, bk, sql, group } = S;
const only = process.argv.slice(2).map(Number);
const problem = (n, fn) => (!only.length || only.includes(n) ? group(`Fix ${n}`, fn) : null);
const st = await S.staff("staff"), own = await S.staff("owner");
const slot = S.slots(20);
const ok = (n, test, expected, found) => check(`Fix ${n}`, test, expected, found);
const customerOf = async (code) => (await sql("select c.* from customers c join bookings b on b.customer_id=c.id where b.code=$1", [code]))[0];
const cam = await S.product("test camera");
const make = async (o = {}, pay = "pickup", items = [[cam.id, 1]], days = 1, dates) => { const v = new S.Visitor("c"), [a, b] = dates ?? slot(days), p = S.person(o); S.choose(v, a, b, items); return { v, p, a, b, ...(await S.book(v, p, pay)) }; };
const pays = (b) => (b.pays ?? []).map((p) => `${p.kind} ${p.amount} ${p.status}`).sort().join(", ");
const mails = (b, t) => (b.msgs ?? []).filter((m) => m.t === t && m.c === "email").length;

await problem(1, async () => {
  const email = `victim${Date.now()}@example.invalid`, a = await make({ fullName: "Real Person", email });
  const x = await make({ fullName: "Stranger One", email });
  ok(1, "Someone else's email, WhatsApp not ticked: asked for another way to reach them, nothing booked", "undefined true", `${x.code} ${/can.t use this email/.test(x.error ?? "")}`);
  const b = await make({ fullName: "Stranger Two", email, whatsapp: true }), who = await customerOf(b.code);
  ok(1, "Someone else's email, WhatsApp ticked: booked under their own name and number, without that email", `Stranger Two +94${b.p.phone.slice(1)} null`, `${who?.full_name} ${who?.phone} ${who?.email}`);
  const page = (await b.v.get(`/booking/${b.code}?k=${b.k}`)).text + (await b.v.get("/cart")).text + (await b.v.get("/checkout")).text;
  ok(1, "Their pages show nothing of the other person", false, page.includes(a.p.phone.slice(-7)) || page.includes("Real Person") || page.includes(a.code));
  ok(1, "No message about it went to the other person", 0, (await bk(b.code)).msgs.filter((m) => m.to === email).length);
  await sql("update customers set flag='do_not_rent', flag_reason='test' where email=$1", [email]);
  const c = await make({ fullName: "Real Person", email, whatsapp: true }); ok(1, "A blocked customer with a new number is still blocked", "undefined", c.code);
  const p = S.person({ whatsapp: true }), go = () => { const v = new S.Visitor(); const [f, t] = slot(1); S.choose(v, f, t, [[cam.id, 1]]); return S.book(v, p); };
  await Promise.all([go(), go()]); ok(1, "Two first bookings with a new number at once: one customer", 1, (await sql("select count(*)::int n from customers where phone=$1", [`+94${p.phone.slice(1)}`]))[0].n);
});
await problem(2, async () => {
  const r = await make({}, "now"); const link = async () => { const l = (await r.v.act("slipUploadLink", [r.code, r.k, "image/jpeg"], `/booking/${r.code}`)).value; await S.upload("slips", l.path, l.token); return l.path; };
  const [one, two] = [await link(), await link()], send = (p) => r.v.act("confirmSlip", [r.code, r.k, p], `/booking/${r.code}`).then((x) => x.value?.ok);
  const said = await Promise.all([send(one), send(two), send(one)]); const b = await bk(r.code);
  ok(2, "Slip sent three times at once from two tabs: one payment, booked", `confirmed advance ${b.rental_fee} confirmed`, `${b.status} ${pays(b)}`);
  ok(2, "Every tab is told it worked", "true,true,true", said); ok(2, "One 'booked' email", 1, mails(b, "slip_received"));
  ok(2, "Sent again a moment later from the other tab: still fine, still one payment", "true 1", `${await send(two)} ${(await bk(r.code)).pays.length}`);
});
await problem(3, async () => {
  const paid = async () => { const r = await make({}, "now"); await S.slip(r.v, r.code, r.k); return r; };
  const r = await paid(), go = () => r.v.act("cancelBooking", [r.code, r.k], `/booking/${r.code}`); await Promise.all([go(), go(), go()]); let b = await bk(r.code);
  ok(3, "Cancelled three times at once: one refund", `cancelled advance ${b.rental_fee} confirmed, refund ${b.rental_fee} pending`, `${b.status} ${pays(b)}`); ok(3, "One 'cancelled' email", 1, mails(b, "cancelled"));
  const s = await paid(); await Promise.all([s.v.act("cancelBooking", [s.code, s.k], `/booking/${s.code}`), own.act("cancelByUs", [s.code, "The gear needs repair"], `/admin/bookings/${s.code}`)]); b = await bk(s.code);
  ok(3, "Customer and shop cancel at the same moment: one refund", `cancelled advance ${b.rental_fee} confirmed, refund ${b.rental_fee} pending`, `${b.status} ${pays(b)}`);
});
await problem(4, async () => {
  const twice = async (r) => { await S.started(r.code); await S.scanAll(st, r.code, "pickup"); const [x, y] = [await S.pickupInput(st, r.code), await S.pickupInput(own, r.code)]; const p = `/admin/bookings/${r.code}/pickup`; return (await Promise.all([st.act("finishPickup", [r.code, x], p), own.act("finishPickup", [r.code, y], p), st.act("finishPickup", [r.code, x], p)])).map((z) => z.value?.ok); };
  const r = await make({ whatsapp: true }), said = await twice(r); let b = await bk(r.code);
  ok(4, "Two staff finish the same pickup at once: rental taken once", `picked_up balance ${b.rental_fee} confirmed`, `${b.status} ${pays(b)}`); ok(4, "Both are told it worked", "true,true,true", said);
  ok(4, "The agreement is emailed once", 1, mails(b, "picked_up")); ok(4, "The agreement can be opened", "200", (await r.v.get(`/booking/${r.code}/agreement?k=${r.k}`)).status);
  const s = await make({ whatsapp: true }, "now"); await S.slip(s.v, s.code, s.k); await twice(s); b = await bk(s.code);
  ok(4, "The same when nothing is left to pay: one payment, one agreement email", `picked_up advance ${b.rental_fee} confirmed 1`, `${b.status} ${pays(b)} ${mails(b, "picked_up")}`);
});
await problem(5, async () => {
  const r = await make({ whatsapp: true }, "pickup", [[cam.id, 1]], 2); await S.started(r.code); await S.pickup(st, r.code); let b = await bk(r.code); const fee = b.rental_fee, day = b.items[0].price;
  await S.shift(r.code, 48 + 9); await S.checkIn(st, r.code); const input = await S.closeInput(r.code, { damages: [{ itemId: b.items[0].id, what: "Scratched lens", charge: 1500 }] }), p = `/admin/bookings/${r.code}/return`;
  const said = (await Promise.all([st, own, st].map((s) => s.act("finishReturn", [r.code, input], p)))).map((z) => z.value?.ok); b = await bk(r.code);
  ok(5, "Two staff finish the same late return with damage at once: charged once", `closed balance ${fee} confirmed, damage_charge 1500 confirmed, late_fee ${2 * day} confirmed`, `${b.status} ${pays(b)}`); ok(5, "Both are told it worked", "true,true,true", said);
  ok(5, "One damage report", 1, (await sql("select count(*)::int n from damage_reports where booking_id=$1", [b.id]))[0].n); ok(5, "One receipt email", 1, mails(b, "returned"));
});
const oneKit = async () => (await sql("select k.id, k.daily_price, (select sum(p.daily_price*i.quantity)::int from kit_items i join products p on p.id=i.product_id where i.kit_id=k.id) parts, (select array_agg(i.product_id) from kit_items i where i.kit_id=k.id) ids from kits k where k.archived_at is null and k.published limit 1"))[0];
const move = async (r, days) => { const end = new Date(S.iso(r.a).getTime() + days * 864e5 + 5.5 * 36e5).toISOString().slice(0, 16); return (await own.act("changeDates", [r.code, r.a, end, "Customer asked"], `/admin/bookings/${r.code}`)).value; };
const addsUp = async (r, words) => { const pg = (await own.get(`/admin/bookings/${r.code}`)).plain; return words.every((w) => pg.includes(w)); };
await problem(6, async () => {
  const kit = await oneKit(); let r = await make({}, "pickup", [["k" + kit.id, 1]], 1); await move(r, 2); let b = await bk(r.code);
  ok(6, `Kit at ${kit.daily_price} a day (its parts cost ${kit.parts}) moved from 1 to 2 days`, `${2 * kit.daily_price} ${2 * kit.daily_price}`, `${b.rental_fee} ${b.items.reduce((n, i) => n + i.line, 0)}`);
  await move(r, 1); ok(6, "…and back to 1 day: the first price again", kit.daily_price, (await bk(r.code)).rental_fee);
  const nik = (await sql("select id, daily_price, discount_tiers from products where archived_at is null and published and daily_price=8500 limit 1"))[0]; await sql(`update products set discount_tiers='[{"min_days":2,"percent":20}]' where id=$1`, [nik.id]);
  r = await make({}, "pickup", [[nik.id, 1]], 2); await sql("update products set discount_tiers=null where id=$1", [nik.id]); await move(r, 3); b = await bk(r.code);
  ok(6, "Item booked with its own 20% discount, moved to 3 days after that discount was removed: keeps it", 20400, b.rental_fee); await sql("update products set discount_tiers=nullif($2::jsonb,'null'::jsonb) where id=$1", [nik.id, JSON.stringify(nik.discount_tiers)]);
  slot(5); // clear of the longer booking above and its prep time
  const x = await make({}, "now", [[nik.id, 1]], 1); if (!x.code) throw new Error(`booking: ${JSON.stringify(x).slice(0, 600)}`); await move(x, 2); b = await bk(x.code); ok(6, "Not paid yet: the amount to pay now follows the new price", "17000 17000", `${b.rental_fee} ${b.advance_amount}`);
  await own.act("addDiscount", [x.code, 500, "Regular customer"], `/admin/bookings/${x.code}`); await move(x, 3); b = await bk(x.code); ok(6, "Staff discount stays: 8,500 x 3 less 10% less 500", "22450 3050", `${b.rental_fee} ${b.discount_amount}`); ok(6, "…and the booking page shows both discounts", true, await addsUp(x, ["22,450", "2,550", "500"]));
});
await problem(7, async () => {
  const lens = (await sql("select id, daily_price from products where archived_at is null and published and discount_tiers is null and daily_price=6500 limit 1"))[0]; const paid = async () => { const r = await make({}, "now", [[lens.id, 1]], 3); await S.slip(r.v, r.code, r.k); return r; };
  let r = await paid(); await move(r, 1); let b = await bk(r.code); ok(7, "Paid 17,550 for 3 days, shortened to 1 day: 11,050 waits to be sent back", "advance 17550 confirmed, refund 11050 pending", pays(b));
  ok(7, "The customer sees it", true, (await r.v.get(`/booking/${r.code}?k=${r.k}`)).plain.includes("Rs 11,050 will be sent back to you")); ok(7, "Staff see it on Today", true, (await st.get("/admin/today")).plain.includes(r.code));
  await move(r, 2); b = await bk(r.code); ok(7, "Then made 2 days (13,000): replaced by 4,550, not added", "advance 17550 confirmed, refund 11050 rejected, refund 4550 pending", pays(b));
  await r.v.act("cancelBooking", [r.code, r.k], `/booking/${r.code}`); b = await bk(r.code); ok(7, "Then cancelled in time: only the 13,000 left goes back, 17,550 in all", 17550, b.pays.filter((p) => p.kind === "refund" && p.status === "pending").reduce((n, p) => n + p.amount, 0));
  r = await paid(); await move(r, 1); b = await bk(r.code); const slip = b.pays.find((p) => p.kind === "advance").id; await st.act("rejectSlip", [r.code, slip, "Not in the bank app"], `/admin/bookings/${r.code}`); b = await bk(r.code);
  ok(7, "If the money never came, nothing goes back", 0, b.pays.filter((p) => p.kind === "refund" && p.status === "pending").length); ok(7, "…and 6,500 is due at pickup", true, (await r.v.get(`/booking/${r.code}?k=${r.k}`)).plain.includes("Rs 6,500"));
});
await problem(8, async () => {
  const [was] = await sql("select value from settings where key='cancellation_by_customer'"); const r = await make({}, "now"); await S.slip(r.v, r.code, r.k); await S.setting("cancellation_by_customer", [{ min_hours_before: 0, refund_percent: 0 }]);
  const pg = (await r.v.get(`/booking/${r.code}?k=${r.k}`)).text.replace(/[\u00a0\u202f]|&nbsp;/g, " "); await r.v.act("cancelBooking", [r.code, r.k], `/booking/${r.code}`); await S.setting("cancellation_by_customer", was.value); const b = await bk(r.code);
  ok(8, "Rule changed to 'nothing back' after booking: this booking still gets everything back", `refund ${b.rental_fee} pending`, pays(b).split(", ")[1]); ok(8, "…and the page said so before cancelling", true, pg.includes(`get Rs ${b.rental_fee.toLocaleString("en-US")} back`));
});
await problem(9, async () => {
  const runOut = async (code) => { await sql("update bookings set hold_expires_at=now()-interval '1 minute' where code=$1", [code]); await sql("update unit_reservations set expires_at=now()-interval '1 minute' where booking_id=(select id from bookings where code=$1)", [code]); };
  const all = (await sql("select count(*)::int n from units where product_id=$1 and active and archived_at is null", [cam.id]))[0].n;
  const late = async () => { const r = await make({}, "now", [[cam.id, Math.min(all, 5)]], 1); await runOut(r.code); const o = await make({}, "pickup", [[cam.id, Math.min(all, 5)]], 1, [r.a, r.b]); if (!o.code) throw new Error(`other booking: ${o.error}`); return r; };
  const r = await late(), s = await S.slip(r.v, r.code, r.k); let b = await bk(r.code);
  ok(9, "Slip after the time ran out and the gear went to someone else: taken, staff told", `true expired advance ${b.rental_fee} pending owner_slip_to_check`, `${s.c?.ok} ${b.status} ${pays(b)} ${b.msgs.find((m) => m.t.startsWith("owner_slip"))?.t}`);
  const pg = (await r.v.get(`/booking/${r.code}?k=${r.k}`)).plain; ok(9, "The customer reads what happened and is not asked to pay again", "true false", `${pg.includes("We have your payment slip")} ${pg.includes("Upload payment slip")}`);
  ok(9, "It is on Today and in the bell list", "true true", `${(await st.get("/admin/today")).plain.includes(r.code)} ${(await st.get("/admin/notifications")).plain.includes(r.code)}`); ok(9, "Staff can open the slip and decide", true, /Money arrived/.test((await st.get(`/admin/bookings/${r.code}`)).plain));
  const a = (await st.act("approveSlip", [r.code], `/admin/bookings/${r.code}`)).value; b = await bk(r.code); ok(9, "Staff say the money arrived: it waits to be sent back", `false expired advance ${b.rental_fee} confirmed, refund ${b.rental_fee} pending`, `${a?.ok} ${b.status} ${pays(b)}`);
  const id = b.pays.find((p) => p.kind === "refund").id; await st.act("moneySent", [r.code, id], `/admin/bookings/${r.code}`); ok(9, "…and can be marked sent", `refund ${b.rental_fee} confirmed`, pays(await bk(r.code)).split(", ")[1]);
  const n = await late(), t = await S.slip(n.v, n.code, n.k); const pid = (await bk(n.code)).pays[0].id; await st.act("rejectSlip", [n.code, pid, "Not in the bank app"], `/admin/bookings/${n.code}`); ok(9, "Staff say the money never came: nothing is owed, off Today", "true rejected false", `${t.c?.ok} ${(await bk(n.code)).pays[0].status} ${(await st.get("/admin/today")).plain.includes(n.code)}`);
  const f = await make({}, "now"); await runOut(f.code); await sql("select public.move_booking($1,'expired')", [(await bk(f.code)).id]); const u = await S.slip(f.v, f.code, f.k); b = await bk(f.code); ok(9, "Marked expired, page still open, gear still free: booked and paid", `true confirmed advance ${b.rental_fee} confirmed`, `${u.c?.ok} ${b.status} ${pays(b)}`);
});
await problem(12, async () => {
  const u = (await sql("select u.id, u.product_id, u.short_code from units u join locations l on l.id=u.location_id join products p on p.id=u.product_id where l.slug='moratuwa' and u.active and u.lost_at is null and p.published and p.archived_at is null and p.name not like 'test%' and (select count(*) from units x where x.product_id=u.product_id and x.active)=1 limit 1"))[0];
  const r = await make({ fullName: "Waiting Customer" }, "pickup", [[u.product_id, 1]]); ok(12, "The only unit is booked", "undefined 1", `${r.error} ${(await bk(r.code)).items?.length}`);
  await own.act("reportLost", [u.id, "Stolen in transit"], `/admin/units/${u.id}`); const b = await bk(r.code);
  const today = (await own.get("/admin/today")).plain, unit = (await own.get(`/admin/units/${u.id}`)).plain;
  ok(12, "Lost while booked: Today says so and names the booking", "true true", `${today.includes(r.code)} ${today.includes(`${u.short_code} was reported lost`)}`); ok(12, "The item's page says it is still booked", true, unit.includes("still on these bookings") && unit.includes(r.code));
  ok(12, "An alert goes out and shows in the bell list", "1 true", `${mails(b, "owner_lost_booked")} ${(await st.get("/admin/notifications")).plain.includes("Lost item is on this booking")}`);
  await own.act("markFound", [u.id], `/admin/units/${u.id}`); ok(12, "Found again: gone from Today", false, (await own.get("/admin/today")).plain.includes(r.code));
});
await problem(11, async () => {
  const caller = (o) => st.act("bookForCaller", [{ place: "moratuwa", items: [{ id: cam.id, qty: 1 }], name: "Caller Test", ...o }], "/admin/bookings/new").then((x) => x.value), count = async (p) => (await sql("select count(*)::int n from bookings b join customers c on c.id=b.customer_id where c.phone=$1 and b.status not in ('expired','cancelled')", [`+94${p.slice(1)}`]))[0].n;
  let [a, b] = slot(1), o = { dates: `${a}~${b}`, phone: S.phone(), expected: 2000 }; const t = await Promise.all([caller(o), caller(o), caller(o)]);
  ok(11, "Book tapped three times at once for a new caller: one booking, the same number each time", "1 1 true", `${await count(o.phone)} ${new Set(t.map((x) => x?.code)).size} ${t.every((x) => x?.ok)}`);
  ok(11, "…and one customer", 1, (await sql("select count(*)::int n from customers where phone=$1", [`+94${o.phone.slice(1)}`]))[0].n);
  const again = await caller(o); ok(11, "Sent again a few seconds later: the same booking", `true ${t[0]?.code} 1`, `${again?.ok} ${again?.code} ${await count(o.phone)}`);
  await sql("update bookings set created_at=now()-interval '5 minutes' where code=$1", [t[0].code]); const more = await caller(o); ok(11, "The same gear again 5 minutes later is a new booking", "true 2", `${more?.ok} ${await count(o.phone)}`);
  [a, b] = slot(1); o = { ...o, dates: `${a}~${b}` }; ok(11, "Other dates for the same caller: a new booking", "true 3", `${(await caller(o))?.ok} ${await count(o.phone)}`);
});
