import { describe, expect, it } from "vitest";
import { en } from "@/i18n/messages/en";
import { noticeHours, placeNoticeText, tooSoonForPlace } from "./place-notice";

const notice = { moratuwa: 0, bambalapitiya: 6, galle: 24 };
const places = [
  { slug: "moratuwa", name: "Moratuwa" },
  { slug: "bambalapitiya", name: "Bambalapitiya" },
  { slug: "galle", name: "Galle" },
];
const now = new Date("2026-12-23T04:00:00Z");
const inHours = (h: number) => new Date(now.getTime() + h * 3_600_000);

describe("notice for each pickup place (shared stock)", () => {
  it("counts from now to pickup", () => {
    expect(tooSoonForPlace(notice, "galle", inHours(23.5), now)).toBe(true);
    expect(tooSoonForPlace(notice, "galle", inHours(24), now)).toBe(false);
    expect(tooSoonForPlace(notice, "bambalapitiya", inHours(5), now)).toBe(true);
    expect(tooSoonForPlace(notice, "bambalapitiya", inHours(6), now)).toBe(false);
    expect(tooSoonForPlace(notice, "moratuwa", inHours(1), now)).toBe(false);
  });
  it("a place with nothing saved needs a day, the main place none", () => {
    expect(noticeHours({}, "kandy")).toBe(24);
    expect(noticeHours({}, "moratuwa")).toBe(0);
  });
  it("says how long and offers the main place", () => {
    expect(placeNoticeText(en, notice, places[2], places)).toBe("For pickup at Galle, book at least 1 day ahead. Choose a later time, or collect from Moratuwa.");
    expect(placeNoticeText(en, notice, places[1], places)).toContain("at least 6 hours ahead");
  });
});
