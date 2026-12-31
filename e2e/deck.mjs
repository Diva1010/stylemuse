// Browser check for Today's Style Deck on Home. Weather and Gemini are mocked: nothing leaves this machine.
//   node e2e/deck.mjs
//   SHOTS=some/folder node e2e/deck.mjs   also saves screenshots
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

const server = await createServer({ server: { port: 5197 }, logLevel: "error" });
await server.listen();
const URL_ = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const shots = process.env.SHOTS;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };

const LOOKS = [
  { name: "Rain-Chic Layering", aesthetic: "Parisian chic", ids: ["coat", "knit", "jeans", "boots", "bag"] },
  { name: "Date Night Warmth", aesthetic: "Romantic", ids: ["dress", "boots", "bag"] },
  { name: "Weekend Casual", aesthetic: "Effortless", ids: ["tee", "trousers", "trainers"] },
  { name: "Remixed Layers", aesthetic: "Minimalist", ids: ["tee", "jeans", "trainers"] },
];
const reply = (looks) => ({
  candidates: [{ content: { parts: [{ text: JSON.stringify({ outfits: looks.map((l) => ({ name: l.name, aesthetic: l.aesthetic, occasion: "", items: l.ids.map((item_id) => ({ item_id, role: "" })), why_it_works: `Why ${l.name} works.`, styling_instructions: ["Tuck the front."], accessory_note: "The bag ties it together.", optional_additions: ["a silk umbrella"] })) }) }] } }],
});

async function visit(width, height, { apiKey = "test-key", wardrobe = true, fail = false, reduced = false, city = "Fremont" } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const touch = width < 768;
  await page.setViewport({ width, height, hasTouch: touch });
  if (reduced) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const state = { gemini: [], fail, rain: 80, errors: [], other: [] };
  page.on("pageerror", (e) => state.errors.push(e.message));
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.protocol === "data:" || u.protocol === "blob:") return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: cors });
    const json = (body, status = 200) => r.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    if (u.hostname === "geocoding-api.open-meteo.com") return json({ results: [{ name: u.searchParams.get("name"), latitude: 37.5, longitude: -122 }] });
    if (u.hostname === "api.open-meteo.com") return json({ daily: { time: ["a", "b", "c", "d"], temperature_2m_max: [52, 60, 60, 60], temperature_2m_min: [44, 50, 50, 50], precipitation_probability_max: [state.rain, 0, 0, 0], wind_speed_10m_max: [5, 5, 5, 5] } });
    if (u.hostname === "generativelanguage.googleapis.com") {
      const prompt = JSON.parse(r.postData()).contents[0].parts[0].text;
      state.gemini.push(prompt);
      if (state.fail) return json({ error: { message: "mocked stylist is down" } }, 400);
      return setTimeout(() => json(reply(/HOW MANY OUTFITS: 3/.test(prompt) ? LOOKS.slice(0, 3) : [LOOKS[3]])), 600);
    }
    state.other.push(u.hostname);
    return r.abort();
  });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem("stylemuse.winterhint", "1");
    window.__urls = new Set();
    const make = URL.createObjectURL.bind(URL);
    const drop = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (b) => {
      const u = make(b);
      window.__urls.add(u);
      return u;
    };
    URL.revokeObjectURL = (u) => (window.__urls.delete(u), drop(u));
  });
  await page.goto(URL_);
  await page.evaluate(async ({ apiKey, wardrobe, city }) => {
    const { db, loadSettings, saveSettings } = await import("/src/db.ts");
    const s = loadSettings();
    saveSettings({ ...s, apiKey, city, requestIntervalMs: 0, rotationDefaultOff: true, profile: { ...s.profile, lens: "women" } });
    if (!wardrobe) return;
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
    await make("coat", "Camel coat", "outerwear", "coat", "#b98d5f", { material: "wool" });
    await make("knit", "Navy sweater", "top", "top", "#27324f", { material: "knit" });
    await make("tee", "White tee", "top", "top", "#d9d4cc");
    await make("jeans", "Blue jeans", "bottom", "bottom", "#4f78ac");
    await make("trousers", "Black trousers", "bottom", "bottom", "#2d2b30");
    await make("dress", "Red dress", "dress", "dress", "#b02a3c");
    await make("boots", "Brown boots", "shoes", "shoes", "#6d422a");
    await make("trainers", "White trainers", "shoes", "shoes", "#c9c6c2");
    await make("bag", "Leather bag", "accessory", "bag", "#8a5232", { subcategory: "bag" });
    await make("scarf", "Wool scarf", "accessory", "bag", "#8b2f45", { subcategory: "scarf", material: "wool" });
  }, { apiKey, wardrobe, city });
  await page.reload();
  await page.waitForSelector('[data-testid="style-deck"]');
  return { page, context, state };
}

