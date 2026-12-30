// Browser check for the Stylist page at desktop and phone width. Photo and Gemini requests are mocked: nothing leaves this machine.
//   node e2e/stylist.mjs
//   SHOTS=some/folder node e2e/stylist.mjs   also saves a screenshot of each size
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

const TILE_WORDS = ["chic street style outfit", "casual outfit jeans and sweater", "elegant evening outfit", "sporty chic outfit", "parisian style outfit striped top beret", "date night outfit"];

/** A stand-in photograph: a flat scene with a figure and the search words, so a mocked tile is obviously a mock. */
const picture = (q) => {
  const hue = [...q].reduce((n, c) => n + c.charCodeAt(0), 0) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="hsl(${hue},35%,72%)"/><circle cx="300" cy="150" r="70" fill="hsl(${hue},30%,42%)"/><path d="M180 600 220 250h160l40 350z" fill="hsl(${hue},30%,48%)"/><text x="300" y="420" font-family="sans-serif" font-size="40" text-anchor="middle" fill="#fff">mock photo</text></svg>`;
};

/** A visitor with a small wardrobe, two saved looks and both keys set. `mode` is what the photo search does. */
async function visit(width, height, mode = "ok") {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height });
  const errors = [];
  const searches = [];
  const gemini = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.protocol === "data:" || u.protocol === "blob:") return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: cors });
    if (u.hostname === "google.serper.dev" && u.pathname === "/images") {
      const { q } = JSON.parse(r.postData());
      searches.push(q);
      if (mode === "search-fails") return r.respond({ status: 500, headers: cors, body: "no" });
      return r.respond({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ images: [{ imageUrl: `https://img.test/p.svg?q=${encodeURIComponent(q)}`, title: q }] }) });
    }
    if (u.hostname === "img.test") {
      const q = u.searchParams.get("q");
      // one picture never loads, to show the fallback
      if (mode === "ok" && q.includes("elegant")) return r.respond({ status: 404, headers: cors });
      return r.respond({ status: 200, headers: cors, contentType: "image/svg+xml", body: picture(q) });
    }
    if (u.hostname === "generativelanguage.googleapis.com") {
      gemini.push(r.postData());
      return r.respond({ status: 400, headers: cors, contentType: "application/json", body: JSON.stringify({ error: { message: "mocked stylist" } }) });
    }
    return r.abort();
  });
  await page.evaluateOnNewDocument(() => localStorage.setItem("stylemuse.winterhint", "1"));
  await page.goto(URL_);
  await page.evaluate(async () => {
    const { db } = await import("/src/db.ts");
    const { loadSettings, saveSettings } = await import("/src/db.ts");
    const s = loadSettings();
    saveSettings({ ...s, apiKey: "test-key", shopKey: "test-key", rotationDefaultOff: true, profile: { ...s.profile, lens: "women", aesthetics: ["Chic", "Parisian"] } });
    const make = async (id, category, colour, age) => {
      const c = document.createElement("canvas");
      c.width = c.height = 80;
      const g = c.getContext("2d");
      g.fillStyle = colour;
      if (category === "bottom") {
        g.fillRect(24, 8, 14, 66);
        g.fillRect(42, 8, 14, 66);
        g.fillRect(24, 8, 32, 14);
      } else {
        g.fillRect(22, 10, 36, 58);
        g.fillRect(10, 10, 60, 16);
      }
      const blob = await new Promise((r) => c.toBlob(r));
      await db.items.add({ id, name: id, category, subcategory: "", colours: [], pattern: "", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: blob, thumb: blob, createdAt: age, updatedAt: age });
    };
    await make("blazer", "outerwear", "#c2a583", 5);
    await make("jeans", "bottom", "#4f7bb5", 4);
    await make("knit", "top", "#e9dfd0", 3);
    for (const [i, id] of ["blazer", "knit", "jeans"].entries()) {
      await db.outfits.add({ id: `o${i}`, name: `Look ${i}`, aesthetic: "Chic", occasion: "", items: [{ itemId: id, role: "piece" }], whyItWorks: "", stylingInstructions: [], accessoryNote: "", optionalAdditions: [], warnings: [], saved: true, favourite: i < 2, feedback: null, notes: "", request: "", createdAt: Date.now() - (i + 2) * 86400000 });
    }
  });
  await page.reload();
  await page.waitForSelector('nav[aria-label="Main"]');
  const nav = width >= 768 ? 'nav[aria-label="Main"] button' : 'nav[aria-label="Main (phone)"] button';
  await page.evaluate((nav) => [...document.querySelectorAll(nav)].find((b) => /Stylist/.test(b.textContent)).click(), nav);
  await page.waitForSelector('[data-testid="moods"]');
  await wait(1500);
  return { page, errors, searches, gemini, context };
}

