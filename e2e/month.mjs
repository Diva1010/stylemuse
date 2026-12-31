// Browser check for the Plan page's month view. Weather and Gemini are mocked: nothing leaves this machine.
//   node e2e/month.mjs
//   SHOTS=some/folder node e2e/month.mjs   also saves screenshots
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

const server = await createServer({ server: { port: 5199 }, logLevel: "error" });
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

async function visit(width, height) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height, hasTouch: width < 768 });
  const state = { gemini: [], errors: [] };
  page.on("pageerror", (e) => state.errors.push(e.message));
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.protocol === "data:" || u.protocol === "blob:") return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: cors });
    const json = (body) => r.respond({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    if (u.hostname === "geocoding-api.open-meteo.com") return json({ results: [{ name: "Fremont", latitude: 37.5, longitude: -122 }] });
    if (u.hostname === "api.open-meteo.com") {
      const past = Number(u.searchParams.get("past_days") ?? 0);
      const n = past ? past + 1 : Number(u.searchParams.get("forecast_days"));
      const time = Array.from({ length: n }, (_, i) => isoDay(i - past));
      const of = (v) => time.map(() => v);
      return json({ daily: { time, temperature_2m_max: of(55), temperature_2m_min: of(45), precipitation_probability_max: of(80), precipitation_sum: of(0.3), weather_code: of(63), wind_speed_10m_max: of(5) } });
    }
    if (u.hostname === "generativelanguage.googleapis.com") {
      const prompt = JSON.parse(r.postData()).contents[0].parts[0].text;
      state.gemini.push(prompt);
      const count = Number(prompt.match(/Return exactly (\d+) looks/)?.[1] ?? 1);
      const outfits = Array.from({ length: count }, (_, i) => ({ name: `Filled ${state.gemini.length}-${i}`, aesthetic: "Casual", occasion: "", items: [{ item_id: `top${i}`, role: "" }, { item_id: `bottom${(i + state.gemini.length) % 8}`, role: "" }, { item_id: "boots", role: "" }], why_it_works: "", styling_instructions: [], accessory_note: "", optional_additions: [] }));
      return json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ outfits }) }] } }] });
    }
    return r.abort();
  });
  await page.evaluateOnNewDocument(() => localStorage.setItem("stylemuse.winterhint", "1"));
  await page.goto(URL_);
  await page.evaluate(async () => {
    const { db, loadSettings, saveSettings } = await import("/src/db.ts");
    const { localDate } = await import("/src/lib/wear.ts");
    saveSettings({ ...loadSettings(), apiKey: "test-key", city: "Fremont", requestIntervalMs: 0, rotationDefaultOff: true });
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
    const make = async (id, name, category, kind, colour) => {
      const blob = await draw(kind, colour);
      await db.items.add({ id, name, category, subcategory: "", colours: [], pattern: "", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: blob, thumb: blob, createdAt: 1, updatedAt: 1 });
    };
    const colours = ["#27324f", "#d9d4cc", "#6d1f2f", "#2a7f7f", "#b98d5f", "#6b6b2f", "#8a5a8c", "#4f78ac"];
    for (let i = 0; i < 8; i++) {
      await make(`top${i}`, `Top ${i}`, "top", "top", colours[i]);
      await make(`bottom${i}`, `Bottom ${i}`, "bottom", "bottom", colours[(i + 3) % 8]);
    }
    await make("coat", "Camel coat", "outerwear", "coat", "#b98d5f");
    await make("boots", "Brown boots", "shoes", "shoes", "#6d422a");
    const day = (n) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return localDate(d);
    };
    const look = (id, name, ids, saved = true) => db.outfits.add({ id, name, aesthetic: "", occasion: "", items: ids.map((itemId) => ({ itemId, role: "x" })), whyItWorks: "", stylingInstructions: [], accessoryNote: "", optionalAdditions: [], warnings: [], saved, feedback: null, notes: "", request: "", createdAt: 1 });
    await look("a", "Rain Chic", ["coat", "top0", "bottom0", "boots"]);
    await look("b", "Work Trench", ["coat", "top1", "bottom1", "boots"]);
    await look("c", "Cozy Knit", ["top2", "bottom2", "boots"]);
    await look("d", "Sparkle", ["top3", "bottom3", "boots"]);
    for (const [n, ids] of [[-1, ["coat", "top4", "bottom4", "boots"]], [-2, ["top5", "bottom5", "boots"]], [-8, ["top6", "bottom6"]]]) await db.wears.add({ id: `w${n}`, date: day(n), itemIds: ids, createdAt: 1 });
  });
  await page.reload();
  const nav = width >= 768 ? 'nav[aria-label="Main"] button' : 'nav[aria-label="Main (phone)"] button';
  await page.waitForSelector(nav);
  await page.evaluate((nav) => [...document.querySelectorAll(nav)].find((b) => b.textContent === "Plan").click(), nav);
  await page.waitForSelector('[data-testid="plan-weather"]');
  await page.evaluate(() => [...document.querySelectorAll("section button")].find((b) => b.textContent === "Month").click());
  await page.waitForSelector('[data-testid="month-calendar"]');
  await wait(900);
  return { page, context, state };
}

