// The winter scene's physics and drawing: snow in three depths, a soft drift along the bottom, snowballs you roll, carry and throw,
// balls that stack into snowmen, splats, and the ball the person under the lamp throws back. Plain canvas, no libraries.
// Snow is conserved where it matters: rolling a ball takes it off the ground (or off a tile) and packs it onto the ball.

import { COL, createLedges, slope, type Ledge } from "./ledges";

export interface Layout {
  W: number;
  H: number;
  sc: number;
  /** The top of the snow bank: things stand here. */
  surfaceY: number;
  groundH: number;
  lampX: number;
  person: { left: number; top: number; w: number; h: number };
  treeX: number;
}

export function computeLayout(W: number, H: number): Layout {
  const sc = W < 640 ? 0.62 : Math.max(0.72, Math.min(1.08, H / 900));
  const bottomOff = W < 768 ? 68 : 0; // the phone tab bar
  const groundH = 46 * sc;
  const surfaceY = H - bottomOff - groundH;
  const margin = Math.max(0, (W - 1152) / 2);
  const lampX = W < 640 ? -4 : Math.max(0, Math.min(margin - 180, 160));
  const k = 0.76 * sc;
  const person = { left: lampX + 102 * sc - 100 * k, top: surfaceY + 14 * sc - 336 * k, w: 200 * k, h: 340 * k };
  const treeX = W - Math.max(56 * sc, Math.min(margin * 0.55, 130));
  return { W, H, sc, surfaceY, groundH, lampX, person, treeX };
}

interface Ball {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  bumps: number[];
  thrown: boolean;
  /** Screen height it started falling from. */
  fell?: number;
}
/** Balls on a tile are kept relative to the tile's top-left corner, so they travel with it. */
interface Stack {
  id: number;
  on: Ledge | null;
  x: number;
  balls: Ball[];
  /** Seconds since it last changed (for the pop and the sparkle). */
  age: number;
}
interface Settle {
  ball: Ball;
  stack: Stack;
  from: { x: number; y: number };
  t: number;
}
interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  ph: number;
  z: number;
}
interface Part {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  max: number;
}
interface Lob {
  from: { x: number; y: number };
  to: { x: number; y: number };
  t: number;
}
interface Smear {
  x: number;
  y: number;
  blobs: { dx: number; dy: number; r: number; drip: number }[];
  t: number;
}

/** How much ball area a px² of swept-up snow makes. */
const PACK = 1.5;
/** Seconds for a bare track on the ground to fill again. */
const REFILL_SECONDS = 15;
/** Columns over which a track slopes back up to the untouched snow. */
const TAPER = 8;
/** The steepest a heap of loose snow stands: height difference between neighbouring columns. */
const REPOSE = 3;
/** Pixels of height a heap loses each second, so the ground does not fill up for good. */
const MELT = 0.25;
/** A ball that drops further than this onto the floor bursts. */
const BURST_DROP = 40;
const MAX_STACK = 3;
const MAX_STACKS = 9;
const THROW_SPEED = 520;
const GRAV = 1500;

export interface Engine {
  resize(L: Layout): void;
  /** Is there a ball under the pointer? */
  overBall(x: number, y: number): boolean;
  /** Pick up the ball under the pointer, or start a new one if the pointer is on the snow. */
  grab(x: number, y: number): boolean;
  move(x: number, y: number): void;
  release(): void;
  holding(): boolean;
  /** Is there snow on a tile under the pointer? */
  overTileSnow(x: number, y: number): boolean;
  /** What is where, for the browser tests. */
  peek(): { held: { r: number } | null; flying: number; stacks: { x: number; y: number; r: number; tile: boolean }[]; ground: (x: number) => number };
  /** The person throws one back, out of the screen. */
  lob(x: number, y: number): void;
  destroy(): void;
}