const has = (page, selector) => page.$(selector).then((e) => !!e);
const textOf = (page, selector) => page.$eval(selector, (e) => e.textContent);
const front = (page) => textOf(page, '[data-testid="deck-front"] h4');
const press = (page, label) => page.evaluate((label) => [...document.querySelectorAll('[data-testid="style-deck"] button, [data-testid="plan-sheet"] button, [data-testid="schedule-day"] button')].find((b) => (b.getAttribute("aria-label") ?? b.textContent.trim()) === label).click(), label);
const inDb = (page, table) => page.evaluate(async (table) => (await import("/src/db.ts")).db[table].toArray(), table);
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const goHome = async (page, width) => {
  const nav = width >= 768 ? 'nav[aria-label="Main"] button' : 'nav[aria-label="Main (phone)"] button';
  const to = (name) => page.evaluate((nav, name) => [...document.querySelectorAll(nav)].find((b) => b.textContent === name).click(), nav, name);
  await to(width >= 768 ? "My Wardrobe" : "Wardrobe");
  await wait(300);
  assert.equal(await page.evaluate(() => window.__urls.size >= 0), true);
  await to("Home");
  await page.waitForSelector('[data-testid="style-deck"]');
};

/** Drag the front card sideways, with the mouse or a finger. */
async function swipe(page, dx) {
  // on a phone the card can start below the screen
  await page.$eval('[data-testid="deck-front"]', (e) => e.scrollIntoView({ block: "center" }));
  const box = await (await page.$('[data-testid="deck-front"]')).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (page.viewport().hasTouch) {
    const t = await page.touchscreen.touchStart(x, y);
    for (let i = 1; i <= 6; i++) await t.move(x + (dx * i) / 6, y);
    await t.end();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 6 });
    await page.mouse.up();
  }
  await wait(450);
}

async function shot(page, name) {
  if (!shots) return;
  const { width, height, hasTouch } = page.viewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewport({ width, height: await page.evaluate(() => document.documentElement.scrollHeight), hasTouch });
  await wait(1200);
  await page.screenshot({ path: `${shots}/${name}.png` });
  await page.setViewport({ width, height, hasTouch });
}

/** The person under the lamp must not take clicks meant for the page. */
const sceneryNeverBlocks = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.app-shell button')]
      .filter((b) => b.offsetParent)
      .every((b) => {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return !hit || !!hit.closest(".app-shell, nav");
      }),
  );

