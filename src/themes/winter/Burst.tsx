// The quick cloud of snow and sparkles that hides an outfit change. Three still pictures, which the person's animation loop
// only fades and scales.

const AT = (cx: number, cy: number, r: number) =>
  ({ position: "absolute", left: `${((cx - r) / 200) * 100}%`, top: `${((cy - r) / 340) * 100}%`, width: `${((r * 2) / 200) * 100}%`, aspectRatio: "1", borderRadius: "50%" }) as const;
const PUFF = "radial-gradient(closest-side, #fff 0 45%, rgba(240,244,255,.88) 68%, rgba(236,241,255,0))";
/** Down the whole person, overlapping. */
const CLOUD = [[100, 52, 84], [70, 112, 74], [130, 126, 80], [78, 186, 90], [128, 210, 76], [96, 258, 92], [68, 300, 62], [128, 312, 66]];
const SPARKS = [[40, 50], [164, 74], [18, 150], [184, 180], [34, 250], [168, 272], [100, 8], [62, 318]];
const FLAKES = [[70, 20], [146, 36], [26, 96], [180, 122], [12, 200], [190, 232], [24, 296], [176, 318], [100, 348], [132, 6], [52, 160], [152, 208]];
const FILL = { position: "absolute", inset: 0, opacity: 0 } as const;

export function Burst({ reg }: { reg: (k: string) => (n: HTMLElement | null) => void }) {
  return (
    <div data-part="burst" style={{ position: "absolute", inset: 0 }}>
      <div ref={reg("cloud")} style={FILL}>
        {CLOUD.map(([x, y, r]) => (
          <span key={y} style={{ ...AT(x, y, r), background: PUFF }} />
        ))}
      </div>
      <div ref={reg("flakes")} style={FILL}>
        {FLAKES.map(([x, y], i) => (
          <span key={i} style={{ ...AT(x, y, i % 3 ? 4 : 6), background: "#fff", boxShadow: "0 0 6px #fff" }} />
        ))}
      </div>
      <div ref={reg("sparks")} style={FILL}>
        <svg viewBox="0 0 200 340" width="100%" height="100%" style={{ overflow: "visible" }}>
          {SPARKS.map(([x, y]) => (
            <path key={x} transform={`translate(${x} ${y})`} d="M0 -14 Q2 -2 14 0 Q2 2 0 14 Q-2 2 -14 0 Q-2 -2 0 -14Z" fill="#ffd66b" stroke="#fff" strokeWidth="1.4" />
          ))}
        </svg>
      </div>
    </div>
  );
}
