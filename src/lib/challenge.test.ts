import { describe, expect, it } from "vitest";
import { bannerText, canSubmit, challengeBlocker, challengeOfType, checklist, chooseChallenge, colourPairs, goToShoes, isBroken, rules, streak, typeOrder, CHALLENGE_TYPES, type ChallengeContext } from "./challenge";
import { COLOUR_PAIRS } from "../data/colourpairs";
import type { Challenge, WardrobeItem, WearLog } from "../types";

const DAY = new Date("2026-12-29T12:00:00").getTime();
const item = (id: string, category: string, more: Partial<WardrobeItem> = {}): WardrobeItem => ({ id, name: id, category, subcategory: "", colours: [], favourite: false, seasonTags: [], createdAt: DAY, ...more }) as WardrobeItem;
const wear = (date: string, ...itemIds: string[]): WearLog => ({ id: date + itemIds.join(), date, itemIds, createdAt: 0 });
const rain = { hi: 52, lo: 44, rain: 80, wind: 0, text: "" };
const dry = { ...rain, rain: 0, hi: 64 };
const items = [item("tee", "top", { colours: ["white"], favourite: true }), item("jeans", "bottom", { colours: ["navy"] }), item("coat", "outerwear", { colours: ["camel"] }), item("boots", "shoes"), item("heels", "shoes")];
const ctx: ChallengeContext = { items, wears: [wear("2026-12-28", "boots")], forecast: rain, occasions: ["work day", "date night"] };
const byId = new Map(items.map((i) => [i.id, i]));
const days = Array.from({ length: 400 }, (_, n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10));

describe("daily choice", () => {
  it("is the same every time for a date, and tries every type", () => {
    for (const d of days.slice(0, 30)) {
      expect(chooseChallenge(d, ctx)).toEqual(chooseChallenge(d, ctx));
      expect([...typeOrder(d)].sort()).toEqual([...CHALLENGE_TYPES].sort());
    }
    expect(new Set(days.map((d) => chooseChallenge(d, ctx)!.type)).size).toBe(5);
  });
  it("never gives the same type two days running", () => {
    let last: Challenge["type"] | undefined;
    for (const d of days) {
      const next = chooseChallenge(d, ctx, last)!.type;
      expect(next).not.toBe(last);
      last = next;
    }
  });
  it("repeats only when nothing else is possible", () => {
    const only = { items: [item("d", "dress"), item("s", "shoes")], wears: [], forecast: null, occasions: [] };
    const c = chooseChallenge("2026-12-29", { ...only }, "three")!;
    expect(["unworn", "three"]).toContain(c.type);
    expect(c.type).toBe("unworn");
  });
  it("offers nothing without enough to wear", () => {
    expect(challengeBlocker([item("t", "top")])).toMatch(/dress, or a top and a bottom/);
    expect(challengeBlocker([item("d", "dress")])).toMatch(/shoes/);
    expect(chooseChallenge("2026-12-29", { ...ctx, items: [item("d", "dress")] })).toBeNull();
  });
});

describe("fallbacks", () => {
  const of = (t: Challenge["type"], c: Partial<ChallengeContext> = {}) => challengeOfType(t, "2026-12-29", { ...ctx, ...c });
  it("unworn: an idle piece, else a least-worn one, and the banner says which", () => {
    const old = item("scarfed", "top", { createdAt: DAY - 90 * 86400000 });
    const idle = of("unworn", { items: [...items, old] })!;
    expect(idle).toMatchObject({ heroId: "scarfed", heroWhy: "idle", itemIds: ["scarfed"] });
    expect(bannerText(idle, new Map([[old.id, old]]), dry)).not.toMatch(/least-worn/);
    const least = of("unworn", { wears: [wear("2026-12-28", "tee", "jeans", "coat", "boots")] })!;
    expect(least).toMatchObject({ heroId: "heels", heroWhy: "least-worn" });
    expect(bannerText(least, byId, dry)).toMatch(/least-worn/);
  });
  it("weather: only with a forecast; bans the go-to pair only when another pair exists", () => {
    expect(of("weather", { forecast: null })).toBeNull();
    expect(of("weather")!.bannedId).toBe("boots");
    expect(of("weather", { wears: [] })!.bannedId).toBeUndefined();
    expect(goToShoes(items.filter((i) => i.id !== "heels"), ctx.wears)).toBeUndefined();
  });
  it("mentions rain only when the forecast says rain", () => {
    const c = of("weather")!;
    expect(bannerText(c, byId, rain)).toBe("Weather twist: style a rain-ready look without your go-to boots.");
    for (const f of [dry, { ...dry, hi: 40 }, { ...dry, hi: 80 }, null]) expect(bannerText(c, byId, f)).not.toMatch(/rain/i);
  });
  it("colour: needs one piece of each colour that can be worn together", () => {
    expect(colourPairs(items)).toContainEqual(["navy", "white"]);
    expect(colourPairs([item("a", "top", { colours: ["navy", "white"] })])).toEqual([]);
    expect(colourPairs([item("a", "shoes", { colours: ["navy"] }), item("b", "shoes", { colours: ["white"] })])).toEqual([]);
    expect(colourPairs([item("a", "dress", { colours: ["navy"] }), item("b", "bottom", { colours: ["white"] })])).toEqual([]);
    expect(of("colour", { items: [item("x", "top", { colours: ["gold"] })] })).toBeNull();
    expect(COLOUR_PAIRS.length).toBeGreaterThanOrEqual(30);
  });
  it("occasion: a favourite top, else any top, else a dress", () => {
    expect(of("occasion")).toMatchObject({ heroId: "tee", heroWhy: "favourite" });
    expect(of("occasion", { items: [item("plain", "top")] })).toMatchObject({ heroId: "plain", heroWhy: "any" });
    expect(of("occasion", { items: [item("d", "dress")] })!.heroId).toBe("d");
    expect(bannerText(of("occasion", { items: [item("plain", "top")] })!, byId, dry)).not.toMatch(/favourite/);
  });
  it("never says trending or uses gendered words", () => {
    for (const t of CHALLENGE_TYPES) expect(bannerText(of(t)!, byId, rain)).not.toMatch(/trend|\b(he|she|his|her|girl|guy|lady|ladies|man|woman|men|women)\b/i);
  });
});

