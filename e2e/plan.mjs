// Browser check for the Plan page's week view. Weather and Gemini are mocked: nothing leaves this machine.
//   node e2e/plan.mjs
//   SHOTS=some/folder node e2e/plan.mjs   also saves screenshots
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

const server = await createServer({ server: { port: 5194 }, logLevel: "error" });
await server.listen();
const URL_ = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const shots = process.env.SHOTS;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
const reply = (ids) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ outfits: [{ name: "Planned look", aesthetic: "Casual", occasion: "", items: ids.map((item_id) => ({ item_id, role: "" })), why_it_works: "", styling_instructions: [], accessory_note: "", optional_additions: [] }] }) }] } }] });

async function visit(width, height, { apiKey = "test-key", fail = false } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height, hasTouch: width < 768 });
  const state = { gemini: [], errors: [], fail };
  page.on("pageerror", (e) => state.errors.push(e.message));
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.protocol === "data:" || u.protocol === "blob:") return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: cors });
    const json = (body, status = 200) => r.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    if (u.hostname === "geocoding-api.open-meteo.com") return json({ results: [{ name: "Fremont", latitude: 37.5, longitude: -122 }] });
    if (u.hostname === "api.open-meteo.com") {
      const n = Number(u.searchParams.get("forecast_days"));
      const day = new Date();
      const time = Array.from({ length: n }, (_, i) => {
        const d = new Date(day.getFullYear(), day.getMonth(), day.getDate() + i);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      });
      const of = (xs) => time.map((_, i) => xs[i % xs.length]);
      return json({ daily: { time, temperature_2m_max: of([55, 56, 54, 53, 56, 55, 57]), temperature_2m_min: of([45]), precipitation_probability_max: of([100, 82, 100, 83, 37, 90, 42]), wind_speed_10m_max: of([5]) } });
    }
    if (u.hostname === "generativelanguage.googleapis.com") {
      const prompt = JSON.parse(r.postData()).contents[0].parts[0].text;
      state.gemini.push(prompt);
      if (state.fail) return json({ error: { message: "mocked stylist is down" } }, 400);
      const pin = prompt.match(/MUST INCLUDE: .*\(id=([a-z]+)\)/)?.[1];
      const base = pin === "knit" ? ["knit", "jeans", "boots"] : ["tee", "trousers", "trainers"];
      return json(reply(pin && !base.includes(pin) ? [...base, pin] : base));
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
    await make("coat", "Camel trench coat", "outerwear", "coat", "#b98d5f");
    await make("knit", "Cozy knit sweater", "top", "top", "#27324f", { material: "wool" });
    await make("tee", "White tee", "top", "top", "#d9d4cc");
    await make("jeans", "Blue jeans", "bottom", "bottom", "#4f78ac");
    await make("trousers", "Black trousers", "bottom", "bottom", "#2d2b30");
    await make("boots", "Brown boots", "shoes", "shoes", "#6d422a");
    await make("trainers", "White trainers", "shoes", "shoes", "#c9c6c2");
    const day = (n) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return localDate(d);
    };
    const look = (id, name, ids) => db.outfits.add({ id, name, aesthetic: "", occasion: "", items: ids.map((itemId) => ({ itemId, role: "x" })), whyItWorks: "", stylingInstructions: [], accessoryNote: "", optionalAdditions: [], warnings: [], saved: id === "a", feedback: null, notes: "", request: "", createdAt: 1 });
    await look("a", "Rainy office", ["coat", "knit", "jeans", "boots"]);
    await look("b", "Client lunch", ["coat", "tee", "trousers", "trainers"]);
    await db.plans.bulkPut([{ date: day(0), outfitId: "a" }, { date: day(1), outfitId: "b" }]);
    await db.events.add({ id: "m-1", date: day(0), title: "Office & Dinner", allDay: true, location: "", source: "manual" });
    for (const n of [-2, -9, -16]) await db.wears.add({ id: `w${n}`, date: day(n), itemIds: ["coat"], createdAt: 1 });
  }, apiKey);
  await page.reload();
  const nav = width >= 768 ? 'nav[aria-label="Main"] button' : 'nav[aria-label="Main (phone)"] button';
  await page.waitForSelector(nav);
  await page.evaluate((nav) => [...document.querySelectorAll(nav)].find((b) => b.textContent === "Plan").click(), nav);
  await page.waitForSelector('[data-testid="plan-weather"]');
  await wait(600);
  return { page, context, state };
}

