// Which pictures make up the person, and the few rules for moving them. The pictures are built by scripts/art/ into
// public/art/: a head layer drawn behind and a body layer drawn in front, on one shared layout.
import type { Lens } from "../../types";
import type { Look } from "../wear";

export type Who = "woman" | "man";
/** "Trends for: Menswear" puts the man under the lamp; womenswear, gender-neutral and everything keep the woman. */
export const characterFor = (lens: Lens): Who => (lens === "men" ? "man" : "woman");

export type Body = "winter" | Look;
export type Hat = "beanie" | "bare";
export const FRAMES = ["idle", "blink", "look-left", "look-right", "smile", "laugh", "hit"] as const;
export type Frame = (typeof FRAMES)[number];
export type Pose = "idle" | "wave" | "sip";

/** No look is the everyday winter outfit, with the beanie. */
export function outfitFor(look: Look | null): { body: Body; hat: Hat } {
  return look ? { body: look, hat: "bare" } : { body: "winter", hat: "beanie" };
}

/** The cup is only pictured with the winter clothes. It is a whole picture: no head is drawn with it. */
export const posesFor = (body: Body): Pose[] => (body === "winter" ? ["idle", "wave", "sip"] : ["idle", "wave"]);

/** Which head to show: what just happened to them comes first, then blinking, then where the pointer is. */
export function frameFor(act: string, k: number, blinking: boolean, gaze: Frame): Frame {
  if (act === "shocked") return "hit";
  if (act === "shake" && k < 0.6) return "blink";
  if (act === "cheer" || act === "laugh") return "laugh";
  if (act === "smile" || (act === "tilt" && k > 0.2 && k < 0.8)) return "smile";
  return blinking ? "blink" : gaze;
}

const root = (who: Who) => `art/character/${who}`;
export const bodyUrl = (body: Body, pose: Pose = "idle", base = import.meta.env.BASE_URL, who: Who = "woman") => `${base}${root(who)}/body/${body}/${pose}.webp`;
export const headUrl = (hat: Hat, frame: Frame, base = import.meta.env.BASE_URL, who: Who = "woman") => `${base}${root(who)}/head/${hat}/${frame}.webp`;

export function outfitUrls(look: Look | null, base = import.meta.env.BASE_URL, who: Who = "woman"): string[] {
  const o = outfitFor(look);
  return [...posesFor(o.body).map((p) => bodyUrl(o.body, p, base, who)), ...FRAMES.map((f) => headUrl(o.hat, f, base, who))];
}

export interface Outfit {
  look: Look | null;
  poses: Pose[];
}

/**
 * Load the pictures for a look and say what can be shown; null if nothing can.
 * The woman needs every picture (the drawn person stands in otherwise). The man stays himself: a look without its standing
 * body or a head becomes his casual clothes, and a missing wave or sip only means that he does not make that move.
 */
export async function loadOutfit(who: Who, look: Look | null, load: (url: string) => Promise<unknown>, base = import.meta.env.BASE_URL): Promise<Outfit | null> {
  const choices: (Look | null)[] = who === "man" && look !== "casual" ? [look, "casual"] : [look];
  for (const choice of choices) {
    const o = outfitFor(choice);
    const poses = posesFor(o.body);
    const loads = poses.map((p) => load(bodyUrl(o.body, p, base, who)).then(() => true, () => false));
    const heads = Promise.all(FRAMES.map((f) => load(headUrl(o.hat, f, base, who)))).then(() => true, () => false);
    const [headsIn, ...posesIn] = await Promise.all([heads, ...loads]);
    const have = poses.filter((_, i) => posesIn[i]);
    if (headsIn && have.includes("idle") && (who === "man" || have.length === poses.length)) return { look: choice, poses: have };
  }
  return null;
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
