// Snow that collects on the tops of cards and tiles. It is painted on the front canvas (which never takes clicks),
// following each card's place on screen, and deepens for as long as the card stays on the page.

const LEDGES = '.card, .vs-tile, [data-testid="hero"], [data-testid="board"], [data-testid="curated-trend"]';
const FILL_SECONDS = 25;

export function createLedges() {
  const since = new WeakMap<Element, { at: number; radius: number; scroller: Element | null; seed: number }>();
  let found: Element[] = [];
  let looked = -1;

  return function draw(c: CanvasRenderingContext2D, time: number, W: number, H: number, sc: number) {
    // the page changes rarely: look for cards twice a second, measure them every frame
    if (looked < 0 || time - looked > 0.5) {
      found = [...document.querySelectorAll(LEDGES)];
      looked = time;
    }
    for (const el of found) {
      const r = el.getBoundingClientRect();
      if (r.width < 60 || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
      let s = since.get(el);
      if (!s) {
        let scroller = el.parentElement;
        while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowX)) scroller = scroller.parentElement;
        const radius = Math.min(32, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
        since.set(el, (s = { at: time, radius, scroller, seed: Math.random() * 9 }));
      }
      const deep = (4 + 9 * Math.min(1, (time - s.at) / FILL_SECONDS)) * Math.max(0.75, sc);
      c.save();
      if (s.scroller) {
        // cards scrolled out of a sideways row keep their snow with them
        const v = s.scroller.getBoundingClientRect();
        c.beginPath();
        c.rect(v.left, 0, v.width, H);
        c.clip();
      }
      const left = r.left + s.radius * 0.3;
      const right = r.right - s.radius * 0.3;
      const foot = r.top + Math.max(3, s.radius * 0.22);
      const steps = Math.max(4, Math.round((right - left) / 26));
      const step = (right - left) / steps;
      const crest = (i: number) => r.top - deep * (0.72 + 0.2 * Math.sin(i * 1.7 + s.seed) + 0.12 * Math.sin(i * 0.6 + s.seed * 3));
      c.beginPath();
      c.moveTo(left, foot);
      c.quadraticCurveTo(left - 2, crest(0), left + step / 2, crest(0.5));
      for (let i = 1; i < steps - 1; i++) c.quadraticCurveTo(left + step * i, crest(i), left + step * (i + 0.5), crest(i + 0.5));
      c.quadraticCurveTo(right + 2, crest(steps), right, foot);
      // the underside hugs the card's top edge, sagging a little
      c.quadraticCurveTo(right - s.radius * 0.4, r.top + 2, right - s.radius, r.top + 2);
      for (let x = right - s.radius; x > left + s.radius + 30; x -= 30) c.quadraticCurveTo(x - 15, r.top + 5, x - 30, r.top + 2);
      c.quadraticCurveTo(left + s.radius * 0.4, r.top + 2, left, foot);
      c.closePath();
      c.fillStyle = "#fff";
      c.shadowColor = "rgba(80,95,160,.35)";
      c.shadowBlur = 5;
      c.shadowOffsetY = 2;
      c.fill();
      c.restore();
    }
  };
}
