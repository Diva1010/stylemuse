// The choices in "Customize Your Avatar". Skin tones are in ./skin, because they already change the pictures.
// The rest are saved now and will show on the avatar once there are pictures for them. No React.
import type { AvatarStyle } from "../types";

export const HAIR_STYLES = [
  { id: "curly", label: "Curly", colour: "#4a2a1c", skin: "#e2a47c" },
  { id: "wavy", label: "Wavy", colour: "#a4472c", skin: "#e8ac85" },
  { id: "bob", label: "Classic Bob", colour: "#3f2a21", skin: "#dba079" },
  { id: "braids", label: "Textured Braids", colour: "#4b2c1d", skin: "#94603f" },
  { id: "cropped", label: "Short Cropped", colour: "#a8713c", skin: "#e2a47c" },
] as const;

export const HAIR_COLOURS = [
  { id: "brown", label: "Brown", colour: "#6b4026" },
  { id: "blonde", label: "Blonde", colour: "#d3a778" },
  { id: "auburn", label: "Auburn", colour: "#a4503a" },
  { id: "darkbrown", label: "Dark Brown", colour: "#43302a" },
  { id: "black", label: "Black", colour: "#15100f" },
] as const;

export const EYE_COLOURS = [
  { id: "darkbrown", label: "Dark Brown", colour: "#6b3d22" },
  { id: "hazel", label: "Warm Hazel", colour: "#96702c" },
  { id: "green", label: "Forest Green", colour: "#4f8a4a" },
  { id: "blue", label: "Ocean Blue", colour: "#3f83b8" },
] as const;

export const MOODS = [
  { id: "cheerful", label: "Cheerful", emoji: "😊" },
  { id: "chill", label: "Chill", emoji: "😎" },
  { id: "chic", label: "Chic", emoji: "✨" },
] as const;

/** What the pictures show today. */
export const DEFAULT_STYLE: AvatarStyle = { hair: "curly", hairColour: "darkbrown", eyes: "darkbrown", mood: "cheerful" };

export function normaliseStyle(s: Partial<AvatarStyle> | undefined): AvatarStyle {
  const pick = (all: readonly { id: string }[], v: unknown, d: string) => (all.some((x) => x.id === v) ? (v as string) : d);
  return {
    hair: pick(HAIR_STYLES, s?.hair, DEFAULT_STYLE.hair),
    hairColour: pick(HAIR_COLOURS, s?.hairColour, DEFAULT_STYLE.hairColour),
    eyes: pick(EYE_COLOURS, s?.eyes, DEFAULT_STYLE.eyes),
    mood: pick(MOODS, s?.mood, DEFAULT_STYLE.mood),
  };
}
