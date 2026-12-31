// Browser check for the Insights page. Weather and Gemini are mocked: nothing leaves this machine.
//   node e2e/insights.mjs
//   SHOTS=some/folder node e2e/insights.mjs   also saves screenshots
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

const server = await createServer({ server: { port: 5195 }, logLevel: "error" });
await server.listen();
const URL_ = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const shots = process.env.SHOTS;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
const isoDay = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

async function visit(width, height, { seed = true, city = "Fremont" } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height, hasTouch: width < 768 });
  const state = { weather: 0, errors: [] };
  page.on("pageerror", (e) => state.errors.push(e.message));
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.protocol === "data:" || u.protocol === "blob:") return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: cors });
    const json = (body) => r.respond({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    if (u.hostname === "geocoding-api.open-meteo.com") return json({ results: [{ name: "Fremont", latitude: 37.5, longitude: -122 }] });
    if (u.hostname === "api.open-meteo.com" && u.searchParams.has("past_days")) {
      state.weather++;
      return json({ daily: { time: [-6, -5, -4, -3, -2, -1, 0].map(isoDay), temperature_2m_max: [54, 52, 60, 56, 66, 61, 68], temperature_2m_min: [44, 43, 46, 45, 50, 47, 52], precipitation_sum: [0.4, 0.2, 0, 0, 0, 0, 0], weather_code: [63, 61, 1, 3, 2, 2, 0] } });
    }
    return r.abort();
  });
  await page.evaluateOnNewDocument(() => localStorage.setItem("stylemuse.winterhint", "1"));
  await page.goto(URL_);
  await page.evaluate(async ([seed, city]) => {
    const { db, loadSettings, saveSettings } = await import("/src/db.ts");
    const { localDate } = await import("/src/lib/wear.ts");
    saveSettings({ ...loadSettings(), apiKey: "", city, rotationDefaultOff: true });
    if (!seed) return;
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
    const make = async (id, name, category, kind, colour, tag, price, more = {}) => {
      const blob = await draw(kind, colour);
      await db.items.add({ id, name, category, subcategory: "", colours: [tag], pattern: "", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, price, image: blob, thumb: blob, createdAt: 1, updatedAt: 1, ...more });
    };
    await make("coat", "Camel trench coat", "outerwear", "coat", "#b98d5f", "camel", 120);
    await make("knit", "Navy knit sweater", "top", "top", "#27324f", "navy", 60, { material: "wool" });
    await make("tee", "Cream tee", "top", "top", "#e6dcc3", "cream", 18);
    await make("blouse", "Burgundy blouse", "top", "top", "#6d1f2f", "burgundy", 40);
    await make("jeans", "Blue jeans", "bottom", "bottom", "#4f78ac", "denim", 70);
    await make("trousers", "Olive trousers", "bottom", "bottom", "#6b6b2f", "olive", 55);
    await make("boots", "Brown boots", "shoes", "shoes", "#6d422a", "brown", 90);
    await make("trainers", "White trainers", "shoes", "shoes", "#c9c6c2", "white", undefined);
    const day = (n) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return localDate(d);
    };
    const wear = (n, ids) => db.wears.add({ id: `w${n}`, date: day(n), itemIds: ids, createdAt: 1 });
    await wear(0, ["tee", "jeans", "trainers"]);
    await wear(-1, ["knit", "jeans", "boots"]);
    await wear(-4, ["tee", "trousers", "trainers"]);
    await wear(-5, ["coat", "knit", "jeans", "boots"]);
    await wear(-6, ["coat", "knit", "trousers", "boots"]);
    await wear(-40, ["coat", "tee", "jeans"]);
    const aesthetics = ["Parisian chic", "Parisian chic", "Parisian chic", "Casual comfort", "Casual comfort", "Date night", "Tailored / work", "Sporty"];
    for (const [i, aesthetic] of aesthetics.entries())
      await db.outfits.add({ id: `o${i}`, name: `Look ${i}`, aesthetic, occasion: "", items: [{ itemId: "tee", role: "x" }, { itemId: "jeans", role: "x" }], whyItWorks: "", stylingInstructions: [], accessoryNote: "", optionalAdditions: [], warnings: [], saved: true, feedback: null, notes: "", request: "", createdAt: 1 });
  }, [seed, city]);
  await page.reload();
  const nav = width >= 768 ? 'nav[aria-label="Main"] button' : 'nav[aria-label="Main (phone)"] button';
  await page.waitForSelector(nav);
  if (width >= 768) await page.evaluate((nav) => [...document.querySelectorAll(nav)].find((b) => b.textContent === "Insights").click(), nav);
  else {
    // phones reach Insights from the Plan page
    await page.evaluate((nav) => [...document.querySelectorAll(nav)].find((b) => b.textContent === "Plan").click(), nav);
    await page.waitForSelector('[data-testid="plan-insights"]');
    await page.evaluate(() => [...document.querySelectorAll('[data-testid="plan-insights"] button')].find((b) => b.textContent.startsWith("View insights")).click());
  }
  await page.waitForSelector('[data-testid^="insights"]');
  await wait(800);
  return { page, context, state };
}

