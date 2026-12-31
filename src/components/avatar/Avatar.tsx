import type { Look } from "../../themes/wear";
import { bodyUrl, headUrl, type Who } from "../../themes/winter/art";
import { BASE_SKIN, toneColour } from "../../lib/skin";
import { useRetoned } from "./useRetoned";

const art = `${import.meta.env.BASE_URL}art/avatar`;
const prefix = (who: Who) => (who === "man" ? "man" : "women");

/** One picture, its skin in the chosen tone: an <img>, or an <image> inside the outfit drawing. */
function Layer({ src, mask, set, who, tone, svg, ...rest }: { src: string; mask: string; set: "own" | "outfit"; who: Who; tone?: string; svg?: boolean } & Record<string, unknown>) {
  const url = useRetoned(src, `${art}/skin/${mask}.webp`, BASE_SKIN[set][who], toneColour(tone));
  return svg ? <image href={url} data-art={src} {...rest} /> : <img src={url} data-art={src} draggable={false} alt="" {...rest} />;
}

/**
 * The person. In everyday clothes they are the pictures in public/art/avatar; dressed in a look they are the same
 * pictures the person under the lamp changes into: a head drawn behind a body, on that art's own 600 x 1020 layout.
 */
export function Avatar({ who, look, tone, waving = false, className = "" }: { who: Who; look: Look | null; /** A skin tone's id; unset keeps the pictures as they are. */ tone?: string; waving?: boolean; className?: string }) {
  // both poses stay loaded, so the wave does not flicker
  const shown = (wave: boolean) => ({ visibility: wave === waving ? "visible" : "hidden" }) as const;

  return (
    <div className={`relative ${className}`} data-testid="avatar" data-look={look ?? "everyday"} data-body={who} data-tone={tone ?? "original"} data-pose={waving ? "wave" : "idle"}>
      <span aria-hidden className="absolute bottom-0 left-1/2 h-3 w-24 -translate-x-1/2 rounded-[50%] bg-white/80 blur-[2px]" />
      <div className="av-breathe absolute inset-0">
        {look ? (
          // the view runs from the top of the hair to the feet, so they stand as tall as in their own pictures
          <svg viewBox="40 28 520 984" preserveAspectRatio="xMidYMax meet" className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label={`Your avatar, dressed for ${look}`}>
            <Layer svg set="outfit" who={who} tone={tone} src={headUrl("bare", "idle", undefined, who)} mask={`${who}-head`} x="60" y="-150" width="480" height="600" />
            {(["idle", "wave"] as const).map((pose) => (
              <Layer svg key={`${who}-${look}-${pose}`} set="outfit" who={who} tone={tone} src={bodyUrl(look, pose, undefined, who)} mask={`${who}-${look}-${pose}`} width="600" height="1020" style={shown(pose === "wave")} />
            ))}
          </svg>
        ) : (
          (["default", "wave"] as const).map((pose) => (
            <Layer key={`${who}-${pose}`} set="own" who={who} tone={tone} src={`${art}/${prefix(who)}-${pose}.webp`} mask={`${prefix(who)}-${pose}`} alt={pose === "default" ? "Your avatar" : ""} className="absolute inset-0 h-full w-full object-contain object-bottom" style={shown(pose === "wave")} />
          ))
        )}
      </div>
    </div>
  );
}
