// Which pictures make up the person, and the few rules for moving them. The pictures are built by scripts/art/ into
// public/art/: a head layer drawn behind and a body layer drawn in front, on one shared layout.
import type { Look } from "../wear";

export type Body = "winter" | "casual";
export type Hat = "beanie" | "bare";
export const FRAMES = ["idle", "blink", "look-left", "look-right"] as const;
export type Frame = (typeof FRAMES)[number];

/** Looks with a body picture of their own. Add one here once its picture exists. */
const BODIES: Partial<Record<Look, Body>> = { casual: "casual" };

/** No look is the everyday winter outfit. A look without a picture yet wears the casual one, never the drawn character. */
export function outfitFor(look: Look | null): { body: Body; hat: Hat } {
  if (!look) return { body: "winter", hat: "beanie" };
  return { body: BODIES[look] ?? "casual", hat: "bare" };
}

// only one picture person so far; every profile gets them
const ROOT = "art/character/woman";
export const bodyUrl = (body: Body, base = import.meta.env.BASE_URL) => `${base}${ROOT}/body/${body}/idle.webp`;
export const headUrl = (hat: Hat, frame: Frame, base = import.meta.env.BASE_URL) => `${base}${ROOT}/head/${hat}/${frame}.webp`;

export function outfitUrls(look: Look | null, base = import.meta.env.BASE_URL): string[] {
  const o = outfitFor(look);
  return [bodyUrl(o.body, base), ...FRAMES.map((f) => headUrl(o.hat, f, base))];
}

// Layout in the person's own 200 x 340 drawing space (the body picture is 600 x 1020).
export const HEAD_BOX = { x: 20, y: -50, width: 160, height: 200 };
export const NECK = { x: 100, y: 83.3 };
export const FEET = 335;
export const MOUTH = { x: 101, y: 74 };

/** The head picture hides a neck joint: any further than this and slivers open up. */
export const MAX_TILT = 3;
export const clampTilt = (deg: number) => Math.max(-MAX_TILT, Math.min(MAX_TILT, deg));

/** Which way the eyes go for a pointer this far (drawing units) to the side. It takes less to look back than to look away. */
export function gazeFrame(dx: number, now: Frame): Frame {
  const side: Frame = dx < 0 ? "look-left" : "look-right";
  return Math.abs(dx) > (now === side ? 40 : 60) ? side : "idle";
}

/** Does a snowball of this padding touch the person at (x, y)? */
export function hitsPicture(x: number, y: number, pad: number): boolean {
  const head = Math.hypot(x - 100, y - 55) < 46 + pad;
  const body = x > 55 - pad && x < 145 + pad && y > 85 && y < FEET;
  return head || body;
}
