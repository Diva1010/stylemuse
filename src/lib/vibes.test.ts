import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../types";
import { vibeList, vibePrefill } from "./vibes";

const s = { ...DEFAULT_SETTINGS };

describe("select your vibe", () => {
  it("lists occasions and styles together, each name once", () => {
    const v = vibeList(s);
    const labels = v.map((x) => x.label.toLowerCase());
    expect(new Set(labels).size).toBe(labels.length);
    expect(v.some((x) => x.kind === "occasion")).toBe(true);
    expect(v.some((x) => x.kind === "style" && x.label === "Chic")).toBe(true);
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
