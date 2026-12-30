// Browser check for the Walk-In Closet (room and rail), at desktop and phone width, for all three picture sets.
//   node e2e/closet.mjs
//   SHOTS=some/folder node e2e/closet.mjs   also saves a screenshot of each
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

// drawn stand-ins for the person's own photos
const WARDROBE = [
  ["outerwear", "coat", "#b08a5e", 16],
  ["outerwear", "suit", "#33415c", 2],
  ["top", "blouse", "#e8d9c8", 6],
  ["bottom", "jeans", "#4f7bb5", 3],
  ["bottom", "skirt", "#a4506c", 2],
  ["dress", "midi dress", "#d98c9f", 3],
  ["shoes", "loafers", "#5a3a2a", 4],
  ["accessory", "bag", "#8b5e3c", 2],
  ["accessory", "watch", "#444444", 2],
];

async function visit(width, height, lens, { empty = false, noPictures = false, query = "", touch = false, reduced = false, wardrobe = WARDROBE } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height, hasTouch: touch, isMobile: touch });
  if (reduced) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const errors = [];
  const outside = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.protocol === "data:" || u.protocol === "blob:") return r.continue();
    if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1") {
      outside.push(r.url());
      return r.abort();
    }
    return noPictures && u.pathname.includes("/art/closet/") ? r.abort() : r.continue();
  });
  await page.evaluateOnNewDocument(() => localStorage.setItem("stylemuse.winterhint", "1"));
  await page.goto(URL_ + query);
  await page.evaluate(
    async (lens, wardrobe) => {
      const { db, loadSettings, saveSettings } = await import("/src/db.ts");
      const s = loadSettings();
      saveSettings({ ...s, profile: { ...s.profile, lens } });
      let n = 0;
      for (const [category, subcategory, colour, many] of wardrobe) {
        for (let i = 0; i < many; i++) {
          const c = document.createElement("canvas");
          c.width = c.height = 120;
          const g = c.getContext("2d");
          g.fillStyle = colour;
          g.globalAlpha = 1 - (i % 4) * 0.1;
          if (category === "bottom") {
            g.fillRect(36, 6, 22, 108);
            g.fillRect(62, 6, 22, 108);
            g.fillRect(36, 6, 48, 22);
          } else if (category === "shoes") {
            g.beginPath();
            g.ellipse(60, 100, 54, 18, 0, 0, 7);
            g.fill();
          } else if (category === "accessory") {
            g.fillRect(22, 62, 76, 56);
            g.lineWidth = 7;
            g.strokeStyle = colour;
            g.strokeRect(40, 40, 40, 30);
          } else {
            g.fillRect(34, 4, 52, category === "top" ? 80 : 114);
            g.fillRect(12, 4, 96, 26);
          }
          const blob = await new Promise((r) => c.toBlob(r));
          const id = `i${n++}`;
          await db.items.add({ id, name: `${subcategory} ${i + 1}`, category, subcategory, colours: [], pattern: "", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: blob, thumb: blob, createdAt: n, updatedAt: n });
        }
      }
    },
    lens,
    empty ? [] : wardrobe,
  );
  await page.reload();
  await page.waitForSelector('nav[aria-label="Main"]');
  await nav(page, width, /Wardrobe/);
  await page.waitForSelector('[data-testid="closet-room"]');
  await wait(1200);
  return { page, errors, outside, context };
}

const nav = (page, width, name) =>
  page.evaluate(
    (scope, source) => [...document.querySelectorAll(scope)].find((b) => new RegExp(source).test(b.textContent)).click(),
    width >= 768 ? 'nav[aria-label="Main"] button' : 'nav[aria-label="Main (phone)"] button',
    name.source,
  );
const button = (page, text) => page.evaluate((text) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === text).click(), text);
const bays = (page) => page.$$eval('[data-testid^="bay-"]:not([data-testid="bay-piece"])', (els) => els.map((e) => e.dataset.testid.slice(4)));
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const close = async (v) => {
  assert.deepEqual(v.errors, []);
  assert.deepEqual(v.outside, [], "no requests leave the machine");
  await v.context.close();
};

