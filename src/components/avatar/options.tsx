/** The little pictures in the editor: mannequin heads for hairstyles, and irises. */

function shade(hex: string, by: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => {
    const v = (n >> s) & 255;
    return Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by);
  };
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

const circles = (pts: number[][], r: number, fill: string, line: string) => pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={r} fill={fill} stroke={line} strokeWidth="1" />);

/** A faceless head and shoulders wearing one hairstyle. */
export function HairHead({ style, colour, skin }: { style: string; colour: string; skin: string }) {
  const line = shade(colour, -0.35);
  const light = shade(colour, 0.22);
  const hair = { fill: colour, stroke: line, strokeWidth: 1.2, strokeLinejoin: "round" as const };
  const strand = { fill: "none", stroke: light, strokeWidth: 1.4, strokeLinecap: "round" as const, opacity: 0.8 };

  const back = {
    curly: <g><ellipse cx="50" cy="48" rx="29" ry="31" {...hair} />{circles([[24, 36], [20, 50], [23, 64], [29, 76], [76, 36], [80, 50], [77, 64], [71, 76], [34, 22], [50, 17], [66, 22]], 10, colour, line)}</g>,
    wavy: <path d="M27 42 C24 8 76 8 73 42 Q84 56 76 66 Q86 80 72 90 Q62 92 62 80 L38 80 Q38 92 28 90 Q14 80 24 66 Q16 56 27 42Z" {...hair} />,
    bob: <path d="M24 46 C18 6 82 6 76 46 L79 68 C70 76 62 72 60 66 L40 66 C38 72 30 76 21 68Z" {...hair} />,
    braids: <ellipse cx="50" cy="38" rx="25" ry="27" {...hair} />,
    cropped: null,
  }[style];

  const front = {
    curly: <g>{circles([[35, 31], [44, 25], [55, 25], [64, 30], [30, 41], [70, 41]], 8, colour, line)}</g>,
    wavy: (
      <g>
        <path d="M31 50 C26 14 70 12 66 22 C76 28 74 40 70 50 C68 36 62 30 56 27 C52 36 40 40 34 40 C32 43 31 46 31 50Z" {...hair} />
        <path d="M58 22 q8 8 9 20 M38 24 q-6 8 -5 18" {...strand} />
      </g>
    ),
    bob: (
      <g>
        <path d="M30 50 C24 10 76 10 70 50 C68 40 67 36 64 33 Q50 37 36 33 C33 36 32 40 30 50Z" {...hair} />
        <path d="M37 22 Q50 16 63 22" {...strand} />
      </g>
    ),
    braids: (
      <g>
        <path d="M31 44 C28 14 72 14 69 44 C62 30 56 26 50 26 C44 26 38 30 31 44Z" {...hair} />
        <path d="M50 17 V26 M40 19 L37 31 M60 19 L63 31" {...strand} />
        {[26, 35, 65, 74].map((x, n) =>
          Array.from({ length: n === 1 || n === 2 ? 8 : 7 }, (_, i) => <ellipse key={`${x}-${i}`} cx={x + (i % 2 ? 1 : -1)} cy={44 + i * 7} rx="4" ry="4.6" {...hair} />),
        )}
      </g>
    ),
    cropped: (
      <g>
        <path d="M31 44 C24 18 46 14 52 18 C60 10 78 22 69 45 C67 36 66 32 62 29 C54 35 40 32 34 30 C32 34 31 38 31 44Z" {...hair} />
        <path d="M40 22 q12 -4 24 6 M46 28 q8 0 14 -4" {...strand} />
      </g>
    ),
  }[style];

  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      {back}
      <path d="M22 100 C24 82 36 78 43 76 L43 64 H57 L57 76 C64 78 76 82 78 100Z" fill={shade(skin, -0.06)} />
      <ellipse cx="50" cy="46" rx="19" ry="23" fill={skin} />
      {front}
    </svg>
  );
}

export function Iris({ colour }: { colour: string }) {
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden>
      <circle cx="20" cy="20" r="20" fill={shade(colour, -0.35)} />
      <circle cx="20" cy="20" r="17" fill={colour} />
      {Array.from({ length: 24 }, (_, i) => (
        <path key={i} d="M20 6 V12" stroke={shade(colour, 0.35)} strokeWidth="1" strokeLinecap="round" opacity="0.7" transform={`rotate(${i * 15} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="8" fill="#17100d" />
      <circle cx="15" cy="15" r="3.4" fill="#fff" />
      <circle cx="25" cy="25" r="1.4" fill="#fff" opacity="0.8" />
    </svg>
  );
}