describe("rules", () => {
  const p = (...ids: string[]) => ids.map((i) => byId.get(i)!);
  const make = (more: Partial<Challenge>): Challenge => ({ date: "2026-12-29", type: "three", itemIds: [], ...more });
  it("needs a top and bottom, or a dress, and shoes", () => {
    const w = make({ type: "weather" });
    expect(canSubmit(w, p("tee", "jeans"), byId)).toBe(false);
    expect(canSubmit(w, p("tee", "jeans", "boots"), byId)).toBe(true);
    expect(checklist([item("d", "dress"), item("s", "shoes")]).map((l) => l.id)).toEqual(["outer", "dress", "shoes", "bag"]);
  });
  it("hero, banned shoes, both colours, three core pieces", () => {
    const hero = make({ type: "unworn", heroId: "coat" });
    expect(canSubmit(hero, p("tee", "jeans", "boots"), byId)).toBe(false);
    expect(rules(hero, p("tee"), byId)[0].label).toBe("Put your coat back in");
    const ban = make({ type: "weather", bannedId: "boots" });
    expect(canSubmit(ban, p("tee", "jeans", "boots"), byId)).toBe(false);
    expect(canSubmit(ban, p("tee", "jeans", "heels"), byId)).toBe(true);
    const colour = make({ type: "colour", colours: ["navy", "white"] });
    expect(rules(colour, p("tee"), byId)[0]).toMatchObject({ ok: false, label: "Add something navy" });
    expect(canSubmit(colour, p("tee", "jeans", "boots"), byId)).toBe(true);
    expect(canSubmit(make({}), p("tee", "jeans", "boots"), byId)).toBe(true);
    expect(canSubmit(make({}), p("tee", "jeans", "coat", "boots"), byId)).toBe(false);
    expect(rules(make({}), p("tee", "jeans", "coat", "boots"), byId)[0].label).toBe("Take out 1: 3 core pieces at most");
  });
  it("a deleted hero breaks only an unfinished day", () => {
    const c = make({ type: "unworn", heroId: "gone" });
    expect(isBroken(c, items)).toBe(true);
    expect(isBroken({ ...c, outfitId: "o" }, items)).toBe(false);
  });
});

describe("streak", () => {
  it("is 0 with nothing, and counts today or up to yesterday", () => {
    expect(streak([], "2026-12-29")).toBe(0);
    expect(streak(["2026-12-29"], "2026-12-29")).toBe(1);
    expect(streak(["2026-12-28", "2026-12-27"], "2026-12-29")).toBe(2);
  });
  it("resets after a missed day, and a gap ends the count", () => {
    expect(streak(["2026-12-27"], "2026-12-29")).toBe(0);
    expect(streak(["2026-12-29", "2026-12-27", "2026-12-26"], "2026-12-29")).toBe(1);
  });
  it("counts a day once", () => expect(streak(["2026-12-29", "2026-12-29", "2026-12-28"], "2026-12-29")).toBe(2));
  it("crosses a month and a year", () => {
    expect(streak(["2027-03-01", "2027-02-28", "2027-02-27"], "2027-03-01")).toBe(3);
    expect(streak(["2027-01-02", "2027-01-01", "2026-12-31", "2026-12-30"], "2027-01-02")).toBe(4);
  });
});
