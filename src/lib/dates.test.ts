import { expect, it } from "vitest";
import { dayLabelWithYear } from "./dates";

it("shows the year only when it is not this year", () => {
  expect(dayLabelWithYear("2026-12-19", "2026-12-26")).toBe("Sat 19 Dec");
  expect(dayLabelWithYear("2027-01-03", "2026-12-26")).toBe("Sun 3 Jan 2027");
  expect(dayLabelWithYear("2026-01-03", "2026-12-26")).toBe("Sat 3 Jan");
});
