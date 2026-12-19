import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
// These tests run as the live site; the test-site rules are checked at the end.
vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://cameraforyou.lk");

const { waLink, fillWa, stillNeeded, waSafeLink, waLinkVars, isTestNumber, inSendingHours, waCleanBody } = await import("./whatsapp");
const { normalizePhone } = await import("@/lib/booking/rules");

const number = (raw: string) => new URL(waLink(normalizePhone(raw)!, "hi")).pathname.slice(1);

describe("one-tap WhatsApp links", () => {
  it("opens the right chat however the number was typed", () => {
    expect(number("0771234567")).toBe("94771234567");
    expect(number("+94771234567")).toBe("94771234567");
    expect(number("+94 77 123 4567")).toBe("94771234567");
    expect(number("+44 7911 123456")).toBe("447911123456");
  });

  it("carries the message text", () => {
    const u = new URL(waLink("+94771234567", "Hi Nimal, booking CFY-AB12 & more"));
    expect(u.host).toBe("wa.me");
    expect(u.searchParams.get("text")).toBe("Hi Nimal, booking CFY-AB12 & more");
  });

  it("fills the wording and drops unknown placeholders", () => {
    expect(fillWa("Hi {name}, {code}{oops}.", { name: "Nimal", code: "CFY-AB12" })).toBe("Hi Nimal, CFY-AB12.");
  });

  it("only puts proper secure links in a message (never a home Wi-Fi or local address)", () => {
    expect(waSafeLink("https://cameraforyou.lk/booking/CFY-AB12?k=x")).toBe("https://cameraforyou.lk/booking/CFY-AB12?k=x");
    expect(waSafeLink("http://192.168.8.112:3000/booking/CFY-AB12")).toBe("");
    expect(waSafeLink("https://192.168.8.112/booking/CFY-AB12")).toBe("");
    expect(waSafeLink("http://localhost:3000/booking/CFY-AB12")).toBe("");
    expect(waSafeLink("http://cameraforyou.lk/booking")).toBe("");
    expect(waSafeLink("not a link")).toBe("");
    expect(waLinkVars("http://192.168.8.112:3000/x")).toEqual({ link: "", linkLine: "" });
    expect(waLinkVars("https://cameraforyou.lk/x").linkLine).toBe("Booking page: https://cameraforyou.lk/x");
  });

  it("leaves no gap where a link was left out", () => {
    expect(fillWa("Hi {name}, booking {code} is cancelled. {refund} {linkLine}", { name: "Nimal", code: "CFY-AB12", refund: "", linkLine: "" })).toBe("Hi Nimal, booking CFY-AB12 is cancelled.");
  });

  it("never opens WhatsApp to demo or test numbers", () => {
    expect(isTestNumber("+94770000006")).toBe(true);
    expect(isTestNumber("+94 77 000 0009")).toBe(true);
    expect(isTestNumber("+94771234567")).toBe(false);
  });

  it("the browser copy of the rules is the same as the server's", async () => {
    const rules = await import("./wa-rules");
    expect(rules.inSendingHours).toBe(inSendingHours);
    expect(rules.isTestNumber).toBe(isTestNumber);
  });

  it("automatic messages only between 8:00 am and 9:00 pm Colombo time", () => {
    expect(inSendingHours(new Date("2026-12-20T08:00:00+05:30"))).toBe(true);
    expect(inSendingHours(new Date("2026-12-20T20:59:00+05:30"))).toBe(true);
    expect(inSendingHours(new Date("2026-12-20T21:00:00+05:30"))).toBe(false);
    expect(inSendingHours(new Date("2026-12-20T07:59:00+05:30"))).toBe(false);
    expect(inSendingHours(new Date("2026-12-20T02:00:00+05:30"))).toBe(false);
  });

  it("takes old unsafe links out of saved messages, keeps safe ones", () => {
    expect(waCleanBody("Hi Nimal, booking CFY-AB12 is confirmed. Details: http://192.168.8.112:3000/booking/CFY-AB12?k=abc")).toBe("Hi Nimal, booking CFY-AB12 is confirmed.");
    expect(waCleanBody("Bank details and slip upload: http://localhost:3000/b/1 Thanks")).toBe("Thanks");
    expect(waCleanBody("Booking page: https://cameraforyou.lk/booking/CFY-AB12")).toBe("Booking page: https://cameraforyou.lk/booking/CFY-AB12");
  });

  it("hides reminders once the booking has moved on", () => {
    expect(stillNeeded("pickup_tomorrow", "confirmed")).toBe(true);
    expect(stillNeeded("pickup_tomorrow", "cancelled")).toBe(false);
    expect(stillNeeded("return_soon", "returned")).toBe(false);
    expect(stillNeeded("deposit_sent", "closed")).toBe(true);
  });
});

describe("test site (home Wi-Fi, before launch)", () => {
  it("allows any hour and keeps links to the test site, but never other unsafe links", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://192.168.8.112:3000");
    const w = await import("./whatsapp");
    expect(w.WA_TEST_SITE).toBe(true);
    expect(w.waHoursOk(new Date("2026-12-20T23:30:00+05:30"))).toBe(true);
    expect(w.waSafeLink("http://192.168.8.112:3000/booking/CFY-AB12")).toBe("http://192.168.8.112:3000/booking/CFY-AB12");
    expect(w.waSafeLink("http://192.168.1.5:3000/booking/CFY-AB12")).toBe("");
    expect(w.isTestNumber("+94770000006")).toBe(true);
  });

  it("the live site keeps the night rule", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://cameraforyou.lk");
    const w = await import("./whatsapp");
    expect(w.WA_TEST_SITE).toBe(false);
    expect(w.waHoursOk(new Date("2026-12-20T23:30:00+05:30"))).toBe(false);
    expect(w.waHoursOk(new Date("2026-12-20T10:00:00+05:30"))).toBe(true);
  });
});
