import { describe, expect, it } from "vitest";
import { cleanSearchWords, unavailableSearches } from "./search-words";

describe("saved search words", () => {
  it("tidies the words", () => expect(cleanSearchWords("  Sony   A7 III ")).toBe("sony a7 iii"));
  it("removes phone numbers and email addresses", () => {
    expect(cleanSearchWords("canon 077 123 4567")).toBe("canon");
    expect(cleanSearchWords("lens me@example.com")).toBe("lens");
    expect(cleanSearchWords("+94771234567")).toBeNull();
  });
  it("keeps model numbers", () => expect(cleanSearchWords("Sony 24-70mm f2.8")).toBe("sony 24-70mm f2.8"));
});

describe("most searched but unavailable", () => {
  it("counts searches with no gear or nothing free", () => {
    expect(
      unavailableSearches([
        { words: "drone", results: 0, available: null },
        { words: "drone", results: 0, available: 0 },
        { words: "sony a7", results: 2, available: 0 },
        { words: "sony a7", results: 2, available: 1 },
        { words: "flash", results: 3, available: null },
      ]),
    ).toEqual([
      { words: "drone", times: 2, noGear: 2, bookedOut: 0 },
      { words: "sony a7", times: 1, noGear: 0, bookedOut: 1 },
    ]);
  });
});