const PIECE = '[data-testid="rail-piece"]';
const offsetOf = (page) => page.$eval('[data-testid="closet-rail"]', (r) => Number(r.dataset.offset));
const openSection = async (page, id) => {
  await page.$eval(`[data-section="${id}"]`, (b) => b.click());
  await page.waitForSelector(PIECE);
  await wait(400);
};
const backToRoom = async (page) => {
  await page.click('button[aria-label="Back to the room"]');
  await page.waitForSelector('[data-testid="closet-picture"]');
};
/** A point on the middle piece in view, clear of the arrows. */
const middlePiece = (page) =>
  page.$$eval(PIECE, (els) => {
    const r = document.querySelector('[data-testid="closet-rail"]').getBoundingClientRect();
    const mid = r.x + r.width / 2;
    const best = els.map((e) => ({ e, b: e.getBoundingClientRect() })).sort((a, b) => Math.abs(a.b.x + a.b.width / 2 - mid) - Math.abs(b.b.x + b.b.width / 2 - mid))[0];
    return { x: best.b.x + best.b.width / 2, y: best.b.y + best.b.height * 0.4, index: best.e.dataset.index };
  });
const editorOpen = (page) => page.waitForFunction(() => [...document.querySelectorAll("input")].some((i) => /^(coat|jeans|midi dress|loafers|blouse) /.test(i.value)));

/** Open a long section, drag it, turn a piece, open its details. */
async function rails(page, width, set) {
  const rail = await (async () => {
    await openSection(page, "coats");
    return page.$('[data-testid="closet-rail"]');
  })();
  assert.equal(await page.$eval('[data-testid="rail-picture"]', (i) => i.getAttribute("src").split("/").pop()), `${set}-rail.webp`);
  assert.ok(await page.$eval('[data-testid="rail-picture"]', (i) => i.naturalWidth > 0));
  assert.ok(await noSideScroll(page), `no horizontal scroll on the rail at ${width}`);
  assert.equal(await offsetOf(page), 0);
  await rail.scrollIntoView();
  const box = await rail.boundingBox();
  const y = box.y + box.height * 0.45;
  await page.mouse.move(box.x + box.width * 0.75, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.35, y, { steps: 8 });
  await page.mouse.up();
  await wait(700);
  assert.ok((await offsetOf(page)) > 0, "dragging moves the rail");
  assert.equal(await page.$$eval("input", (i) => i.filter((x) => /^coat /.test(x.value)).length), 0, "a drag is not a click");

  const p = await middlePiece(page);
  await page.mouse.move(p.x, p.y);
  await page.waitForSelector('[data-testid="piece-card"]');
  await wait(500);
  assert.equal(await page.$eval(`${PIECE}[data-index="${p.index}"]`, (e) => e.dataset.turned), "true", "hovering turns the piece");
  if (shots) await rail.screenshot({ path: `${shots}/rail-${set}-${width}.png` });
  await page.mouse.click(p.x, p.y);
  await editorOpen(page);
}

const SECTIONS = {
  women: ["coats", "tops", "skirts-pants", "dresses", "shoes", "bags-accessories"],
  men: ["coats", "shirts", "trousers", "suits", "shoes", "accessories"],
  all: ["coats", "tops", "bottoms", "dresses", "shoes", "bags", "accessories"],
};

