import { describe, expect, it } from "vitest";
import { DEFAULT_STYLE, normaliseStyle } from "./avataroptions";

describe("avatar options", () => {
  it("keeps known choices and fills in the rest", () => {
    expect(normaliseStyle(undefined)).toEqual(DEFAULT_STYLE);
    expect(normaliseStyle({ hair: "braids", hairColour: "pink", eyes: "green" })).toEqual({ ...DEFAULT_STYLE, hair: "braids", eyes: "green" });
  });
});
