// Browser check for the Settings page: the sections, the style profile and its reset. Nothing leaves this machine.
//   node e2e/settings.mjs      SHOTS=some/folder node e2e/settings.mjs   also saves screenshots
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
const saved = (page) => page.evaluate(async () => (await import("/src/db.ts")).loadSettings());
const text = (page, sel) => page.$eval(sel, (e) => e.textContent);
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const press = (page, label) => page.evaluate((label) => [...document.querySelectorAll('[data-testid="settings"] button')].find((b) => b.textContent.trim() === label || b.getAttribute("aria-label") === label).click(), label);

try {
  for (const [width, height] of [[1344, 800], [390, 844]]) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.setViewport({ width, height, hasTouch: width < 768 });
    await page.setRequestInterception(true);
    page.on("request", (r) => (new URL(r.url()).hostname === "localhost" || /^(data|blob):/.test(r.url()) ? r.continue() : r.abort()));
    await page.goto(URL_);
    await page.evaluate(() => localStorage.setItem("stylemuse.winterhint", "1"));
    await page.reload();
    const nav = width >= 768 ? 'nav[aria-label="Main"] button' : 'nav[aria-label="Main (phone)"] button';
    await page.waitForSelector(nav);
    await page.evaluate((nav) => [...document.querySelectorAll(nav)].find((b) => b.textContent === "Settings").click(), nav);
    await page.waitForSelector('[data-testid="profile"]');
    const sections = width >= 768 ? 'nav[aria-label="Settings sections"]' : '[aria-label="Settings sections (phone)"]';

    await press(page, "Womenswear");
    await press(page, "Parisian");
    await press(page, "Colours you love: add navy");
    await press(page, "Colours you love: add olive");
    await press(page, "Colours you love: remove navy");
    await press(page, "No heels");
    await page.type("#pf-budget", "under $80");
    let s = await saved(page);
    assert.deepEqual([s.profile.lens, s.profile.aesthetics, s.profile.likeColours, s.profile.comfort, s.profile.budget], ["women", ["Parisian"], "olive", ["no-heels"], "under $80"]);
    assert.match(await text(page, '[data-testid="profile-preview"]'), /Parisian.*olive.*No heels/s);
    await press(page, "Save Preferences");
    assert.match(await text(page, '[data-testid="profile-note"]'), /Saved/);
    assert.ok(await noSideScroll(page), `no sideways scroll at ${width}`);
    if (shots) {
      const view = page.viewport();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.setViewport({ ...view, height: await page.evaluate(() => document.documentElement.scrollHeight) });
      await wait(900);
      await page.screenshot({ path: `${shots}/settings-${width}.png` });
      await page.setViewport(view);
    }
    await press(page, "Reset to default");
    s = await saved(page);
    assert.deepEqual([s.profile.lens, s.profile.aesthetics, s.profile.likeColours, s.profile.budget], ["all", [], "", ""]);

    for (const [id, expect] of [["theme", /Winter.*Plain/s], ["photos", /Open photo settings/], ["tags", /Manage tags/], ["ai", /Gemini API key.*Pexels/s], ["data", /Export backup.*Delete all data/s], ["profile", /Trends for/]]) {
      await page.evaluate((sel) => document.querySelector(sel).click(), `${sections} [data-section="${id}"]`);
      assert.match(await text(page, '[data-testid="settings-panel"]'), expect);
      assert.ok(await noSideScroll(page), `${id}: no sideways scroll at ${width}`);
    }
    for (const [id, button] of [["photos", "Open photo settings"], ["tags", "Manage tags"]]) {
      await page.evaluate((sel) => document.querySelector(sel).click(), `${sections} [data-section="${id}"]`);
      await press(page, button);
      await page.waitForSelector('[data-glass="sheet"]');
      await page.evaluate(() => document.querySelector('[data-glass="backdrop"]').click());
      await page.waitForFunction(() => !document.querySelector('[data-glass="sheet"]'));
    }
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`ok  ${width}px profile, reset, every section`);
  }
} finally {
  await browser.close();
  await server.close();
}
