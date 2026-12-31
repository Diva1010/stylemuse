import { previewStats, type Piece, type PieceKey } from "../../lib/tripview";
import { PALETTE } from "../../lib/colour";
import { swatchColour } from "../../lib/insightsview";

/** Where each piece lies in the open case, in percent of its lining; `tag` puts the label at the bottom of the slot. */
const SLOT: Record<PieceKey, { left: number; top: number; width: number; height: number; z?: number }> = {
  coat: { left: -6, top: 0, width: 44, height: 72 },
  top: { left: 22, top: 0, width: 36, height: 56 },
  bottom: { left: 44, top: 0, width: 36, height: 64 },
  dress: { left: 62, top: 0, width: 29, height: 52 },
  suit: { left: 78, top: 2, width: 28, height: 56, z: 1 },
  shoes: { left: 24, top: 55, width: 33, height: 45, z: 2 },
  bag: { left: 70, top: 56, width: 31, height: 44, z: 2 },
  glasses: { left: 52, top: 58, width: 20, height: 22, z: 3 },
  watch: { left: 5, top: 72, width: 17, height: 26, z: 3 },
  briefcase: { left: 49, top: 72, width: 23, height: 28, z: 1 },
};

const shade = (name: string) => (PALETTE[name] ? `rgb(${PALETTE[name].join(",")})` : swatchColour(name));

const ART = "/art/suitcase.webp";

/** The shut case, drawn to match the picture: it lands over the open half and leaves the handle showing. */
function ClosedCase() {
  const corner = "M2 34 V20 Q2 2 24 2 H62 Q52 30 2 34 Z";
  return (
    <svg className="tp-cover" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden>
      <rect x="2" y="2" width="396" height="256" rx="22" fill="#f6ead5" stroke="#5b3422" strokeWidth="3" />
      <rect x="14" y="14" width="372" height="232" rx="14" fill="none" stroke="#a96a45" strokeWidth="1.5" strokeDasharray="7 5" />
      {["", "translate(400 0) scale(-1 1)", "translate(0 260) scale(1 -1)", "translate(400 260) scale(-1 -1)"].map((t) => (
        <path key={t} d={corner} transform={t} fill="#b0724c" stroke="#5b3422" strokeWidth="2.5" />
      ))}
      {[72, 298].map((x) => (
        <g key={x} stroke="#5b3422" strokeWidth="2">
          <rect x={x} y="1" width="30" height="258" fill="#a96a45" />
          <rect x={x - 6} y="112" width="42" height="34" rx="6" fill="#d9ad5c" />
          <rect x={x + 9} y="120" width="12" height="18" rx="3" fill="#f3d796" />
        </g>
      ))}
    </svg>
  );
}

export function Suitcase({ pieces, shades, closing }: { pieces: Piece[]; shades: { shades: string[]; own: boolean }; closing: boolean }) {
  const s = previewStats(pieces);
  return (
    <div className="card p-4" data-testid="suitcase">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-xl leading-tight">Live Suitcase Preview <span aria-hidden>🧳</span></h3>
          <p className="text-xs text-stone-500">A rough preview of your capsule</p>
        </div>
        <span className="rounded-full border-[1px] px-2.5 py-1 text-[11px]" style={{ background: "#fbf3df", borderColor: "#e8d3a0" }} data-testid="case-count">
          {s.items} items • {s.outfits} mix &amp; match outfits ✨
        </span>
      </div>

      <div className={`tp-case mx-auto mt-2 max-w-[26rem] ${closing ? "tp-closing" : ""}`} data-testid="case">
        {/* one picture in two layers, so that the lid can swing shut on its own */}
        <img src={ART} alt="" draggable={false} className="tp-base" />
        <img src={ART} alt="" draggable={false} className="tp-lid" />
        <div className="tp-lining">
          {pieces.map((p) => {
            const { z, ...at } = SLOT[p.key];
            const on = p.count > 0;
            return (
              <div key={p.key} className="absolute" style={{ ...Object.fromEntries(Object.entries(at).map(([k, v]) => [k, `${v}%`])), zIndex: z }} data-testid={on ? "case-piece" : undefined} data-key={p.key}>
                {/* a second copy behind shows "more than one" */}
                <img src={p.art} alt="" draggable={false} className={`tp-piece absolute inset-0 -translate-x-[7%] -rotate-6 ${p.count > 1 ? "tp-in" : "tp-out"}`} />
                <img src={p.art} alt={on ? p.label : ""} draggable={false} className={`tp-piece absolute inset-0 ${on ? "tp-in" : "tp-out"}`} />
                {on && <span key={p.count} className="tp-tag">{p.label}</span>}
              </div>
            );
          })}
        </div>
        <ClosedCase />
      </div>

      <div className="mt-4 grid grid-cols-[auto_1fr] gap-3 rounded-xl p-3 text-[11px]" style={{ background: "#fff" }}>
        <div className="border-r border-stone-200 pr-3">
          <p className="font-semibold">Capsule colour palette</p>
          <p className="text-stone-500">{shades.own ? "From your wardrobe" : "Suggested shades"}</p>
          <p className="mt-1 flex gap-1.5">
            {shades.shades.map((c) => <span key={c} title={c} aria-label={c} className="h-4 w-4 rounded-full ring-1 ring-stone-300" style={{ background: shade(c) }} />)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="font-semibold">Suitcase weight &amp; capacity</p>
          <p className="flex flex-wrap justify-between gap-x-2 text-stone-500">
            <span data-testid="case-weight">{s.weight} (about {s.kg} kg) • {s.full}% full</span>
            <span style={{ color: s.carryOn ? "#3f8a5c" : "#b06a1f" }}>{s.carryOn ? "Fits in carry-on ✈️" : "Check this bag"}</span>
          </p>
          <span className="mt-1 block h-2 overflow-hidden rounded-full bg-stone-200">
            <span className="block h-2 rounded-full transition-all duration-700" style={{ width: `${s.full}%`, background: "linear-gradient(90deg,#7fae7a,#e0b85a)", backgroundSize: "100% 100%" }} />
          </span>
        </div>
      </div>
    </div>
  );
}