try {
  for (const [width, height] of [[1280, 900], [390, 844]]) {
    for (const lens of ["women", "men", "all"]) {
      const v = await visit(width, height, lens);
      const { page } = v;
      const set = lens === "all" ? "neutral" : lens;
      assert.deepEqual(await bays(page), SECTIONS[lens]);
      assert.equal(await page.$eval('[data-testid="closet-picture"]', (i) => i.getAttribute("src").split("/").pop()), `${set}-overview-${width >= 768 ? "wide" : "tall"}.webp`);
      assert.ok(await page.$eval('[data-testid="closet-picture"]', (i) => i.naturalWidth > 0), "the picture loads");
      assert.ok(await noSideScroll(page), `no horizontal scroll at ${width}`);
      assert.equal(await page.$('[data-testid="hotspot-editor"]'), null);
      if (lens === "men") assert.ok(await page.$eval('[data-testid="closet-extras"]', (e) => e.textContent.includes("Dresses")), "a man's dresses are offered below");
      if (shots) {
        await page.setViewport({ width, height: await page.evaluate(() => document.documentElement.scrollHeight) });
        await wait(500);
        await page.screenshot({ path: `${shots}/closet-${set}-${width}.png` });
        await page.setViewport({ width, height });
        await wait(500);
      }
      await rails(page, width, set);
      await close(v);
      console.log(`ok  ${set} ${width}px`);
    }
  }

  {
    const v = await visit(1280, 900, "women", { empty: true });
    assert.ok(await v.page.evaluate(() => document.body.textContent.includes("Add your first clothes")));
    await button(v.page, "Add your first clothes");
    await v.page.waitForFunction(() => !!document.querySelector('input[type="file"]'));
    await close(v);
    const m = await visit(1280, 900, "all", { empty: true });
    assert.deepEqual(await bays(m.page), ["coats", "tops", "bottoms", "shoes", "accessories"], "neutral Dresses and Bags stay blank when empty");
    await close(m);
    console.log("ok  empty closet");
  }
  {
    const v = await visit(390, 844, "women", { noPictures: true });
    await v.page.waitForSelector('[data-testid="closet-fallback"]');
    assert.equal((await bays(v.page)).length, 6);
    await close(v);
    console.log("ok  picture missing: drawn closet");
  }
  {
    const v = await visit(1280, 900, "women");
    const { page } = v;
    await button(page, "Search & filter");
    await page.type('input[placeholder^="Search name"]', "jeans");
    await page.waitForFunction(() => !document.querySelector('[data-testid="closet-room"]') && document.querySelectorAll('[data-testid="tile-wear"]').length === 3);
    await button(page, "Back to the closet");
    await page.waitForSelector('[data-testid="closet-room"]');
    await button(page, "Grid");
    await page.waitForSelector('[data-testid="tile-wear"]');
    await nav(page, 1280, /Home/);
    await nav(page, 1280, /Wardrobe/);
    await page.waitForSelector('[data-testid="categories"]');
    assert.equal(await page.$('[data-testid="closet-room"]'), null, "the choice of view is remembered");
    await close(v);
    console.log("ok  search, filters and the remembered view");
  }
  {
    // forty-five tops and four pairs of shoes: a long rail, a shelf, keys, wheel, favourite and pin
    const v = await visit(1280, 900, "women", { wardrobe: [["top", "blouse", "#c9a0b4", 45], ["shoes", "loafers", "#5a3a2a", 4]] });
    const { page } = v;
    await openSection(page, "tops");
    const drawn = () => page.$$eval(PIECE, (e) => e.length);
    assert.ok((await drawn()) < 30, "a long rail draws only the pieces near the view");
    const src = await page.$eval(`${PIECE} img`, (i) => i.src);
    await page.focus('button[aria-label="Back to the room"]');
    await page.keyboard.press("End");
    await page.waitForFunction(() => document.activeElement?.dataset.index === "44");
    await wait(500);
    assert.equal(await page.evaluate((src) => fetch(src).then(() => "alive", () => "revoked"), src), "revoked", "a picture that left the rail is let go");
    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(() => document.activeElement?.dataset.index === "43");
    await page.keyboard.press("Enter");
    await editorOpen(page);
    await close(v);
    console.log("ok  long rail, keyboard, object URLs");

    const w = await visit(1280, 900, "women", { wardrobe: [["top", "blouse", "#c9a0b4", 20], ["shoes", "loafers", "#5a3a2a", 4]] });
    await openSection(w.page, "tops");
    const rail = await w.page.$('[data-testid="closet-rail"]');
    await rail.scrollIntoView();
    const box = await rail.boundingBox();
    await w.page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.4);
    await w.page.mouse.wheel({ deltaY: 400 });
    await wait(800);
    assert.ok((await offsetOf(w.page)) > 0, "the wheel moves the rail");
    const before = await offsetOf(w.page);
    await w.page.click('button[aria-label="Scroll the rail right"]');
    await wait(600);
    assert.ok((await offsetOf(w.page)) > before, "and so do the arrows");
    const p = await middlePiece(w.page);
    await w.page.mouse.move(p.x, p.y);
    await w.page.waitForSelector('[data-testid="piece-card"]');
    const heart = '[data-testid="piece-card"] button[aria-pressed]';
    await w.page.click(heart);
    await w.page.waitForFunction((h) => document.querySelector(h)?.getAttribute("aria-pressed") === "true", {}, heart);
    assert.equal(await w.page.evaluate(async () => (await (await import("/src/db.ts")).db.items.toArray()).filter((i) => i.favourite).length), 1);
    await button(w.page, "+ Add to outfit");
    await w.page.waitForFunction(() => document.body.textContent.includes("Styling this item"));
    await close(w);
    console.log("ok  wheel, arrows, favourite, add to outfit");

    const s = await visit(1280, 900, "women");
    await openSection(s.page, "shoes");
    const q = await middlePiece(s.page);
    await s.page.mouse.move(q.x, q.y + 40);
    await s.page.waitForSelector('[data-testid="piece-card"]');
    await wait(400);
    const transform = await s.page.$eval(`${PIECE}[data-turned="true"] span span`, (e) => e.style.transform);
    assert.ok(/translateY/.test(transform) && !/rotate/.test(transform), "shoes lift and do not turn");
    if (shots) await (await s.page.$('[data-testid="closet-rail"]')).screenshot({ path: `${shots}/rail-women-shoes.png` });
    await backToRoom(s.page);
    await close(s);
    console.log("ok  shelf pieces and back to the room");
  }
  {
    const v = await visit(390, 844, "women", { touch: true });
    const { page } = v;
    await openSection(page, "tops");
    assert.ok(await page.evaluate(() => document.body.textContent.includes("Swipe to browse")));
    await (await page.$('[data-testid="closet-rail"]')).scrollIntoView();
    const p = await middlePiece(page);
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForSelector('[data-testid="piece-card"]');
    await wait(600);
    assert.equal(await page.$$eval("input", (i) => i.filter((x) => /^blouse /.test(x.value)).length), 0, "the first tap only turns");
    const q = await page.$eval(`${PIECE}[data-turned="true"]`, (e) => {
      const b = e.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height * 0.4 };
    });
    await page.touchscreen.tap(q.x, q.y);
    await editorOpen(page);
    await close(v);
    console.log("ok  touch: tap turns, second tap opens");
  }
  {
    const v = await visit(1280, 900, "men", { reduced: true, noPictures: true });
    const { page } = v;
    await openSection(page, "coats");
    await page.waitForSelector('[data-testid="rail-fallback"]');
    assert.equal(await page.$eval(`${PIECE} span span`, (e) => e.className.includes("transition")), false, "reduced motion: no swing");
    await close(v);
    console.log("ok  reduced motion, drawn rail");
  }
  {
    const v = await visit(1280, 900, "women", { query: "?debug=hotspots" });
    const { page } = v;
    const value = () => page.$eval('[data-testid="hotspot-editor"] textarea', (t) => JSON.parse(t.value).sections.coats);
    const before = await value();
    const box = await (await page.$('[data-hotspot="coats"]')).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 56, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    await wait(200);
    const after = await value();
    assert.ok(after.x > before.x + 4 && after.y === before.y, "dragging moves the numbers");
    if (shots) await page.screenshot({ path: `${shots}/closet-hotspots.png` });
    await close(v);
    console.log("ok  hotspot editor");
  }
} finally {
  await browser.close();
  await server.close();
}
