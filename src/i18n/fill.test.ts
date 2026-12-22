import { describe, expect, it } from "vitest";
import { fill } from "./fill";
import { depositText } from "@/lib/format";
import { getMessages } from "@/i18n";

describe("fill with a deposit choice", () => {
  const t = "Bring your ID{deposit?, the {balance} rental and the {deposit} refundable deposit| and the {balance} rental}.";

  it("keeps the deposit words when there is a deposit", () => {
    expect(fill(t, { balance: "Rs 4,500", deposit: depositText(25000) })).toBe("Bring your ID, the Rs 4,500 rental and the Rs 25,000 refundable deposit.");
  });

  it("leaves the deposit out when there is none", () => {
    expect(fill(t, { balance: "Rs 4,500", deposit: depositText(0) })).toBe("Bring your ID and the Rs 4,500 rental.");
    expect(fill(t, { balance: "Rs 4,500", deposit: 0 })).toBe("Bring your ID and the Rs 4,500 rental.");
    expect(fill(t, { balance: "Rs 4,500" })).toBe("Bring your ID and the Rs 4,500 rental.");
  });

  it("leaves ordinary placeholders alone", () => {
    expect(fill("Next free: {date}", { date: "22 Dec" })).toBe("Next free: 22 Dec");
  });
});

describe("messages read well without a deposit", () => {
  const m = getMessages();
  const noDeposit = { name: "Nimal", code: "CFY-7K4M", items: "Sony A7 III", pickup: "Wed 30 Dec 9:00 am", place: "Moratuwa", balance: "Rs 4,500", paid: "Rs 4,500", deposit: "" };

  it("has no leftover deposit words or unfilled choices", () => {
    const texts = [m.emails.reserved.body, m.emails.confirmed.body, m.emails.slipReceived.body, m.emails.pickupTomorrow.body, m.emails.pickedUp.body, m.emails.itemsBack.body, m.emails.wa.reserved, m.emails.wa.confirmed, m.emails.wa.pickup_tomorrow, m.emails.wa.items_back, m.emails.wa.returned, m.admin.wa.pickup, m.checkout.review.atPickupNote];
    for (const text of texts) {
      const out = fill(text, noDeposit);
      expect(out).not.toMatch(/deposit/i);
      expect(out).not.toMatch(/\{\w+\?/);
      expect(out).not.toMatch(/ {2}|\s\./);
    }
  });
});
