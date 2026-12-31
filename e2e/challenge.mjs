// Browser check for the Daily Challenge tab. Weather and Gemini are mocked: nothing leaves this machine.
//   node e2e/challenge.mjs
//   SHOTS=some/folder node e2e/challenge.mjs   also saves screenshots
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

const server = await createServer({ server: { port: 5196 }, logLevel: "error" });
await server.listen();
const URL_ = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const shots = process.env.SHOTS;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
const reply = (ids, n) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ outfits: Array(n).fill({ name: "Built look", aesthetic: "Casual", occasion: "", items: ids.map((item_id) => ({ item_id, role: "" })), why_it_works: "", styling_instructions: [], accessory_note: "", optional_additions: [] }) }) }] } }] });

async function visit(width, height, { apiKey = "test-key" } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height, hasTouch: width < 768 });
  const state = { gemini: [], errors: [] };
  page.on("pageerror", (e) => state.errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.protocol === "data:" || u.protocol === "blob:") return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: cors });
    const json = (body) => r.respond({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    if (u.hostname === "geocoding-api.open-meteo.com") return json({ results: [{ name: "Fremont", latitude: 37.5, longitude: -122 }] });
    if (u.hostname === "api.open-meteo.com") return json({ daily: { time: ["a", "b", "c", "d"], temperature_2m_max: [52, 60, 60, 60], temperature_2m_min: [44, 50, 50, 50], precipitation_probability_max: [80, 0, 0, 0], wind_speed_10m_max: [5, 5, 5, 5] } });
    if (u.hostname === "generativelanguage.googleapis.com") {
      const prompt = JSON.parse(r.postData()).contents[0].parts[0].text;
      state.gemini.push(prompt);
      return json(reply([...(prompt.includes("(id=coat) in every outfit") ? ["coat"] : []), "tee", "trousers", "trainers"], /HOW MANY OUTFITS: 3/.test(prompt) ? 3 : 1));
    }
    return r.abort();
  });
  await page.evaluateOnNewDocument(() => localStorage.setItem("stylemuse.winterhint", "1"));
  await page.goto(URL_);
  await page.evaluate(async (apiKey) => {
    const { db, loadSettings, saveSettings } = await import("/src/db.ts");
    const { localDate } = await import("/src/lib/wear.ts");
    const s = loadSettings();
    saveSettings({ ...s, apiKey, city: "Fremont", requestIntervalMs: 0, rotationDefaultOff: true });
    const draw = async (kind, colour) => {
      const c = document.createElement("canvas");
      c.width = c.height = 200;
      const g = c.getContext("2d");
      g.fillStyle = colour;
      const shape = (pts) => {
        g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
        g.fill();
      };
      if (kind === "bottom") shape([[62, 10], [138, 10], [156, 192], [112, 192], [100, 70], [88, 192], [44, 192]]);
      else if (kind === "dress") shape([[76, 10], [124, 10], [118, 74], [168, 192], [32, 192], [82, 74]]);
      else if (kind === "shoes") {
        shape([[20, 100], [62, 100], [70, 130], [96, 140], [96, 164], [20, 164]]);
        shape([[104, 100], [146, 100], [154, 130], [180, 140], [180, 164], [104, 164]]);
      } else if (kind === "bag") {
        g.fillRect(38, 84, 124, 92);
        g.lineWidth = 10;
        g.strokeStyle = colour;
        g.beginPath();
        g.arc(100, 88, 36, Math.PI, 0);
        g.stroke();
      } else shape([[66, 14], [134, 14], [188, 70], [164, 94], [142, 74], [148, kind === "coat" ? 192 : 160], [52, kind === "coat" ? 192 : 160], [58, 74], [36, 94], [12, 70]]);
      return new Promise((r) => c.toBlob(r));
    };
    const make = async (id, name, category, kind, colour, more = {}) => {
      const blob = await draw(kind, colour);
      await db.items.add({ id, name, category, subcategory: "", colours: [], pattern: "", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: blob, thumb: blob, createdAt: 1, updatedAt: 1, ...more });
    };
    await make("coat", "Camel coat", "outerwear", "coat", "#b98d5f", { colours: ["camel"] });
    await make("knit", "Navy sweater", "top", "top", "#27324f", { colours: ["navy"] });
    await make("tee", "White tee", "top", "top", "#d9d4cc", { colours: ["white"], favourite: true });
    await make("jeans", "Blue jeans", "bottom", "bottom", "#4f78ac", { colours: ["blue"] });
    await make("trousers", "Black trousers", "bottom", "bottom", "#2d2b30", { colours: ["black"] });
    await make("boots", "Brown boots", "shoes", "shoes", "#6d422a", { colours: ["brown"] });
    await make("trainers", "White trainers", "shoes", "shoes", "#c9c6c2", { colours: ["white"] });
    await make("bag", "Leather bag", "accessory", "bag", "#8a5232", { subcategory: "bag" });
    const day = (n) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return localDate(d);
    };
    await db.wears.add({ id: "w", date: day(-3), itemIds: ["boots"], createdAt: 1 });
    await db.challenges.add({ date: day(-1), type: "three", itemIds: [], outfitId: "earlier" });
  }, apiKey);
  await page.reload();
  await page.waitForSelector('[data-testid="style-deck"]');
  await openTab(page);
  return { page, context, state };
}

