// Snow that collects on the tops of cards and tiles. Each card gets a small canvas of its own that lives *in the page*
// (not on the fixed scene), so the browser scrolls snow and card together. The canvas never takes clicks.
// The snow is a row of column depths, so a snowball can take it away and falling snow can bring it back.

const LEDGES = '.card, .vs-tile, [data-testid="hero"], [data-testid="board"], [data-testid="curated-trend"]';
const FILL_SECONDS = 25;
/** Seconds for a bare patch on a tile to fill again. */
const REFILL_SECONDS = 15;
/** Columns over which a cleared patch slopes back up to full depth. */
const TAPER = 5;
/** 0 at the edge of what was rolled over, easing to 1 where the snow is untouched. */
export const slope = (columnsOut: number, taper: number) => {
  const t = Math.min(1, Math.max(0, columnsOut / (taper + 1)));
  return t * t * (3 - 2 * t);
};
export const COL = 6;
const PAD = 10;
const LOW = 30; // canvas height above the card when only snow is on it
const TALL = 280; // ...and when a snowman stands there

export interface Ledge {
  el: Element;
  canvas: HTMLCanvasElement;
  /** The card's place on screen, measured every frame. */
  left: number;
  top: number;
  width: number;
  radius: number;
  seed: number;
  born: number;
  /** Snow taken away from each column, in pixels of depth. */
  dug: Float32Array;
  host: HTMLElement;
  drawn: string;
  changes: number;
}

/** The element that moves this card differently from the page (a scrolling row, a sticky column), else the page itself. */
function hostOf(el: Element): HTMLElement {
  for (let n: Element | null = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.position === "sticky" || s.position === "fixed" || (n !== el && /auto|scroll/.test(`${s.overflowX} ${s.overflowY}`))) return n as HTMLElement;
  }
  return document.body;
}

