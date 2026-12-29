import { useEffect } from "react";
import { normaliseProfile } from "../lib/profile";
import type { Settings } from "../types";
import { themeOf } from "./index";
import { WinterScene } from "./winter/WinterScene";

/** Applies the chosen theme to the whole page: a data-theme on <html> (colours) and the theme's scene. */
export function ThemeLayer({ settings }: { settings: Settings }) {
  const theme = themeOf(settings);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);
  if (theme === "winter") {
    return <WinterScene lens={normaliseProfile(settings.profile).lens ?? "all"} />;
  }
  return null;
}
