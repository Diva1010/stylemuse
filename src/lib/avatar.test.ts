import { describe, expect, it } from "vitest";
import { bubbleText, nextLook, wardrobeFor } from "./avatar";

describe("avatar", () => {
  it("steps through the outfits and back to everyday clothes", () => {
    const all = wardrobeFor("woman");
    let look = all[0];
    for (let i = 0; i < all.length; i++) look = nextLook("woman", look);
    expect(look).toBeNull();
    expect(wardrobeFor("man")).not.toContain("dress");
  });
  it("talks about the weather until it is dressed in a look", () => {
    const day = { hi: 55, lo: 47, rain: 100, wind: 3, text: "" };
    expect(bubbleText(day, null)).toMatch(/rain/);
    expect(bubbleText(day, "work")).toMatch(/Work days/);
    expect(bubbleText(null, null)).toMatch(/wear/);
  });
});
