// The winter scene's physics and drawing: snow in three depths, a soft drift along the bottom, snowballs you roll, carry and throw,
// balls that stack into snowmen, splats, and the ball the person under the lamp throws back. Plain canvas, no libraries.

import { createLedges } from "./ledges";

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
}
interface Stack {
  id: number;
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

const COL = 6;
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
  const hAt = (x: number) => {
    const f = Math.max(0, x) / COL;
    const i = Math.max(0, Math.min(heights.length - 2, Math.floor(f)));
    const a = Math.min(1, f - i);
    return heights[i] * (1 - a) + heights[i + 1] * a;
  };
  const gY = (x: number) => L.surfaceY + 8 * L.sc - hAt(x);
  const addH = (x: number, amt: number, spread: number) => {
    const c = Math.round(x / COL);
    const n = Math.max(1, Math.round(spread / COL));
    for (let k = -n; k <= n; k++) {
      const i = c + k;
      if (i < 0 || i >= heights.length) continue;
      heights[i] = Math.max(0, Math.min(22 * L.sc, heights[i] + amt * (1 - Math.abs(k) / (n + 1))));
    }
  };

  const makeBall = (x: number, y: number, r: number): Ball => {
    let b = Array.from({ length: 30 }, () => 0.955 + Math.random() * 0.09);
    b = b.map((v, i) => (v * 2 + b[(i + 1) % 30] + b[(i + 29) % 30]) / 4);
    return { x, y, r, vx: 0, vy: 0, rot: Math.random() * 6, spin: 0, bumps: b, thrown: false };
  };

  /** Put a stack's balls in place: biggest at the bottom, each nestled into the one below. */
  const arrange = (s: Stack) => {
    s.balls.sort((a, b) => b.r - a.r);
    let y = 0;
    s.balls.forEach((b, i) => {
      y = i === 0 ? gY(s.x) - b.r * 0.9 : y - (s.balls[i - 1].r + b.r) * 0.8;
      b.x = s.x;
      b.y = y;
    });
  };
  const newStack = (b: Ball, x: number) => {
    b.thrown = false;
    b.vx = b.vy = 0;
    const s: Stack = { id: nextId++, x: Math.max(b.r, Math.min(L.W - b.r, x)), balls: [b], age: 9 };
    stacks.push(s);
    arrange(s);
    if (stacks.length > MAX_STACKS) {
      const old = stacks.find((o) => o.balls.length === 1 && o !== s);
      if (old) {
        splat(old.x, old.balls[0].y, old.balls[0].r);
        stacks = stacks.filter((o) => o !== old);
      }
    }
  };
  const topOf = (s: Stack) => s.balls[s.balls.length - 1];
  const stackFor = (b: Ball) =>
    stacks.find((s) => s.balls.length < MAX_STACK && !settles.some((q) => q.stack === s) && Math.abs(b.x - s.x) < topOf(s).r * 0.85 + b.r * 0.55);
  const settle = (ball: Ball, stack: Stack) => settles.push({ ball, stack, from: { x: ball.x, y: ball.y }, t: 0 });

