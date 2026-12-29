import { describe, expect, it } from "vitest";
import { lookFor } from "./wear";

describe("dressing from the vibe cards", () => {
  it("gives each card its look, with the dress only for womenswear", () => {
    for (const lens of ["women", "men", "neutral", "all"] as const) {
      expect(lookFor("work", lens)).toBe("work");
      expect(lookFor("weekend", lens)).toBe("casual");
      expect(lookFor("aes:Quiet Luxury", lens)).toBe("luxury");
      expect(lookFor("date", lens)).toBe(lens === "women" ? "dress" : "suit");
    }
    expect(lookFor("something else", "all")).toBeNull();
  });
});
