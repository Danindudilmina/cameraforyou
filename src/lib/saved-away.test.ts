import { describe, expect, it } from "vitest";
import { putAside, takeBack } from "./saved-away";

describe("saved gear put aside", () => {
  it("comes back for the same person only, once", () => {
    const raw = putAside(null, "me", ["a", "b"]);
    expect(takeBack(raw, "other", [])).toBeNull();
    const back = takeBack(raw, "me", ["c", "a"])!;
    expect(back.saved).toEqual(["c", "a", "b"]);
    expect(takeBack(back.away, "me", [])).toBeNull();
  });
  it("keeps people apart and adds to what was already aside", () => {
    const raw = putAside(putAside(putAside(null, "me", ["a"]), "you", ["x"]), "me", ["b"]);
    expect(takeBack(raw, "me", [])!.saved).toEqual(["b", "a"]);
    expect(takeBack(takeBack(raw, "me", [])!.away, "you", [])!.saved).toEqual(["x"]);
  });
  it("ignores damaged data", () => {
    for (const bad of ["{", "null", "[1,[2,3],[\"me\",\"a\"]]"]) expect(takeBack(bad, "me", [])).toBeNull();
  });
});
