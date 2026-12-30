import type { Rect } from "./pictures";

/** A plain closet drawn in CSS, for when the picture is missing: wall, wood floor and a brass rail in each bay. */
export function ClosetFallback({ spots }: { spots: Rect[] }) {
  return (
    <div aria-hidden className="absolute inset-0" data-testid="closet-fallback" style={{ background: "linear-gradient(180deg, #f4ebe2 0%, #eaddd0 76%, #b98a5e 76%, #9c6f47 100%)" }}>
      <div className="absolute inset-x-0 bottom-0 h-[24%]" style={{ background: "repeating-linear-gradient(90deg, rgba(0,0,0,0.12) 0 1px, transparent 1px 9%)" }} />
      {spots.map((r, i) => (
        <div key={i} className="absolute rounded-t-lg" style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%`, background: "#fbf6f0", boxShadow: "inset 0 0 0 2px #dccab8" }}>
          <div className="absolute inset-x-[4%] top-[18%] h-[3px] rounded-full" style={{ background: "linear-gradient(180deg, #e8cf8c, #a9832f)" }} />
        </div>
      ))}
    </div>
  );
}
