import { describe, expect, it } from "vitest";
import { MAX_MINE, mergeMine, parseMine, serializeMine } from "./mine-list";

const e = (code: string, c = "a") => ({ code, k: c.repeat(24) });

describe("bookings kept on a device", () => {
  it("reads back what it wrote and drops anything damaged", () => {
    const list = [e("CFY-AAAA"), e("CFY-BBBB")];
    expect(parseMine(serializeMine(list))).toEqual(list);
    expect(parseMine("CFY-AAAA~short.nonsense..CFY-BBBB")).toEqual([]);
    expect(parseMine(undefined)).toEqual([]);
  });
  it("joins two lists without repeats, first list first, never too long", () => {
    expect(mergeMine([e("CFY-AAAA")], [e("CFY-AAAA", "b"), e("CFY-CCCC")])).toEqual([e("CFY-AAAA"), e("CFY-CCCC")]);
    const many = Array.from({ length: 40 }, (_, i) => e(`CFY-AA${String.fromCharCode(65 + (i % 26))}${i < 26 ? "A" : "B"}`));
    expect(mergeMine(many, [])).toHaveLength(MAX_MINE);
  });
});
