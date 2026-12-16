import "server-only";
import { createAdminClient } from "./supabase/admin";

/** True once the first owner account has been created. */
export async function ownerExists(): Promise<boolean> {
  const admin = createAdminClient();
  const { count, error } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "owner");
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}
