// Demo gear for testing the design (spec section 13). Every demo product and unit is marked
// is_demo = true and its name ends with "(DEMO)". Prices and deposits are DEMO values, not real.
//
//   npm run demo:add      add the 12 demo products (skips any that already exist)
//   npm run demo:remove   remove every demo product, unit, photo and reservation
//   npm run demo:check    say whether demo data is present (public launch is blocked while it is)
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Supabase keys are missing from .env.local.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const cmd = process.argv[2];

const brands = [
  ["sony", "Sony"],
  ["canon", "Canon"],
  ["nikon", "Nikon"],
  ["fujifilm", "Fujifilm"],
  ["sigma", "Sigma"],
  ["godox", "Godox"],
  ["sandisk", "SanDisk"],
];

// [slug, category, brand, name, summary, mount, sensor, daily, deposit, replacement, shoot types, search terms, in the box, units, popular]
const products = [
  ["sony-a7-iii", "cameras", "sony", "Sony A7 III", "Full frame, Sony E mount", "Sony E", "Full frame", 8000, 25000, 450000,
    ["wedding", "portrait", "events", "video"], ["a7iii", "a7 3", "a73", "alpha 7 iii", "a7m3"], ["Body", "2 batteries", "Charger", "Strap", "Body cap"], 2, true],
  ["canon-eos-r6", "cameras", "canon", "Canon EOS R6", "Full frame, Canon RF mount", "Canon RF", "Full frame", 9500, 30000, 550000,
    ["wedding", "events", "video", "wildlife"], ["r6", "eos r6"], ["Body", "Battery", "Charger", "Strap"], 1, true],
  ["nikon-z6-ii", "cameras", "nikon", "Nikon Z6 II", "Full frame, Nikon Z mount", "Nikon Z", "Full frame", 8500, 28000, 500000,
    ["portrait", "travel", "events"], ["z6ii", "z6 2", "z62", "z 6 ii"], ["Body", "Battery", "Charger", "Strap"], 1, false],
  ["fujifilm-x-t4", "cameras", "fujifilm", "Fujifilm X-T4", "APS-C, Fujifilm X mount", "Fujifilm X", "APS-C", 6500, 20000, 380000,
    ["travel", "portrait"], ["xt4", "x t4", "fuji xt4"], ["Body", "Battery", "Charger", "Strap"], 1, true],
  ["sony-zv-e10", "cameras", "sony", "Sony ZV-E10", "APS-C, Sony E mount, made for video", "Sony E", "APS-C", 4000, 12000, 190000,
    ["video", "travel"], ["zve10", "zv e10", "vlog camera"], ["Body", "Battery", "USB cable", "Wind muff"], 2, true],
  ["sony-fe-24-70mm-f2-8-gm", "lenses", "sony", "Sony FE 24-70mm f/2.8 GM", "Standard zoom, Sony E mount", "Sony E", "Full frame", 5000, 20000, 420000,
    ["wedding", "events", "portrait"], ["24-70", "2470", "24 70 gm"], ["Lens", "Front and back caps", "Hood"], 1, true],
  ["sony-fe-50mm-f1-8", "lenses", "sony", "Sony FE 50mm f/1.8", "Prime, Sony E mount", "Sony E", "Full frame", 1500, 5000, 70000,
    ["portrait"], ["50mm", "nifty fifty", "50 1.8"], ["Lens", "Caps", "Hood"], 2, false],
  ["canon-rf-70-200mm-f2-8", "lenses", "canon", "Canon RF 70-200mm f/2.8L", "Telephoto zoom, Canon RF mount", "Canon RF", "Full frame", 6000, 25000, 600000,
    ["wedding", "wildlife", "events"], ["70-200", "70200", "telephoto"], ["Lens", "Caps", "Hood", "Pouch"], 1, false],
  ["sigma-35mm-f1-4-dg-dn-sony-e", "lenses", "sigma", "Sigma 35mm f/1.4 DG DN", "Prime, Sony E mount", "Sony E", "Full frame", 3000, 10000, 210000,
    ["portrait", "wedding", "travel"], ["35mm", "35 1.4", "sigma art"], ["Lens", "Caps", "Hood"], 1, false],
  ["godox-v860-iii", "flash-and-lighting", "godox", "Godox V860III Flash", "Speedlight with battery, works with most cameras", null, null, 1500, 5000, 60000,
    ["wedding", "events", "portrait"], ["v860", "speedlight", "flash gun"], ["Flash", "Battery", "Charger", "Stand", "Pouch"], 2, true],
  ["godox-sl60w", "flash-and-lighting", "godox", "Godox SL60W LED Light", "Continuous light for video and portraits", null, null, 2500, 8000, 55000,
    ["video", "portrait"], ["sl60", "led light", "video light"], ["Light", "Reflector", "Power cable"], 1, false],
  ["sony-np-fz100", "batteries-and-accessories", "sony", "Sony NP-FZ100 Battery", "For Sony A7 III, A7 IV, A9 and more", null, null, 400, 2000, 18000,
    ["wedding", "events", "travel", "video"], ["fz100", "np fz100", "sony battery"], ["Battery"], 3, false],
];

