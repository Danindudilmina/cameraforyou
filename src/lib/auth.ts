import "server-only";
import { redirect } from "next/navigation";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { createClient } from "./supabase/server";
import { isSupabaseConfigured } from "./supabase/env";
import { connection } from "next/server";

export type StaffRole = "owner" | "staff" | "partner";

export type StaffSession = {
  userId: string;
  email: string;
  role: StaffRole;
  fullName: string | null;
  locationId: string | null;
};

/**
 * Who is signed in to the admin, checked on the server.
 * Owner, staff and partner must have passed two-step verification (aal2) in this session.
 * Returns why not, so pages can send people to the right step.
 * `onSignedIn` runs once the sign-in itself is proven (both steps), while the role is still being read.
 */
export async function getStaffSession(onSignedIn?: () => void): Promise<
  { ok: true; session: StaffSession } | { ok: false; reason: "signed-out" | "needs-mfa" | "not-staff" }
> {
  await connection();
  if (!isSupabaseConfigured()) return { ok: false, reason: "signed-out" };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  // No answer is not "signed out": the page then says it can't load, with a Try again button.
  if (error && isAuthRetryableFetchError(error)) throw error;
  if (error || !data?.claims?.sub) return { ok: false, reason: "signed-out" };
  const claims = data.claims;
  if (claims.aal === "aal2") onSignedIn?.();

  const { data: profile, error: noProfile } = await supabase
    .from("profiles")
    .select("role, full_name, location_id")
    .eq("id", claims.sub)
    .maybeSingle();

  if (claims.aal !== "aal2") return { ok: false, reason: "needs-mfa" };
  if (noProfile) throw new Error(`Could not read the staff profile: ${noProfile.message}`);
  if (!profile || !["owner", "staff", "partner"].includes(profile.role)) return { ok: false, reason: "not-staff" };

  return {
    ok: true,
    session: {
      userId: claims.sub,
      email: String(claims.email ?? ""),
      role: profile.role as StaffRole,
      fullName: profile.full_name,
      locationId: profile.location_id,
    },
  };
}

/** Use at the top of every admin page and server action. Pass the roles allowed. */
export async function requireStaff(roles: StaffRole[] = ["owner", "staff", "partner"]): Promise<StaffSession> {
  return allowed(await getStaffSession(), roles);
}

/**
 * requireStaff, with the first reading of data started at the same time as the role check, so the
 * page or scan waits once and not twice (owner, 25 Dec 2026: scanning felt slow). `read` starts only
 * for someone signed in with both steps, must only read, and its result is given only to an allowed role.
 */
export async function requireStaffAnd<T>(roles: StaffRole[], read: () => Promise<T>): Promise<[StaffSession, T]> {
  let reading: Promise<T> | null = null;
  const result = await getStaffSession(() => {
    reading = read();
    // If the person turns out not to be allowed, a failed reading must not surface anywhere.
    reading.catch(() => undefined);
  });
  const session = allowed(result, roles);
  return [session, await (reading ?? read())];
}

function allowed(result: Awaited<ReturnType<typeof getStaffSession>>, roles: StaffRole[]): StaffSession {
  if (!result.ok) {
    if (result.reason === "needs-mfa") redirect("/admin/verify");
    if (result.reason === "not-staff") redirect("/admin/login?error=not-staff");
    redirect("/admin/login");
  }
  if (!roles.includes(result.session.role)) redirect("/admin?error=forbidden");
  return result.session;
}
