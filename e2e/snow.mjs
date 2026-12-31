// Browser check for the winter snow: rolling takes it away, tile snow scrolls with the page, balls on tiles, bursting.
//   node e2e/snow.mjs          SHOTS=some/folder node e2e/snow.mjs   also saves screenshots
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
const peek = (page) => page.evaluate(() => {
  const p = window.__snow.peek();
  return { held: p.held, flying: p.flying, stacks: p.stacks };
});
const ground = (page, x) => page.evaluate((x) => window.__snow.peek().ground(x), x);
async function drag(page, from, to, { steps = 30, release = true } = {}) {
  await page.mouse.move(...from);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
    await wait(16);
  }
  await wait(200); // still, so letting go is not a throw
  if (release) await page.mouse.up();
}

try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(URL_);
  await page.evaluate(() => localStorage.setItem("stylemuse.winterhint", "1"));
  await page.reload();
  await page.waitForSelector('canvas[data-snow="ledge"]');
  // the empty Insights page is one card with open ground below it
  await page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Main"] button')].find((b) => b.textContent === "Insights").click());
  await page.waitForSelector('[data-testid="insights-empty"]');
  await wait(1500);

  // rolling on the ground: the snow leaves the ground and the ball grows by it
  const y = 775;
  assert.ok((await ground(page, 1000)) > 8, "snow lies on the ground");
  await drag(page, [900, y], [1100, y], { release: false });
  const rolled = (await peek(page)).held.r;
  assert.ok(rolled > 25, `grew while rolling (${rolled})`);
  assert.ok((await ground(page, 1000)) < 1, "the snow it rolled over is gone");
  // back over the bare track: nothing left to pick up
  for (let x = 1100; x >= 940; x -= 10) await page.mouse.move(x, y), await wait(16);
  assert.ok((await peek(page)).held.r - rolled < 4, "no more growth on bare ground");
  await wait(200);
  await page.mouse.up();
  assert.equal((await peek(page)).stacks.length, 1, "set down on the ground, it stays");
  if (shots) await page.screenshot({ path: `${shots}/snow-rolled.png` });
  // the track has no cliffs, and fills back up within a quarter of a minute
  const profile = () => page.evaluate(() => Array.from({ length: 80 }, (_, i) => window.__snow.peek().ground(800 + i * 6)));
  const steepest = Math.max(...(await profile()).map((h, i, a) => (i ? Math.abs(h - a[i - 1]) : 0)));
  assert.ok(steepest < 5, `soft edges (steepest step ${steepest.toFixed(1)}px per 6px)`);
  await wait(16000);
  assert.ok(Math.min(...(await profile())) > 8, "the snow is back");

  // a tile's snow is part of the page: after a scroll it is already in place, with no script having run
  const offset = () =>
    page.evaluate(() => {
      const gaps = () => {
        const tops = [...document.querySelectorAll('canvas[data-snow="ledge"]')].map((c) => c.getBoundingClientRect());
        return [...document.querySelectorAll(".card")].map((el) => el.getBoundingClientRect()).filter((r) => r.width >= 60).map((r) => Math.min(...tops.map((t) => Math.abs(t.bottom - 10 - r.top) + Math.abs(t.left + 10 - r.left))));
      };
      window.scrollTo(0, 0);
      const before = Math.max(...gaps());
      window.scrollTo(0, 300);
      const after = Math.max(...gaps()); // same task as the scroll: no frame in between
      const moved = window.scrollY;
      window.scrollTo(0, 0);
      return { before, after, moved };
    });
  await page.evaluate(() => (document.querySelector(".app-shell").style.paddingBottom = "900px"));
  await wait(700);
  const o = await offset();
  assert.ok(o.moved > 100, "the page scrolled");
  assert.ok(o.before < 2 && o.after < 2, `snow sits on its tile, also straight after scrolling (${JSON.stringify(o)})`);

  // roll a ball on a tile
  const tile = await page.evaluate(() => {
    const r = [...document.querySelectorAll(".card")].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 250 && r.top > 90 && r.top < 500)[0];
    return r && { x: r.left, y: r.top, w: r.width };
  });
  assert.ok(tile, "a tile to play on");
  await drag(page, [tile.x + 40, tile.y - 4], [tile.x + 200, tile.y - 4]);
  let p = await peek(page);
  const onTile = p.stacks.find((s) => s.tile);
  assert.ok(onTile, "a ball rests on the tile");
  assert.ok(onTile.r > 12, `it gathered the tile's snow (${onTile.r})`);
  if (shots) await page.screenshot({ path: `${shots}/snow-tile.png` });
  await page.evaluate(() => window.scrollTo(0, 60));
  await wait(150);
  const scrolled = (await peek(page)).stacks.find((s) => s.tile);
  assert.ok(Math.abs(scrolled.y - (onTile.y - 60)) < 3, "the ball scrolls with its tile");
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(150);

  const flat = await ground(page, 1230);
  // carry it off the tile and let go: it falls and bursts on the floor
  const count = (await peek(page)).stacks.length;
  await drag(page, [onTile.x, onTile.y], [1230, 300]);
  await page.waitForFunction(() => window.__snow.peek().flying === 0, { timeout: 4000 });
  p = await peek(page);
  assert.equal(p.stacks.length, count - 1, "it burst: nothing left of it");
  assert.ok(!p.stacks.some((s) => s.tile));
  // and its snow is heaped where it landed
  const heaped = await ground(page, 1230);
  assert.ok(heaped - flat > 4, `a pile is left (${flat.toFixed(1)} -> ${heaped.toFixed(1)})`);
  if (shots) await page.screenshot({ path: `${shots}/snow-pile.png` });
  // a big one dropped from high up leaves a proper heap, with no cliffs
  await drag(page, [520, 775], [760, 775], { release: false });
  for (let i = 1; i <= 20; i++) await page.mouse.move(760 + i * 5, 775 - i * 20), await wait(16);
  await wait(200);
  await page.mouse.up();
  await page.waitForFunction(() => window.__snow.peek().flying === 0, { timeout: 4000 });
  await wait(900);
  const around = await page.evaluate(() => Array.from({ length: 60 }, (_, i) => window.__snow.peek().ground(680 + i * 6)));
  assert.ok(Math.max(...around) > 30, `a heap stands there (${Math.max(...around).toFixed(0)}px)`);
  assert.ok(Math.max(...around.map((h, i) => (i ? Math.abs(h - around[i - 1]) : 0))) < 9);
  assert.equal(await page.$('[data-strand]'), null, "no string lights");
  if (shots) await page.screenshot({ path: `${shots}/snow-heap.png` });

  // the robin, startled by a throw, flies to the top of the fir, faces left, and comes back
  const robin = () => page.$eval('[data-testid="robin"]', (e) => {
    const r = e.getBoundingClientRect();
    return { phase: e.dataset.phase, facing: e.dataset.facing, x: r.x + r.width / 2, y: r.bottom };
  });
  const home = await robin();
  assert.deepEqual([home.phase, home.facing], ["lamp", "right"]);
  await page.mouse.move(700, 775);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(700 + i * 60, 775 - i * 45), await wait(12);
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('[data-testid="robin"]').dataset.phase === "to-tree");
  await wait(1200);
  if (shots) await page.screenshot({ path: `${shots}/robin-flying.png` });
  await page.waitForFunction(() => document.querySelector('[data-testid="robin"]').dataset.phase === "tree", { timeout: 4000 });
  await wait(300);
  const perched = await robin();
  assert.equal(perched.facing, "left");
  assert.ok(perched.x > 1100 && perched.y > 500, `on the fir (${perched.x}, ${perched.y})`);
  if (shots) await page.screenshot({ path: `${shots}/robin-tree.png` });
  await page.waitForFunction(() => document.querySelector('[data-testid="robin"]').dataset.phase === "lamp", { timeout: 10000 });
  const back = await robin();
  assert.ok(back.facing === "right" && Math.abs(back.x - home.x) < 3 && Math.abs(back.y - home.y) < 3, "back on the lamp");

  // Home: Trending now has its tile, and a dragged vibe card carries the item pictures
  await page.evaluate(async () => {
    const { db } = await import("/src/db.ts");
    const c = document.createElement("canvas");
    c.width = c.height = 60;
    c.getContext("2d").fillRect(10, 10, 40, 40);
    const blob = await new Promise((r) => c.toBlob(r));
    for (const [id, category] of [["t", "top"], ["b", "bottom"], ["s", "shoes"]])
      await db.items.add({ id, name: id, category, subcategory: "", colours: [], pattern: "", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: blob, thumb: blob, createdAt: 1, updatedAt: 1 });
  });
  await page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Main"] button')].find((b) => b.textContent === "Home").click());
  await page.waitForSelector('[data-testid="trends"].card');
  await wait(1200);
  await page.$eval('[data-testid="vibe-row"]', (e) => e.scrollIntoView({ block: "center" }));
  const card = await page.$eval('[data-testid="vibe-row"] button', (b) => {
    const r = b.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  });
  await page.mouse.move(...card);
  await page.mouse.down();
  await page.mouse.move(card[0] - 80, card[1] + 40, { steps: 6 });
  await page.waitForSelector('[data-testid="wear-ghost"] img');
  await wait(400);
  assert.ok(await page.$$eval('[data-testid="wear-ghost"] img', (imgs) => imgs.every((i) => i.src.includes("/art/items/") && i.naturalWidth > 0)));
  if (shots) await page.screenshot({ path: `${shots}/ghost.png` });
  await page.keyboard.press("Escape");
  await page.mouse.move(5, 5);
  await page.mouse.up();
  await page.$eval('[data-testid="trends"]', (e) => e.scrollIntoView({ block: "center" }));
  await wait(1500);
  if (shots) await page.screenshot({ path: `${shots}/trends.png` });

  assert.deepEqual(errors, []);
  console.log("ok  snow: rolled away, scrolls with tiles, snowball on a tile, bursts on the floor");
} finally {
  await browser.close();
  await server.close();
}
