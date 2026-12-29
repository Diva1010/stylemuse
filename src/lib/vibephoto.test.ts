import { describe, expect, it } from "vitest";
import { vibeQuery, type VibeTitle } from "./vibephoto";

const words: [VibeTitle, string][] = [
  ["Chic", "chic street style outfit"],
  ["Casual", "casual outfit jeans and sweater"],
  ["Elegant", "elegant evening outfit"],
  ["Sporty", "sporty chic outfit"],
  ["Parisian", "parisian style outfit striped top beret"],
  ["Date Night", "date night outfit"],
];

describe("vibe tile search words", () => {
  it.each(words)("%s follows the Trends-for setting", (title, q) => {
    expect(vibeQuery(title, "women")).toBe(`women's ${q}`);
    expect(vibeQuery(title, "men")).toBe(`men's ${q}`);
    expect(vibeQuery(title, "neutral")).toBe(q);
    expect(vibeQuery(title, "all")).toBe(q);
  });
});