const text = (page, sel) => page.$eval(sel, (e) => e.textContent);
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const sheetClose = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid="insight-sheet"] button')].find((b) => b.textContent === "Close").click());
async function open(page, sel, expect) {
  await page.$eval(sel, (e) => e.click());
  await page.waitForSelector('[data-testid="insight-sheet"]');
  assert.match(await text(page, '[data-testid="insight-sheet"]'), expect);
  await sheetClose(page);
}
async function shot(page, name) {
  if (!shots) return;
  const view = page.viewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewport({ ...view, height: Math.max(view.height, await page.evaluate(() => document.documentElement.scrollHeight)) });
  await wait(900);
  await page.screenshot({ path: `${shots}/${name}.png` });
  await page.setViewport(view);
}

try {
  for (const [width, height] of [[1344, 756], [1280, 800], [390, 844]]) {
    const { page, context, state } = await visit(width, height);
    await page.waitForSelector('[data-testid="weather-ready"]');
    await page.select('select[aria-label="Time period"]', "30");
    assert.match(await text(page, '[data-testid="card-utilisation"]'), /88% of your closet worn in the last 30 days • 7 \/ 8 items/);
    assert.match(await text(page, '[data-testid="delta"]'), /\+50%vs previous 30 days/);
    assert.match(await text(page, '[data-testid="card-mostworn"]'), /#1.*per wear.*Average cost per wear: \$/s);
    assert.match(await text(page, '[data-testid="card-vibes"]'), /Parisian chic.*38%.*Dominant vibe: Parisian chic/s);
    assert.match(await text(page, '[data-testid="card-colours"]'), /Navy#192350 • /);
    assert.match(await text(page, '[data-testid="weather-ready"]'), /\d+%weather-ready, \d of 5 logged days/);
    assert.match(await text(page, '[data-testid="card-weather"]'), /2 rainy days, rain-ready on 2 of 2 logged/);
    assert.match(await text(page, '[data-testid="gap-pair"]'), /Never paired yet/);
    assert.ok(await noSideScroll(page), `no sideways scroll at ${width}`);
    await shot(page, `insights-${width}`);

    await open(page, '[data-testid="glance-utilisation"]', /White trainers|Burgundy blouse/);
    await open(page, '[data-testid="glance-pieces"]', /8 pieces/);
    await open(page, '[data-testid="glance-outfits"]', /You logged outfits on 6 days/);
    await open(page, '[data-testid="glance-category"]', /Where the wears go/);
    await open(page, '[data-testid="gap-missing"] button', /Your wardrobe opportunities/);

    const before = state.weather;
    await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Refresh")).click());
    await wait(500);
    assert.equal(state.weather, before + 1, "refresh fetches the weather again");

    await page.evaluate(() => {
      const make = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (b) => (b.type === "text/plain" && b.text().then((t) => (window.__report = t)), make(b));
      HTMLAnchorElement.prototype.click = function () {
        window.__file = this.download;
      };
    });
    await page.click('[data-testid="export-report"]');
    await page.waitForFunction(() => window.__report);
    assert.match(await page.evaluate(() => window.__report), /Wardrobe utilisation: 88%[\s\S]*Burgundy blouse/);
    assert.match(await page.evaluate(() => window.__file), /^stylemuse-insights-.*\.txt$/);

    await page.$eval('[data-testid="gap-pair"] button', (e) => e.click());
    await page.waitForFunction(() => !document.querySelector('[data-testid="insights"]'));
    assert.deepEqual(state.errors, []);
    await context.close();
    console.log(`ok  ${width}px cards, sheets, refresh, export, try outfit`);
  }
  {
    const { page, context, state } = await visit(1280, 800, { seed: false });
    await page.waitForSelector('[data-testid="insights-empty"]');
    assert.equal(state.weather, 0);
    await context.close();
    console.log("ok  empty wardrobe");
  }
  {
    const { page, context, state } = await visit(1280, 800, { city: "" });
    assert.match(await text(page, '[data-testid="card-weather"]'), /Add your city/);
    assert.equal(state.weather, 0);
    await context.close();
    console.log("ok  no city: no weather request");
  }
} finally {
  await browser.close();
  await server.close();
}
