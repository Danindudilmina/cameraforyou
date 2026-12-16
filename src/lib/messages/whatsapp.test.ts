import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

const { waLink, fillWa, stillNeeded } = await import("./whatsapp");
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

  it("hides reminders once the booking has moved on", () => {
    expect(stillNeeded("pickup_tomorrow", "confirmed")).toBe(true);
    expect(stillNeeded("pickup_tomorrow", "cancelled")).toBe(false);
    expect(stillNeeded("return_soon", "returned")).toBe(false);
    expect(stillNeeded("deposit_sent", "closed")).toBe(true);
  });
});
