import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../types";
import { vibeList, vibePrefill } from "./vibes";

const s = { ...DEFAULT_SETTINGS };

describe("select your vibe", () => {
  it("shows four fixed vibes that suit both men and women", () => {
    expect(vibeList(s).map((x) => x.label)).toEqual(["Work Days", "Casual Outfit", "Date Night", "Quiet Luxury"]);
  });
  it("an occasion fills the occasion and the request", () => {
    const p = vibePrefill(["date"], s);
    expect(p.occasion).toBe("Date");
    expect(p.request).toMatch(/date night/i);
  });
  it("styles become presets, and styles plus an occasion combine", () => {
    const p = vibePrefill(["aes:Chic", "aes:Parisian", "work"], s);
    expect(p.presets).toEqual(["Chic", "Parisian"]);
    expect(p.occasion).toBe("Work");
  });
  it("styles alone ask for that kind of look", () => {
    const p = vibePrefill(["aes:Romantic"], s);
    expect(p.occasion).toBe("");
    expect(p.request).toMatch(/romantic/i);
  });
});
