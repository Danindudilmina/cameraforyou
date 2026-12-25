import * as S from "./site.mjs"; const { check, bk, sql, group } = S;
const own = await S.staff("owner"), st = await S.staff("staff");
const cam = await S.product("test camera"), cam2 = await S.product("Test camer 2"), a7 = await S.product("Sony FE 50mm f/1.8");
const slot = S.slots(5);
const sums = (b) => (b.pays ?? []).map((p) => `${p.kind} ${p.amount} ${p.status}`).join(", ");
const make = async (pay, items = [[cam.id, 1]], n = 2, extra = {}) => { const v = new S.Visitor("c"); if (extra.coupon) await v.act("applyCoupon", [extra.coupon], "/cart"); const [a, b] = extra.dates ?? slot(n); S.choose(v, a, b, items); const p = S.person(extra.person); const r = await S.book(v, p, pay); if (!r.code) console.log("  book:", r.error, a, b); return { v, p, a, b, ...r }; };
const both = (...f) => Promise.all(f.map((x) => x()));

await group("Double tap: send booking", async () => {
  const v = new S.Visitor("c"), [a, b] = slot(); S.choose(v, a, b, [[cam.id, 1]]); const p = S.person();
  const [x, y] = await both(() => v.act("startCheckout", [p], "/checkout"), () => v.act("startCheckout", [p], "/checkout"));
  const live = await sql("select b.code,b.status from bookings b join customers c on c.id=b.customer_id where c.phone=$1", [`+94${p.phone.slice(1)}`]);
  check("Payments", "Double tap on Continue at checkout: at most one unfinished booking left", 1, live.filter((l) => l.status === "held").length);
  const code = live.find((l) => l.status === "held").code; v.jar = new Map(v.jar); await v.act("startCheckout", [p], "/checkout"); const c2 = (await sql("select code from bookings b join customers c on c.id=b.customer_id where c.phone=$1 and status='held'", [`+94${p.phone.slice(1)}`]))[0].code;
  await both(() => v.act("sendBooking", [c2, true, "pickup"], `/checkout/review?b=${c2}`), () => v.act("sendBooking", [c2, true, "pickup"], `/checkout/review?b=${c2}`));
  const n = await sql("select count(*)::int n from bookings b join customers c on c.id=b.customer_id where c.phone=$1 and status='confirmed'", [`+94${p.phone.slice(1)}`]); check("Payments", "Double tap on Send booking: one booking only", 1, n[0].n);
  const m = (await bk(c2)).msgs.filter((x) => x.t === "reserved" && x.c === "email").length; check("Messages", "Double tap on Send booking: customer emailed once", 1, m);
});
await group("Double tap: slip", async () => {
  const r = await make("now"); const s = await S.slip(r.v, r.code, r.k, { confirm: false });
  await both(() => r.v.act("confirmSlip", [r.code, r.k, s.l.path], `/booking/${r.code}`), () => r.v.act("confirmSlip", [r.code, r.k, s.l.path], `/booking/${r.code}`));
  const b = await bk(r.code); check("Payments", "Same slip sent twice at the same moment: counted once", "advance 4000 confirmed", sums(b));
  const x = await r.v.act("confirmSlip", [r.code, r.k, s.l.path], `/booking/${r.code}`); check("Payments", "Slip sent again later: fine, still one payment", "true 1", `${x.value?.ok} ${(await bk(r.code)).pays.length}`);
});
await group("Two tabs: slip", async () => {
  const r = await make("now"); const s1 = await S.slip(r.v, r.code, r.k, { confirm: false }), s2 = await S.slip(r.v, r.code, r.k, { confirm: false });
  await both(() => r.v.act("confirmSlip", [r.code, r.k, s1.l.path], `/booking/${r.code}`), () => r.v.act("confirmSlip", [r.code, r.k, s2.l.path], `/booking/${r.code}`));
  check("Payments", "Two slips from two tabs at once: rental counted once", "advance 4000 confirmed", sums(await bk(r.code)));
});
await group("Double cancel", async () => {
  const r = await make("now"); await S.slip(r.v, r.code, r.k);
  await both(() => r.v.act("cancelBooking", [r.code, r.k], `/booking/${r.code}`), () => r.v.act("cancelBooking", [r.code, r.k], `/booking/${r.code}`));
  check("Payments", "Cancel tapped twice (over 48 h, 4,000 paid): one refund of 4,000", "advance 4000 confirmed, refund 4000 pending", sums(await bk(r.code)));
  const q = await make("now"); await S.slip(q.v, q.code, q.k);
  await both(() => q.v.act("cancelBooking", [q.code, q.k], `/booking/${q.code}`), () => own.act("cancelByUs", [q.code, "Gear broken"], `/admin/bookings/${q.code}`));
  check("Payments", "Customer and shop cancel at the same moment: one refund", "advance 4000 confirmed, refund 4000 pending", sums(await bk(q.code)));
});
await group("Double finish", async () => {
  const r = await make("pickup"); await S.started(r.code); await S.scanAll(st, r.code, "pickup");
  const i1 = await S.pickupInput(st, r.code), i2 = await S.pickupInput(own, r.code); const path = `/admin/bookings/${r.code}/pickup`;
  const z = await both(() => st.act("finishPickup", [r.code, i1], path), () => own.act("finishPickup", [r.code, i2], path)); console.log(z.map((q) => JSON.stringify(q.value)).join(" "));
  check("Payments", "Finish pickup pressed twice / by two staff at once: rental taken once", "balance 4000 confirmed", sums(await bk(r.code)));
  const b1 = await bk(r.code); check("Messages", "Finish pickup twice: agreement emailed once", 1, b1.msgs.filter((m) => m.t === "picked_up" && m.c === "email").length);
  await sql("update bookings set pickup_at=now()-interval '2 days', return_at=now()-interval '10 hours' where code=$1", [r.code]); await S.checkIn(st, r.code);
  const c1 = await S.closeInput(r.code, { damages: [{ itemId: b1.items[0].id, what: "Scratched lens", charge: 1500 }] }); const p2 = `/admin/bookings/${r.code}/return`;
  await both(() => st.act("finishReturn", [r.code, c1], p2), () => own.act("finishReturn", [r.code, c1], p2));
  check("Payments", "Finish return pressed twice at once (10 h late = 2 days Rs 4,000, damage 1,500): charged once", "balance 4000 confirmed, late_fee 4000 confirmed, damage_charge 1500 confirmed", sums(await bk(r.code)));
  check("Payments", "Damage reports after the double press", 1, (await sql("select count(*)::int n from damage_reports d join bookings b on b.id=d.booking_id where code=$1", [r.code]))[0].n);
});
await group("Expired hold", async () => {
  const r = await make("now"); await sql("update bookings set hold_expires_at=now()-interval '1 minute' where code=$1", [r.code]); await sql("update unit_reservations set expires_at=now()-interval '1 minute' where booking_id=(select id from bookings where code=$1)", [r.code]);
  const s = await S.slip(r.v, r.code, r.k); const b = await bk(r.code); check("Payments", "Slip a minute after time ran out, gear still free: booked and paid", "confirmed advance 4000 confirmed", `${b.status} ${sums(b)}`);
});
await group("Expired hold, gear gone", async () => {
  const [a, b] = slot(); const r = await make("now", [[a7.id, 2]], 2, { dates: [a, b] }); const s = await S.slip(r.v, r.code, r.k, { confirm: false });
  await sql("update bookings set hold_expires_at=now()-interval '1 minute' where code=$1", [r.code]); await sql("update unit_reservations set expires_at=now()-interval '1 minute' where booking_id=(select id from bookings where code=$1)", [r.code]);
  const o = await make("pickup", [[a7.id, 2]], 2, { dates: [a, b] }); check("Dates", "Expired hold gives the gear to the next customer at once, before the timed job", "ok", o.error ?? "ok");
  const c = (await r.v.act("confirmSlip", [r.code, r.k, s.l.path], `/booking/${r.code}`)).value; const x = await bk(r.code);
  console.log("customer told:", JSON.stringify(c), "| booking:", x.status, sums(x), "| owner alerts:", x.msgs.filter((m) => m.t.startsWith("owner")).map((m) => m.t).join());
  check("Payments", "Money sent after the hold ran out and the gear is gone: staff are told", true, x.msgs.some((m) => /owner_slip/.test(m.t)));
  const pg = await r.v.get(`/booking/${r.code}?k=${r.k}`); console.log("   page:", pg.plain.slice(pg.plain.indexOf(r.code), pg.plain.indexOf(r.code) + 420));
  const l = (await r.v.act("slipUploadLink", [r.code, r.k, "image/jpeg"], `/booking/${r.code}`)).value; console.log("   can upload again:", JSON.stringify(l)); const today = await own.get("/admin"); console.log("   shown on Today:", today.plain.includes(r.code));
});
console.log(S.tally);
