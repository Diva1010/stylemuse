import { describe, expect, it } from "vitest";
import { normalisePlace, parsePlaces, placeLabel, searchPlaces, validPlace, weatherTarget } from "./places";
import { fetchWeather } from "./weather";

const rows = { results: [
  { name: "Lisbon", admin1: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 },
  { name: "Lisbon", admin1: "Maine", country: "United States", latitude: 44, longitude: -70 },
  { name: "Lisbon", admin1: "Lisbon", country: "Portugal", latitude: 38.7, longitude: -9.1 },
  { name: "bad", latitude: "x" }, null,
] };

describe("places", () => {
  it("labels without repeating parts", () => {
    expect(placeLabel({ name: "Lisbon", admin1: "Lisbon", country: "Portugal" })).toBe("Lisbon, Portugal");
    expect(placeLabel({ name: "Oakland", admin1: "California", country: "United States" })).toBe("Oakland, California, United States");
  });
  it("parses, de-duplicates and drops junk", () => {
    expect(parsePlaces(rows).map((p) => p.label)).toEqual(["Lisbon, Portugal", "Lisbon, Maine, United States"]);
    expect(parsePlaces({})).toEqual([]);
    expect(parsePlaces(null)).toEqual([]);
  });
  it("searches only from 3 letters", async () => {
    let calls = 0;
    const f = (async (u: string) => { calls++; expect(u).toContain("name=Lis"); return new Response(JSON.stringify(rows)); }) as unknown as typeof fetch;
    expect(await searchPlaces("Li", f)).toEqual([]);
    expect(calls).toBe(0);
    expect((await searchPlaces(" Lis ", f)).length).toBe(2);
    await expect(searchPlaces("Lis", (async () => new Response("", { status: 500 })) as unknown as typeof fetch)).rejects.toThrow();
  });
  it("trusts a picked place only while the text matches", () => {
    const p = parsePlaces(rows)[0];
    expect(validPlace("Lisbon, Portugal", p)).toBe(true);
    expect(validPlace("Lisbon, Portugal ", p)).toBe(true);
    expect(validPlace("Lisbo", p)).toBe(false);
    expect(validPlace("x", null)).toBe(false);
    expect(weatherTarget("Lisbo", p)).toBe("Lisbo");
    expect(weatherTarget("Lisbon, Portugal", p)).toBe(p);
  });
  it("normalises stored places", () => {
    expect(normalisePlace({ name: "a", label: "a", lat: 1, lon: 2 })).toEqual({ name: "a", label: "a", lat: 1, lon: 2 });
    expect(normalisePlace({ name: "a" })).toBeUndefined();
    expect(normalisePlace("x")).toBeUndefined();
  });
  it("weather with a picked place skips geocoding; free text that matches nothing explains how to fix it", async () => {
    const urls: string[] = [];
    const f = (async (u: string) => {
      urls.push(u);
      if (u.includes("geocoding")) return new Response(JSON.stringify({}));
      return new Response(JSON.stringify({ daily: { time: ["d"], temperature_2m_max: [60], temperature_2m_min: [50], precipitation_probability_max: [0], wind_speed_10m_max: [1] } }));
    }) as unknown as typeof fetch;
    const w = await fetchWeather({ name: "Lisbon", label: "Lisbon, Portugal", lat: 38.7, lon: -9.1 }, 0, f);
    expect(w).toContain("Lisbon: high 60");
    expect(urls.some((u) => u.includes("geocoding"))).toBe(false);
    await expect(fetchWeather("Lisbno", 0, f)).rejects.toThrow(/Pick one from the suggestions/);
  });
});