async function ensureBrands() {
  const { data: existing } = await db.from("brands").select("id, slug");
  const have = new Map((existing ?? []).map((b) => [b.slug, b.id]));
  for (const [slug, name] of brands) {
    if (have.has(slug)) continue;
    const { data, error } = await db.from("brands").insert({ slug, name }).select("id").single();
    if (error) throw error;
    have.set(slug, data.id);
  }
  return have;
}

async function add() {
  const brandIds = await ensureBrands();
  const { data: cats } = await db.from("categories").select("id, slug");
  const catIds = new Map((cats ?? []).map((c) => [c.slug, c.id]));
  const { data: loc } = await db.from("locations").select("id").eq("slug", "moratuwa").single();

  let added = 0;
  const ids = new Map();
  for (const [slug, cat, brand, name, summary, mount, sensor, daily, deposit, replacement, shoot, terms, inBox, unitCount, popular] of products) {
    const demoSlug = `demo-${slug}`;
    const { data: found } = await db.from("products").select("id").eq("slug", demoSlug).maybeSingle();
    if (found) {
      ids.set(slug, found.id);
      continue;
    }
    const { data: p, error } = await db
      .from("products")
      .insert({
        slug: demoSlug,
        category_id: catIds.get(cat),
        brand_id: brandIds.get(brand),
        name: `${name} (DEMO)`,
        summary,
        description: `DEMO product for testing the website. Price and deposit are DEMO values. ${summary}.`,
        mount,
        sensor,
        specs: { Type: summary, ...(mount ? { Mount: mount } : {}), ...(sensor ? { Sensor: sensor } : {}) },
        in_box: inBox,
        shoot_types: shoot,
        search_terms: terms,
        daily_price: daily,
        deposit,
        replacement_value: replacement,
        damage_info: "DEMO: small marks from normal use are fine. Damage is charged at the repair cost, up to the replacement value.",
        popular,
        published: true,
        is_demo: true,
      })
      .select("id")
      .single();
    if (error) throw error;
    ids.set(slug, p.id);
    for (let i = 1; i <= unitCount; i++) {
      const { error: ue } = await db.from("units").insert({
        product_id: p.id,
        location_id: loc.id,
        serial_number: `DEMO-${slug.toUpperCase().slice(0, 18)}-${i}`,
        label: `${name} #${i}`,
        is_demo: true,
      });
      if (ue) throw ue;
    }
    added++;
  }

  // The battery works with the Sony bodies.
  const battery = ids.get("sony-np-fz100");
  await db.from("products").update({ works_with: [battery] }).in("id", [ids.get("sony-a7-iii")]);

  // Make some demo gear busy so "Not free" can be tested: the Canon R6 is blocked for the next 5 days,
  // and the Sigma lens is in maintenance next week.
  const { data: r6Units } = await db.from("units").select("id").eq("product_id", ids.get("canon-eos-r6"));
  const { data: sigmaUnits } = await db.from("units").select("id").eq("product_id", ids.get("sigma-35mm-f1-4-dg-dn-sony-e"));
  const now = new Date();
  const day = 86_400_000;
  const range = (from, to) => `[${new Date(from).toISOString()},${new Date(to).toISOString()})`;
  const existing = await db.from("unit_reservations").select("id").in("unit_id", [...(r6Units ?? []), ...(sigmaUnits ?? [])].map((u) => u.id));
  if (!existing.data?.length) {
    for (const u of r6Units ?? []) {
      await db.from("unit_reservations").insert({ unit_id: u.id, kind: "block", period: range(now.getTime(), now.getTime() + 5 * day), reason: "DEMO booking" });
    }
    for (const u of sigmaUnits ?? []) {
      await db.from("unit_reservations").insert({ unit_id: u.id, kind: "maintenance", period: range(now.getTime() + 7 * day, now.getTime() + 10 * day), reason: "DEMO cleaning" });
    }
  }
  console.log(`Demo gear: ${added} added, ${products.length - added} already there.`);
}