try {
  for (const [width, height] of [[1280, 900], [390, 844]]) {
    const { page, context, state } = await visit(width, height);
    await page.waitForSelector('[data-testid="deck-skeleton"]');
    await page.waitForSelector('[data-testid="deck-front"]', { timeout: 15000 });
    assert.equal(state.gemini.length, 1, "one request for the three looks");
    assert.match(state.gemini[0], /womenswear/);
    assert.match(state.gemini[0], /high 52/);
    assert.match(await front(page), /Look 1 of 3: Rain-Chic Layering/);
    assert.ok(await noSideScroll(page), `no horizontal scroll at ${width}`);
    assert.ok(await sceneryNeverBlocks(page), "nothing from the scene sits over a button");
    assert.equal(await page.$$eval('[data-testid="deck-front"] [data-testid="deck-piece"] img', (i) => i.length), 5);
    assert.match(await textOf(page, '[data-testid="weather-check"]'), /Outer layer.*Closed shoes.*Warm pieces.*\+ Wool scarf.*Not in your wardrobe: a silk umbrella/s);
    const column = await page.$eval('[data-testid="deck-column"]', (d) => d.getBoundingClientRect().left);
    const heroRight = await page.$eval('[data-testid="hero"]', (d) => d.getBoundingClientRect().right);
    if (width >= 1024) assert.ok(column > heroRight, "the deck is beside the hero");
    else {
      const top = (sel) => page.$eval(sel, (d) => d.getBoundingClientRect().top);
      assert.ok((await top('[data-testid="hero"]')) < (await top('[data-testid="deck-column"]')) && (await top('[data-testid="deck-column"]')) < (await top('[data-testid="quick-styles"]')), "hero, deck, vibes");
    }
    await shot(page, `deck-${width}`);

    // flip, and back
    await page.click('button[aria-label="Flip for details"]');
    assert.match(await textOf(page, '[data-testid="deck-back"]'), /Why Rain-Chic Layering works.*Tuck the front.*The bag ties it together/s);
    await page.click('button[aria-label="Show the clothes"]');
    await page.click('[data-testid="deck-front"] [data-testid="deck-piece"]');
    assert.ok(await has(page, '[data-testid="deck-back"]'), "a tap on the card flips it");
    await page.click('[data-testid="deck-back"]');
    assert.ok(!(await has(page, '[data-testid="deck-back"]')));

    // swipe right saves, left skips
    assert.equal((await inDb(page, "outfits")).length, 0, "looks are not saved until asked");
    await swipe(page, width < 768 ? 160 : 220);
    assert.match(await front(page), /Look 2 of 3: Date Night Warmth/);
    assert.deepEqual((await inDb(page, "outfits")).map((o) => [o.name, o.saved]), [["Rain-Chic Layering", true]]);
    await swipe(page, width < 768 ? -160 : -220);
    assert.match(await front(page), /Look 3 of 3: Weekend Casual/);
    assert.equal((await inDb(page, "outfits")).length, 1, "a skip leaves nothing behind");
    await swipe(page, 40);
    assert.match(await front(page), /Look 3 of 3/, "a short drag springs back");
    assert.ok(!(await has(page, '[data-testid="deck-back"]')), "and is not a tap");

    // the heart toggles
    await page.click('[data-testid="deck-heart"]');
    await page.waitForFunction(() => document.querySelector('[data-testid="deck-heart"]').getAttribute("aria-pressed") === "true");
    await page.click('[data-testid="deck-heart"]');
    await page.waitForFunction(() => document.querySelector('[data-testid="deck-heart"]').getAttribute("aria-pressed") === "false");

    // add a layer from what is owned
    await press(page, "Add a layer");
    const offered = await textOf(page, '[data-testid="add-layer"]');
    assert.match(offered, /Camel coat/);
    await page.evaluate(() => [...document.querySelectorAll('[data-testid="add-layer"] li button')].find((b) => b.textContent.includes("Camel coat")).click());
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="deck-front"] [data-testid="deck-piece"]').length === 4);

    // remix replaces this look only, with today's weather
    await press(page, "Remix Look");
    await page.waitForFunction(() => document.querySelector('[data-testid="deck-front"] h4').textContent.includes("Remixed Layers"), { timeout: 15000 });
    assert.equal(state.gemini.length, 2);
    assert.match(await front(page), /Look 3 of 3/);

    // arrow keys
    await page.focus('[data-testid="deck-stage"]');
    await page.keyboard.press("ArrowRight");
    await page.waitForSelector('[data-testid="deck-done"]');
    await press(page, "Go through them again");
    await page.focus('[data-testid="deck-stage"]');
    await page.keyboard.press("ArrowLeft");
    await wait(450);
    assert.match(await front(page), /Look 2 of 3/);

    // coming back, and reloading, never asks again; photo URLs are let go
    await goHome(page, width);
    await page.waitForSelector('[data-testid="deck-front"]');
    await page.reload();
    await page.waitForSelector('[data-testid="deck-front"]');
    await wait(800);
    assert.equal(state.gemini.length, 2, "Home does not regenerate");
    assert.match(await front(page), /Look 2 of 3/, "and remembers where we were");
    const nav = width >= 768 ? 'nav[aria-label="Main"] button' : 'nav[aria-label="Main (phone)"] button';
    const live = () => page.evaluate(() => window.__urls.size);
    const onHome = await live();
    await page.evaluate((nav) => [...document.querySelectorAll(nav)].find((b) => b.textContent === "Settings").click(), nav);
    await wait(500);
    assert.ok(onHome > 0 && (await live()) === 0, `object URLs revoked (${onHome} -> ${await live()})`);
    await page.evaluate((nav) => [...document.querySelectorAll(nav)].find((b) => b.textContent === "Home").click(), nav);
    await page.waitForSelector('[data-testid="deck-front"]');

    // rain clears during the day: same deck, new ticks
    state.rain = 0;
    await page.reload();
    await page.waitForSelector('[data-testid="weather-check"] li');
    assert.doesNotMatch(await textOf(page, '[data-testid="weather-check"]'), /Closed shoes/);
    assert.equal(state.gemini.length, 2);

    // schedule for tomorrow saves the look
    await press(page, "Schedule to Calendar");
    await page.waitForSelector('[data-testid="schedule-day"]');
    await press(page, "Tomorrow");
    await page.waitForSelector('[data-testid="plan-sheet"]');
    assert.doesNotMatch(await textOf(page, '[data-testid="plan-sheet"]'), /Get AI suggestion/);
    await page.evaluate(() => [...document.querySelectorAll('[data-testid="plan-sheet"] button')].find((b) => b.textContent.startsWith("Save for")).click());
    await page.waitForSelector('[data-testid="deck-scheduled"]');
    const plans = await inDb(page, "plans");
    assert.equal(plans.length, 1);
    assert.ok((await inDb(page, "outfits")).find((o) => o.id === plans[0].outfitId)?.saved);

    // a deleted piece hides the looks that used it
    await page.evaluate(async () => (await import("/src/db.ts")).db.items.delete("dress"));
    await page.waitForSelector('[data-testid="deck-missing"]');
    assert.doesNotMatch(await front(page), /Date Night/);
    assert.match(await front(page), /of 2:/);
    assert.equal(state.gemini.length, 2, "nothing is asked for on its own");
    await press(page, "Remix");
    await page.waitForFunction(() => !document.querySelector('[data-testid="deck-missing"]'), { timeout: 15000 });
    assert.equal(state.gemini.length, 3);

    // the other tab
    await press(page, "Daily Challenge");
    await page.waitForSelector('[data-testid="challenge"]');
    await press(page, "AI Curated (3)");

    // Style Me pins the main piece and names the rest
    await page.evaluate(() => [...document.querySelectorAll('[data-testid="style-deck"] button')].find((b) => b.textContent.startsWith("Style Me")).click());
    await page.waitForSelector('[data-testid="moods"]');
    await page.waitForFunction(() => document.body.textContent.includes("Styling this item"));
    assert.match(await page.$eval('textarea[aria-label="Optional styling instructions"]', (t) => t.value), /^Keep these pieces too: /);
    assert.equal(state.gemini.length, 3, "opening the Stylist does not ask by itself");
    assert.deepEqual(state.errors, []);
    await context.close();
    console.log(`ok  ${width}px swipe, save, flip, add, remix, keys, cache, schedule, deleted item, style me`);
  }

  {
    const { page, context, state } = await visit(1100, 800);
    await page.waitForSelector('[data-testid="deck-front"]', { timeout: 15000 });
    assert.ok(await noSideScroll(page));
    assert.ok(await sceneryNeverBlocks(page));
    await shot(page, "deck-1100");
    assert.deepEqual(state.errors, []);
    await context.close();
    console.log("ok  1100px");
  }
  {
    const { page, context, state } = await visit(1280, 1400);
    await page.waitForSelector('[data-testid="deck-front"]', { timeout: 15000 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-testid="deck-column"]')).position === "sticky");
    await context.close();
    assert.deepEqual(state.errors, []);
    console.log("ok  sticky when the window is tall enough");
  }
  {
    const { page, context, state } = await visit(1280, 900, { apiKey: "" });
    await wait(1500);
    assert.match(await textOf(page, '[data-testid="style-deck"]'), /Add your Gemini key in Settings to get today's looks/);
    await press(page, "Open Settings");
    await page.waitForFunction(() => !document.querySelector('[data-testid="style-deck"]'));
    assert.equal(state.gemini.length, 0);
    await context.close();
    console.log("ok  no key: no request");
  }
  {
    const { page, context, state } = await visit(390, 844, { wardrobe: false });
    await wait(800);
    assert.match(await textOf(page, '[data-testid="style-deck"]'), /Add at least a few items first.*Add clothes/s);
    assert.equal(state.gemini.length, 0);
    await context.close();
    console.log("ok  empty wardrobe");
  }
  {
    const { page, context, state } = await visit(1280, 900, { fail: true });
    await page.waitForSelector('[data-testid="deck-error"]', { timeout: 15000 });
    assert.match(await textOf(page, '[data-testid="deck-error"]'), /mocked stylist is down/);
    const asked = state.gemini.length;
    await goHome(page, 1280);
    await page.reload();
    await page.waitForSelector('[data-testid="deck-error"]');
    await wait(1000);
    assert.equal(state.gemini.length, asked, "a failure is never retried on its own");
    state.fail = false;
    await press(page, "Retry");
    await page.waitForSelector('[data-testid="deck-front"]', { timeout: 15000 });

    // a failed remix keeps the old look and waits for Retry too
    const before = await front(page);
    state.fail = true;
    await press(page, "Remix Look");
    await page.waitForSelector('[data-testid="remix-error"]', { timeout: 15000 });
    assert.equal(await front(page), before);
    const tried = state.gemini.length;
    await wait(1000);
    assert.equal(state.gemini.length, tried);
    state.fail = false;
    await page.click('[data-testid="remix-error"] button');
    await page.waitForFunction(() => document.querySelector('[data-testid="deck-front"] h4').textContent.includes("Remixed Layers"), { timeout: 15000 });

    // pick-a-date
    await press(page, "Schedule to Calendar");
    await page.waitForSelector('[data-testid="schedule-day"] input[type="date"]');
    const date = await page.evaluate(() => {
      const d = new Date();
      d.setDate(d.getDate() + 9);
      const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const input = document.querySelector('[data-testid="schedule-day"] input[type="date"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return value;
    });
    await press(page, "Continue");
    await page.waitForSelector(`[data-testid="plan-sheet"][data-date="${date}"]`);
    await page.evaluate(() => [...document.querySelectorAll('[data-testid="plan-sheet"] button')].find((b) => b.textContent.startsWith("Save for")).click());
    await page.waitForSelector('[data-testid="deck-scheduled"]');
    assert.equal((await inDb(page, "plans"))[0].date, date);
    await context.close();
    assert.deepEqual(state.errors, []);
    console.log("ok  failure waits for Retry");
  }
  {
    const { page, context, state } = await visit(390, 844, { reduced: true, city: "" });
    await page.waitForSelector('[data-testid="deck-front"]', { timeout: 15000 });
    assert.match(await textOf(page, '[data-testid="weather-check"]'), /No forecast/);
    await swipe(page, -160);
    assert.match(await front(page), /Look 2 of 3/);
    assert.equal(await page.$eval('[data-testid="deck-front"]', (c) => c.style.transform), "", "no tilt or fling");
    await context.close();
    assert.deepEqual(state.errors, []);
    console.log("ok  reduced motion, no city");
  }
} finally {
  await browser.close();
  await server.close();
}
