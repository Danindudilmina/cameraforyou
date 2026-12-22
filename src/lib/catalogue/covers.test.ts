import { describe, expect, it } from "vitest";
import { creditsByPath, readCover } from "./covers";

const id = "1aa748fe-5752-44e4-accf-f9f9f7feeb66";
const path = `products/${id}/${id}.webp`;
const option = { path, width: 1600, height: 1200, note: null, library: "Wikimedia Commons", title: "x", source: "https://commons.wikimedia.org/wiki/File:x.jpg", creator: "A", licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0", edited: true };

describe("covers", () => {
  it("reads a saved cover, three options at most", () => {
    expect(readCover({ status: "choose", options: [option, option, option, option] })?.options).toHaveLength(3);
  });
  it("drops options without a source or outside the gear's own folder", () => {
    expect(readCover({ status: "choose", options: [{ ...option, source: "" }, { ...option, path: "../x.webp" }, { ...option, source: "javascript:alert(1)" }] })?.options).toEqual([]);
  });
  it("ignores anything that is not a cover", () => {
    expect(readCover(null)).toBeNull();
    expect(readCover({ status: "live", options: [] })).toBeNull();
  });
  it("finds the credit by the photo's path", () => {
    expect(creditsByPath([{ status: "used", options: [option] }, "x"]).get(path)).toEqual({ source: option.source, creator: "A", licence: "CC BY 4.0", licenceUrl: option.licenceUrl, edited: true });
  });
});
