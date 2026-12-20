import { describe, expect, it } from "vitest";
import { isComputer, waText, waWebUrl } from "./wa-open";

describe("admin WhatsApp opens WhatsApp Web on computers", () => {
  it("turns a wa.me link into the same chat on WhatsApp Web, message kept", () => {
    const web = new URL(waWebUrl(`https://wa.me/94713370675?text=${encodeURIComponent("Hi Danindu, booking CFY-EAYJ & more")}`));
    expect(web.origin + web.pathname).toBe("https://web.whatsapp.com/send");
    expect(web.searchParams.get("phone")).toBe("94713370675");
    expect(web.searchParams.get("text")).toBe("Hi Danindu, booking CFY-EAYJ & more");
  });

  it("computers get WhatsApp Web; phones and tablets keep the app", () => {
    expect(isComputer("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15", 0)).toBe(true);
    expect(isComputer("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0", 0)).toBe(true);
    expect(isComputer("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148", 5)).toBe(false);
    expect(isComputer("Mozilla/5.0 (Linux; Android 14; SM-A546E) Chrome/131.0 Mobile Safari/537.36", 5)).toBe(false);
    expect(isComputer("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15", 5)).toBe(false); // iPad
  });
});

describe("waText", () => {
  it("reads the typed message from a wa.me link", () => {
    expect(waText(`https://wa.me/94770000001?text=${encodeURIComponent("Hi & bye")}`)).toBe("Hi & bye");
    expect(waText("https://wa.me/94770000001")).toBe("");
    expect(waText("not a link")).toBe("");
  });
});
