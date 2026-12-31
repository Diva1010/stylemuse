// Browser check for the avatar in Home's top tile. Nothing leaves this machine.
//   node e2e/avatar.mjs
//   SHOTS=some/folder node e2e/avatar.mjs   also saves screenshots
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

const server = await createServer({ server: { port: 5201 }, logLevel: "error" });
await server.listen();
const URL_ = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const shots = process.env.SHOTS;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const avatar = (page) => page.$eval('[data-testid="avatar-stage"] [data-testid="avatar"]', (e) => ({ look: e.dataset.look, body: e.dataset.body, pose: e.dataset.pose }));
/** The pictures on show have really loaded. */
const drawn = (page) => page.$$eval('[data-testid="avatar-stage"] [data-testid="avatar"] > div img', (x) => x.length === 2 && x.every((i) => i.naturalWidth > 100));
const centre = (page, sel) => page.$eval(sel, (e) => {
  const r = e.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
});

try {
  for (const [width, height] of [[1344, 900], [390, 844]]) {
    const touch = width < 768;
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width, height, hasTouch: touch });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setRequestInterception(true);
    page.on("request", (r) => {
      const u = new URL(r.url());
      return u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.protocol === "data:" || u.protocol === "blob:" ? r.continue() : r.abort();
    });
    await page.evaluateOnNewDocument(() => localStorage.setItem("stylemuse.winterhint", "1"));
    await page.goto(URL_);
    await page.evaluate(async () => {
      const { db } = await import("/src/db.ts");
      const c = document.createElement("canvas");
      c.width = c.height = 100;
      c.getContext("2d").fillRect(20, 10, 60, 80);
      const blob = await new Promise((r) => c.toBlob(r));
      await db.items.add({ id: "a", name: "Top", category: "top", subcategory: "", colours: [], pattern: "", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: blob, thumb: blob, createdAt: 1, updatedAt: 1 });
    });
    await page.reload();
    await page.waitForSelector('[data-testid="avatar"]');
    await wait(900);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `no sideways scroll at ${width}`);
    assert.equal((await avatar(page)).look, "everyday");
    assert.ok(await drawn(page), "both poses loaded");
    await page.waitForFunction(() => document.querySelector('[data-testid="avatar-stage"] [data-testid="avatar"]').dataset.pose === "wave", { timeout: 12000 });
    if (shots) await page.screenshot({ path: `${shots}/avatar-home-${width}.png` });

    // a tap changes the outfit
    await page.$eval('[data-testid="avatar-bubble"]', (e) => e.click());
    assert.equal((await avatar(page)).look, "work");

    // every outfit in turn
    if (shots && !touch) {
      for (const look of ["casual", "dress", "luxury", "everyday"]) {
        await page.$eval('[data-testid="avatar-bubble"]', (b) => b.click());
        await wait(900);
        assert.equal((await avatar(page)).look, look);
        await (await page.$('[data-testid="avatar-stage"]')).screenshot({ path: `${shots}/avatar-look-${look}.png` });
      }
      await page.$eval('[data-testid="avatar-bubble"]', (b) => b.click());
    }

    // drag a vibe card onto the avatar
    const card = '[data-testid="vibe-row"] [data-focus="weekend"]';
    await page.$eval(card, (e) => e.scrollIntoView({ block: "end" }));
    if (touch) await page.evaluate(() => window.scrollBy(0, 160));
    await wait(400);
    const from = await centre(page, card);
    const drag = async (target) => {
      if (!touch) {
        await page.mouse.move(...from);
        await page.mouse.down();
        await page.mouse.move(from[0], from[1] - 30, { steps: 4 });
        const to = await centre(page, await target());
        await page.mouse.move(...to, { steps: 10 });
        if (shots) await page.screenshot({ path: `${shots}/avatar-drag-${width}.png` });
        return page.mouse.up();
      }
      const cdp = await page.createCDPSession();
      const at = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
      await at("touchStart", from);
      await wait(350);
      await at("touchMove", [from[0], from[1] - 12]);
      await wait(100);
      const to = await centre(page, await target());
      for (let i = 1; i <= 8; i++) await at("touchMove", [from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8]), await wait(30);
      if (shots) await page.screenshot({ path: `${shots}/avatar-drag-${width}.png` });
      await at("touchEnd");
    };
    // on a phone the tile is scrolled away, so a small copy floats to drop onto
    await drag(async () => ((await page.$('[data-testid="avatar-float"]')) ? '[data-testid="avatar-float"]' : '[data-testid="avatar-stage"]'));
    await wait(700);
    assert.equal((await avatar(page)).look, "casual");

    // dressed, they are the lamp person's pictures for that look
    const worn = await page.$$eval('[data-testid="avatar-stage"] [data-testid="avatar"] image', (x) => x.map((i) => i.dataset.art));
    assert.match(worn.join(" "), /character\/woman\/head\/bare\/idle.*character\/woman\/body\/casual\/idle.*casual\/wave/);
    if (shots) await (await page.$('[data-testid="avatar-stage"]')).screenshot({ path: `${shots}/avatar-dressed-${width}.png` });

    // skin tone: tried on the preview, kept only on Save, and worn by every picture
    const press = (words) => page.evaluate((words) => [...document.querySelectorAll('[data-testid="avatar-editor"] button')].find((b) => (b.getAttribute("aria-label") ?? b.textContent).startsWith(words)).click(), words);
    const open = () => page.$eval('[data-testid="avatar-edit"]', (e) => e.click());
    const tone = () => page.$eval('[data-testid="avatar-stage"] [data-testid="avatar"]', (e) => e.dataset.tone);
    /** How light the mid-forehead is on the first picture on show. */
    const forehead = () => page.$eval('[data-testid="avatar-stage"] [data-testid="avatar"] img', async (img) => {
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const d = g.getImageData(Math.round(c.width / 2) - 8, Math.round(c.height * 0.105), 16, 8).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      return sum / (d.length / 4) / 3;
    });
    // back to everyday clothes
    for (let i = 0; i < 5 && (await avatar(page)).look !== "everyday"; i++) await page.$eval('[data-testid="avatar-bubble"]', (b) => b.click());
    await wait(300);
    const before = await forehead();
    await open();
    await press("Deep Amber");
    await wait(900);
    if (shots) await page.screenshot({ path: `${shots}/avatar-editor-${width}.png` });
    await press("Cancel");
    assert.equal(await tone(), "original");
    // every option can be chosen; they are kept and shown again
    await open();
    const chosen = ["Deep Amber", "Textured Braids", "Auburn hair", "Forest Green", "Chill"];
    for (const c of chosen) await press(c);
    const pressed = () => page.$$eval('[data-testid="avatar-editor"] [aria-pressed="true"]', (x) => x.map((b) => b.getAttribute("aria-label")));
    assert.deepEqual(await pressed(), chosen);
    assert.equal((await page.$$('[data-testid="hair-option"] svg')).length, 5);
    if (shots) await page.screenshot({ path: `${shots}/avatar-options-${width}.png` });
    await press("Save Avatar");
    await open();
    assert.deepEqual(await pressed(), chosen);
    await press("Cancel");
    await wait(900);
    assert.equal(await tone(), "amber");
    const after = await forehead();
    assert.ok(after < before * 0.7, `darker forehead (${before} -> ${after})`);
    await page.reload();
    await page.waitForSelector('[data-testid="avatar"]');
    await wait(1200);
    assert.equal(await tone(), "amber");
    if (shots) {
      await (await page.$('[data-testid="avatar-stage"]')).screenshot({ path: `${shots}/avatar-amber-${width}.png` });
      for (const look of ["work", "casual", "dress", "luxury"]) {
        await page.$eval('[data-testid="avatar-bubble"]', (b) => b.click());
        await wait(1200);
        await (await page.$('[data-testid="avatar-stage"]')).screenshot({ path: `${shots}/avatar-amber-${look}-${width}.png` });
      }
    }

    // "Trends for: Menswear" in the profile brings the man
    await page.evaluate(async () => {
      const { loadSettings, saveSettings } = await import("/src/db.ts");
      const s = loadSettings();
      saveSettings({ ...s, profile: { ...s.profile, lens: "men" } });
    });
    await page.reload();
    await page.waitForSelector('[data-testid="avatar"]');
    await wait(1600);
    assert.equal((await avatar(page)).body, "man");
    assert.ok(await drawn(page));
    if (shots) await page.screenshot({ path: `${shots}/avatar-man-${width}.png` });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`ok  ${width}px tap, drag onto avatar, profile picks who`);
  }
} finally {
  await browser.close();
  await server.close();
}
