// Changing the avatar's skin tone: which tones there are, and how one picture's skin is moved to another. No React.

export const SKIN_TONES = [
  { id: "ivory", label: "Light Ivory", colour: "#efd3c0" },
  { id: "honey", label: "Warm Honey", colour: "#dca57c" },
  { id: "tan", label: "Golden Tan", colour: "#c28a62" },
  { id: "bronze", label: "Rich Bronze", colour: "#9f6844" },
  { id: "amber", label: "Deep Amber", colour: "#74452c" },
] as const;

export type Rgb = [number, number, number];

/** The mid skin colour of each set of pictures, as printed by scripts/art/skin.py. */
export const BASE_SKIN: Record<"own" | "outfit", Record<"woman" | "man", Rgb>> = {
  own: { woman: [221, 159, 127], man: [208, 147, 115] },
  outfit: { woman: [218, 154, 120], man: [205, 142, 110] },
};

export const toneColour = (id: string | undefined): Rgb | null => {
  const hex = SKIN_TONES.find((t) => t.id === id)?.colour;
  return hex ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb : null;
};

/**
 * Moves the marked pixels from the base tone to the wanted one, keeping their light and shade: darker tones scale each
 * channel down, lighter ones lift it towards white so highlights do not burn out. `mask` is RGBA; its alpha marks skin.
 */
export function retone(pixels: Uint8ClampedArray, mask: Uint8ClampedArray, base: Rgb, to: Rgb): void {
  for (let i = 0; i < pixels.length; i += 4) {
    const m = mask[i + 3] / 255;
    if (!m) continue;
    for (let c = 0; c < 3; c++) {
      const v = pixels[i + c];
      const moved = to[c] <= base[c] ? (v * to[c]) / base[c] : 255 - ((255 - v) * (255 - to[c])) / (255 - base[c]);
      pixels[i + c] = v + (moved - v) * m;
    }
  }
}
