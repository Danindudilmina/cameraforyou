import { describe, expect, it } from "vitest";
import { getMessages } from "@/i18n";
import { lateBy } from "./late";

const words = getMessages("en").admin.today.late;
const due = new Date("2026-12-24T03:30:00Z");
const after = (hours: number) => lateBy(due, new Date(due.getTime() + hours * 3_600_000), words);

describe("lateBy", () => {
  it("counts hours on the first day", () => {
    expect(after(0.5)).toBe("1 hour late");
    expect(after(1.9)).toBe("1 hour late");
    expect(after(23.9)).toBe("23 hours late");
  });
  it("counts whole days after that", () => {
    expect(after(24)).toBe("1 day late");
    expect(after(47)).toBe("1 day late");
    expect(after(48)).toBe("2 days late");
  });
});
