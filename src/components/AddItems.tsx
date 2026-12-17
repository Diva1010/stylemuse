import { useRef, useState } from "react";
import { db } from "../db";
import type { Settings } from "../types";
import { classifyAndUpdate, newItemFrom, processFile } from "../lib/pipeline";
import { cropFiles, detectionImage } from "../lib/image";
import { detectGarments } from "../lib/scan";
import { ProductImport } from "./ProductImport";
import { Btn, Modal } from "./ui";

export function AddItems({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [removeBg, setRemoveBg] = useState(true);
  const [multi, setMulti] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [log, setLog] = useState<string[]>([]);

  const push = (m: string) => setLog((l) => [...l.slice(-30), m]);

  /** Splits each photo into one file per garment (one Gemini call per photo). Photos with fewer than two pieces found are kept whole. */
  async function split(files: File[]): Promise<File[]> {
    if (!settings.apiKey) {
      push("Splitting photos needs a Gemini key (Settings). Adding each photo as one piece instead.");
      return files;
    }
    const out: File[] = [];
    let n = 0;
    for (const f of files) {
      n++;
      setStatus(`Looking for separate pieces in photo ${n}/${files.length}…`);
      try {
        const img = await detectionImage(f);
        const found = await detectGarments(
          { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs },
          img.b64,
          img.width,
          img.height,
        );
        if (found.length >= 2) {
          out.push(...(await cropFiles(f, f.name, found.map((d) => d.rect))));
          push(`${f.name}: found ${found.length} pieces${found.some((d) => d.label) ? " (" + found.map((d) => d.label).filter(Boolean).join(", ") + ")" : ""}.`);
        } else {
          out.push(f);
          push(`${f.name}: ${found.length === 1 ? "one piece" : "no separate pieces found"}; added as it is.`);
        }
      } catch (e) {
        out.push(f);
        push(`${f.name}: couldn't split (${(e as Error).message}); added as one piece.`);
      }
    }
    return out;
  }

  async function run(chosen: File[]) {
    if (!chosen.length) return;
    setBusy(true);
    setLog([]);
    const files = multi ? await split(chosen) : chosen;
    const queue: { id: string; b64: string }[] = [];
    let n = 0;
    let bgErrorShown = false;
    for (const f of files) {
      n++;
      setStatus(`Processing photo ${n}/${files.length}…`);
      try {
        const p = await processFile(f, { removeBg, bgModel: settings.bgModel, keepOriginal: settings.keepOriginals, onStatus: setStatus });
        const item = newItemFrom(p);
        await db.items.add(item);
        queue.push({ id: item.id, b64: p.classifyB64 });
        push(`✓ ${f.name}${p.bgRemoved || !removeBg ? "" : " (background kept)"}`);
        if (p.bgError && !bgErrorShown) {
          bgErrorShown = true; // one explanation per batch is enough
          push(`Background removal failed: ${p.bgError}. See Settings → Test background removal.`);
        }
      } catch (e) {
        push(`✗ ${f.name}: ${(e as Error).message}`);
      }
    }
    if (queue.length) {
      if (!settings.apiKey) {
        push("No Gemini key set: items saved as 'Untitled'. Add a key in Settings, then edit items manually.");
      } else {
        const r = await classifyAndUpdate(settings, queue, setStatus);
        push(`AI classified ${r.ok} item(s)${r.failed ? `, ${r.failed} need manual details` : ""}.`);
        if (r.error) push(`Gemini: ${r.error}`);
      }
    }
    setStatus("Done. Items marked 'review' were filled in by AI: check them.");
    setBusy(false);
  }

  return (
    <Modal onClose={busy ? () => {} : onClose}>
      <h2 className="mb-1 font-display text-2xl">Add clothes</h2>
      <p className="mb-4 text-sm text-stone-600">
        Photograph each piece on a plain, well-lit surface, one item per photo (or tick the box below for photos with several pieces). Select several photos at once.
      </p>
      <label className="mb-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} disabled={busy} />
        Remove background on-device (first time downloads a model; uncheck to skip)
      </label>
      <label className="mb-4 flex items-center gap-2 text-sm">
        <input id="multi-scan" type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} disabled={busy} />
        My photos show several pieces (flat lay, rail): find and split them (1 Gemini call per photo)
      </label>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void run(files);
        }}
      />
      <div className="flex gap-2">
        <Btn onClick={() => input.current?.click()} disabled={busy}>
          {busy ? "Working…" : "Choose photos"}
        </Btn>
        <Btn variant="ghost" onClick={onClose} disabled={busy}>
          Close
        </Btn>
      </div>
      <ProductImport settings={settings} removeBg={removeBg} disabled={busy} />
      {status && <p className="mt-4 text-sm font-medium text-stone-700">{status}</p>}
      {log.length > 0 && (
        <ul className="mt-2 max-h-48 space-y-0.5 overflow-y-auto text-xs text-stone-600">
          {log.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
