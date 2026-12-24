import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
beforeAll(() => vi.stubEnv("BOOKING_LINK_SECRET", "test-secret-test-secret-test-secret-1234"));

describe("the number remembered on a device", () => {
  it("is read back only when our server signed it", async () => {
    const { deviceTag, readSignedNumber, signNumber } = await import("./token");
    const mine = signNumber("+94700000001");
    expect(readSignedNumber(mine)).toBe("+94700000001");
    // Another number with this signature, no signature, or the tag the browser is given.
    expect(readSignedNumber(mine.replace("0001", "0002"))).toBeNull();
    expect(readSignedNumber("+94700000001")).toBeNull();
    expect(readSignedNumber(`+94700000001.${deviceTag("+94700000001")}`)).toBeNull();
    expect(readSignedNumber("")).toBeNull();
    expect(readSignedNumber(undefined)).toBeNull();
  });
  it("gets a share link that is not the private link", async () => {
    const { bookingToken, hashToken, shareToken, tokenMatches } = await import("./token");
    expect(tokenMatches(shareToken("a"), hashToken(bookingToken("a")))).toBe(false);
    expect(shareToken("a")).not.toBe(shareToken("b"));
  });
});
