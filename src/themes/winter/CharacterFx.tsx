// Effects shared by the picture person and the drawn one, in their 200 x 340 drawing space.

/** Snow left where snowballs landed; it slides off by itself (see .wt-stuck). */
export function SnowStuck({ snow }: { snow: { id: number; x: number; y: number }[] }) {
  return (
    <>
      {snow.map((s) => (
        <g key={s.id} transform={`translate(${s.x} ${s.y})`}>
          <g className="wt-stuck">
            <path d="M-20 -4 Q-24 -16 -10 -15 Q-6 -27 6 -18 Q20 -22 18 -8 Q30 0 18 8 Q22 22 7 17 Q2 30 -7 18 Q-22 22 -18 9 Q-30 4 -20 -4Z" fill="#fff" />
            <circle cx="-5" cy="-5" r="8" fill="#f1f5ff" />
            <circle cx="28" cy="-14" r="3.4" fill="#fff" />
            <circle cx="-27" cy="15" r="4.4" fill="#fff" />
            <circle cx="11" cy="30" r="3" fill="#fff" />
          </g>
        </g>
      ))}
    </>
  );
}

/** The flurry round the person while they change clothes. */
export function Whirl() {
  return (
    <g className="wt-whirl" fill="none" stroke="#fff" strokeLinecap="round">
      {[[60, 62], [120, 76], [180, 86], [240, 92], [300, 80]].map(([y, rx], i) => (
        <ellipse key={y} cx="100" cy={y} rx={rx} ry={rx / 4.5} stroke={i % 2 ? "#dbe6ff" : "#fff"} strokeWidth={i % 2 ? 7 : 10} strokeDasharray={`${rx} ${rx * 0.7} 6 ${rx * 0.5}`} style={{ animationDirection: i % 2 ? "reverse" : "normal" }} />
      ))}
      {[[30, 80], [176, 120], [22, 220], [180, 260], [100, 18]].map(([x, y]) => (
        <path key={x} transform={`translate(${x} ${y})`} d="M0 -13 Q2 -2 13 0 Q2 2 0 13 Q-2 2 -13 0 Q-2 -2 0 -13Z" fill="#ffd66b" strokeWidth="1.4" />
      ))}
    </g>
  );
}
