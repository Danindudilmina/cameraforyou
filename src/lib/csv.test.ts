import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";

describe("parseCsv", () => {
  it("reads quoted cells, commas, new lines and our formula guard", () => {
    const text = '﻿"Product","Price"\r\n"Sony A7 III, body","8000"\n"Says ""hi""\nline 2","\'-5"\n\n';
    expect(parseCsv(text)).toEqual([
      ["Product", "Price"],
      ["Sony A7 III, body", "8000"],
      ['Says "hi"\nline 2', "-5"],
    ]);
  });
});
