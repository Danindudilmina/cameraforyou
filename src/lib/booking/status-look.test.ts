import { describe, expect, it } from "vitest";
import { STATUS_LOOK, statusKind } from "./status-look";

const now = new Date("2026-12-23T10:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

describe("status colours", () => {
  it("turns red only after the grace hours", () => {
    const due = (status: "picked_up" | "closed", h: number) => statusKind({ status, pickupAt: ago(48), returnAt: ago(h) }, 2, now);
    expect(due("picked_up", 1)).toBe("out");
    expect(due("picked_up", 3)).toBe("overdue");
    expect(due("closed", 3)).toBe("finished");
  });
  it("calls a pickup missed from the next Colombo day, only while still booked", () => {
    // now = 23 Dec 3:30 pm in Colombo
    const kind = (status: "confirmed" | "awaiting_payment", pickupAt: string) => statusKind({ status, pickupAt, returnAt: "2026-12-30T03:30:00Z" }, 2, now);
    expect(kind("confirmed", "2026-12-22T18:30:00Z")).toBe("booked"); // 23 Dec 12:00 am
    expect(kind("confirmed", "2026-12-22T18:29:00Z")).toBe("missed"); // 22 Dec 11:59 pm
    expect(kind("confirmed", "2026-12-24T03:30:00Z")).toBe("booked");
    expect(kind("awaiting_payment", "2026-12-20T03:30:00Z")).toBe("waiting");
  });
  it("keeps green, blue and red for one meaning each", () => {
    for (const tone of ["success", "info", "danger"]) expect(Object.values(STATUS_LOOK).filter((l) => l.tone === tone)).toHaveLength(1);
  });
});