const text = (page, sel) => page.$eval(sel, (e) => e.textContent);
const count = (page, sel) => page.$$eval(sel, (x) => x.length);
const inDb = (page, table) => page.evaluate(async (table) => (await import("/src/db.ts")).db[table].toArray(), table);
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const press = (page, label) => page.evaluate((label) => [...document.querySelectorAll("section button, [data-testid=day-checklist] button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent.trim()).startsWith(label)).click(), label);
/** Every button is what you would hit at its centre: nothing lies on top of it. */
const clickable = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("section button")].filter((b) => b.offsetParent).every((b) => {
      b.scrollIntoView({ block: "center", inline: "center" });
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!hit && (hit === b || b.contains(hit));
    }),
  );
async function shot(page, name) {
  if (!shots) return;
  const view = page.viewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  if (view.width < 768) await page.setViewport({ ...view, height: await page.evaluate(() => document.documentElement.scrollHeight) });
  else await page.setViewport({ ...view, height: Math.max(view.height, await page.evaluate(() => document.documentElement.scrollHeight)) });
  await wait(900);
  await page.screenshot({ path: `${shots}/${name}.png` });
  await page.setViewport(view);
}

try {
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    const { page, context, state } = await visit(width, height);
    assert.equal(await count(page, '[data-testid="plan-day"]'), 7);
    assert.match(await text(page, '[data-testid="strip-weather"]'), /Fremont · 55°F · Rainy week ahead/);
    assert.match(await text(page, '[data-testid="days-planned"]'), /2 \/ 7/);
    assert.match(await text(page, '[data-testid="plan-insights"]'), /Camel trench coat \(3×\)/);
    assert.match(await text(page, '[data-testid="plan-day"]'), /55°F · 100% Rain.*Office & Dinner · Rain-Ready/s);
    assert.ok(await noSideScroll(page), `no sideways scroll at ${width}`);
    await shot(page, `plan-${width}`);
    assert.ok(await clickable(page), "no button is covered");

    // checklist on a planned day
    await press(page, "Checklist");
    await page.waitForSelector('[data-testid="day-checklist"]');
    await page.click('[data-testid="day-checklist"] input');
    assert.match(await text(page, '[data-testid="day-checklist"]'), /1 of 4 ready/);
    await press(page, "Close");

    // today: saved heart and worn
    await press(page, "Saved");
    await page.waitForFunction(() => [...document.querySelectorAll('button[aria-pressed="false"]')].some((b) => b.textContent === "Save"));
    await press(page, "I wore this");
    await page.waitForFunction(() => document.body.textContent.includes("Worn today ✓"));

    // details still open from the pictures
    await page.click('[data-testid="day-board"]');
    await page.waitForSelector('[data-testid="day-details"]');
    await page.click('[data-testid="day-board"]');

    // a quick suggestion styles that day around the piece
    const chip = await text(page, '[data-testid="quick-suggestion"]');
    assert.match(chip, /\+ Cozy knit sweater|\+ Camel trench coat/);
    await page.click('[data-testid="quick-suggestion"]');
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="day-board"]').length === 3, { timeout: 15000 });
    assert.match(state.gemini.at(-1), /MUST INCLUDE/);

    // auto-style one day, then the rest of the week
    await page.click('[data-testid="auto-style"]');
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="day-board"]').length === 4, { timeout: 15000 });
    const before = (await inDb(page, "plans")).map((p) => `${p.date}:${p.outfitId}`);
    await page.click('[data-testid="auto-plan"]');
    await page.waitForFunction(() => document.querySelector('[data-testid="auto-plan"]').textContent.includes("Week planned"), { timeout: 40000 });
    const after = (await inDb(page, "plans")).map((p) => `${p.date}:${p.outfitId}`);
    assert.equal(after.length, 7);
    assert.ok(before.every((p) => after.includes(p)), "days already planned are not touched");
    assert.match(await text(page, '[data-testid="days-planned"]'), /7 \/ 7/);
    assert.ok(await noSideScroll(page));
    assert.ok(await clickable(page), "no button is covered");
    assert.deepEqual(state.errors, []);
    await context.close();
    console.log(`ok  ${width}px rows, insights, checklist, save, worn, suggestion, auto-style, auto-plan`);
  }

  {
    const { page, context, state } = await visit(1280, 800, { fail: true });
    await wait(1500); // Home's Style Deck has made its own request by now
    const asked = state.gemini.length;
    await page.click('[data-testid="auto-plan"]');
    await page.waitForSelector('[data-testid="auto-note"]', { timeout: 15000 });
    assert.match(await text(page, '[data-testid="auto-note"]'), /0 of 5 days were planned/);
    assert.match(await text(page, '[data-testid="day-error"]'), /mocked stylist is down/);
    assert.equal(state.gemini.length, asked + 1, "stops at the first failure");
    await context.close();
    console.log("ok  auto-plan stops on failure");
  }
  {
    const { page, context, state } = await visit(390, 844, { apiKey: "" });
    await page.click('[data-testid="auto-plan"]');
    await page.waitForSelector('[data-testid="auto-note"]');
    await page.click('[data-testid="auto-style"]');
    await page.waitForSelector('[data-testid="plan-sheet"]');
    assert.equal(state.gemini.length, 0);
    await context.close();
    console.log("ok  no key: no request");
  }
} finally {
  await browser.close();
  await server.close();
}
