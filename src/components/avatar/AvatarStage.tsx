import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Settings } from "../../types";
import { bubbleText, nextLook, wardrobeFor } from "../../lib/avatar";
import { normaliseProfile } from "../../lib/profile";
import type { DayForecast } from "../../lib/weather";
import { themeOf } from "../../themes";
import { WEAR_EVENT, type Look, type WearDrag } from "../../themes/wear";
import { GarmentIcon } from "../../themes/winter/Garments";
import { Avatar } from "./Avatar";
import { AvatarEditor } from "./AvatarEditor";
import { characterFor } from "../../themes/winter/art";

const over = (el: Element | null, x: number, y: number) => {
  const r = el?.getBoundingClientRect();
  return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
};

/** The person in the top tile. A vibe card dropped on them dresses them, and so does a tap. */
export function AvatarStage({ settings, onChange, forecast }: { settings: Settings; onChange: (s: Settings) => void; forecast: DayForecast | null }) {
  // "Trends for" in the profile picks who is shown, as it does under the lamp
  const who = characterFor(normaliseProfile(settings.profile).lens ?? "all");
  const [look, setLook] = useState<Look | null>(null);
  const [drag, setDrag] = useState<WearDrag | null>(null);
  /** The tile has been scrolled out of sight, so a small copy floats where it can be dropped on. */
  const [away, setAway] = useState(false);
  const [landed, setLanded] = useState(0);
  const [waving, setWaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const float = useRef<HTMLDivElement>(null);
  // a different person takes off clothes that only the other one wears
  const worn = wardrobeFor(who).includes(look) ? look : null;
  const change = () => setLook(nextLook(who, worn));

  useEffect(() => {
    const onWear = (ev: Event) => {
      const d = (ev as CustomEvent<WearDrag>).detail;
      if (d.phase === "move") {
        const r = stage.current?.getBoundingClientRect();
        if (r) setAway(Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0) < r.height / 2);
        return setDrag(d);
      }
      setDrag(null);
      if (d.phase !== "drop") return;
      if (!over(stage.current, d.x, d.y) && !over(float.current, d.x, d.y)) return;
      setLook(d.look);
      setLanded((n) => n + 1);
    };
    window.addEventListener(WEAR_EVENT, onWear);
    return () => window.removeEventListener(WEAR_EVENT, onWear);
  }, []);
  // a hello on arrival and every so often, and again when the clothes change
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let off = 0;
    const hello = () => {
      setWaving(true);
      off = window.setTimeout(() => setWaving(false), 1600);
    };
    const first = window.setTimeout(hello, 700);
    const again = window.setInterval(hello, 9000);
    return () => {
      clearTimeout(first);
      clearTimeout(off);
      clearInterval(again);
    };
  }, [look, who]);
  useEffect(() => {
    if (!landed) return;
    const t = setTimeout(() => setLanded(0), 2200);
    return () => clearTimeout(t);
  }, [landed]);

  const near = !!drag && (over(stage.current, drag.x, drag.y) || over(float.current, drag.x, drag.y));
  const figure = <Avatar key={`${who}-${worn ?? "everyday"}`} who={who} look={worn} tone={settings.avatarSkin} waving={waving || !!drag} className="av-turn mx-auto h-full w-full" />;

  return (
    <div ref={stage} data-testid="avatar-stage" className={`av-stage relative self-stretch rounded-2xl bg-gradient-to-b from-[#efe6f8] to-[#f8e8ef] p-2 transition ${drag ? (near ? "ring-4 ring-amber-300" : "ring-2 ring-dashed ring-brand/50") : "ring-1 ring-white/80"}`}>
      <p className="relative z-10 font-display text-sm [grid-area:title]">Your Style Avatar</p>
      <button type="button" onClick={change} data-testid="avatar-bubble" className="av-bubble relative z-10 self-center justify-self-start rounded-xl [grid-area:bubble] sm:mt-1 sm:self-end rounded-br-sm bg-white/95 px-2.5 py-1.5 text-left shadow-md">
        <span className="block text-[11px] font-semibold leading-tight">{drag ? (near ? "Let go to wear it" : "Drop it on me!") : bubbleText(forecast, worn)}</span>
        <span className="block text-[10px] text-stone-500">• Tap to change outfit</span>
      </button>
      <button type="button" aria-label="Change outfit" onClick={change} className="relative h-44 min-h-0 [grid-area:figure] sm:h-64 sm:grow">
        {figure}
      </button>

      <button type="button" onClick={() => setEditing(true)} data-testid="avatar-edit" className="relative z-10 self-end justify-self-start rounded-full border-[1px] px-3 py-1.5 text-xs shadow-sm [grid-area:edit] sm:self-center" style={{ background: "rgba(255,255,255,.92)", borderColor: "#e8dff0" }}>
        ✏️ Edit avatar
      </button>
      {editing && <AvatarEditor who={who} tone={settings.avatarSkin} style={settings.avatarStyle} onSave={(avatarSkin, avatarStyle) => onChange({ ...settings, avatarSkin, avatarStyle })} onClose={() => setEditing(false)} />}

      {drag && away &&
        createPortal(
          <div ref={float} data-testid="avatar-float" className={`fixed right-3 top-3 z-40 h-44 w-28 rounded-2xl bg-white/95 p-1 shadow-2xl ${near ? "ring-4 ring-amber-300" : "ring-2 ring-brand/50"}`}>{figure}</div>,
          document.body,
        )}
      {!drag && away && landed > 0 &&
        createPortal(<div className="av-bubble fixed right-3 top-3 z-40 h-44 w-28 rounded-2xl bg-white/95 p-1 shadow-2xl">{figure}</div>, document.body)}
      {/* the winter scene draws the piece in flight; other themes need it drawn here */}
      {drag && themeOf(settings) !== "winter" &&
        createPortal(
          <div className="pointer-events-none fixed z-50" style={{ left: drag.x - 45, top: drag.y - 54, width: 90, height: 108 }}>
            <GarmentIcon look={drag.look} />
          </div>,
          document.body,
        )}
    </div>
  );
}
