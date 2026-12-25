// Made-up keys for the private test database. They open nothing outside this computer.
export const PORT = 55321;
export const PUBLISHABLE = "sb_publishable_audit_local_only_000000";
export const SECRET = "sb_secret_audit_local_only_0000000000";
export const env = {
  NEXT_PUBLIC_SITE_URL: "http://localhost:3100", NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${PORT}`, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE, SUPABASE_SECRET_KEY: SECRET,
  SUPABASE_DB_URL: "", RESEND_API_KEY: "", EMAIL_FROM: "", OWNER_EMAIL: "owner@example.invalid", OWNER_SETUP_CODE: "audit-setup-code-audit-setup-code", BOOKING_LINK_SECRET: "audit-link-secret-audit-link-secret-0000", CRON_SECRET: "audit-cron-secret-audit-cron-secret",
  PAYHERE_MERCHANT_ID: "", PAYHERE_MERCHANT_SECRET: "", PAYHERE_SANDBOX: "true", SITE_LIVE: "", PEXELS_API_KEY: "",
};
const secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
export const STAFF = [
  { email: "owner@example.invalid", role: "owner", name: "Test Owner", place: null },
  { email: "staff@example.invalid", role: "staff", name: "Test Staff", place: null },
  { email: "partner@example.invalid", role: "partner", name: "Test Partner", place: "galle" },
  { email: "nobody@example.invalid", role: "customer", name: "Test Nobody", place: null },
].map((p) => ({ ...p, password: "audit-only-password-1", secret }));
