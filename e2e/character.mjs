// Browser check for the picture person. Uses the Chrome already on this machine; set CHROME to point somewhere else.
//   npm run e2e               checks only
//   SHOTS=some/folder npm run e2e   also saves pictures of the person
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

const server = await createServer({ server: { port: 5198 }, logLevel: "error" });
await server.listen();
const URL_ = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const shots = process.env.SHOTS;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** A fresh visitor with one wardrobe item (the vibe cards need one). `block` makes matching pictures fail. */
async function visit(block) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (block) {
    await page.setRequestInterception(true);
    page.on("request", (r) => (block.test(r.url()) ? r.abort() : r.continue()));
  }
  await page.evaluateOnNewDocument(() => localStorage.setItem("stylemuse.winterhint", "1"));
  await page.goto(URL_);
  await page.evaluate(async () => {
    const { db } = await import("/src/db.ts");
    const c = document.createElement("canvas");
    c.width = c.height = 40;
    const blob = await new Promise((r) => c.toBlob(r));
    await db.items.add({ id: "a", name: "a", category: "top", subcategory: "", colours: [], pattern: "", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: blob, thumb: blob, createdAt: 1, updatedAt: 1 });
  });
  await page.reload();
  await page.waitForSelector('[data-focus="work"]');
  await wait(1200);
  return { page, errors, context };
}

/** What the person is showing now (the newest layer, once any cross-fade is over). */
const person = (page) =>
  page.evaluate(() => {
    const p = document.querySelector('[data-testid="person"]');
    const bodies = [...p.querySelectorAll('image[data-body][data-pose="idle"]')];
    const pose = [...p.querySelectorAll("image[data-pose]")].filter((b) => b.getAttribute("opacity") === "1").at(-1)?.dataset.pose;
    const frames = [...p.querySelectorAll("image[data-frame]")].filter((f) => f.getAttribute("opacity") === "1");
    return { art: p.dataset.art, body: bodies[bodies.length - 1]?.dataset.body, hat: frames.at(-1)?.dataset.hat, frame: frames.at(-1)?.dataset.frame, layers: bodies.length, pose };
  });

/** Sample until the person matches, or give up. */
async function until(page, test, ms = 9000) {
  for (let t = 0; t < ms; t += 50) {
    if (test(await person(page))) return true;
    await wait(50);
  }
  return false;
}
// the idle acts are picked at random: pin the dice to reach one of them
const ACTS = ["tilt", "glance", "wave", "sip", "smile", "idle"];
const pin = (page, act) => page.evaluate((v) => (Math.random = () => v), (ACTS.indexOf(act) + 0.5) / ACTS.length);

const centre = (page, selector) =>
  page.$eval(selector, (e) => {
    const r = e.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  });

async function drop(page, card) {
  const from = await centre(page, `[data-focus="${card}"]`);
  const to = await centre(page, '[data-testid="person"]');
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 10 });
  await page.mouse.up();
  await wait(1800);
}

const shot = async (page, name) => shots && page.screenshot({ path: `${shots}/e2e-${name}.png`, clip: { x: 0, y: 440, width: 260, height: 460 } });

try {
  {
    const { page, errors, context } = await visit();
    let p = await person(page);
    assert.deepEqual([p.art, p.body, p.hat], ["picture", "winter", "beanie"], "starts in winter clothes");
    await shot(page, "winter");

    // eyes follow the pointer
    for (const [x, frame] of [[2, "look-left"], [900, "look-right"]]) {
      await page.mouse.move(x, 620);
      let seen = false;
      for (let i = 0; i < 20 && !seen; i++) {
        await wait(60);
        seen = (await person(page)).frame === frame;
      }
      assert.ok(seen, `eyes turn: ${frame}`);
      await shot(page, frame);
    }

    // blinks by itself
    let blinked = false;
    for (let i = 0; i < 120 && !blinked; i++) {
      await wait(50);
      blinked = (await person(page)).frame === "blink";
    }
    assert.ok(blinked, "blinks");

    // the head never tilts past the cap
    let worst = 0;
    for (let i = 0; i < 60; i++) {
      await wait(100);
      const angle = await page.$$eval('[data-testid="person"] g[transform^="rotate("]', (gs) => Math.max(0, ...gs.map((g) => Math.abs(parseFloat(g.getAttribute("transform").slice(7))))));
      worst = Math.max(worst, angle);
    }
    assert.ok(worst > 0 && worst <= 3.001, `head tilt stays within 3 degrees (saw ${worst})`);

    await page.evaluate(() => (window.__random = Math.random));
    for (const act of ["wave", "sip", "smile"]) {
      await pin(page, act);
      assert.ok(await until(page, (q) => (act === "smile" ? q.frame === "smile" : q.pose === act)), `${act} shows`);
      await shot(page, act);
    }
    await page.evaluate(() => (Math.random = window.__random));

    for (const [card, looks] of [["weekend", ["casual"]], ["work", ["work"]], ["date", ["dress", "suit"]], ["aes:Quiet Luxury", ["luxury"]]]) {
      await drop(page, card);
      p = await person(page);
      assert.ok(p.art === "picture" && looks.includes(p.body) && p.hat === "bare" && p.layers === 1, `${card} puts on ${p.body}`);
      await shot(page, p.body);
    }
    await pin(page, "wave");
    assert.ok(await until(page, (q) => q.pose === "wave"), "waves in another outfit");
    await shot(page, "luxury-wave");
    await pin(page, "idle");

    // a thrown snowball sticks
    const [px, py] = await centre(page, '[data-testid="person"]');
    await page.mouse.move(1230, 870); // bare snow, right of the page's cards
    await page.mouse.down();
    for (let x = 1230; x <= 1320; x += 10) await page.mouse.move(x, 870), await wait(12);
    await page.mouse.move(px + 330, py - 40, { steps: 15 });
    await wait(150);
    for (let i = 1; i <= 5; i++) await page.mouse.move(px + 330 - i * 48, py - 40 - i * 5), await wait(12);
    await page.evaluate(() => (Math.random = () => 0.1)); // so one gets thrown back, with a laugh
    await page.mouse.up();
    assert.ok(await until(page, (q) => q.frame === "hit", 3000), "flinches when hit");
    await page.waitForSelector('[data-testid="person"] .wt-stuck', { timeout: 3000 });
    await shot(page, "hit");
    assert.ok(await until(page, (q) => q.frame === "laugh", 6000), "laughs after throwing one back");
    await shot(page, "laugh");
    await page.evaluate(() => (Math.random = window.__random));

    await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Winter clothes")).click());
    await wait(1800);
    p = await person(page);
    assert.deepEqual([p.body, p.hat], ["winter", "beanie"], "goes back to winter clothes");
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
    console.log("ok  pictures: default, eyes, blink, tilt cap, wave, sip, smile, each outfit, hit, laugh, reset");
  }
  {
    const { page, errors, context } = await visit(/art\/character\//);
    assert.equal((await person(page)).art, "drawn", "no pictures at all: the drawn person stands in");
    await drop(page, "weekend");
    assert.deepEqual(errors, []);
    await context.close();
    console.log("ok  every picture missing: drawn fallback, page works");
  }
  {
    const { page, errors, context } = await visit(/body\/casual\//);
    assert.equal((await person(page)).art, "picture");
    await drop(page, "weekend");
    assert.equal((await person(page)).art, "drawn", "a missing outfit falls back instead of showing half a person");
    assert.deepEqual(errors, []);
    await context.close();
    console.log("ok  one picture missing: falls back when it is needed");
  }
} finally {
  await browser.close();
  await server.close();
}
