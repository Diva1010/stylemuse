import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import type { Settings } from "../types";
import { canBuildLook, categoryFor, matchesCategory, savedForCategory } from "../lib/occasions";
import { feedbackSummary, NoOutfitsError, wardrobeIsStylable, type StyleContext } from "../lib/stylist";
import { createCollectionLook } from "../lib/collectionlook";
import { buildWearContext } from "../lib/wearctx";
import { preferenceText, normaliseProfile } from "../lib/profile";
import { BackIcon, ChevronRight } from "./icons";
import { OutfitCard } from "./OutfitCard";
import { Btn } from "./ui";

/** Opens the saved look(s) for a Home category, or offers to create the first one. */
export function CategoryView({ catId, settings, onAddClothes, onSettings, onBack }: { catId: string; settings: Settings; onAddClothes: () => void; onSettings: () => void; onBack: () => void }) {
  const cat = categoryFor(catId, settings);
  const items = useLiveQuery(() => db.items.toArray(), []);
  const outfits = useLiveQuery(() => db.outfits.toArray(), []);
  const [idx, setIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsClothes, setNeedsClothes] = useState(false);
  if (!cat || !items || !outfits) return null;

  const looks = savedForCategory(outfits, cat);
  const at = Math.min(idx, Math.max(0, looks.length - 1));
  const buildable = canBuildLook(items);

  async function create() {
    if (!cat || !items || !outfits) return;
    setError("");
    setNeedsClothes(false);
    setBusy(true);
    try {
      const byId = new Map(items.map((i) => [i.id, i]));
      const ctx: StyleContext = {
        request: cat.request,
        presets: cat.field === "aesthetic" ? [cat.label] : normaliseProfile(settings.profile).aesthetics.slice(0, 2),
        occasion: cat.occasion,
        weather: "",
        preferences: preferenceText(settings),
        count: 1,
        feedback: feedbackSummary(outfits, byId),
        wear: await buildWearContext(settings, items),
      };
      const cfg = { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs };
      const fresh = await createCollectionLook(cfg, items, ctx, outfits.filter((o) => o.saved));
      // A look made for this collection is kept in it, so the tile finds it next time.
      const fits = matchesCategory(fresh, cat);
      const kept = { ...fresh, saved: true, ...(cat.field === "aesthetic" ? { aesthetic: fits ? fresh.aesthetic : cat.label } : { occasion: fits ? fresh.occasion : cat.occasion }) };
      await db.outfits.add(kept);
      setIdx(0);
    } catch (e) {
      // Only a genuinely too-small wardrobe asks for more clothes; a stylist miss just says try again.
      const small = wardrobeIsStylable(items) !== null;
      setNeedsClothes(small);
      setError(e instanceof NoOutfitsError && !small ? "The stylist couldn't put a look together this time. Nothing is wrong with your wardrobe, so try again." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const ask = (
    <div className="card space-y-3 p-5 text-center" data-testid="category-empty">
      <p className="font-display text-xl">You don't have a saved {cat.noun} look yet.</p>
      {!buildable ? (
        <>
          <p className="text-sm text-stone-600">There aren't enough pieces in your wardrobe to build one (a dress, or a top and a bottom). Add some clothes and they'll be used for this collection.</p>
          <Btn onClick={onAddClothes}>Add clothes</Btn>
        </>
      ) : !settings.apiKey ? (
        <>
          <p className="text-sm text-stone-600">Add your Gemini API key in Settings first, then I can create one from your wardrobe.</p>
          <Btn onClick={onSettings}>Open Settings</Btn>
        </>
      ) : (
        <>
          <p className="text-sm text-stone-600">Would you like to create one now? It's built only from pieces you own.</p>
          <div className="flex justify-center gap-2">
            <Btn onClick={create} disabled={busy}>
              {busy ? "Creating…" : "Create one now"}
            </Btn>
            <Btn variant="ghost" onClick={onBack} disabled={busy}>
              Not now
            </Btn>
          </div>
        </>
      )}
    </div>
  );

  return (
    <section className="space-y-4" data-testid="category-view">
      <div className="hidden items-center gap-2 md:flex">
        <button aria-label="Back" onClick={onBack} className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm">
          <BackIcon />
        </button>
        <h2 className="font-display text-2xl">{cat.label}</h2>
      </div>
      {looks.length === 0 ? (
        ask
      ) : (
        <>
          {looks.length > 1 && (
            <div className="flex items-center justify-center gap-4">
              <button aria-label="Previous look" onClick={() => setIdx((at + looks.length - 1) % looks.length)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm">
                <BackIcon />
              </button>
              <span className="text-sm font-medium text-stone-600">
                {at + 1} / {looks.length}
              </span>
              <button aria-label="Next look" onClick={() => setIdx((at + 1) % looks.length)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm">
                <ChevronRight />
              </button>
            </div>
          )}
          <OutfitCard key={looks[at].id} outfit={looks[at]} settings={settings} />
          <div className="flex justify-center">
            <Btn variant="ghost" onClick={create} disabled={busy || !buildable || !settings.apiKey}>
              {busy ? "Creating…" : `Create another ${cat.noun} look`}
            </Btn>
          </div>
        </>
      )}
      {busy && looks.length === 0 && <p className="text-center text-sm text-stone-500">Putting a look together from your wardrobe…</p>}
      {error && (
        <div className="space-y-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="category-error">
          <p>{error}</p>
          <div className="flex gap-3">
            <button className="underline" onClick={create} disabled={busy}>
              Try again
            </button>
            {needsClothes && (
              <button className="underline" onClick={onAddClothes}>
                Add more clothes
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
