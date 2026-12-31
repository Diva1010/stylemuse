import { useState, type ReactNode } from "react";
import { SKIN_TONES } from "../../lib/skin";
import { EYE_COLOURS, HAIR_COLOURS, HAIR_STYLES, MOODS, normaliseStyle } from "../../lib/avataroptions";
import type { AvatarStyle } from "../../types";
import type { Who } from "../../themes/winter/art";
import { Modal } from "../ui";
import { Avatar } from "./Avatar";
import { HairHead, Iris } from "./options";

const PLUM = "#5c2347";
const GOLD = "#b98a3c";

function Row({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="grid gap-2 border-b border-stone-200 py-4 last:border-0 sm:grid-cols-[8rem_minmax(0,1fr)]">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-[11px] leading-tight text-stone-500">{sub}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const Tick = () => (
  <span aria-hidden className="absolute -right-1 -top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full text-[9px] text-white shadow" style={{ background: GOLD }}>✓</span>
);

/** A round choice with its name under it: skin tones and eye colours. */
function Round({ label, on, onClick, children }: { label: string; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} aria-pressed={on} onClick={onClick} className="flex w-full flex-col items-center gap-1 text-center text-[10px] leading-tight">
      <span className="relative h-12 w-12 rounded-full bg-white p-[3px] shadow-sm" style={{ boxShadow: on ? `0 0 0 2px ${GOLD}` : undefined }}>
        {children}
        {on && <Tick />}
      </span>
      {label}
    </button>
  );
}

/** Changes are tried here; nothing is kept until "Save Avatar". */
export function AvatarEditor({ who, tone, style, onSave, onClose }: { who: Who; tone?: string; style?: AvatarStyle; onSave: (tone: string | undefined, style: AvatarStyle) => void; onClose: () => void }) {
  const [skin, setSkin] = useState(tone);
  const [chosen, setChosen] = useState(() => normaliseStyle(style));
  const set = (patch: Partial<AvatarStyle>) => setChosen((c) => ({ ...c, ...patch }));
  const toneHex = SKIN_TONES.find((t) => t.id === skin)?.colour;
  const hairHex = HAIR_COLOURS.find((c) => c.id === chosen.hairColour)!.colour;

  return (
    <Modal wide onClose={onClose}>
      <div data-testid="avatar-editor">
        <h3 className="font-display text-2xl">Customize Your Avatar <span aria-hidden className="text-gold">✦</span></h3>
        <p className="mb-3 text-xs text-stone-500">Personalize your style avatar to reflect your natural features and taste.</p>
        <div className="grid gap-3 md:grid-cols-[300px_minmax(0,1fr)]">
          {/* stays in sight on a phone while the choices scroll */}
          <div className="sticky -top-5 z-20 flex flex-col rounded-2xl bg-gradient-to-b from-[#fbf0dc] to-[#efe4f4] p-3 md:static">
            <p className="font-display text-base">Live Preview</p>
            <Avatar who={who} look={null} tone={skin} className="h-44 w-full md:h-auto md:min-h-96 md:grow" />
          </div>

          <div className="min-w-0 rounded-2xl px-4" style={{ background: "rgba(255,255,255,.8)" }}>
            <p className="pt-3 font-display text-lg">Personalize Features</p>

            <Row title="Skin Tone" sub="Select your natural complexion">
              <div className="grid max-w-[21rem] grid-cols-5 gap-1 sm:gap-2">
                {SKIN_TONES.map((t) => (
                  <Round key={t.id} label={t.label} on={skin === t.id} onClick={() => setSkin(t.id)}>
                    <span className="block h-full w-full rounded-full" style={{ background: t.colour }} />
                  </Round>
                ))}
              </div>
              {skin && <button type="button" onClick={() => setSkin(undefined)} className="mt-2 text-[11px] text-brand-dark underline">Back to original</button>}
            </Row>

            <Row title="Hairstyle & Color" sub="Choose your cut and shade">
              <div className="grid max-w-[22rem] grid-cols-5 gap-1 sm:gap-2">
                {HAIR_STYLES.map((h) => {
                  const on = chosen.hair === h.id;
                  return (
                    <button key={h.id} type="button" aria-label={h.label} aria-pressed={on} onClick={() => set({ hair: h.id })} data-testid="hair-option" className="flex min-w-0 flex-col items-center gap-1 text-center text-[10px] leading-tight">
                      <span className="relative aspect-square w-full max-w-16 rounded-xl border-[1px] bg-white p-0.5 shadow-sm" style={{ borderColor: on ? GOLD : "#e4dcea", boxShadow: on ? `0 0 0 1px ${GOLD}` : undefined }}>
                        <HairHead style={h.id} colour={on ? hairHex : h.colour} skin={toneHex ?? h.skin} />
                      </span>
                      {h.label}
                    </button>
                  );
                })}
              </div>
              <div role="group" aria-label="Hair colour" className="mt-3 flex gap-2">
                {HAIR_COLOURS.map((c) => (
                  <button key={c.id} type="button" aria-label={`${c.label} hair`} title={c.label} aria-pressed={chosen.hairColour === c.id} onClick={() => set({ hairColour: c.id })} className="h-5 w-5 rounded-full" style={{ background: c.colour, boxShadow: chosen.hairColour === c.id ? `0 0 0 2px #fff, 0 0 0 3.5px ${GOLD}` : "0 0 0 1px rgba(0,0,0,.12)" }} />
                ))}
              </div>
            </Row>

            <Row title="Eye Color" sub="Iris shade">
              <div className="grid max-w-[21rem] grid-cols-5 gap-1 sm:gap-2">
                {EYE_COLOURS.map((c) => (
                  <Round key={c.id} label={c.label} on={chosen.eyes === c.id} onClick={() => set({ eyes: c.id })}>
                    <Iris colour={c.colour} />
                  </Round>
                ))}
              </div>
            </Row>

            <Row title="Signature Mood" sub="Your avatar's default expression">
              <div className="flex flex-wrap gap-2">
                {MOODS.map((m) => {
                  const on = chosen.mood === m.id;
                  return (
                    <button key={m.id} type="button" aria-label={m.label} aria-pressed={on} onClick={() => set({ mood: m.id })} className="rounded-lg border-[1px] px-3 py-1.5 text-xs" style={{ background: on ? "#fbf3df" : "#fff", borderColor: on ? GOLD : "#dcd3e4" }}>
                      <span aria-hidden>{m.emoji} </span>
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </Row>
          </div>
        </div>

        <div className="mt-3 flex items-end justify-between gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border-[1px] px-4 py-2 text-sm" style={{ background: "#fff", borderColor: "#dcd3e4" }}>Cancel</button>
          <div className="text-right">
            <button type="button" onClick={() => { onSave(skin, chosen); onClose(); }} className="rounded-lg px-4 py-2 text-sm font-medium text-white shadow-md" style={{ background: PLUM }}>Save Avatar <span aria-hidden>✦</span></button>
            <p className="mt-1 text-[10px] text-stone-500">Skin tone shows now. Hair, eyes and mood are saved for when their pictures are added.</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