export function createEngine(
  back: HTMLCanvasElement,
  front: HTMLCanvasElement,
  opts: {
    reduceMotion: boolean;
    /** A flying ball reached (x, y): does it hit the person? */
    hitPerson?: (x: number, y: number, r: number) => boolean;
    onThrow?: () => void;
    onSnowman?: () => void;
  },
): Engine {
  const bctx = back.getContext("2d")!;
  const fctx = front.getContext("2d")!;
  let L: Layout = computeLayout(window.innerWidth, window.innerHeight);
  let heights = new Float32Array(0);
  /** The depth the ground started with: what is missing from it shows as a bare track. */
  let laid = new Float32Array(0);
  /** Heaps of dropped snow, on top of the ground layer. */
  let heap = new Float32Array(0);
  let flakes: Flake[] = [];
  let stacks: Stack[] = [];
  let flying: Ball[] = [];
  let settles: Settle[] = [];
  let parts: Part[] = [];
  let lobs: Lob[] = [];
  let smears: Smear[] = [];
  let held: Ball | null = null;
  let trail: { x: number; y: number; t: number }[] = [];
  let pointer = { x: -999, y: -999 };
  let raf = 0;
  let prev = 0;
  let time = 0;
  let wind = 0;
  let nextId = 1;
  const snowLedges = createLedges();

  // one soft flake picture, drawn at any size
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 32;
  {
    const c = sprite.getContext("2d")!;
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.4, "rgba(255,255,255,.92)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
  }

  const maxR = () => 60 * L.sc;
  const at = (row: Float32Array, x: number) => {
    const f = Math.max(0, x) / COL;
    const i = Math.max(0, Math.min(row.length - 2, Math.floor(f)));
    const a = Math.min(1, f - i);
    return row[i] * (1 - a) + row[i + 1] * a;
  };
  /** Depth of all the snow lying at x. */
  const hAt = (x: number) => at(heights, x) + at(heap, x);
  const floorY = () => L.surfaceY + 18 * L.sc;
  const gY = (x: number) => floorY() - hAt(x);
  const addH = (x: number, amt: number, spread: number) => {
    const c = Math.round(x / COL);
    const n = Math.max(1, Math.round(spread / COL));
    for (let k = -n; k <= n; k++) {
      const i = c + k;
      if (i < 0 || i >= heights.length) continue;
      heights[i] = Math.max(0, Math.min(32 * L.sc, heights[i] + amt * (1 - Math.abs(k) / (n + 1))));
    }
  };

  const makeBall = (x: number, y: number, r: number): Ball => {
    let b = Array.from({ length: 30 }, () => 0.955 + Math.random() * 0.09);
    b = b.map((v, i) => (v * 2 + b[(i + 1) % 30] + b[(i + 29) % 30]) / 4);
    return { x, y, r, vx: 0, vy: 0, rot: Math.random() * 6, spin: 0, bumps: b, thrown: false };
  };

  const origin = (on: Ledge | null) => (on ? { x: on.left, y: on.top } : { x: 0, y: 0 });
  /** The top of the snow at screen x, on a tile or on the ground. */
  const surface = (on: Ledge | null, x: number) => (on ? on.top - snowLedges.depth(on, x - on.left) : gY(x));

  /** Put a stack's balls in place: biggest at the bottom, each nestled into the one below. */
  const arrange = (s: Stack) => {
    s.balls.sort((a, b) => b.r - a.r);
    const o = origin(s.on);
    let y = 0;
    s.balls.forEach((b, i) => {
      y = i === 0 ? surface(s.on, o.x + s.x) - o.y - b.r * 0.9 : y - (s.balls[i - 1].r + b.r) * 0.8;
      b.x = s.x;
      b.y = y;
    });
  };
  /** Rest a ball here; `x` is on screen. */
  const newStack = (b: Ball, x: number, on: Ledge | null) => {
    b.thrown = false;
    b.vx = b.vy = 0;
    const width = on ? on.width : L.W;
    const s: Stack = { id: nextId++, on, x: Math.max(Math.min(b.r, width / 2), Math.min(width - b.r, x - origin(on).x)), balls: [b], age: 9 };
    stacks.push(s);
    arrange(s);
    if (stacks.length > MAX_STACKS) {
      const old = stacks.find((o) => o.balls.length === 1 && o !== s);
      if (old) {
        const at = origin(old.on);
        splat(at.x + old.x, at.y + old.balls[0].y, old.balls[0].r, old.on);
        stacks = stacks.filter((o) => o !== old);
      }
    }
  };
  const topOf = (s: Stack) => s.balls[s.balls.length - 1];
  const stackFor = (b: Ball) =>
    stacks.find((s) => s.balls.length < MAX_STACK && !settles.some((q) => q.stack === s) && Math.abs(b.x - origin(s.on).x - s.x) < topOf(s).r * 0.85 + b.r * 0.55);
  const settle = (ball: Ball, stack: Stack) => settles.push({ ball, stack, from: { x: ball.x, y: ball.y }, t: 0 });

  /** Heap a burst ball's snow where it landed: a rounded mound holding all of it. */
  const pile = (x: number, r: number) => {
    const area = (Math.PI * r * r) / PACK;
    const half = Math.max(COL * 2, Math.sqrt(Math.PI * area));
    const top = area / half;
    const from = Math.max(0, Math.floor((x - half) / COL));
    const to = Math.min(heap.length - 1, Math.ceil((x + half) / COL));
    for (let i = from; i <= to; i++) {
      const d = (i * COL - x) / half;
      if (Math.abs(d) >= 1) continue;
      // a little uneven, the way thrown-down snow lies
      const lump = 0.85 + Math.random() * 0.3;
      heap[i] = Math.min(90 * L.sc, heap[i] + ((top * (1 + Math.cos(Math.PI * d))) / 2) * lump);
    }
  };

  /** Burst into powder. The snow goes back to whatever it burst on. */
  function splat(x: number, y: number, r: number, on: Ledge | null = null) {
    const onGround = !on && y > L.surfaceY - 60 * L.sc;
    if (onGround) {
      pile(x, r);
      y = Math.min(y, gY(x) - 3); // the spray comes off the top of the new heap
    }
    const n = Math.min(70, Math.round(14 + r * 1.1));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (40 + Math.random() * 330) * (0.55 + r / (60 * L.sc));
      parts.push({ x: x + Math.cos(a) * r * 0.3, y: y + Math.sin(a) * r * 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 130, r: 1 + Math.pow(Math.random(), 2) * r * 0.24, life: 0, max: 0.6 + Math.random() * 1.1 });
    }
    if (on) snowLedges.add(on, x - on.left, r * 0.3, r * 1.3);
  }

  const seed = () => {
    heights = new Float32Array(Math.ceil(L.W / COL) + 3);
    for (let i = 0; i < heights.length; i++) heights[i] = (18 + Math.sin(i * 0.11) * 4 + Math.sin(i * 0.037 + 2) * 3) * L.sc;
    laid = heights.slice();
    heap = new Float32Array(heights.length);
    const n = L.W < 640 ? 90 : 210;
    flakes = Array.from({ length: n }, () => newFlake(true));
  };
  function newFlake(anywhere: boolean): Flake {
    const z = Math.random();
    const near = z > 0.95;
    return { x: Math.random() * L.W, y: anywhere ? Math.random() * L.H : -14 - Math.random() * 40, r: near ? 5 + Math.random() * 4 : 1.4 + z * 2.6, vy: near ? 80 + Math.random() * 40 : 18 + z * 55, ph: Math.random() * 6.28, z };
  }

  function update(dt: number) {
    time += dt;
    // gentle wind with the odd gust
    wind = Math.sin(time * 0.17) * 12 + Math.max(0, Math.sin(time * 0.41) - 0.8) * 260;
    if (!opts.reduceMotion) {
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.ph += dt * 1.3;
        f.x += (Math.sin(f.ph) * 14 + wind * (0.4 + f.z)) * dt;
        if (f.z <= 0.95 && f.y >= gY(f.x) - 1) {
          addH(f.x, f.r * 0.07, COL * 1.4);
          Object.assign(f, newFlake(false));
        } else if (f.y > L.H + 12) Object.assign(f, newFlake(false));
        else if (f.x < -12) f.x = L.W + 12;
        else if (f.x > L.W + 12) f.x = -12;
      }
    }
    // bare snow slumps into shape and fills back up
    let left = heights[0];
    for (let i = 1; i < heights.length - 1; i++) {
      const h = heights[i];
      let next = h + ((left + heights[i + 1]) / 2 - h) * Math.min(1, 6 * dt);
      if (next < laid[i]) next = Math.min(laid[i], next + ((18 * L.sc) / REFILL_SECONDS) * dt);
      heights[i] = next;
      left = h;
    }
    // heaps slide until no side is too steep, then slowly sink away
    for (let i = 0; i < heap.length - 1; i++) {
      const d = heap[i] - heap[i + 1];
      const over = Math.abs(d) - REPOSE;
      if (over <= 0) continue;
      const move = (Math.sign(d) * over) / 2;
      heap[i] -= move;
      heap[i + 1] += move;
    }
    for (let i = 0; i < heap.length; i++) if (heap[i] > 0) heap[i] = Math.max(0, heap[i] - MELT * dt);
    for (const b of [...flying]) {
      const bottom = b.y + b.r * 0.9;
      b.vy += GRAV * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.spin * dt;
      b.fell = Math.min(b.fell ?? b.y, b.y);
      const done = () => (flying = flying.filter((o) => o !== b));
      if (b.thrown && opts.hitPerson?.(b.x, b.y, b.r)) {
        splat(b.x, b.y, b.r * 0.8);
        done();
        continue;
      }
      const hit = stacks.find((s) => s.balls.some((o) => Math.hypot(origin(s.on).x + o.x - b.x, origin(s.on).y + o.y - b.y) < (o.r + b.r) * 0.75));
      if (hit && b.thrown) {
        // a thrown ball bursts on a snowman and knocks its top off
        splat(b.x, b.y, b.r);
        const at = origin(hit.on);
        if (hit.balls.length > 1) {
          const off = hit.balls.pop()!;
          Object.assign(off, { x: off.x + at.x, y: off.y + at.y, fell: off.y + at.y, vx: b.vx * 0.2, vy: -220, spin: b.vx / 90 });
          flying.push(off);
          hit.age = 9;
        } else {
          splat(at.x + hit.x, at.y + hit.balls[0].y, hit.balls[0].r, hit.on);
          stacks = stacks.filter((s) => s !== hit);
        }
        done();
        continue;
      }
      if (!b.thrown && b.vy > 0) {
        const s = stackFor(b);
        if (s && b.y + b.r >= origin(s.on).y + topOf(s).y - topOf(s).r * 0.7 && bottom <= origin(s.on).y + topOf(s).y) {
          settle(b, s);
          done();
          continue;
        }
        // a short drop onto a tile stays there; a long one bursts on it
        const tile = snowLedges.all().find((l) => b.x >= l.left && b.x <= l.left + l.width && bottom <= surface(l, b.x) + 2 && b.y + b.r * 0.9 >= surface(l, b.x));
        if (tile) {
          if (b.vy > 700) splat(b.x, surface(tile, b.x) - 4, b.r, tile);
          else newStack(b, b.x, tile);
          done();
          continue;
        }
      }
      if (b.y + b.r * 0.9 >= gY(b.x) && b.vy > 0) {
        if (b.thrown || b.y - b.fell > BURST_DROP) splat(b.x, gY(b.x) - 4, b.r);
        else newStack(b, b.x, null);
        done();
      } else if (b.x < -120 || b.x > L.W + 120) done();
    }
    for (const q of [...settles]) {
      q.t += dt / 0.3;
      const k = Math.min(1, q.t);
      const top = topOf(q.stack);
      const at = origin(q.stack.on);
      const ty = at.y + top.y - (top.r + q.ball.r) * 0.8;
      q.ball.x = q.from.x + (at.x + q.stack.x - q.from.x) * k;
      q.ball.y = q.from.y + (ty - q.from.y) * k - Math.sin(k * Math.PI) * 40 * L.sc;
      if (k >= 1) {
        q.ball.x -= at.x;
        q.ball.y -= at.y;
        q.stack.balls.push(q.ball);
        q.stack.age = 0;
        arrange(q.stack);
        settles = settles.filter((o) => o !== q);
        splat(at.x + q.stack.x, at.y + q.ball.y + q.ball.r * 0.8, 6 * L.sc, q.stack.on);
        if (q.stack.balls.length === MAX_STACK) opts.onSnowman?.();
      }
    }
    for (const s of stacks) {
      s.age += dt;
      if (s.on && !snowLedges.has(s.on)) {
        // its tile has gone: the balls drop to the floor
        const at = origin(s.on);
        for (const b of s.balls) flying.push(Object.assign(b, { x: b.x + at.x, y: b.y + at.y, fell: b.y + at.y, vx: (Math.random() - 0.5) * 40, vy: 0, spin: 0, thrown: false }));
        stacks = stacks.filter((o) => o !== s);
      } else arrange(s); // snow under it comes and goes
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      p.vy += 900 * dt;
      p.vx *= 1 - 1.3 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life > p.max || (p.vy > 0 && p.y >= gY(p.x))) parts.splice(i, 1);
    }
    for (const l of [...lobs]) {
      l.t += dt / 0.7;
      if (l.t >= 1) {
        smears.push({ x: l.to.x, y: l.to.y, t: 0, blobs: Array.from({ length: 26 }, (_, i) => ({ dx: (Math.random() - 0.5) * (i < 8 ? 50 : 150) * L.sc, dy: (Math.random() - 0.5) * (i < 8 ? 40 : 120) * L.sc, r: (i < 8 ? 24 + Math.random() * 20 : 3 + Math.random() * 14) * L.sc, drip: Math.random() * 30 })) });
        lobs = lobs.filter((o) => o !== l);
      }
    }
    for (const m of smears) m.t += dt;
    smears = smears.filter((m) => m.t < 2.6);
  }

  /** What the held ball rests on: a tile or the ground when it is down at the snow, else nothing (it is in the air). */
  function support(x: number, y: number, r: number): { on: Ledge | null } | null {
    for (const l of snowLedges.all()) {
      const top = surface(l, x);
      if (x >= l.left && x <= l.left + l.width && y >= top - r * 2 - 6 && y <= l.top + 16) return { on: l };
    }
    return y >= gY(x) - r * 2 - 6 ? { on: null } : null;
  }

  /** Sweep up the snow between two screen positions. Returns the area gathered. */
  function gather(on: Ledge | null, x0: number, x1: number, r: number) {
    const half = Math.max(COL / 2, r * 0.45);
    if (on) return snowLedges.dig(on, x0 - on.left, x1 - on.left, half);
    let area = 0;
    const from = Math.max(0, Math.floor((Math.min(x0, x1) - half) / COL));
    const to = Math.min(heights.length - 1, Math.ceil((Math.max(x0, x1) + half) / COL));
    for (let i = from - TAPER; i <= to + TAPER; i++) {
      if (i < 0 || i >= heights.length) continue;
      // the track has long, rounded sides
      const keep = slope(i < from ? from - i : i > to ? i - to : 0, TAPER);
      // a heap is picked up first, then the snow under it
      const loose = heap[i] * (1 - keep);
      heap[i] -= loose;
      const taken = Math.max(0, heights[i] - (laid[i] ?? 0) * keep);
      area += (taken + loose) * COL;
      heights[i] -= taken;
    }
    return area;
  }
  const grow = (b: Ball, area: number) => (b.r = Math.min(maxR(), Math.sqrt(b.r * b.r + (area * PACK) / Math.PI)));

  // ---------- drawing ----------
  function drawBall(c: CanvasRenderingContext2D, b: Ball) {
    c.save();
    c.translate(b.x, b.y);
    c.beginPath();
    const n = b.bumps.length;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2 + b.rot;
      const r = b.r * b.bumps[i % n];
      c[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    }
    const g = c.createRadialGradient(-b.r * 0.38, -b.r * 0.45, b.r * 0.05, -b.r * 0.1, -b.r * 0.1, b.r * 1.2);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.5, "#f1f5ff");
    g.addColorStop(0.82, "#c6d3f0");
    g.addColorStop(1, "#98a8d6");
    c.fillStyle = g;
    c.fill();
    c.clip();
    // warm light from the lamp side, and grainy snow that turns as it rolls
    const warm = c.createRadialGradient(-b.r, -b.r * 0.2, 0, -b.r, -b.r * 0.2, b.r * 1.3);
    warm.addColorStop(0, "rgba(255,214,140,.38)");
    warm.addColorStop(1, "rgba(255,214,140,0)");
    c.fillStyle = warm;
    c.fillRect(-b.r, -b.r, b.r * 2, b.r * 2);
    const grains = Math.min(46, Math.round(b.r));
    for (let i = 0; i < grains; i++) {
      const a = i * 2.4 + b.rot;
      const d = Math.sqrt((i + 0.5) / grains) * b.r * 0.92;
      c.fillStyle = i % 3 ? "rgba(255,255,255,.8)" : "rgba(143,162,210,.28)";
      c.beginPath();
      c.arc(Math.cos(a) * d, Math.sin(a) * d, b.r * 0.035 + 0.5, 0, 6.2832);
      c.fill();
    }
    c.restore();
  }

  function shadow(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
    c.fillStyle = "rgba(78,90,150,.2)";
    c.beginPath();
    c.ellipse(x + r * 0.18, y + 1, r * 1.05, r * 0.2, 0, 0, 6.2832);
    c.fill();
  }

  function eye(c: CanvasRenderingContext2D, x: number, y: number, r: number, shut: boolean) {
    if (shut) {
      c.strokeStyle = "#1b1420";
      c.lineWidth = r * 0.6;
      c.beginPath();
      c.moveTo(x - r, y);
      c.lineTo(x + r, y);
      c.stroke();
      return;
    }
    c.fillStyle = "#1b1420";
    c.beginPath();
    c.arc(x, y, r, 0, 6.2832);
    c.fill();
    c.fillStyle = "rgba(255,255,255,.9)";
    c.beginPath();
    c.arc(x - r * 0.3, y - r * 0.35, r * 0.34, 0, 6.2832);
    c.fill();
  }

  function dress(c: CanvasRenderingContext2D, s: Stack) {
    const at = origin(s.on);
    if (s.balls.length < 2) return;
    const head = topOf(s);
    const body = s.balls[s.balls.length - 2];
    const u = head.r;
    const full = s.balls.length === MAX_STACK;
    const look = Math.max(-1, Math.min(1, (pointer.x - at.x - head.x) / 300));
    const hx = head.x + look * u * 0.14;
    c.lineCap = "round";
    // stick arms, which wave when it is new
    const wave = Math.sin(time * 9) * Math.max(0, 1 - s.age / 2.5) * 0.35;
    for (const side of [-1, 1]) {
      c.save();
      c.translate(body.x + side * body.r * 0.85, body.y - body.r * 0.15);
      c.rotate(side * (-0.5 + (side > 0 ? wave : -wave) * 1.6));
      c.strokeStyle = "#6a4730";
      c.lineWidth = Math.max(2, u * 0.13);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(side * u * 1.35, -u * 0.12);
      c.moveTo(side * u * 0.85, -u * 0.08);
      c.lineTo(side * u * 1.2, -u * 0.45);
      c.moveTo(side * u * 1.0, -u * 0.09);
      c.lineTo(side * u * 1.4, u * 0.2);
      c.stroke();
      c.restore();
    }
    const shut = (time + s.id * 1.7) % 4.2 < 0.14;
    eye(c, hx - u * 0.3, head.y - u * 0.18, u * 0.12, shut);
    eye(c, hx + u * 0.3, head.y - u * 0.18, u * 0.12, shut);
    for (let i = -2; i <= 2; i++) eye(c, hx + i * u * 0.17, head.y + u * (0.46 - Math.abs(i) * 0.06), u * 0.055, false);
    // carrot
    const tip = hx + (look < 0 ? -1 : 1) * u * (0.55 + Math.abs(look) * 0.25);
    const cg = c.createLinearGradient(0, head.y, 0, head.y + u * 0.26);
    cg.addColorStop(0, "#ffb057");
    cg.addColorStop(1, "#d8621c");
    c.fillStyle = cg;
    c.beginPath();
    c.moveTo(hx, head.y - u * 0.02);
    c.quadraticCurveTo((hx + tip) / 2, head.y + u * 0.02, tip, head.y + u * 0.16);
    c.quadraticCurveTo(hx, head.y + u * 0.28, hx, head.y + u * 0.22);
    c.closePath();
    c.fill();
    if (!full) return;
    const red = c.createLinearGradient(head.x - u, 0, head.x + u, 0);
    red.addColorStop(0, "#e0485a");
    red.addColorStop(1, "#8f1730");
    c.strokeStyle = red;
    c.lineWidth = u * 0.34;
    c.beginPath();
    c.arc(head.x, head.y + u * 0.1, u * 0.92, Math.PI * 0.16, Math.PI * 0.84);
    c.stroke();
    c.save();
    c.translate(head.x + u * 0.42, head.y + u * 0.88);
    c.rotate(-0.12 + Math.sin(time * 2 + s.id) * 0.1 + wind * 0.002);
    c.fillStyle = red;
    c.beginPath();
    c.roundRect(-u * 0.16, 0, u * 0.32, u * 1.1, u * 0.08);
    c.fill();
    c.restore();
    for (let i = -1; i <= 1; i++) eye(c, body.x, body.y + i * body.r * 0.34, body.r * 0.085, false);
    const hat = c.createLinearGradient(head.x - u * 0.7, 0, head.x + u * 0.7, 0);
    hat.addColorStop(0, "#564d68");
    hat.addColorStop(1, "#1a1424");
    c.fillStyle = hat;
    c.save();
    c.translate(head.x, head.y - u * 0.82);
    c.rotate(-0.1);
    c.beginPath();
    c.roundRect(-u * 0.52, -u * 0.82, u * 1.04, u * 0.9, u * 0.1);
    c.fill();
    c.beginPath();
    c.ellipse(0, u * 0.06, u * 0.9, u * 0.17, 0, 0, 6.2832);
    c.fill();
    c.fillStyle = "#b8344f";
    c.fillRect(-u * 0.52, -u * 0.2, u * 1.04, u * 0.18);
    c.restore();
    if (s.age < 1.8) {
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + s.age;
        const d = head.r * 1.6 + s.age * 50;
        const k = Math.max(0, 1 - s.age / 1.8) * (4 + (i % 3) * 2) * L.sc;
        const px = body.x + Math.cos(a) * d;
        const py = body.y - head.r + Math.sin(a) * d * 0.8;
        c.fillStyle = "#ffd76a";
        c.beginPath();
        c.moveTo(px, py - k * 2);
        c.quadraticCurveTo(px, py, px + k * 2, py);
        c.quadraticCurveTo(px, py, px, py + k * 2);
        c.quadraticCurveTo(px, py, px - k * 2, py);
        c.quadraticCurveTo(px, py, px, py - k * 2);
        c.fill();
      }
    }
  }

  /** A smooth line through one point per column, so the snow has no corners. */
  function curve(c: CanvasRenderingContext2D, y: (i: number) => number, backwards = false) {
    const n = heights.length;
    const at = (k: number) => (backwards ? n - 1 - k : k);
    for (let k = 1; k < n - 1; k++) {
      const i = at(k);
      const j = at(k + 1);
      c.quadraticCurveTo(i * COL, y(i), ((i + j) / 2) * COL, (y(i) + y(j)) / 2);
    }
    c.lineTo(at(n - 1) * COL, y(at(n - 1)));
  }

  /** Dropped snow: a smooth heap, shaded so it stands out from the ground. */
  function drawHeaps(c: CanvasRenderingContext2D) {
    const ground = (i: number) => floorY() - heights[i];
    for (let i = 0; i < heap.length; i++) {
      if (heap[i] <= 0.5) continue;
      let end = i;
      while (end + 1 < heap.length && heap[end + 1] > 0.5) end++;
      const a = Math.max(0, i - 1);
      const b = Math.min(heap.length - 1, end + 1);
      let tall = 0;
      for (let k = a; k <= b; k++) tall = Math.max(tall, heap[k]);
      const top = (k: number) => ground(k) - heap[k];
      const fill = c.createLinearGradient(0, ground(a) - tall, 0, ground(a) + 6);
      fill.addColorStop(0, "#ffffff");
      fill.addColorStop(1, "#dbe2f7");
      c.fillStyle = fill;
      c.strokeStyle = "rgba(128,140,196,.55)";
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(a * COL, ground(a));
      for (let k = a + 1; k < b; k++) c.quadraticCurveTo(k * COL, top(k), (k + 0.5) * COL, (top(k) + top(k + 1)) / 2);
      c.lineTo(b * COL, ground(b));
      c.stroke();
      for (let k = b - 1; k >= a; k--) c.lineTo(k * COL, ground(k) + 2);
      c.fill();
      i = end;
    }
  }

  function drawBack() {
    const c = bctx;
    c.clearRect(0, 0, L.W, L.H);
    const base = L.surfaceY + 8 * L.sc;
    // a far drift for depth
    c.fillStyle = "#cfd6f1";
    c.beginPath();
    c.moveTo(0, L.H);
    for (let x = 0; x <= L.W + 20; x += 20) c.lineTo(x, base - (30 + Math.sin(x * 0.006) * 16 + Math.sin(x * 0.017 + 1) * 6) * L.sc);
    c.lineTo(L.W, L.H);
    c.fill();
    // the near snow bank
    const g = c.createLinearGradient(0, floorY() - 26 * L.sc, 0, L.surfaceY + L.groundH);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.5, "#eef2fd");
    g.addColorStop(1, "#c3cdec");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, L.H);
    c.lineTo(0, floorY() - heights[0]);
    curve(c, (i) => floorY() - heights[i]);
    c.lineTo(L.W + COL, L.H);
    c.fill();
    // where snow has been rolled away, the frozen ground shows through
    const gone = (i: number) => Math.max(0, (laid[i] ?? 0) - heights[i]);
    c.fillStyle = "rgba(128,126,176,.5)";
    c.beginPath();
    c.moveTo(0, floorY() - heights[0]);
    curve(c, (i) => floorY() - heights[i]);
    const under = (i: number) => floorY() - heights[i] + Math.min(10 * L.sc, gone(i) * 0.7);
    c.lineTo((heights.length - 1) * COL, under(heights.length - 1));
    curve(c, under, true);
    c.fill();
    drawHeaps(c);
    // glints in the snow
    for (let i = 0; i < L.W / 45; i++) {
      const a = Math.max(0, Math.sin(time * 1.7 + i * 12.9));
      if (a < 0.85) continue;
      c.fillStyle = `rgba(255,255,255,${(a - 0.85) * 6})`;
      c.fillRect((i * 97.3) % L.W, base + ((i * 31) % 26) * L.sc, 2.4, 2.4);
    }
  }

  function drawFront() {
    const c = fctx;
    c.clearRect(0, 0, L.W, L.H);
    const stand = (c: CanvasRenderingContext2D, s: Stack) => {
      shadow(c, s.x, surface(s.on, origin(s.on).x + s.x) - origin(s.on).y, s.balls[0].r);
      for (const b of s.balls) drawBall(c, b);
      dress(c, s);
    };
    // things on tiles are painted in the tile's own canvas, which scrolls with the page
    for (const l of snowLedges.all()) {
      const here = stacks.filter((s) => s.on === l);
      snowLedges.paint(l, here.length ? (lc) => here.forEach((s) => stand(lc, s)) : null);
    }
    for (const s of stacks) if (!s.on) stand(c, s);
    for (const q of settles) drawBall(c, q.ball);
    for (const b of flying) drawBall(c, b);
    if (held) {
      const under = support(held.x, held.y + held.r * 0.9, held.r);
      if (under) shadow(c, held.x, surface(under.on, held.x), held.r);
      drawBall(c, held);
    }
    c.fillStyle = "#fff";
    c.strokeStyle = "rgba(150,170,220,.6)";
    c.lineWidth = 0.7;
    for (const p of parts) {
      c.globalAlpha = Math.max(0, 1 - p.life / p.max);
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, 6.2832);
      c.fill();
      c.stroke();
    }
    c.globalAlpha = 1;
    if (!opts.reduceMotion) {
      for (const f of flakes) {
        c.globalAlpha = f.z > 0.95 ? 0.5 : 0.55 + f.z * 0.45;
        c.drawImage(sprite, f.x - f.r * 1.4, f.y - f.r * 1.4, f.r * 2.8, f.r * 2.8);
      }
      c.globalAlpha = 1;
    }
    for (const l of lobs) {
      const k = l.t;
      const x = l.from.x + (l.to.x - l.from.x) * k;
      const y = l.from.y + (l.to.y - l.from.y) * k - Math.sin(k * Math.PI) * 110 * L.sc;
      drawBall(c, { x, y, r: (9 + k * k * 46) * L.sc, vx: 0, vy: 0, rot: k * 7, spin: 0, bumps: Array.from({ length: 30 }, (_, i) => 1 + Math.sin(i * 1.3) * 0.02), thrown: true });
    }
    for (const m of smears) {
      c.globalAlpha = Math.max(0, Math.min(0.94, (2.6 - m.t) / 1.4));
      for (const b of m.blobs) {
        const y = m.y + b.dy + Math.min(1, m.t / 2) * b.drip;
        const g = c.createRadialGradient(m.x + b.dx - b.r * 0.3, y - b.r * 0.3, 0, m.x + b.dx, y, b.r);
        g.addColorStop(0, "#fff");
        g.addColorStop(0.75, "#eef3ff");
        g.addColorStop(1, "rgba(190,205,240,.25)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(m.x + b.dx, y, b.r, 0, 6.2832);
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }

  function loop(ts: number) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) {
      prev = 0;
      return;
    }
    const dt = prev ? Math.min(0.033, (ts - prev) / 1000) : 0.016;
    prev = ts;
    snowLedges.sync(time, dt, L.H, L.sc, (l) => stacks.some((s) => s.on === l));
    update(dt);
    drawBack();
    drawFront();
  }

  function size() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const cv of [back, front]) {
      cv.width = Math.round(L.W * dpr);
      cv.height = Math.round(L.H * dpr);
      cv.style.width = `${L.W}px`;
      cv.style.height = `${L.H}px`;
    }
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const find = (x: number, y: number) => [...stacks].reverse().find((s) => s.balls.some((b) => Math.hypot(origin(s.on).x + b.x - x, origin(s.on).y + b.y - y) <= b.r + 6));

  size();
  seed();
  raf = requestAnimationFrame(loop);

  return {
    resize(next) {
      const changed = next.W !== L.W;
      L = next;
      if (changed) seed();
      for (const s of stacks) {
        if (!s.on) s.x = Math.min(s.x, L.W - s.balls[0].r);
        arrange(s);
      }
      size();
    },
    overBall: (x, y) => !!find(x, y),
    overTileSnow: (x, y) => !!snowLedges.snowAt(x, y),
    grab(x, y) {
      pointer = { x, y };
      const s = find(x, y);
      let on: Ledge | null = null;
      if (s) {
        const at = origin(s.on);
        const b = s.balls.pop()!;
        held = Object.assign(b, { x: b.x + at.x, y: b.y + at.y });
        on = s.on;
        settles = settles.filter((q) => q.stack !== s);
        if (s.balls.length === 0) stacks = stacks.filter((o) => o !== s);
        else s.age = 9;
      } else {
        on = snowLedges.snowAt(x, y);
        // a new ball is a handful of the snow that is there: none, no ball
        if (!on && (y < L.surfaceY - 24 * L.sc || hAt(x) < 3 * L.sc)) return false;
        const r = (on ? 7 : 10) * L.sc;
        held = makeBall(x, surface(on, x) - r, r);
        gather(on, x, x, r);
      }
      held.x = x;
      held.y = Math.min(y, surface(on, x) - held.r * 0.9);
      trail = [{ x, y, t: performance.now() }];
      return true;
    },
    move(x, y) {
      const from = pointer.x;
      pointer = { x, y };
      if (!held) return;
      const now = performance.now();
      trail = [...trail.filter((p) => now - p.t < 90), { x, y, t: now }];
      const under = support(x, y, held.r);
      held.x = x;
      // rolling: the snow it passes over leaves the ground and joins the ball
      if (under && from !== x) {
        grow(held, gather(under.on, from, x, held.r));
        held.rot += (x - from) / Math.max(8, held.r);
      }
      held.y = under ? Math.min(y, surface(under.on, x) - held.r * 0.9) : Math.min(y, gY(x) - held.r * 0.9);
    },
    release() {
      const b = held;
      held = null;
      if (!b) return;
      const now = performance.now();
      const first = trail.find((p) => now - p.t < 110);
      const last = trail[trail.length - 1];
      let vx = 0;
      let vy = 0;
      if (first && last && last !== first && now - last.t < 80) {
        const dt = Math.max(0.016, (last.t - first.t) / 1000);
        vx = (last.x - first.x) / dt;
        vy = (last.y - first.y) / dt;
      }
      const speed = Math.hypot(vx, vy);
      if (speed > THROW_SPEED) {
        const k = Math.min(1, 2100 / speed);
        Object.assign(b, { vx: vx * k, vy: vy * k - 90, thrown: true, spin: vx / 90 });
        flying.push(b);
        opts.onThrow?.();
        return;
      }
      const s = stackFor(b);
      if (s) {
        const top = origin(s.on).y + topOf(s).y - topOf(s).r;
        if (b.y + b.r > top - 60 * L.sc && b.y < top + 2 * topOf(s).r + b.r) return void settle(b, s);
      }
      const under = support(b.x, b.y + b.r * 0.9, b.r);
      if (under && b.y + b.r * 0.9 >= surface(under.on, b.x) - 14 * L.sc) return newStack(b, b.x, under.on);
      Object.assign(b, { vx: vx * 0.4, vy: vy * 0.4, thrown: false, spin: vx / 120, fell: b.y });
      flying.push(b);
    },
    holding: () => !!held,
    peek: () => ({
      held: held && { r: held.r },
      flying: flying.length,
      stacks: stacks.map((s) => ({ x: origin(s.on).x + s.x, y: origin(s.on).y + s.balls[0].y, r: s.balls[0].r, tile: !!s.on })),
      ground: hAt,
    }),
    lob(x, y) {
      lobs.push({ from: { x, y }, to: { x: Math.max(L.W * 0.2, Math.min(L.W * 0.8, pointer.x > 0 ? pointer.x : L.W / 2)), y: L.H * (0.3 + Math.random() * 0.3) }, t: 0 });
    },
    destroy() {
      cancelAnimationFrame(raf);
      snowLedges.destroy();
    },
  };
}
