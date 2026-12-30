// Development only (?debug=hotspots): drag the rectangles, drag the corner to resize, then copy the numbers into the JSON file.
import { useRef, useState, type PointerEvent } from "react";
import type { Rect, Spots } from "./pictures";

const round = (n: number) => Math.round(n * 10) / 10;

export default function HotspotEditor({ name, spots }: { name: string; spots: Spots }) {
  const [rects, setRects] = useState<Record<string, Rect>>({ ...(spots as Record<string, Rect>) });
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; size: boolean; x: number; y: number; from: Rect } | null>(null);
  const json = `{\n  "sections": {\n${Object.entries(rects)
    .map(([k, r]) => `    "${k}": {"x": ${r.x}, "y": ${r.y}, "w": ${r.w}, "h": ${r.h}}`)
    .join(",\n")}\n  }\n}`;

  const down = (id: string, size: boolean) => (e: PointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, size, x: e.clientX, y: e.clientY, from: rects[id] };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !box.current) return;
    const b = box.current.getBoundingClientRect();
    const dx = ((e.clientX - d.x) / b.width) * 100;
    const dy = ((e.clientY - d.y) / b.height) * 100;
    const next = d.size ? { ...d.from, w: round(Math.max(2, d.from.w + dx)), h: round(Math.max(2, d.from.h + dy)) } : { ...d.from, x: round(d.from.x + dx), y: round(d.from.y + dy) };
    setRects((cur) => ({ ...cur, [d.id]: next }));
  };

  return (
    <div ref={box} className="absolute inset-0 z-30" data-testid="hotspot-editor" onPointerMove={move} onPointerUp={() => (drag.current = null)}>
      {Object.entries(rects).map(([id, r]) => (
        <div key={id} data-hotspot={id} onPointerDown={down(id, false)} className="absolute cursor-move touch-none overflow-hidden text-[10px] font-semibold text-white" style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%`, background: "rgba(220,40,120,0.25)", outline: "2px solid #c2185b" }}>
          <span style={{ background: "#c2185b" }}>
            {id} {r.x},{r.y} {r.w}×{r.h}
          </span>
          <span onPointerDown={down(id, true)} className="absolute bottom-0 right-0 h-4 w-4 cursor-se-resize touch-none" style={{ background: "#c2185b" }} />
        </div>
      ))}
      <textarea readOnly aria-label={`${name}.json`} value={json} onPointerDown={(e) => e.stopPropagation()} onFocus={(e) => e.currentTarget.select()} className="absolute bottom-1 left-1 h-28 w-72 max-w-[95%] p-1 font-mono text-[10px] text-black" style={{ background: "#fff" }} />
    </div>
  );
}
