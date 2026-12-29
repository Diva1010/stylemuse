import type React from "react";

/**
 * The four Home vibe cards as little hand-drawn scenes (soft watercolour patch, thin ink outlines).
 * Each part is drawn where it ends up; the CSS in index.css (.vs-*) plays the arrival on a 9 second loop.
 */
const INK = "#2a1f2e";
const stroke = { stroke: INK, strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const BLOB = "M24 52 C20 24 56 8 88 14 C124 6 152 28 146 62 C150 92 118 112 82 108 C46 114 16 90 24 52Z";

const Svg = ({ children, patch }: { children: React.ReactNode; patch: string }) => (
  <svg viewBox="0 0 160 120" className="absolute inset-x-0 top-0 h-[calc(100%-1.75rem)] w-full" aria-hidden>
    <path d={BLOB} fill={patch} opacity="0.55" />
    <g>{children}</g>
  </svg>
);

const Heart = ({ s = 1, fill = "#e0405e" }: { s?: number; fill?: string }) => (
  <path d="M0 5 C-9 -2 -6 -9 0 -4 C6 -9 9 -2 0 5Z" fill={fill} transform={`scale(${s})`} />
);
const star = "M0 -14 Q2 -2 14 0 Q2 2 0 14 Q-2 2 -14 0 Q-2 -2 0 -14Z";

/** Coat on a hanger + briefcase: papers hover half out, settle in, the flap closes. */
function Work() {
  return (
    <Svg patch="#e8b4a8">
      <g className="vs vs-coat">
        <path d="M44 8 a3 3 0 1 1 3 3 v3" fill="none" {...stroke} />
        <path d="M45 14 L24 30 H66 Z" fill="none" {...stroke} />
        <path d="M24 30 L12 88 L22 91 L30 58 L28 100 H62 L60 58 L68 91 L78 88 L66 30 L45 24 Z" fill="#d9b99b" {...stroke} />
        <path d="M33 29 L45 56 L57 29" fill="#f3e4d2" {...stroke} />
        <path d="M45 56 V100" fill="none" {...stroke} />
        <circle cx="41" cy="70" r="1.3" fill={INK} />
        <circle cx="41" cy="82" r="1.3" fill={INK} />
      </g>
      {/* briefcase */}
      <path d="M102 46 a8 8 0 0 1 16 0 v14 h-16Z" fill="none" {...stroke} />
      {[
        ["vs-p1", 90, -4],
        ["vs-p2", 93, 3],
        ["vs-p3", 91, 0],
      ].map(([c, x, r]) => (
        <g key={c as string} className={`vs ${c}`}>
          <g transform={`rotate(${r} ${(x as number) + 20} 85)`}>
            <rect x={x as number} y="68" width="40" height="30" rx="1.5" fill="#fff" {...stroke} strokeWidth={1.2} />
            <path d={`M${(x as number) + 6} 76H${(x as number) + 34}M${(x as number) + 6} 82H${(x as number) + 30}`} fill="none" stroke="#b8a1b0" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        </g>
      ))}
      <rect x="82" y="58" width="62" height="44" rx="4" fill="#c98f6b" {...stroke} />
      <path d="M82 84 H144" fill="none" {...stroke} strokeWidth={1} opacity="0.5" />
      <g className="vs vs-lid">
        <rect x="82" y="58" width="62" height="13" rx="3" fill="#b07650" {...stroke} />
        <rect x="108" y="64" width="10" height="9" rx="1.5" fill="#e3c58a" {...stroke} strokeWidth={1.1} />
      </g>
    </Svg>
  );
}

/** A t-shirt, jeans, and a pair of sneakers that walk in from the right and stop under the legs. */
function Casual() {
  return (
    <Svg patch="#e3c58a">
      <g className="vs vs-idle-sway" style={{ transformOrigin: "50% 0%", animationDelay: "-2s" }}>
        <path d="M31 18 Q42 28 53 18 L70 26 L63 43 L57 40 V74 H27 V40 L21 43 L14 26Z" fill="#fff" {...stroke} />
        <path d="M31 18 Q42 28 53 18" fill="none" {...stroke} strokeWidth={1.1} />
        <path d="M27 52 H57 M27 58 H57" fill="none" stroke="#d94f70" strokeWidth="2.4" />
      </g>
      <g transform="translate(24 0)">
      <g className="vs vs-idle-sway" style={{ transformOrigin: "50% 0%" }}>
      <path d="M56 12 H104 L110 92 H88 L80 44 L72 92 H50 Z" fill="#8fb0d6" {...stroke} />
      <path d="M56 20 H104" fill="none" {...stroke} strokeWidth={1.1} />
      <path d="M80 20 V44" fill="none" {...stroke} strokeWidth={1.1} />
      <path d="M60 24 q4 6 10 4 M100 24 q-4 6 -10 4" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
      <path d="M56 80 L53 80 M104 80 L107 80" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" strokeDasharray="2 2" />
      </g>
      </g>
      {(
        [
          ["vs-shoeB", 104],
          ["vs-shoeA", 68],
        ] as const
      ).map(([c, x]) => (
        <g key={c} className={`vs ${c}`}>
          <g transform={`translate(${x} 108)`}>
            <path d="M0 0 L0 -5 Q3 -8 11 -8 L21 -12 Q25 -19 31 -19 L36 -18 L36 0 Z" fill="#f4c9d3" {...stroke} />
            <rect x="0" y="-3" width="36" height="3" rx="1" fill="#fff" {...stroke} strokeWidth={1.2} />
            <path d="M14 -10 L16 -7 M18 -12 L20 -9" fill="none" {...stroke} strokeWidth={1.1} />
          </g>
        </g>
      ))}
    </Svg>
  );
}

/** A black suit slides in from the left, a red gown dances in from the right; when they meet, hearts burst. */
function DateNight() {
  const burst: [number, number][] = [
    [-34, -24],
    [30, -30],
    [-40, 6],
    [38, 4],
    [-14, -40],
    [16, 14],
  ];
  return (
    <Svg patch="#f0b6c0">
      <g className="vs vs-idle-sway">
      <g className="vs vs-suit">
        <path d="M32 30 L45 20 L54 36 L63 20 L76 30 L82 76 L26 76 Z" fill="#34283a" {...stroke} />
        <path d="M45 20 L54 52 L63 20 Z" fill="#fff" {...stroke} strokeWidth={1.2} />
        <path d="M54 34 L51 40 L54 60 L57 40 Z" fill="#c8283a" {...stroke} strokeWidth={1} />
        <path d="M32 30 L22 74 L30 76 L38 48 M76 30 L86 74 L78 76 L70 48" fill="#34283a" {...stroke} />
        <path d="M30 76 H78 L74 108 H58 L54 86 L50 108 H34 Z" fill="#34283a" {...stroke} />
        <circle cx="54" cy="64" r="1.2" fill="#e3c58a" />
      </g>
      </g>
      <g className="vs vs-idle-sway">
      <g className="vs vs-gown">
        <path d="M100 10 L103 30 M118 10 L115 30" fill="none" {...stroke} />
        <path d="M98 30 H120 L117 56 H101 Z" fill="#c8283a" {...stroke} />
        <path d="M101 56 H117 Q132 96 142 108 H76 Q88 94 101 56 Z" fill="#c8283a" {...stroke} />
        <path d="M104 62 Q100 88 92 104 M112 62 Q116 88 124 104" fill="none" stroke="#f08a98" strokeWidth="1.2" strokeLinecap="round" />
      </g>
      </g>
      <g transform="translate(80 44)">
        <g className="vs vs-hbig">
          <Heart s={3.4} />
        </g>
        {burst.map(([dx, dy], i) => (
          <g key={i} className="vs vs-hsm" style={{ "--dx": `${dx}px`, "--dy": `${dy}px` } as React.CSSProperties}>
            <Heart s={1.5} fill={i % 2 ? "#f08a98" : "#e0405e"} />
          </g>
        ))}
      </g>
    </Svg>
  );
}

/** A bag and a watch wait; black sunglasses glide in from the right and a big sparkle lands. */
function Luxury() {
  return (
    <Svg patch="#d9c7a8">
      <g className="vs vs-coat">
      <path d="M30 54 a12 12 0 0 1 24 0" fill="none" {...stroke} />
      <path d="M18 58 H66 L72 104 H12 Z" fill="#e8dccb" {...stroke} />
      <path d="M18 70 H66" fill="none" {...stroke} strokeWidth={1.1} />
      <rect x="38" y="66" width="8" height="8" rx="1.5" fill="#e3c58a" {...stroke} strokeWidth={1.1} />
      </g>
      <g className="vs vs-idle-bob">
      <path d="M118 8 L114 40 H138 L134 8 Z M114 72 L118 108 H134 L138 72 Z" fill="#2a1f2e" {...stroke} />
      <circle cx="126" cy="56" r="17" fill="#f7f1e6" {...stroke} />
      <circle cx="126" cy="56" r="12.5" fill="#fff" {...stroke} strokeWidth={1} />
      <path d="M126 56 V47 M126 56 L132 59" fill="none" {...stroke} strokeWidth={1.4} />
      <rect x="141" y="54" width="3" height="4" rx="1" fill="#e3c58a" {...stroke} strokeWidth={1} />
      </g>
      <g className="vs vs-idle-bob" style={{ animationDelay: "-1.2s" }}>
      <g className="vs vs-glasses">
        <g transform="translate(60 40)">
          <path d="M0 3 H-4 M40 3 H44" fill="none" {...stroke} />
          <path d="M1 0 H18 Q19 9 12 13 H5 Q-1 10 1 0Z M22 0 H39 Q41 10 34 13 H27 Q21 9 22 0Z" fill="#1c1420" {...stroke} />
          <path d="M18 4 Q20 2 22 4" fill="none" {...stroke} />
          <path d="M5 4 L9 3 M26 4 L30 3" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" opacity="0.6" />
          <rect x="-1" y="0.5" width="4" height="2.4" rx="0.8" fill="#e3c58a" />
        </g>
      </g>
      </g>
      <g transform="translate(80 46)">
        <path className="vs vs-spark" d={star} fill="#f2c14e" stroke="#fff" strokeWidth="1" />
      </g>
      {(
        [
          ["vs-tw1", 50, 24],
          ["vs-tw2", 106, 28],
          ["vs-tw3", 82, 74],
        ] as const
      ).map(([c, x, y]) => (
        <g key={c} transform={`translate(${x} ${y})`}>
          <path className={`vs ${c}`} d={star} fill="#f2c14e" />
        </g>
      ))}
    </Svg>
  );
}

const SCENES: Record<string, () => React.JSX.Element> = { work: Work, weekend: Casual, date: DateNight, "aes:Quiet Luxury": Luxury };

export function VibeScene({ id }: { id: string }) {
  const Scene = SCENES[id] ?? Work;
  return <Scene />;
}