// The coupon made to test coupons (task 5). Removed with the demo data.
const DEMO_COUPON = "DEMOTEST10";

async function remove() {
  // Bookings made on demo gear (and test customers who only ever booked demo gear) go first.
  const { data: demoBookings } = await db.from("bookings").select("id, customer_id").eq("is_demo", true);
  const bookingIds = (demoBookings ?? []).map((b) => b.id);
  // Reviews written on DEMO bookings or by DEMO customers (a review keeps its booking, so it goes first).
  const { data: demoCust } = await db.from("customers").select("id").eq("is_demo", true);
  const custIds = (demoCust ?? []).map((c) => c.id);
  let reviews = 0;
  for (const [col, ids] of [["booking_id", bookingIds], ["customer_id", custIds]]) {
    if (!ids.length) continue;
    const { data, error } = await db.from("reviews").delete().in(col, ids).select("id");
    if (error) throw error;
    reviews += data?.length ?? 0;
  }
  if (bookingIds.length) {
    // Scans of demo bookings go while the booking still exists (the history only lets go of demo rows).
    const { error: se } = await db.from("scan_events").delete().in("booking_id", bookingIds);
    if (se) throw se;
    // Payments first: the ledger only lets go of entries while their demo booking still exists.
    const { error: pe } = await db.from("payments").delete().in("booking_id", bookingIds);
    if (pe) throw pe;
    const { error } = await db.from("bookings").delete().in("id", bookingIds);
    if (error) throw error;
  }
  const { data: demoCustomers } = await db.from("customers").select("id").eq("is_demo", true);
  if (demoCustomers?.length) await db.from("customers").delete().in("id", demoCustomers.map((c) => c.id));
  const { data: prods } = await db.from("products").select("id").eq("is_demo", true);
  const productIds = (prods ?? []).map((p) => p.id);
  const { data: units } = await db.from("units").select("id").or(`is_demo.eq.true${productIds.length ? `,product_id.in.(${productIds.join(",")})` : ""}`);
  const unitIds = (units ?? []).map((u) => u.id);
  if (unitIds.length) {
    const { error: se } = await db.from("scan_events").delete().in("unit_id", unitIds);
    if (se) throw se;
    const { error: le } = await db.from("unit_labels").delete().in("unit_id", unitIds);
    if (le) throw le;
    const { error } = await db.from("unit_reservations").delete().in("unit_id", unitIds);
    if (error) throw error;
    const { error: e2 } = await db.from("units").delete().in("id", unitIds);
    if (e2) throw e2;
  }
  // DEMO kits, and any kit with a DEMO item inside (their items go with them).
  const { data: demoKitItems } = productIds.length ? await db.from("kit_items").select("kit_id").in("product_id", productIds) : { data: [] };
  const { data: demoKits } = await db.from("kits").select("id").eq("is_demo", true);
  const kitIds = [...new Set([...(demoKits ?? []).map((k) => k.id), ...(demoKitItems ?? []).map((k) => k.kit_id)])];
  if (kitIds.length) {
    const { error } = await db.from("kits").delete().in("id", kitIds);
    if (error) throw error;
  }
  if (productIds.length) {
    const { data: imgs } = await db.from("product_images").select("storage_path").in("product_id", productIds);
    const paths = (imgs ?? []).flatMap((i) => [i.storage_path, ...["480", "960", "1600"].map((w) => i.storage_path.replace(/\.webp$/, `-${w}.webp`))]);
    // Photos found for DEMO gear (scripts/covers.mjs), chosen or not.
    const coverKeys = productIds.map((id) => `cover:${id}`);
    const { data: covers } = await db.from("settings").select("value").in("key", coverKeys);
    for (const c of covers ?? []) for (const o of c.value?.options ?? []) paths.push(o.path, o.path.replace(/\.webp$/, "-960.webp"), o.path.replace(/\.webp$/, "-480.webp"));
    if (paths.length) await db.storage.from("product-images").remove(paths);
    await db.from("settings").delete().in("key", coverKeys);
    const { error } = await db.from("products").delete().in("id", productIds);
    if (error) throw error;
  }
  // Brands that no product uses any more.
  const { data: used } = await db.from("products").select("brand_id");
  const usedIds = new Set((used ?? []).map((u) => u.brand_id));
  const { data: allBrands } = await db.from("brands").select("id, slug");
  const unused = (allBrands ?? []).filter((b) => !usedIds.has(b.id) && brands.some(([s]) => s === b.slug)).map((b) => b.id);
  if (unused.length) await db.from("brands").delete().in("id", unused);
  // The test coupon, once no real booking uses it (real bookings are never changed).
  let coupons = 0;
  const { data: testCoupon } = await db.from("coupons").select("id").eq("code", DEMO_COUPON).maybeSingle();
  if (testCoupon) {
    const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("coupon_id", testCoupon.id);
    if (count) console.log(`Coupon ${DEMO_COUPON} is kept: ${count} real booking(s) used it. It stays switched off.`);
    else {
      const { error } = await db.from("coupons").delete().eq("id", testCoupon.id);
      if (error) throw error;
      coupons = 1;
    }
  }
  console.log(`Demo data removed: ${productIds.length} products, ${unitIds.length} units, ${bookingIds.length} bookings, ${kitIds.length} kits, ${reviews} reviews, ${coupons} test coupon.`);
}

async function check() {
  const { count: p } = await db.from("products").select("id", { count: "exact", head: true }).eq("is_demo", true);
  const { count: u } = await db.from("units").select("id", { count: "exact", head: true }).eq("is_demo", true);
  const { count: b } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("is_demo", true);
  const { count: k } = await db.from("kits").select("id", { count: "exact", head: true }).eq("is_demo", true);
  const { count: c } = await db.from("coupons").select("id", { count: "exact", head: true }).eq("code", DEMO_COUPON);
  const { data: dc } = await db.from("customers").select("id").eq("is_demo", true);
  const { count: r } = dc?.length ? await db.from("reviews").select("id", { count: "exact", head: true }).in("customer_id", dc.map((x) => x.id)) : { count: 0 };
  if (p || u || b || k || c || r) {
    console.log(`Demo data is present: ${p} products, ${u} units, ${b} bookings, ${k} kits, ${r} reviews, ${c} test coupon. Public launch is blocked until you run: npm run demo:remove`);
    process.exit(2);
  }
  console.log("No demo data. OK.");
}

const run = { add, remove, check }[cmd];
if (!run) {
  console.error("Use: add, remove or check");
  process.exit(1);
}
await run();
