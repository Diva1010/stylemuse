import type { Settings } from "../types";

/** Whole-site themes. Add a theme: add it here, give it a scene component in src/themes/<id>/, and mount it in ThemeLayer. */
export const THEMES = [
  { id: "winter", label: "Winter", hint: "Falling snow, a lamp post and a snowman to build" },
  { id: "none", label: "Plain", hint: "No decoration" },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];

export const themeOf = (s: Pick<Settings, "theme">): ThemeId => (THEMES.find((t) => t.id === s.theme)?.id ?? "winter");
