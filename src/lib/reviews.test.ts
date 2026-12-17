import { describe, expect, it } from "vitest";
import { cleanReviewBody, firstName, gearSummary, validRating } from "./reviews";

describe("reviews", () => {
  it("shows the first name only", () => {
    expect(firstName("Kasun Perera")).toBe("Kasun");
    expect(firstName("  Test Customer (DEMO) ")).toBe("Test");
    expect(firstName("")).toBe("Customer");
  });

  it("summarises the gear without DEMO marks", () => {
    expect(gearSummary(["Sony A7 III (DEMO)", "Sigma 35mm (DEMO)", "Sony A7 III (DEMO)"])).toBe("Sony A7 III, Sigma 35mm");
    expect(gearSummary(["A", "B", "C", "D", "E"])).toBe("A, B, C +2 more");
  });

  it("tidies the text and removes links", () => {
    expect(cleanReviewBody("  Great   gear!\r\n\r\n\r\n\nSee https://spam.example now ")).toBe("Great gear!\n\nSee now");
    expect(cleanReviewBody("x".repeat(1200))).toHaveLength(1000);
  });

  it("accepts whole stars 1 to 5 only", () => {
    expect([1, 5].every(validRating)).toBe(true);
    expect([0, 6, 3.5, "4", null].some(validRating)).toBe(false);
  });
});