const openTab = async (page) => {
  await page.click("#deck-tab-challenge");
  await page.waitForSelector('[data-testid="challenge"]');
};
const text = (page, sel = '[data-testid="challenge"]') => page.$eval(sel, (e) => e.textContent);
const has = (page, sel) => page.$(sel).then((e) => !!e);
const inDb = (page, table) => page.evaluate(async (table) => (await import("/src/db.ts")).db[table].toArray(), table);
const today = (page) => page.evaluate(async () => (await import("/src/db.ts")).db.challenges.get((await import("/src/lib/wear.ts")).localDate()));
/** Sets today's challenge, so each rule can be tried whatever the date picks. */
const setToday = (page, row) =>
  page.evaluate(async (row) => {
    const { db } = await import("/src/db.ts");
    await db.challenges.put({ date: (await import("/src/lib/wear.ts")).localDate(), itemIds: [], ...row });
  }, row);
const button = (page, label) => page.evaluate((label) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent.trim()) === label).click(), label);
const submitDisabled = (page) => page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Submit & Save Look").disabled);
async function choose(page, slot, name) {
  await button(page, slot);
  await page.waitForSelector('[data-testid="item-picker"]');
  await page.evaluate((name) => [...document.querySelectorAll('[data-testid="item-picker"] li button')].find((b) => b.getAttribute("aria-label").startsWith(`Choose ${name}`)).click(), name);
  await page.waitForFunction((name) => !document.querySelector('[data-testid="item-picker"]') && document.querySelector(`[data-testid="challenge"] img[alt="${name}"]`), {}, name);
}
async function shot(page, name) {
  if (!shots) return;
  await wait(600);
  // a window as tall as the page, so the phone's fixed bottom bar does not cover the card
  const view = page.viewport();
  await page.setViewport({ ...view, height: await page.evaluate(() => document.documentElement.scrollHeight) });
  await wait(400);
  await (await page.$('[data-testid="deck-column"]')).screenshot({ path: `${shots}/${name}.png` });
  await page.setViewport(view);
}

