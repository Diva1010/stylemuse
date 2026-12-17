import { useEffect, useState } from "react";
import { db } from "../db";
import type { Settings } from "../types";
import { deleteAllOriginals, formatBytes, originalsUsage, rebuildImage, type OriginalsUsage } from "../lib/pipeline";
import { BgRemovalError, getBgDiagnostics, removeBackground, resetBackgroundRemoval, type BgAttempt } from "../lib/bgremoval";
import { detectFit } from "../lib/classify";
import { blobToBase64 } from "../lib/image";
import { Btn, Field, Modal, inputCls } from "./ui";

function testCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e7e5e4";
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#1c1917";
  g.beginPath();
  g.roundRect(150, 110, 212, 300, 30);
  g.fill();
  return c;
}

/** Wardrobe photo settings: background removal, kept originals, refresh and testing. */
export function PhotoSettings({ settings, onChange, onClose }: { settings: Settings; onChange: (s: Settings) => void; onClose: () => void }) {
  const [msg, setMsg] = useState("");
  const [usage, setUsage] = useState<OriginalsUsage | null>(null);
  const [refresh, setRefresh] = useState<{ running: boolean; text: string }>({ running: false, text: "" });
  const refreshUsage = () => void originalsUsage().then(setUsage);
  useEffect(refreshUsage, []);
  const [fitRun, setFitRun] = useState<{ running: boolean; text: string }>({ running: false, text: "" });
  const [bgTest, setBgTest] = useState<{ running: boolean; status: string; lines: string[] }>({ running: false, status: "", lines: [] });
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });

  async function testBackground() {
    resetBackgroundRemoval();
    setBgTest({ running: true, status: "Starting…", lines: [] });
    const t0 = performance.now();
    const describe = (a: BgAttempt) => `${a.ok ? "✓" : "✗"} ${a.strategy}${a.ok ? ` (${(a.ms / 1000).toFixed(1)} s)` : `: ${a.error}`}`;
    try {
      const src = testCanvas();
      const out = await removeBackground(src, settings.bgModel, (m) => setBgTest((s) => ({ ...s, status: m })));
      const d = out.getContext("2d")!.getImageData(0, 0, out.width, out.height).data;
      let clear = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 32) clear++;
      const pct = Math.round((clear / (d.length / 4)) * 100);
      const ok = pct > 20 && pct < 95;
      setBgTest({
        running: false,
        status: "",
        lines: [
          ok
            ? `Works: ${getBgDiagnostics().working}, ${((performance.now() - t0) / 1000).toFixed(1)} s, ${pct}% of the test image became transparent.`
            : `The model ran but the result looks wrong (${pct}% transparent; expected roughly 40% to 80%).`,
          ...getBgDiagnostics().attempts.map(describe),
        ],
      });
    } catch (e) {
      const attempts = e instanceof BgRemovalError ? e.attempts : [];
      setBgTest({
        running: false,
        status: "",
        lines: ["Background removal does not work here. Reasons:", ...(attempts.length ? attempts.map(describe) : [e instanceof Error ? e.message : String(e)])],
      });
    }
  }
  return (
    <Modal onClose={onClose}>
      <div className="space-y-4" data-testid="photo-settings">
        <div>
          <h3 className="font-display text-2xl">Photo settings</h3>
          <p className="text-sm text-stone-500">Original photos, background removal and refresh.</p>
        </div>
      <Field label="Background-removal model (Hugging Face id; check its licence)">
        <input className={inputCls} value={settings.bgModel} onChange={(e) => set("bgModel", e.target.value.trim())} />
      </Field>
      <Field label="Model download address (advanced, optional)">
        <input
          className={inputCls}
          data-testid="bg-host"
          placeholder="https://… (leave empty to use the app's built-in address)"
          value={settings.bgHost ?? ""}
          onChange={(e) => set("bgHost", e.target.value.trim())}
        />
      </Field>
      <div className="space-y-2 card p-3" data-testid="originals">
        <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
          <input id="keep-originals" type="checkbox" checked={settings.keepOriginals} onChange={(e) => set("keepOriginals", e.target.checked)} />
          Keep the original photo of each new piece
        </label>
        <p className="text-xs text-stone-500">
          Stored in this browser next to the cutout (max 1600 px, about 150 to 400 KB each). It lets you view the photo as taken, and re-cut or undo the background removal later. Only affects items you add from now on.
        </p>
        <p className="text-xs text-stone-600" data-testid="originals-usage">
          {usage ? (usage.count ? `${usage.count} original photo${usage.count === 1 ? "" : "s"} kept, ${formatBytes(usage.bytes)}.` : "No originals kept yet.") : ""}
        </p>
        {settings.apiKey && (
          <div className="space-y-1.5">
            <Btn
              variant="ghost"
              disabled={fitRun.running}
              onClick={async () => {
                const missing = (await db.items.toArray()).filter((i) => !i.fit?.trim() && ["top", "dress", "bottom", "outerwear"].includes(i.category));
                if (!missing.length) return setFitRun({ running: false, text: "Every top, dress, bottom and jacket already has a fit." });
                let ok = 0;
                for (let k = 0; k < missing.length; k++) {
                  setFitRun({ running: true, text: `Checking fit ${k + 1} of ${missing.length}…` });
                  try {
                    const r = await detectFit({ apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs }, await blobToBase64(missing[k].thumb), missing[k].thumb.type || "image/png");
                    if (r) {
                      await db.items.update(missing[k].id, { fit: r.fit, ...(missing[k].silhouette?.trim() ? {} : { silhouette: r.silhouette }) });
                      ok++;
                    }
                  } catch {
                    /* leave this one as it was */
                  }
                }
                setFitRun({ running: false, text: `Done: fit added to ${ok} of ${missing.length} pieces.` });
              }}
            >
              {fitRun.running ? "Checking fit…" : "Fill in missing fit from photos"}
            </Btn>
            {fitRun.text && <p className="text-xs text-stone-600">{fitRun.text}</p>}
          </div>
        )}
        {!!usage?.count && (
          <div className="space-y-1" data-testid="refresh-photos">
            <Btn
              variant="ghost"
              disabled={refresh.running}
              onClick={async () => {
                if (!confirm(`Re-cut ${usage.count} piece${usage.count === 1 ? "" : "s"} from their kept originals at the higher quality, with even lighting? Each takes a few seconds. Pieces without a kept original are left as they are.`)) return;
                setRefresh({ running: true, text: "Starting…" });
                const all = (await db.items.toArray()).filter((i) => i.original);
                let ok = 0;
                let failed = 0;
                for (let k = 0; k < all.length; k++) {
                  setRefresh({ running: true, text: `Re-processing ${k + 1} of ${all.length}…` });
                  try {
                    await rebuildImage(all[k], "cutout", settings.bgModel);
                    ok++;
                  } catch {
                    failed++;
                  }
                }
                setRefresh({ running: false, text: `Done: ${ok} updated${failed ? `, ${failed} could not be re-cut and were left as they were` : ""}.` });
              }}
            >
              {refresh.running ? "Re-processing…" : "Refresh photos (sharper, even lighting)"}
            </Btn>
            {refresh.text && <p className="text-xs text-stone-600">{refresh.text}</p>}
          </div>
        )}
        {!!usage?.count && (
          <Btn
            variant="ghost"
            onClick={async () => {
              if (!confirm(`Delete the ${usage.count} kept original photos? Cutouts stay; you can no longer re-cut them.`)) return;
              const n = await deleteAllOriginals();
              refreshUsage();
              setMsg(`Deleted ${n} original photo${n === 1 ? "" : "s"}.`);
            }}
          >
            Delete all originals
          </Btn>
        )}
      </div>
      <div className="space-y-2 card p-3 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Btn variant="ghost" onClick={testBackground} disabled={bgTest.running}>
            {bgTest.running ? "Testing…" : "Test background removal"}
          </Btn>
          <span className="text-xs text-stone-500">{bgTest.running ? bgTest.status : "Downloads the model on first run; shows exactly why it fails if it does."}</span>
        </div>
        {!!bgTest.lines.length && (
          <ul className="space-y-0.5 font-mono text-xs text-stone-700" data-testid="bg-test-result">
            {bgTest.lines.map((l, i) => (
              <li key={i} className="break-words">
                {l}
              </li>
            ))}
          </ul>
        )}
      </div>
        {msg && <p className="text-sm text-stone-700">{msg}</p>}
        <div className="flex justify-end">
          <Btn onClick={onClose}>Done</Btn>
        </div>
      </div>
    </Modal>
  );
}
