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
