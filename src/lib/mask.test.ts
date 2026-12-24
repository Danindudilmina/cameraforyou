import { describe, expect, it } from "vitest";
import { maskEmail, maskName } from "./mask";

describe("details shown for a typed number", () => {
  it("keeps only the first letters of a name, never its length", () => {
    expect(maskName("Sample Person")).toBe("S•••• P••••");
    expect(maskName("  al  ")).toBe("A••••");
    expect(maskName("One Two Three")).toBe("O•••• T••••");
    expect(maskName("")).toBe("");
  });
  it("hides the email, and the domain unless everyone uses it", () => {
    expect(maskEmail("sample@gmail.com")).toBe("s••••@gmail.com");
    expect(maskEmail("sample@my-company.lk")).toBe("s••••@••••");
    expect(maskEmail(null)).toBe("");
    expect(maskEmail("broken")).toBe("");
  });
});
