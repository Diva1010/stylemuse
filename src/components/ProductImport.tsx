import { useRef, useState } from "react";
import { db } from "../db";
import type { Settings } from "../types";
import { classifyAndUpdate, processFile } from "../lib/pipeline";
import { cleanProductUrl, fetchProductImage, isHardToRead, itemFromProduct, ProductReadError, readProductPage, readProductText, type ProductDetails } from "../lib/product";
import { money } from "../lib/cost";
import { Btn, inputCls } from "./ui";

export function ProductImport({ settings, removeBg, disabled }: { settings: Settings; removeBg: boolean; disabled: boolean }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [details, setDetails] = useState<ProductDetails | null>(null);
  const [cleanUrl, setCleanUrl] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [imageNote, setImageNote] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState("");

  async function read() {
    setErr("");
    setMsg("");
    setDetails(null);
    setImage(null);
    setPasteOpen(false);
    const u = cleanProductUrl(url);
    if (!u) return setErr("Paste a full web link to one product page, e.g. https://shop.example.com/jacket.");
    setBusy("Reading the page…");
    try {
      const d = await readProductPage({ apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs }, u);
      setDetails(d);
      setCleanUrl(u);
      if (d.imageUrl) {
        setBusy("Downloading the product photo…");
        try {
          setImage(await fetchProductImage(d.imageUrl));
          setImageNote("Product photo downloaded.");
        } catch {
          setImageNote("The shop doesn't let this app download its photo. Save the product photo (or take a screenshot) and choose it below.");
        }
      } else setImageNote("The page didn't give a photo link. Choose a photo of the item below.");
    } catch (e) {
      setErr((e as Error).message);
      if (e instanceof ProductReadError) setPasteOpen(true);
    } finally {
      setBusy("");
    }
  }

  async function readPasted() {
    setErr("");
    setMsg("");
    const u = cleanProductUrl(url) ?? "";
    setBusy("Reading the pasted text…");
    try {
      const d = await readProductText({ apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs }, pasted, u);
      setDetails(d);
      setCleanUrl(u);
      setImage(null);
      setImageNote("Choose a photo of the item (save the product photo or take a screenshot).");
      setPasteOpen(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function add() {
    if (!details || !image) return;
    setErr("");
    setBusy("Adding…");
    try {
      const p = await processFile(image, { removeBg, bgModel: settings.bgModel, keepOriginal: settings.keepOriginals, onStatus: setBusy });
      const item = itemFromProduct(p, details, cleanUrl);
      await db.items.add(item);
      if (details.category === null && settings.apiKey) {
        setBusy("Classifying the photo…");
        await classifyAndUpdate(settings, [{ id: item.id, b64: p.classifyB64 }], setBusy);
        // the page's own name, brand, price and link stay
        await db.items.update(item.id, { name: details.name, brand: details.brand });
      }
      setMsg(`Added "${details.name}". It's marked "review" so you can check the details.`);
      setDetails(null);
      setImage(null);
      setUrl("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const off = disabled || !!busy;
  return (
    <div className="mt-5 space-y-2 border-t border-stone-200 pt-4" data-testid="product-import">
      <h3 className="font-medium text-stone-800">Or add from a product link</h3>
      <p className="text-xs text-stone-500">
        Gemini reads the page (1 call) and fills in the details, price and a link back. Some shops block it, and many block the photo download; then you choose the photo yourself.
      </p>
      <div className="flex gap-2">
        <input id="product-url" className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" disabled={off} onKeyDown={(e) => e.key === "Enter" && void read()} />
        <Btn onClick={read} disabled={off || !url.trim() || !settings.apiKey} title={settings.apiKey ? "" : "Add your Gemini key in Settings"}>
          Read page
        </Btn>
      </div>
      {isHardToRead(url.trim() ? (cleanProductUrl(url) ?? "") : "") && !details && (
        <p className="text-xs text-amber-700" data-testid="hard-to-read">Amazon blocks page readers, so this link won't open. You can paste the product details below after you press "Read page", or skip straight to it.</p>
      )}
      {busy && <p className="text-xs text-stone-600">{busy}</p>}
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800" data-testid="product-error">{err}</p>}
      {!details && (
        <button type="button" className="text-xs underline" data-testid="paste-toggle" onClick={() => setPasteOpen(!pasteOpen)} disabled={off}>
          {pasteOpen ? "Hide pasted details" : "Link doesn't work? Paste the product details instead"}
        </button>
      )}
      {pasteOpen && !details && (
        <div className="space-y-2" data-testid="paste-box">
          <textarea className={inputCls} rows={5} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Copy the product title, colour, material and price from the page and paste them here." disabled={off} />
          <Btn onClick={readPasted} disabled={off || pasted.trim().length < 8 || !settings.apiKey}>
            Read pasted details
          </Btn>
        </div>
      )}
      {msg && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900" data-testid="product-done">{msg}</p>}
      {details && (
        <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm" data-testid="product-details">
          <p className="font-medium">{details.name}</p>
          <p className="text-xs text-stone-600">
            {[details.brand, details.category ?? "category: from the photo", details.colours.join(" + "), details.material, details.price !== undefined ? money(details.price) : ""].filter(Boolean).join(" · ")}
          </p>
          <p className="text-xs text-stone-600" data-testid="product-image-note">{image ? `✓ ${imageNote}` : imageNote}</p>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) {
                setImage(f);
                setImageNote("Using your photo.");
              }
            }}
          />
          <div className="flex gap-2">
            <Btn variant="ghost" onClick={() => fileInput.current?.click()} disabled={off}>
              {image ? "Use a different photo" : "Choose the photo"}
            </Btn>
            <Btn onClick={add} disabled={off || !image}>
              Add to wardrobe
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}