const tile = (page, name) => page.evaluateHandle((name) => [...document.querySelectorAll('[data-testid="moods"] button[aria-pressed]')].find((b) => b.textContent.includes(name)), name);
const pressed = (handle) => handle.evaluate((b) => b.getAttribute("aria-pressed"));
const photos = (page) => page.$$eval('[data-testid="vibe-photo"]', (els) => els.map((e) => e.dataset.photo));
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

try {
  for (const [width, height] of [[1280, 900], [390, 844]]) {
    const { page, errors, searches, gemini, context } = await visit(width, height);
    assert.ok(await noSideScroll(page), `no horizontal scroll at ${width}`);
    // Home's trend photos search too, so look for the tiles' own words, once each
    for (const words of TILE_WORDS) assert.equal(searches.filter((q) => q === `women's ${words}`).length, 1, `one search for "${words}"`);
    assert.deepEqual(await photos(page), ["yes", "yes", "no", "yes", "yes", "yes"], "the picture that fails keeps its fallback");

    const chic = await tile(page, "Chic");
    assert.equal(await pressed(chic), "false");
    await chic.click();
    assert.equal(await pressed(chic), "true", "a tile selects");
    await chic.click();
    assert.equal(await pressed(chic), "false", "and unselects");

    // the screenshot shows the mockup's state: two vibes and an occasion chosen
    await (await tile(page, "Parisian")).click();
    await (await tile(page, "Date Night")).click();
    await page.evaluate(() => [...document.querySelectorAll('[data-testid="refine"] button')].find((b) => b.textContent === "Dinner Date").click());
    assert.ok(await noSideScroll(page), `still no horizontal scroll at ${width}`);
    if (shots) {
      await wait(500);
      // grow the window to the page, so the fixed bottom bar and scenery sit at the bottom rather than across the middle
      await page.setViewport({ width, height: await page.evaluate(() => document.documentElement.scrollHeight) });
      await wait(500);
      await page.screenshot({ path: `${shots}/stylist-${width}.png` });
      await page.setViewport({ width, height });
    }

    // the Rotate switch: on means Soft, and Hard and the days appear
    await page.click('[role="switch"]');
    await page.waitForSelector("#rot-days");
    assert.ok(await noSideScroll(page), `no horizontal scroll at ${width} with rotation on`);
    await page.click('[role="switch"]');

    const asked = gemini.length; // Home's Style Deck makes a request of its own
    await page.click('button[aria-label="Style me"]');
    await page.waitForFunction(() => document.body.textContent.includes("mocked stylist"), { timeout: 15000 });
    assert.ok(gemini.length > asked, "Style Me starts a request");
    const before = gemini.length;
    await page.click('button[aria-label="Send"]');
    for (let t = 0; t < 100 && gemini.length === before; t++) await wait(100);
    assert.ok(gemini.length > before, "the send button does the same");
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`ok  ${width}px`);
  }

  const { page, errors, context } = await visit(1280, 900, "search-fails");
  assert.deepEqual(await photos(page), Array(6).fill("no"), "a failed search leaves every fallback");
  await (await tile(page, "Casual")).click();
  assert.equal(await pressed(await tile(page, "Casual")), "true", "and the page still works");
  assert.deepEqual(errors, []);
  await context.close();
  console.log("ok  photo search failing");
} finally {
  await browser.close();
  await server.close();
}