const text = (page, sel) => page.$eval(sel, (e) => e.textContent);
const count = (page, sel) => page.$$eval(sel, (x) => x.length);
const plans = (page) => page.evaluate(async () => (await import("/src/db.ts")).db.plans.toArray());
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const centre = (page, sel) => page.$eval(sel, (e) => {
  const r = e.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
});
const tile = (d) => `[data-testid="month-day"][data-date="${d}"]`;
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
  for (const [width, height] of [[1344, 900], [390, 844]]) {
    const { page, context, state } = await visit(width, height);
    const touch = width < 768;
    const tomorrow = isoDay(1);
    assert.match(await text(page, '[data-testid="day-weather"]'), /Fremont · 55°F · Rainy/);
    assert.match(await text(page, '[data-testid="snapshot-streak"]'), /2/);
    assert.equal(await count(page, '[data-testid="rack-look"]'), 4);
    assert.ok(await noSideScroll(page), `no sideways scroll at ${width}`);

    // what a phone shows before any scrolling
    if (shots && touch) await page.screenshot({ path: `${shots}/month-${width}-first.png` });

    // drag a look from the rack onto tomorrow
    await page.$eval(tile(tomorrow), (e) => e.scrollIntoView({ block: "center" }));
    if (touch) await page.$eval('[data-testid="rack"]', (e) => e.scrollIntoView({ block: "end" }));
    const from = await centre(page, '[data-testid="rack-look"][aria-label*="Rain Chic"]');
    const to = await centre(page, tile(tomorrow));
    if (touch) {
      // calendar and rack are both on screen: hold, then drag
      assert.ok(to[1] > 0 && to[1] < height, `both on screen (${to[1]})`);
      const cdp = await page.createCDPSession();
      const at = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
      await at("touchStart", from);
      await wait(350);
      for (let i = 1; i <= 8; i++) await at("touchMove", [from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8]), await wait(30);
      await page.waitForSelector('[data-testid="rack-ghost"]');
      assert.equal(await page.$eval('[data-testid="rack-ghost"]', (e) => e.dataset.over), tomorrow);
      await at("touchEnd");
    } else {
      await page.mouse.move(...from);
      await page.mouse.down();
      await page.mouse.move(...to, { steps: 12 });
      await page.waitForSelector(`${tile(tomorrow)}.mc-over`);
      if (shots) await page.screenshot({ path: `${shots}/month-drag.png` });
      await page.mouse.move(...to);
      await page.mouse.up();
    }
    await page.waitForSelector(`${tile(tomorrow)}[data-planned="true"]`);
    assert.equal(await count(page, '[data-testid="rack-ghost"]'), 0);
    assert.match(await text(page, '[data-testid="day-panel"]'), /Rain Chic/);
    assert.match(await text(page, '[data-testid="drop-note"]'), /Rain Chic planned for/);
    await page.evaluate(() => [...document.querySelectorAll('[data-testid="drop-note"] button')][0].click());
    await page.waitForSelector(`${tile(tomorrow)}[data-planned="false"]`);

    // a tap on a rack look plans the selected day; a past day takes nothing
    await page.$eval(tile(tomorrow), (e) => e.click());
    await page.$eval('[data-testid="rack-look"][aria-label*="Work Trench"]', (e) => e.click());
    await page.waitForSelector(`${tile(tomorrow)}[data-planned="true"]`);
    assert.equal(await page.$eval(tile(isoDay(-1)), (e) => e.dataset.drop ?? ""), "");

    // next month: fill every empty day, a week per request
    await page.$eval('button[aria-label="Next month"]', (e) => e.click());
    await wait(300);
    const monthName = await text(page, '[data-testid="month-name"]');
    const days = Number((await text(page, '[data-testid="snapshot-planned"]')).match(/\/ (\d+)/)[1]);
    const before = (await plans(page)).length;
    const asked = state.gemini.length; // Home's Style Deck made its own request earlier
    await page.$eval('[data-testid="auto-month"]', (e) => e.click());
    await page.waitForSelector(".mc-deal", { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('[data-testid="auto-month"]').textContent.includes("Month planned"), { timeout: 60000 });
    const after = (await plans(page)).length;
    assert.ok(after - before >= days - 1, `${monthName} filled (${after - before} of ${days})`);
    assert.equal(state.gemini.length - asked, Math.ceil(days / 7), "a week per request");
    assert.match(await text(page, '[data-testid="snapshot-planned"]'), new RegExp(`${days} / ${days}`));
    await wait(2000);
    assert.ok(await noSideScroll(page));

    // the winter character and lamp stay clear of the calendar
    if (!touch) {
      const clear = await page.evaluate(() => {
        const cal = document.querySelector('[data-testid="month-calendar"]').getBoundingClientRect();
        const who = document.querySelector('[data-testid="person"]').getBoundingClientRect();
        return { cal: cal.left, who: who.right };
      });
      assert.ok(clear.who <= clear.cal + 2, `character clear of the grid (${clear.who} vs ${clear.cal})`);
    }
    await shot(page, `month-${width}`);
    assert.deepEqual(state.errors, []);
    await context.close();
    console.log(`ok  ${width}px drag, undo, tap, month fill, snapshot`);
  }
} finally {
  await browser.close();
  await server.close();
}
