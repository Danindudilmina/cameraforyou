import { describe, expect, it } from "vitest";
import { alertSend } from "./alert-notice";

const notice = { verified: 3, new: 24 };
describe("alertSend (minimum notice)", () => {
  it("new customer, 30 hours left: booking link", () => expect(alertSend(30, false, notice)).toBe("book"));
  it("new customer, 10 hours left: message us on WhatsApp", () => expect(alertSend(10, false, notice)).toBe("whatsapp"));
  it("known customer, 10 hours left: booking link", () => expect(alertSend(10, true, notice)).toBe("book"));
  it("anyone, 2 hours left: not sent", () => {
    expect(alertSend(2, true, notice)).toBeNull();
    expect(alertSend(2, false, notice)).toBeNull();
  });
});
