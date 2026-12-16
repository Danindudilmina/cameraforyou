import { describe, expect, it } from "vitest";
import { parseRange } from "./range";

describe("parseRange", () => {
  it("reads Postgres ranges", () => {
    const r = parseRange('["2026-12-22 04:30:00+00","2026-12-24 06:30:00+00")');
    expect(r?.from.toISOString()).toBe("2026-12-22T04:30:00.000Z");
    expect(r?.to.toISOString()).toBe("2026-12-24T06:30:00.000Z");
    expect(parseRange('["2026-12-22 04:30:00.123+05:30","2026-12-24 06:30:00+05:30")')?.from.toISOString()).toBe("2026-12-21T23:00:00.123Z");
  });
  it("rejects nonsense", () => {
    expect(parseRange("empty")).toBeNull();
  });
});
