import { describe, expect, it } from "vitest";
import { cancellationLines } from "./policy-text";

const w = { over: "More than {hours} hours before pickup", between: "{from} to {to} hours before", under: "Less than {hours} hours before", percent: "{percent}% of the advance back", none: "no refund", byUs: "If we cancel", free: "Any time before pickup" };

describe("cancellationLines", () => {
  it("gives everything back while the cancellation fee is off", () => {
    expect(cancellationLines(null, 100, w)).toEqual(["- **Any time before pickup:** 100% of the advance back", "- **If we cancel:** 100% of the advance back"]);
  });

  it("writes the starting rules in plain words", () => {
    expect(
      cancellationLines(
        [
          { min_hours_before: 24, refund_percent: 50 },
          { min_hours_before: 48, refund_percent: 100 },
        ],
        100,
        w,
      ),
    ).toEqual([
      "- **More than 48 hours before pickup:** 100% of the advance back",
      "- **24 to 48 hours before:** 50% of the advance back",
      "- **Less than 24 hours before:** no refund",
      "- **If we cancel:** 100% of the advance back",
    ]);
  });
});