export function createLedges() {
  const ledges = new Map<Element, Ledge>();
  let looked = -1;
  let sc = 1;
  let now = 0;

  /** Untouched depth of column i: soft lumps, thinner at the rounded corners. */
  const fresh = (l: Ledge, i: number) => {
    const x = i * COL;
    const grow = Math.min(1, (now - l.born) / FILL_SECONDS);
    const deep = (4 + 9 * grow) * Math.max(0.75, sc);
    const edge = Math.min(1, Math.max(0, Math.min(x, l.width - x)) / Math.max(8, l.radius * 0.9));
    return deep * (0.82 + 0.2 * Math.sin(x * 0.065 + l.seed) + 0.12 * Math.sin(x * 0.023 + l.seed * 3)) * (0.1 + 0.9 * Math.sin((edge * Math.PI) / 2));
  };
  const column = (l: Ledge, i: number) => Math.max(0, fresh(l, i) - l.dug[i]);
  /** Depth of snow at x, counted from the card's left edge. */
  const depth = (l: Ledge, x: number) => {
    const f = Math.max(0, Math.min(l.dug.length - 1, x / COL));
    const i = Math.min(l.dug.length - 2, Math.floor(f));
    const a = f - i;
    return column(l, i) * (1 - a) + column(l, i + 1) * a;
  };

  /** Take the snow under a ball rolling from x0 to x1. Returns how much came away (area in px²). */
  const dig = (l: Ledge, x0: number, x1: number, half: number) => {
    let area = 0;
    const from = Math.max(0, Math.floor((Math.min(x0, x1) - half) / COL));
    const to = Math.min(l.dug.length - 1, Math.ceil((Math.max(x0, x1) + half) / COL));
    for (let i = Math.max(0, from - TAPER); i <= Math.min(l.dug.length - 1, to + TAPER); i++) {
      const keep = slope(i < from ? from - i : i > to ? i - to : 0, TAPER);
      const h = column(l, i) - fresh(l, i) * keep;
      if (h <= 0.3) continue;
      l.dug[i] += h;
      area += h * COL;
      l.changes++;
    }
    return area;
  };

  /** Snow from a burst ball, put back where it fell. */
  const add = (l: Ledge, x: number, amt: number, spread: number) => {
    const n = Math.max(1, Math.round(spread / COL));
    for (let k = -n; k <= n; k++) {
      const i = Math.round(x / COL) + k;
      if (i < 0 || i >= l.dug.length) continue;
      l.dug[i] = Math.max(0, l.dug[i] - amt * (1 - Math.abs(k) / (n + 1)));
      l.changes++;
    }
  };

  const drop = (l: Ledge) => {
    l.canvas.remove();
    ledges.delete(l.el);
  };

  function look(H: number) {
    for (const el of document.querySelectorAll(LEDGES)) {
      if (ledges.has(el) || el.closest("[data-glass=sheet]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 60 || r.top > H * 3) continue;
      const host = hostOf(el);
      if (host !== document.body) {
        const s = getComputedStyle(host);
        if (s.position === "static") host.style.position = "relative";
      }
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      canvas.dataset.snow = "ledge";
      canvas.style.cssText = "position:absolute;pointer-events:none;z-index:30;left:0;top:0;margin:0";
      host.appendChild(canvas);
      const radius = Math.min(32, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
      ledges.set(el, { el, canvas, host, radius, left: r.left, top: r.top, width: r.width, seed: Math.random() * 9, born: now, dug: new Float32Array(Math.ceil(r.width / COL) + 2), drawn: "", changes: 0 });
    }
  }

  /** Measure every card and keep its canvas sitting on top of it. `tall` = something stands on this ledge. */
  function sync(time: number, dt: number, H: number, scale: number, tall: (l: Ledge) => boolean) {
    now = time;
    sc = scale;
    // the page changes rarely: look for new cards twice a second
    if (looked < 0 || time - looked > 0.5) {
      look(H);
      looked = time;
    }
    for (const l of [...ledges.values()]) {
      const r = l.el.getBoundingClientRect();
      if (!l.el.isConnected || r.width < 60) {
        drop(l);
        continue;
      }
      if (Math.abs(r.width - l.width) > 1) {
        l.width = r.width;
        l.dug = new Float32Array(Math.ceil(r.width / COL) + 2);
      }
      l.left = r.left;
      l.top = r.top;
      for (let i = 0; i < l.dug.length; i++) {
        if (l.dug[i] <= 0) continue;
        l.dug[i] = Math.max(0, l.dug[i] - (13 / REFILL_SECONDS) * dt);
        l.changes++;
      }
      // where the canvas goes, in the host's own coordinates: this does not change while the page scrolls
      let x = r.left + window.scrollX;
      let y = r.top + window.scrollY;
      if (l.host !== document.body) {
        const h = l.host.getBoundingClientRect();
        x = r.left - h.left - l.host.clientLeft + l.host.scrollLeft;
        y = r.top - h.top - l.host.clientTop + l.host.scrollTop;
      }
      const head = tall(l) ? TALL : LOW;
      const left = `${Math.round((x - PAD) * 2) / 2}px`;
      const top = `${Math.round((y - head) * 2) / 2}px`;
      if (l.canvas.style.left !== left) l.canvas.style.left = left;
      if (l.canvas.style.top !== top) l.canvas.style.top = top;
    }
  }

  /** Repaint one ledge. Coordinates given to `extra` count from the card's top-left corner. */
  function paint(l: Ledge, extra: ((c: CanvasRenderingContext2D) => void) | null) {
    const head = extra ? TALL : LOW;
    const key = `${head}|${Math.round(l.width)}|${Math.round(Math.min(1, (now - l.born) / FILL_SECONDS) * 40)}|${Math.round(l.changes / 8)}`;
    if (!extra && key === l.drawn) return;
    l.drawn = extra ? "" : key;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = l.width + PAD * 2;
    const h = head + 10;
    if (l.canvas.width !== Math.round(w * dpr) || l.canvas.height !== Math.round(h * dpr)) {
      l.canvas.width = Math.round(w * dpr);
      l.canvas.height = Math.round(h * dpr);
      l.canvas.style.width = `${w}px`;
      l.canvas.style.height = `${h}px`;
    }
    const c = l.canvas.getContext("2d")!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, l.canvas.width, l.canvas.height);
    c.setTransform(dpr, 0, 0, dpr, PAD * dpr, head * dpr);

    c.save();
    c.fillStyle = "#fff";
    c.shadowColor = "rgba(80,95,160,.35)";
    c.shadowBlur = 5;
    c.shadowOffsetY = 2;
    // one mound for each stretch that still has snow; bare stretches show the card
    const n = Math.floor(l.width / COL);
    let start = -1;
    for (let i = 0; i <= n + 1; i++) {
      const snowy = i <= n && column(l, i) > 0.6;
      if (snowy && start < 0) start = i;
      if (snowy || start < 0) continue;
      const end = i - 1;
      const foot = Math.max(2, l.radius * 0.18);
      const x0 = Math.max(1, start * COL - COL);
      const x1 = Math.min(l.width - 1, end * COL + COL);
      c.beginPath();
      c.moveTo(x0, foot);
      // a curve through the column tops, so no corners show
      for (let k = start; k < end; k++) c.quadraticCurveTo(k * COL, 2 - column(l, k), (k + 0.5) * COL, 2 - (column(l, k) + column(l, k + 1)) / 2);
      c.quadraticCurveTo(end * COL, 2 - column(l, end), x1, foot);
      c.quadraticCurveTo(((start + end) / 2) * COL, 3.5, x0, foot);
      c.fill();
      start = -1;
    }
    c.restore();
    extra?.(c);
  }

  return {
    sync,
    paint,
    dig,
    add,
    depth,
    all: () => [...ledges.values()],
    has: (l: Ledge) => ledges.get(l.el) === l,
    /** The ledge whose snow is under this point on screen, if any. */
    snowAt(x: number, y: number) {
      for (const l of ledges.values()) {
        const lx = x - l.left;
        if (lx < 0 || lx > l.width || y > l.top + 8) continue;
        const h = depth(l, lx);
        if (h > 2 && y >= l.top - h - 10) return l;
      }
      return null;
    },
    destroy() {
      for (const l of [...ledges.values()]) drop(l);
    },
  };
}