try {
  for (const [width, height] of [[1280, 900], [390, 844]]) {
    const { page, context, state } = await visit(width, height);
    const first = await today(page);
    assert.ok(first && first.type !== "three", "a challenge is chosen, not yesterday's type");
    assert.match(await text(page, '[data-testid="streak"]'), /1-day streak/, "yesterday's streak is still alive");
    await page.reload();
    await page.waitForSelector('[data-testid="style-deck"]');
    await openTab(page);
    assert.deepEqual(await today(page), first, "the same challenge all day");

    await setToday(page, { type: "weather", bannedId: "boots" });
    await page.waitForFunction(() => document.querySelector('[data-testid="challenge-banner"]').textContent.includes("go-to Brown boots"));
    assert.match(await text(page, '[data-testid="challenge-banner"]'), /rain-ready look without your go-to Brown boots/);
    assert.ok(!(await has(page, '[data-testid="hero-piece"]')));
    assert.ok(await submitDisabled(page));
    await shot(page, `challenge-open-${width}`);

    // keyboard: Enter opens a picker, Escape closes it
    await page.evaluate(() => [...document.querySelectorAll('[data-testid="challenge"] button')].find((b) => b.textContent === "+ Top").focus());
    await page.keyboard.press("Enter");
    await page.waitForSelector('[data-testid="item-picker"]');
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector('[data-testid="item-picker"]'));

    await choose(page, "+ Top", "Navy sweater");
    await choose(page, "+ Bottom", "Blue jeans");
    assert.ok(await submitDisabled(page), "no shoes yet");
    await choose(page, "+ Shoes", "Brown boots");
    assert.match(await text(page, '[data-testid="challenge-rules"]'), /Swap out your Brown boots: they're off today/);
    assert.ok(await submitDisabled(page), "the banned pair blocks it");
    await shot(page, `challenge-incomplete-${width}`);
    await choose(page, "+ Shoes", "White trainers");
    assert.equal((await today(page)).itemIds.includes("boots"), false, "a second pair replaces the first");
    assert.equal(await submitDisabled(page), false);

    const wearsBefore = (await inDb(page, "wears")).length;
    await button(page, "Submit & Save Look");
    await page.waitForSelector('[data-testid="challenge-done"]');
    assert.match(await text(page, '[data-testid="streak"]'), /2-day streak/);
    const outfits = await inDb(page, "outfits");
    assert.deepEqual([outfits.length, outfits[0].saved, outfits[0].items.length], [1, true, 3]);
    assert.equal((await inDb(page, "wears")).length, wearsBefore, "submitting logs no wear");
    assert.equal((await today(page)).outfitId, outfits[0].id);
    await shot(page, `challenge-done-${width}`);

    await page.evaluate(async () => (await import("/src/db.ts")).db.items.delete("knit"));
    await page.reload();
    await page.waitForSelector('[data-testid="style-deck"]');
    await openTab(page);
    assert.ok(await has(page, '[data-testid="challenge-done"]'), "a finished day stays finished");
    await button(page, "Open saved look");
    await page.waitForFunction(() => document.body.textContent.includes("I wore this"));
    assert.deepEqual(state.errors, []);
    await context.close();
    console.log(`ok  ${width}px choose, keep, pick, rule, submit, streak, done`);
  }

  {
    const { page, context, state } = await visit(1280, 900);
    await setToday(page, { type: "unworn", heroId: "coat", heroWhy: "least-worn", itemIds: ["coat"] });
    await page.waitForSelector('[data-testid="hero-piece"]');
    assert.match(await text(page, '[data-testid="challenge-banner"]'), /Camel coat, one of your least-worn pieces/);
    assert.match(await text(page), /\+ Pair with Top.*\+ Pair with Bottom.*\+ Pair with Shoes/s);
    assert.ok(!(await has(page, 'button[aria-label="Remove Camel coat"]')), "the hero is locked");
    const before = state.gemini.length;
    await button(page, "Build it for me");
    await page.waitForFunction(() => !document.querySelector('[data-testid="challenge"] button[disabled]'), { timeout: 15000 });
    assert.equal(state.gemini.length, before + 1, "one request for one look");
    assert.match(state.gemini.at(-1), /HOW MANY OUTFITS: 1/);
    assert.deepEqual((await today(page)).itemIds, ["coat", "tee", "trousers", "trainers"]);
    assert.equal((await inDb(page, "outfits")).length, 0, "building does not save");

    await page.evaluate(async () => (await import("/src/db.ts")).db.items.delete("coat"));
    await page.waitForFunction(() => !document.querySelector('[data-testid="challenge-banner"]')?.textContent.includes("Camel coat"));
    await page.waitForSelector('[data-testid="challenge-banner"]');
    assert.notEqual((await today(page)).heroId, "coat", "a deleted hero brings a new challenge");

    await setToday(page, { type: "three", itemIds: ["tee", "jeans", "boots", "knit"] });
    await page.waitForFunction(() => document.querySelector('[data-testid="challenge-rules"]')?.textContent.includes("Take out 1"));

    // Delete all data
    await page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Main"] button')].find((b) => b.textContent === "Settings").click());
    await page.waitForSelector('nav [data-section="data"]');
    await page.click('nav [data-section="data"]');
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent === "Delete all data"));
    assert.ok((await inDb(page, "challenges")).length > 0);
    await button(page, "Delete all data");
    await page.waitForFunction(() => document.body.textContent.includes("Everything deleted."));
    assert.equal((await inDb(page, "challenges")).length, 0);
    assert.deepEqual(state.errors, []);
    await context.close();
    console.log("ok  hero, build it for me, deleted hero, 3-piece, delete all data");
  }

  {
    const { page, context, state } = await visit(390, 844, { apiKey: "" });
    await setToday(page, { type: "occasion", heroId: "tee", heroWhy: "favourite", occasion: "date night", itemIds: ["tee"] });
    await page.waitForSelector('[data-testid="hero-piece"]');
    assert.match(await text(page, '[data-testid="challenge-banner"]'), /Dress your favourite White tee as a date night look/);
    assert.doesNotMatch(await text(page), /Build it for me/);
    assert.equal(state.gemini.length, 0);
    await context.close();
    console.log("ok  no key: no Build button, no request");
  }
} finally {
  await browser.close();
  await server.close();
}
