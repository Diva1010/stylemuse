import { useState } from "react";
import type { Look } from "../wear";

/** Each look as a little bundle, shown in flight while it is dragged from a vibe card to the person. */
const ink = { stroke: "#2a1f2e", strokeWidth: 1.6, strokeLinejoin: "round", strokeLinecap: "round" } as const;

const Coat = () => (
  <>
    <path d="M35 10 L50 16 L65 10 L82 24 L94 76 L81 80 L72 46 L76 112 H24 L28 46 L19 80 L6 76 L18 24Z" fill="#d8b48c" {...ink} />
    <path d="M35 10 L50 52 L65 10 L58 8 L50 16 L42 8Z" fill="#fff6ea" {...ink} />
    <path d="M50 52 V112" fill="none" {...ink} />
    <path d="M26 70 H74 V78 H26Z" fill="#8d6340" {...ink} />
  </>
);
const Suit = () => (
  <>
    <path d="M34 10 L50 16 L66 10 L84 24 L94 74 L81 78 L72 46 L76 74 H24 L28 46 L19 78 L6 74 L16 24Z" fill="#2c2433" {...ink} />
    <path d="M34 10 L50 56 L66 10 L50 16Z" fill="#fff" {...ink} />
    <path d="M50 20 L45 27 L50 52 L55 27Z" fill="#c8283a" {...ink} />
    <path d="M30 74 H70 L68 116 H54 L50 86 L46 116 H32Z" fill="#2c2433" {...ink} />
  </>
);
const Briefcase = () => (
  <>
    <path d="M10 12 V6 H26 V12" fill="none" {...ink} strokeWidth={3} />
    <rect x="0" y="12" width="36" height="26" rx="4" fill="#b07650" {...ink} />
    <rect x="14" y="20" width="8" height="7" rx="1.5" fill="#e8c27a" {...ink} />
  </>
);
const Sneaker = () => (
  <>
    <path d="M1 16 V2 Q6 0 12 3 L18 10 Q34 10 38 18 V20 H1Z" fill="#fff" {...ink} />
    <path d="M1 20 H38 Q38 26 32 26 H6 Q1 26 1 20Z" fill="#e4deee" {...ink} />
    <path d="M2 14 Q14 20 28 13" fill="none" stroke="#d94f70" strokeWidth="3" />
  </>
);

/** The item pictures each look is shown with: [name, left %, top %, width %]. */
const PICTURES: Record<Look, [string, number, number, number][]> = {
  work: [["coat", -8, 0, 82], ["briefcase", 46, 48, 62]],
  casual: [["tshirt", -10, -2, 66], ["jeans", 40, 4, 72], ["sneaker", 12, 66, 52]],
  suit: [["suit", -5, 0, 110]],
  dress: [["dress", -5, 0, 110]],
  luxury: [["bag", -6, 36, 72], ["watch", 50, 26, 62], ["glasses", 14, -4, 60]],
};

/** The pictures from the vibe tiles; the drawing below stands in if one will not load. */
export function GarmentIcon({ look }: { look: Look }) {
  const [broken, setBroken] = useState(false);
  if (broken) return <Drawn look={look} />;
  return (
    <div className="relative h-full w-full drop-shadow-xl" aria-hidden>
      {PICTURES[look].map(([name, left, top, width]) => (
        <img
          key={name}
          src={`${import.meta.env.BASE_URL}art/items/item-${name}.webp`}
          alt=""
          draggable={false}
          onError={() => setBroken(true)}
          className="absolute max-w-none"
          style={{ left: `${left}%`, top: `${top}%`, width: `${width}%` }}
        />
      ))}
    </div>
  );
}

function Drawn({ look }: { look: Look }) {
  return (
    <svg viewBox="0 0 100 120" className="h-full w-full overflow-visible drop-shadow-xl" aria-hidden>
      {look === "work" && (
        <>
          <Coat />
          <g transform="translate(-6 78)">
            <Briefcase />
          </g>
          <g transform="translate(72 78)">
            <path d="M2 6 H30 L27 38 H5Z" fill="#fff" {...ink} />
            <path d="M3 16 H29 L28 28 H4Z" fill="#a8663c" {...ink} />
            <rect x="0" y="0" width="32" height="7" rx="3" fill="#efe9e4" {...ink} />
          </g>
        </>
      )}
      {look === "casual" && (
        <>
          <path d="M34 4 Q50 16 66 4 L90 16 L81 36 L72 32 V60 H28 V32 L19 36 L10 16Z" fill="#fff" {...ink} />
          <path d="M28 44 H72 M28 50 H72" stroke="#d94f70" strokeWidth="3" fill="none" />
          <path d="M32 62 H68 L74 102 H56 L50 76 L44 102 H26Z" fill="#8fb0d6" {...ink} />
          <g transform="translate(6 100)">
            <Sneaker />
          </g>
          <g transform="translate(54 100)">
            <Sneaker />
          </g>
        </>
      )}
      {look === "suit" && <Suit />}
      {look === "dress" && (
        <>
          <path d="M36 6 L40 24 M64 6 L60 24" fill="none" {...ink} />
          <path d="M34 24 Q50 32 66 24 L62 48 Q82 76 90 98 Q50 106 10 98 Q18 76 38 48Z" fill="#c8283a" {...ink} />
          <path d="M38 48 H62" fill="none" stroke="#e8c27a" strokeWidth="3" />
          {[22, 58].map((x) => (
            <path key={x} transform={`translate(${x} 100)`} d="M0 2 Q8 0 13 8 Q22 12 26 18 H12 Q8 11 4 11 L3 18 H0Z" fill="#c8283a" {...ink} />
          ))}
        </>
      )}
      {look === "luxury" && (
        <>
          <Suit />
          <g transform="translate(-8 74)">
            <path d="M10 14 a9 9 0 0 1 18 0" fill="none" {...ink} strokeWidth={3} />
            <path d="M2 14 H36 L40 42 H-2Z" fill="#e8dccb" {...ink} />
            <rect x="15" y="22" width="8" height="8" rx="1.5" fill="#e8c27a" {...ink} />
          </g>
          <g transform="translate(86 84)">
            <path d="M-6 -20 H6 V20 H-6Z" fill="#2a1f2e" {...ink} />
            <circle r="12" fill="#e8c27a" {...ink} />
            <circle r="8" fill="#fff" />
            <path d="M0 0 V-5 M0 0 L4 2" fill="none" {...ink} />
          </g>
          <g transform="translate(22 -16)">
            <path d="M0 4 H26 Q26 20 14 20 Q2 20 0 4Z M30 4 H56 Q54 20 42 20 Q30 20 30 4Z M26 6 Q28 3 30 6" fill="#171017" {...ink} />
          </g>
        </>
      )}
    </svg>
  );
}