  function splat(x: number, y: number, r: number) {
    const n = Math.min(70, Math.round(14 + r * 1.1));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (40 + Math.random() * 330) * (0.55 + r / (60 * L.sc));
      parts.push({ x: x + Math.cos(a) * r * 0.3, y: y + Math.sin(a) * r * 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 130, r: 1 + Math.pow(Math.random(), 2) * r * 0.24, life: 0, max: 0.6 + Math.random() * 1.1 });
    }
    if (y > L.surfaceY - 40 * L.sc) addH(x, r * 0.25, r * 1.3);
  }

  const seed = () => {
    heights = new Float32Array(Math.ceil(L.W / COL) + 3);
    for (let i = 0; i < heights.length; i++) heights[i] = (7 + Math.sin(i * 0.11) * 4 + Math.sin(i * 0.037 + 2) * 3) * L.sc;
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
    for (const b of [...flying]) {
      b.vy += GRAV * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.spin * dt;
      const done = () => (flying = flying.filter((o) => o !== b));
      if (b.thrown && opts.hitPerson?.(b.x, b.y, b.r)) {
        splat(b.x, b.y, b.r * 0.8);
        done();
        continue;
      }
      const hit = stacks.find((s) => s.balls.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < (o.r + b.r) * 0.75));
      if (hit && b.thrown) {
        // a thrown ball bursts on a snowman and knocks its top off
        splat(b.x, b.y, b.r);
        if (hit.balls.length > 1) {
          const off = hit.balls.pop()!;
          off.vx = b.vx * 0.2;
          off.vy = -220;
          off.spin = b.vx / 90;
          flying.push(off);
          hit.age = 9;
        } else {
          splat(hit.x, hit.balls[0].y, hit.balls[0].r);
          stacks = stacks.filter((s) => s !== hit);
        }
        done();
        continue;
      }
      if (!b.thrown && b.vy > 0) {
        const s = stackFor(b);
        if (s && b.y + b.r >= topOf(s).y - topOf(s).r * 0.7) {
          settle(b, s);
          done();
          continue;
        }
      }
      if (b.y + b.r * 0.9 >= gY(b.x) && b.vy > 0) {
        if (b.thrown || b.vy > 950) splat(b.x, gY(b.x) - 4, b.r);
        else newStack(b, b.x);
        done();
      } else if (b.x < -120 || b.x > L.W + 120) done();
    }
    for (const q of [...settles]) {
      q.t += dt / 0.3;
      const k = Math.min(1, q.t);
      const top = topOf(q.stack);
      const ty = top.y - (top.r + q.ball.r) * 0.8;
      q.ball.x = q.from.x + (q.stack.x - q.from.x) * k;
      q.ball.y = q.from.y + (ty - q.from.y) * k - Math.sin(k * Math.PI) * 40 * L.sc;
      if (k >= 1) {
        q.stack.balls.push(q.ball);
        q.stack.age = 0;
        arrange(q.stack);
        settles = settles.filter((o) => o !== q);
        splat(q.stack.x, q.ball.y + q.ball.r * 0.8, 6 * L.sc);
        if (q.stack.balls.length === MAX_STACK) opts.onSnowman?.();
      }
    }
    for (const s of stacks) s.age += dt;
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
    if (held && onGround(held)) held.r = Math.min(maxR(), held.r + 4 * L.sc * dt);
  }

  const onGround = (b: Ball) => b.y + b.r >= gY(b.x) - 18 * L.sc;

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

  function shadow(c: CanvasRenderingContext2D, x: number, r: number) {
    c.fillStyle = "rgba(78,90,150,.2)";
    c.beginPath();
    c.ellipse(x + r * 0.18, gY(x) + 1, r * 1.05, r * 0.2, 0, 0, 6.2832);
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
    if (s.balls.length < 2) return;
    const head = topOf(s);
    const body = s.balls[s.balls.length - 2];
    const u = head.r;
    const full = s.balls.length === MAX_STACK;
    const look = Math.max(-1, Math.min(1, (pointer.x - head.x) / 300));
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
    const g = c.createLinearGradient(0, base - 22 * L.sc, 0, L.surfaceY + L.groundH);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.5, "#eef2fd");
    g.addColorStop(1, "#c3cdec");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, L.H);
    for (let i = 0; i < heights.length; i++) c.lineTo(i * COL, base - heights[i]);
    c.lineTo(L.W + COL, L.H);
    c.fill();
    // warm pool under the lamp
    const px = L.lampX + 102 * L.sc;
    c.save();
    c.translate(px, base);
    c.scale(1, 0.2);
    const pool = c.createRadialGradient(0, 0, 0, 0, 0, 150 * L.sc);
    pool.addColorStop(0, "rgba(255,205,110,.65)");
    pool.addColorStop(1, "rgba(255,205,110,0)");
    c.fillStyle = pool;
    c.beginPath();
    c.arc(0, 0, 150 * L.sc, 0, 6.2832);
    c.fill();
    c.restore();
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
    snowLedges(c, time, L.W, L.H, L.sc);
    for (const s of stacks) {
      shadow(c, s.x, s.balls[0].r);
      for (const b of s.balls) drawBall(c, b);
      dress(c, s);
    }
    for (const q of settles) drawBall(c, q.ball);
    for (const b of flying) drawBall(c, b);
    if (held) {
      if (onGround(held)) shadow(c, held.x, held.r);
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

  const find = (x: number, y: number) => [...stacks].reverse().find((s) => s.balls.some((b) => Math.hypot(b.x - x, b.y - y) <= b.r + 6));

  size();
  seed();
  raf = requestAnimationFrame(loop);

  return {
    resize(next) {
      const changed = next.W !== L.W;
      L = next;
      if (changed) seed();
      for (const s of stacks) {
        s.x = Math.min(s.x, L.W - s.balls[0].r);
        arrange(s);
      }
      size();
    },
    overBall: (x, y) => !!find(x, y),
    grab(x, y) {
      pointer = { x, y };
      const s = find(x, y);
      if (s) {
        held = s.balls.pop()!;
        settles = settles.filter((q) => q.stack !== s);
        if (s.balls.length === 0) stacks = stacks.filter((o) => o !== s);
        else s.age = 9;
      } else if (y >= L.surfaceY - 24 * L.sc) {
        const r = 10 * L.sc;
        held = makeBall(x, gY(x) - r, r);
      } else return false;
      held.x = x;
      held.y = Math.min(y, gY(x) - held.r * 0.9);
      trail = [{ x, y, t: performance.now() }];
      return true;
    },
    move(x, y) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      pointer = { x, y };
      if (!held) return;
      const now = performance.now();
      trail = [...trail.filter((p) => now - p.t < 90), { x, y, t: now }];
      const rolling = onGround(held) && y >= gY(x) - held.r * 2;
      held.x = x;
      held.y = Math.min(y, gY(x) - held.r * 0.9);
      if (rolling) {
        held.r = Math.min(maxR(), held.r + Math.hypot(dx, dy) * 0.085);
        held.rot += dx / Math.max(8, held.r);
        addH(x, -Math.abs(dx) * 0.03, held.r);
      }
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
      if (s && b.y + b.r > topOf(s).y - topOf(s).r - 60 * L.sc) return void settle(b, s);
      if (onGround(b)) return newStack(b, b.x);
      Object.assign(b, { vx: vx * 0.4, vy: vy * 0.4, thrown: false, spin: vx / 120 });
      flying.push(b);
    },
    holding: () => !!held,
    lob(x, y) {
      lobs.push({ from: { x, y }, to: { x: Math.max(L.W * 0.2, Math.min(L.W * 0.8, pointer.x > 0 ? pointer.x : L.W / 2)), y: L.H * (0.3 + Math.random() * 0.3) }, t: 0 });
    },
    destroy() {
      cancelAnimationFrame(raf);
    },
  };
}
