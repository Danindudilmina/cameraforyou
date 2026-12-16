import { createClient } from "@supabase/supabase-js";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const [key, on] = [process.argv[2], process.argv[3] === "on"];
const { data } = await db.from("settings").select("value").eq("key", "features").single();
await db.from("settings").update({ value: { ...data.value, [key]: on } }).eq("key", "features");
const { data: d2 } = await db.from("settings").select("value").eq("key", "features").single();
console.log(JSON.stringify(d2.value));
