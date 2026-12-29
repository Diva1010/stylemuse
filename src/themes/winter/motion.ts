// The numbers behind the picture person's movement: a spring, the shape of the outfit-change hop, and the burst that hides
// the swap. All in the person's 200 x 340 drawing space and in seconds.

export interface Spring {
  x: number;
  v: number;
}

/** Ease `s` towards `target`. Small fixed steps, so a slow frame cannot make it overshoot wildly. */
export function spring(s: Spring, target: number, dt: number, stiffness = 170, damping = 24): number {
  for (let left = dt; left > 0; left -= 1 / 120) {
    const h = Math.min(left, 1 / 120);
    s.v += (stiffness * (target - s.x) - damping * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
}

export const CHANGE_SECONDS = 1.1;
export const FADE_SECONDS = 0.25;

const arc = (from: number, to: number, k: number) => (k > from && k < to ? Math.sin(((k - from) / (to - from)) * Math.PI) : 0);

/** Crouch, a small hop, land. `k` runs 0 to 1. The squash is slight: never near narrower than 90% of normal. */
export function changeMotion(k: number): { hop: number; sx: number; sy: number } {
  const crouch = arc(0, 0.18, k);
  const air = arc(0.18, 0.8, k);
  const land = arc(0.8, 1, k);
  return {
    hop: 14 * air,
    sx: 1 + 0.04 * crouch - 0.025 * air + 0.03 * land,
    sy: 1 - 0.05 * crouch + 0.025 * air - 0.04 * land,
  };
}

const ease = (x: number) => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

/** How solid the snow cloud is, `t` seconds into a change: full from before the swap (0.55 s) until the cross-fade is done. */
export const burstCover = (t: number) => ease((t - 0.38) / 0.14) * (1 - ease((t - 0.81) / 0.19));
