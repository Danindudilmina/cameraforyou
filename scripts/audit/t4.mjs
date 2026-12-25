// Dates and availability on the running site.
import * as S from "./site.mjs"; const { check, bk, sql, group } = S;
const own = await S.staff("owner"), st = await S.staff("staff"); const gm = await S.product("Sony FE 24-70mm f/2.8 GM"), sl = await S.product("Godox SL60W LED Light"), v8 = await S.product("Godox V860III Flash"), rf = await S.product("Canon RF 70-200mm f/2.8L");
const go = async (a, b, items, person) => { const v = new S.Visitor("c"); S.choose(v, a, b, items); return { v, ...(await S.book(v, S.person(person), "pickup")) }; };
await group("Dates refused", async () => {
  const day = (d) => S.at(d).slice(0, 10);
  for (const [n, a, b] of [["yesterday", `${day(-1)}T09:00`, `${day(3)}T09:00`], ["a closed day (16 Jan)", "2027-01-16T09:00", "2027-01-18T09:00"], ["return on a closed day", "2027-01-14T09:00", "2027-01-16T09:00"], ["91 days ahead", `${day(91)}T09:00`, `${day(92)}T09:00`], ["return before pickup", `${day(9)}T09:00`, `${day(8)}T09:00`], ["10:17 am (not on the half hour)", `${day(9)}T10:17`, `${day(10)}T09:00`], ["30 February", "2027-02-30T09:00", "2027-03-02T09:00"], ["rubbish text", "x", "y"]]) { const r = await go(a, b, [[gm.id, 1]]); check("Dates", `Booking for ${n} sent straight to the server: refused`, true, !r.code); if (r.code) console.log("   ", (await bk(r.code)).pickup_at); }
  const ok = await go(`${day(90)}T09:00`, `${day(90)}T18:00`, [[gm.id, 1]]); check("Dates", "Exactly 90 days ahead: accepted", true, Boolean(ok.code));
  const leap = await go(S.at(1, "00:00"), S.at(2, "00:00"), [[gm.id, 1]]); console.log("   midnight tomorrow, new customer:", leap.code ?? leap.error);
});
await group("Notice", async () => {
  const half = (h) => { const d = new Date(Math.ceil((Date.now() + h * 36e5) / 18e5) * 18e5 + 5.5 * 36e5); return d.toISOString().slice(0, 16); };
  const n1 = await go(half(23.0), half(40), [[v8.id, 1]]); check("Dates", "New customer, pickup in about 23 h (needs 24 h): refused", true, !n1.code); console.log("   ", n1.error);
  const n2 = await go(half(24.01), half(40), [[v8.id, 1]]); check("Dates", "New customer, pickup just over 24 h away: accepted", true, Boolean(n2.code));
  const p = S.phone(); await sql("insert into customers (full_name, phone, whatsapp_opt_in, verification) values ('Known Person',$1,true,'verified')", [`+94${p.slice(1)}`]);
  const k1 = await go(half(2.2), half(9), [[v8.id, 1]], { phone: p, fullName: "" }); check("Dates", "Known customer, under 3 h away: refused", true, !k1.code);
  const k2 = await go(half(3.01), half(9), [[v8.id, 1]], { phone: p, fullName: "" }); check("Dates", "Known customer, just over 3 h away: accepted (no name asked)", true, Boolean(k2.code)); if (!k2.code) console.log(k2.error);
});
await group("Gap", async () => {
  const a = await go(S.at(20), S.at(22), [[rf.id, 1]]); const early = await go(S.at(22, "10:30"), S.at(23), [[rf.id, 1]]); check("Dates", "Only unit back at 9:00 am, next pickup 10:30 am (gap is 2 h): refused", true, !early.code);
  const before = await go(S.at(19, "09:00"), S.at(20, "07:30"), [[rf.id, 1]]); check("Dates", "Return 7:30 am, next booking's pickup 9:00 am: refused", true, !before.code);
  const ok = await go(S.at(22, "11:00"), S.at(23), [[rf.id, 1]]); check("Dates", "Next pickup exactly 11:00 am: accepted", true, Boolean(ok.code)); if (!ok.code) console.log(ok.error);
  const b = await bk(a.code), cust = b.customer_id, loc = b.location_id; const raw = (from, to) => sql("select create_held_booking(gen_random_uuid(),md5(random()::text),$1,$2,$3,$4,$5::jsonb,'{\"charged_days\":1,\"rental_fee\":1,\"advance_amount\":0,\"deposit_total\":0}'::jsonb,now()+interval '5 min')", [cust, loc, from, to, JSON.stringify([{ product_id: rf.id, daily_price: 1, deposit: 0, line_total: 1 }])]).then(() => "ok", (e) => e.message);
  await own.act("cancelByUs", [ok.code, "Test"], `/admin/bookings/${ok.code}`); const t = (h) => `${S.at(22, h)}:00+05:30`;
  check("Dates", "Database: pickup 1 minute before the gap ends (10:59): refused", "unavailable", await raw(t("10:59"), t("12:00"))); check("Dates", "Database: pickup exactly at the gap end (11:00): accepted", "ok", await raw(t("11:00"), t("12:00")));
});
await group("20 at once", async () => {
  const c = Array.from({ length: 20 }, () => { const v = new S.Visitor("c"); S.choose(v, S.at(30), S.at(32), [[sl.id, 1]]); return v; }); const t0 = Date.now(); const r = await Promise.all(c.map((v) => S.book(v, S.person(), "pickup")));
  check("Dates", "20 customers book the last SL60W at the same moment: exactly one gets it", 1, r.filter((x) => x.code && !x.error).length); console.log(`   ${Date.now() - t0} ms; others told: ${[...new Set(r.map((x) => x.error).filter(Boolean))].join(" | ")}`);
  check("Dates", "Database: one active reservation for that time", 1, (await sql("select count(*)::int n from unit_reservations r join units u on u.id=r.unit_id where u.product_id=$1 and r.active and r.period && tstzrange($2::timestamptz,$3::timestamptz)", [sl.id, `${S.at(30)}:00+05:30`, `${S.at(32)}:00+05:30`]))[0].n);
});
await group("Units out of use", async () => {
  const [u] = await sql("select id from units where product_id=$1 and active", [gm.id]); const r = await go(S.at(40), S.at(42), [[gm.id, 1]]); const f = (d, t = "09:00") => S.at(d, t);
  const m = (await st.act("addBlock", [{ unitId: u.id, kind: "maintenance", from: f(41), to: f(44), reason: "Sensor clean" }], "/admin/calendar")).value; check("Dates", "Maintenance over a booked time is refused, naming the booking", true, m?.ok === false && m.error.includes(r.code)); console.log("   ", JSON.stringify(m));
  const m2 = (await st.act("addBlock", [{ unitId: u.id, kind: "maintenance", from: f(44), to: f(46), reason: "Sensor clean" }], "/admin/calendar")).value; const x = await go(f(45), f(47), [[gm.id, 1]]); check("Dates", "Unit in maintenance can't be booked for those days", true, m2?.ok && !x.code);
  const l = (await own.act("reportLost", [u.id, "Stolen in transit"], `/admin/units/${u.id}`)).value; const adm = await own.get("/admin/today"); check("Dates", "Only unit reported lost while booked for later: the owner is warned about that booking", true, adm.plain.includes(r.code)); console.log("   ", JSON.stringify(l), "booking:", (await bk(r.code)).status); const upg = await own.get(`/admin/units/${u.id}`); console.log("    unit page names the booking:", upg.plain.includes(r.code)); const y = await go(f(60), f(61), [[gm.id, 1]]); check("Dates", "Lost unit can't be booked", true, !y.code); await own.act("markFound", [u.id], `/admin/units/${u.id}`);
});
await group("Overdue", async () => {
  const a = await go(S.at(3), S.at(5), [[rf.id, 1]]); const b = await go(S.at(5, "11:00"), S.at(6), [[rf.id, 1]]); await sql("update bookings set status='picked_up' where code=$1", [a.code]); 
  const h = Math.ceil((S.iso(S.at(5)) - Date.now()) / 36e5) + 1; for (const c of [b.code, a.code]) { await sql("update unit_reservations set active=false where booking_id is distinct from (select id from bookings where code=$1) and booking_id is distinct from (select id from bookings where code=$2) and unit_id in (select unit_id from unit_reservations where booking_id=(select id from bookings where code=$1))", [a.code, b.code]); }
  await sql("update unit_reservations set period=tstzrange(lower(period)-make_interval(hours=>$2::int),upper(period)-make_interval(hours=>$2::int),'[)') where active and booking_id in (select id from bookings where code=any($1))", [[a.code, b.code], h]); await sql("update bookings set pickup_at=pickup_at-make_interval(hours=>$2::int),return_at=return_at-make_interval(hours=>$2::int) where code=any($1)", [[a.code, b.code], h]);
  await S.cron(); const m = (await bk(a.code)).msgs.map((x) => x.t); check("Dates", "Gear still out and the next customer needs it: owner is alerted", true, m.some((t) => t.includes(b.code))); console.log("   ", m.join());
  const p = await b.v.get(`/booking/${b.code}?k=${b.k}`); console.log("    next customer is told anything:", /late|delay/i.test(p.plain));
});
console.log(S.tally);
