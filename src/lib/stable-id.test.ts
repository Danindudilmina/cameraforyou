import { expect, it } from "vitest";
import { stableId } from "./stable-id";

it("same thing, same id; anything different, another id; always a real UUID shape", () => {
  const a = stableId("booking", "refund", 1);
  expect(a).toBe(stableId("booking", "refund", 1));
  expect(new Set([a, stableId("booking", "refund", 2), stableId("booking", "refund1"), stableId("bookingrefund", 1)]).size).toBe(4);
  expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
});
