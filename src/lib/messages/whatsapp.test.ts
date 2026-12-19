import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

const { waLink, fillWa, stillNeeded, waSafeLink, waLinkVars } = await import("./whatsapp");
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

  it("hides reminders once the booking has moved on", () => {
    expect(stillNeeded("pickup_tomorrow", "confirmed")).toBe(true);
    expect(stillNeeded("pickup_tomorrow", "cancelled")).toBe(false);
    expect(stillNeeded("return_soon", "returned")).toBe(false);
    expect(stillNeeded("deposit_sent", "closed")).toBe(true);
  });
});
