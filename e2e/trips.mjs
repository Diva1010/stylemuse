// Browser check for the Plan page's "Trips & packing" view. Places, weather and Gemini are mocked: nothing leaves this machine.
//   node e2e/trips.mjs
//   SHOTS=some/folder node e2e/trips.mjs   also saves screenshots
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

const server = await createServer({ server: { port: 5200 }, logLevel: "error" });
await server.listen();
const URL_ = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const shots = process.env.SHOTS;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };

async function visit(width, height) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height, hasTouch: width < 768 });
  const state = { packing: [], errors: [] };
  page.on("pageerror", (e) => state.errors.push(e.message));
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.protocol === "data:" || u.protocol === "blob:") return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: cors });
    const json = (body) => r.respond({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    if (u.hostname === "geocoding-api.open-meteo.com") return json({ results: [{ name: u.searchParams.get("name"), country: "Testland", latitude: 38.7, longitude: -9.1 }] });
    if (u.hostname === "api.open-meteo.com") return json({ daily: { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_probability_max: [], precipitation_sum: [], weather_code: [], wind_speed_10m_max: [] } });
    if (u.hostname === "generativelanguage.googleapis.com") {
      const prompt = JSON.parse(r.postData()).contents[0].parts[0].text;
      if (!prompt.includes("PACKING PLAN")) return json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ outfits: [] }) }] } }] });
      state.packing.push(prompt);
      const plan = { capsule: ["top0", "bottom0", "boots"], outfits: [1, 2].map((day) => ({ day, label: "City walk", item_ids: ["top0", "bottom0", "boots"], note: "" })), consider_bringing: [], notes: [] };
      return json({ candidates: [{ content: { parts: [{ text: JSON.stringify(plan) }] } }] });
    }
    return r.abort();
  });
  await page.evaluateOnNewDocument(() => localStorage.setItem("stylemuse.winterhint", "1"));
  await page.goto(URL_);
  await page.evaluate(async () => {
    const { db, loadSettings, saveSettings } = await import("/src/db.ts");
    saveSettings({ ...loadSettings(), apiKey: "test-key", requestIntervalMs: 0, rotationDefaultOff: true });
    const c = document.createElement("canvas");
    c.width = c.height = 100;
    c.getContext("2d").fillRect(20, 10, 60, 80);
    const blob = await new Promise((r) => c.toBlob(r));
    const make = (id, name, category, colour) => db.items.add({ id, name, category, subcategory: "", colours: [colour], pattern: "", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: blob, thumb: blob, createdAt: 1, updatedAt: 1 });
    await make("top0", "Cream knit", "top", "cream");
    await make("top1", "Navy tee", "top", "navy");
    await make("bottom0", "Jeans", "bottom", "navy");
    await make("boots", "Brown boots", "shoes", "brown");
  });
  await page.reload();
  const nav = width >= 768 ? 'nav[aria-label="Main"] button' : 'nav[aria-label="Main (phone)"] button';
  await page.waitForSelector(nav);
  await page.evaluate((nav) => [...document.querySelectorAll(nav)].find((b) => b.textContent === "Plan").click(), nav);
  await page.waitForSelector("section button");
  await page.evaluate(() => [...document.querySelectorAll("section button")].find((b) => b.textContent.includes("Trips")).click());
  await page.waitForSelector('[data-testid="trip-form"]');
  await wait(900);
  return { page, context, state };
}

const text = (page, sel) => page.$eval(sel, (e) => e.textContent);
const click = (page, sel) => page.$eval(sel, (e) => e.click());
const button = (page, words) => page.evaluate((words) => [...document.querySelectorAll("button")].find((b) => b.textContent.startsWith(words)).click(), words);
const pieces = (page) => page.$$eval('[data-testid="case-piece"]', (x) => x.map((e) => e.dataset.key));

try {
  for (const [width, height] of [[1344, 900], [390, 844]]) {
    const { page, context, state } = await visit(width, height);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `no sideways scroll at ${width}`);
    if (shots) await page.screenshot({ path: `${shots}/trips-${width}.png`, fullPage: true });

    // activities drop pieces into the case
    assert.ok(!(await pieces(page)).includes("briefcase"));
    await button(page, "Business");
    assert.ok((await pieces(page)).includes("briefcase"));
    await button(page, "✓ Business");
    assert.ok(!(await pieces(page)).includes("briefcase"));

    // every piece at once, to see that they all fit
    for (const a of ["Beach Day", "Business"]) await button(page, a);
    await wait(800);
    if (shots) await (await page.$('[data-testid="suitcase"]')).screenshot({ path: `${shots}/trips-case-${width}.png` });
    for (const a of ["✓ Beach Day", "✓ Business"]) await button(page, a);

    // a long trip packs less with laundry
    for (let i = 0; i < 7; i++) await click(page, 'button[aria-label="One day more"]');
    assert.match(await text(page, '[data-testid="pass-days"]'), /12 Days/);
    const heavy = await text(page, '[data-testid="case-count"]');
    await click(page, "#trip-laundry");
    assert.notEqual(await text(page, '[data-testid="case-count"]'), heavy);
    assert.match(await text(page, '[data-testid="laundry-badge"]'), /Packing lighter/);

    // tips
    const first = await text(page, '[data-testid="tip-text"]');
    await click(page, 'button[aria-label="Next tip"]');
    assert.notEqual(await text(page, '[data-testid="tip-text"]'), first);

    // no destination: nothing is made
    await click(page, '[data-testid="pack-suitcase"]');
    assert.match(await text(page, '[data-testid="trip-form"] [role="alert"]'), /destination/);

    // a quick pick, then pack: the case shuts, the trip is made and planned
    await button(page, "Lisbon");
    await page.waitForFunction(() => document.querySelector("#trip-dest").value === "Lisbon, Testland");
    await wait(300);
    await click(page, '[data-testid="pack-suitcase"]');
    await page.waitForSelector(".tp-closing");
    await wait(450);
    if (shots) await page.screenshot({ path: `${shots}/trips-closing-${width}.png` });
    await page.waitForSelector('[data-testid="checklist"]', { timeout: 15000 });
    assert.equal(state.packing.length, 1);
    assert.match(state.packing[0], /City Walking, Nice Dinners/);
    assert.match(state.packing[0], /LAUNDRY AVAILABLE: yes/);
    assert.match(await text(page, '[data-testid="trip-outfits"]'), /Day 1/);

    // back: the trip is listed under the form, and opening it does not plan again
    await click(page, 'button[aria-label="Back to all trips"]');
    await page.waitForSelector('[data-testid="trip-featured"]');
    await click(page, '[data-testid="trip-featured"]');
    await page.waitForSelector('[data-testid="checklist"]');
    await wait(500);
    assert.equal(state.packing.length, 1);
    assert.deepEqual(state.errors, []);
    await context.close();
    console.log(`ok  ${width}px activities, laundry, tips, quick pick, pack and plan`);
  }
} finally {
  await browser.close();
  await server.close();
}
