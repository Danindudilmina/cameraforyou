import { afterEach, describe, expect, it, vi } from "vitest";
import { newId } from "./new-id";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("newId", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("makes a v4 UUID", () => expect(newId()).toMatch(V4));
  it("works where randomUUID is missing (http test link on a phone)", () => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: <T extends ArrayBufferView>(a: T) => real.getRandomValues(a as never) as T });
    const ids = new Set(Array.from({ length: 50 }, () => newId()));
    vi.unstubAllGlobals();
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(V4);
  });
});
