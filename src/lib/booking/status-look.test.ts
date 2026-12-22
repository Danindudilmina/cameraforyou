import { describe, expect, it } from "vitest";
import { STATUS_LOOK, statusKind } from "./status-look";

const now = new Date("2026-12-23T10:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

describe("status colours", () => {
  it("turns red only after the grace hours", () => {
    expect(statusKind("picked_up", ago(1), 2, now)).toBe("out");
    expect(statusKind("picked_up", ago(3), 2, now)).toBe("overdue");
    expect(statusKind("closed", ago(3), 2, now)).toBe("finished");
  });
  it("keeps green, blue and red for one meaning each", () => {
    for (const tone of ["success", "info", "danger"]) expect(Object.values(STATUS_LOOK).filter((l) => l.tone === tone)).toHaveLength(1);
  });
});
