import { describe, expect, it } from "vitest";
import { themeOf } from "./index";
import { computeLayout } from "./winter/engine";

describe("themes", () => {
  it("is winter unless the person picked another theme", () => {
    expect(themeOf({})).toBe("winter");
    expect(themeOf({ theme: "nope" })).toBe("winter");
    expect(themeOf({ theme: "none" })).toBe("none");
  });
  it("stands the person shorter than the lamp, above the phone tab bar", () => {
    const l = computeLayout(1440, 900);
    expect(l.person.h).toBeLessThan(400 * l.sc * 0.75);
    const p = computeLayout(390, 800);
    expect(p.sc).toBeLessThan(1);
    expect(p.treeX).toBeLessThan(390);
    expect(p.surfaceY).toBeLessThan(800 - 68);
  });
});
