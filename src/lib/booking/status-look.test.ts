import { describe, expect, it } from "vitest";
import { pickupMissed, STATUS_LOOK, statusKind } from "./status-look";

const now = new Date("2026-12-23T10:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

describe("status colours", () => {
  it("turns red only after the grace hours", () => {
    expect(statusKind("picked_up", ago(1), 2, now)).toBe("out");
    expect(statusKind("picked_up", ago(3), 2, now)).toBe("overdue");
    expect(statusKind("closed", ago(3), 2, now)).toBe("finished");
  });
  it("calls a pickup missed from the next Colombo day, only while still booked", () => {
    // now = 23 Dec 3:30 pm in Colombo
    expect(pickupMissed("confirmed", "2026-12-22T18:30:00Z", now)).toBe(false); // 23 Dec 12:00 am
    expect(pickupMissed("confirmed", "2026-12-22T18:29:00Z", now)).toBe(true); // 22 Dec 11:59 pm
    expect(pickupMissed("confirmed", "2026-12-24T03:30:00Z", now)).toBe(false);
    expect(pickupMissed("picked_up", "2026-12-20T03:30:00Z", now)).toBe(false);
  });
  it("keeps green, blue and red for one meaning each", () => {
    for (const tone of ["success", "info", "danger"]) expect(Object.values(STATUS_LOOK).filter((l) => l.tone === tone)).toHaveLength(1);
  });
});
