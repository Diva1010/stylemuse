import { useState } from "react";
import { MAX_INSPIRATION } from "../lib/occasions";
import { EMOJI_GROUPS, artFor, firstEmoji, imageToDataUrl, moveArt, type ArtMap } from "../lib/cardart";
import { ChevronRight } from "./icons";
import { Btn, Chip, Modal, inputCls } from "./ui";

export interface EditableCard {
  id: string;
  label: string;
}

const clean = (xs: EditableCard[]): EditableCard[] => {
  const seen = new Set<string>();
  const out: EditableCard[] = [];
  for (const x of xs) {
    const label = x.label.trim().replace(/\s+/g, " ").slice(0, 30);
    if (label && !seen.has(label.toLowerCase())) {
      seen.add(label.toLowerCase());
      out.push({ ...x, label });
    }
  }
  return out.slice(0, MAX_INSPIRATION);
};

/** Reorder, rename, remove and add Home cards, and give each a sticker (emoji) or photo. Every change is saved straight away. */
export function CardEditor({
  title,
  blurb,
  cards,
  onChange,
  makeId,
  renameKeepsId,
  suggestions,
  art,
  onArt,
  onReset,
  onClose,
  testId,
  rowTestId,
}: {
  title: string;
  blurb: string;
  cards: EditableCard[];
  onChange: (xs: EditableCard[]) => void;
  makeId: (label: string) => string;
  renameKeepsId: boolean;
  suggestions: string[];
  art: ArtMap;
  onArt: (a: ArtMap) => boolean;
  onReset: () => void;
  onClose: () => void;
  testId: string;
  rowTestId: string;
}) {
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<"emoji" | "photo">("emoji");
  const [pickEmoji, setPickEmoji] = useState("");
  const [pickImage, setPickImage] = useState<string | undefined>();
  const [custom, setCustom] = useState("");
  const [warn, setWarn] = useState("");
  const set = (xs: EditableCard[]) => onChange(clean(xs));
  const has = (n: string) => cards.some((c) => c.label.toLowerCase() === n.trim().toLowerCase());
  const full = cards.length >= MAX_INSPIRATION;
  const add = (n: string) => {
    if (n.trim() && !has(n) && !full) set([...cards, { id: makeId(n.trim()), label: n.trim() }]);
  };
  const move = (i: number, d: -1 | 1) => {
    const xs = [...cards];
    const j = i + d;
    if (j < 0 || j >= xs.length) return;
    [xs[i], xs[j]] = [xs[j], xs[i]];
    set(xs);
  };
  const openSheet = (c: EditableCard) => {
    const a = artFor(art, c.id);
    setSheetFor(c.id);
    setDraft(c.label);
    setMode(a.image ? "photo" : "emoji");
    setPickEmoji(a.emoji);
    setPickImage(a.image);
    setWarn("");
  };
  /** Name, sticker and photo are applied together when the person taps Save changes. */
  const saveSheet = (c: EditableCard) => {
    const next = draft.trim().replace(/\s+/g, " ");
    if (!next) return setWarn("Give the card a name.");
    if (has(next) && next.toLowerCase() !== c.label.toLowerCase()) return setWarn(`You already have a card called "${next}".`);
    const id = renameKeepsId ? c.id : makeId(next);
    let map = id !== c.id ? moveArt(art, c.id, id) : art;
    const entry: { emoji?: string; image?: string } = { ...(map[id] ?? {}), emoji: pickEmoji };
    if (mode === "photo" && pickImage) entry.image = pickImage;
    else delete entry.image;
    map = { ...map, [id]: entry };
    if (!onArt(map)) return setWarn("This browser has no room left to keep that picture. Try a smaller photo or a sticker.");
    set(cards.map((x) => (x.id === c.id ? { ...x, id, label: next } : x)));
    setSheetFor(null);
  };
  const pool = suggestions.filter((s) => !has(s));

  const sheetCard = cards.find((c) => c.id === sheetFor);
  if (sheetCard) {
    const previewArt = { emoji: pickEmoji, image: mode === "photo" ? pickImage : undefined };
    return (
      <Modal onClose={() => setSheetFor(null)}>
        <div data-testid="card-sheet">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl">Edit card</h3>
            <button type="button" aria-label="Close editor" onClick={() => setSheetFor(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-stone-100 text-stone-600">✕</button>
          </div>
          <div className="mt-3 flex flex-col items-center" data-testid="card-preview">
            <div className="relative flex h-28 w-24 flex-col items-center justify-end overflow-hidden rounded-2xl bg-gradient-to-br from-[#f6e0e8] to-[#e9cfe0] p-2 shadow-sm">
              {previewArt.image && <img src={previewArt.image} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              {previewArt.emoji && <span aria-hidden className={previewArt.image ? "absolute left-2 top-1.5 text-2xl" : "flex grow items-center justify-center text-5xl leading-none"}>{previewArt.emoji}</span>}
              <span className="relative max-w-full truncate rounded-full bg-white/85 px-2 py-0.5 font-display text-[0.8rem]">{draft.trim() || "Name"}</span>
            </div>
            <p className="mt-1 text-xs text-stone-500">Card preview</p>
          </div>
          <label className="mt-4 block text-sm font-medium text-stone-700" htmlFor="card-name">Card name</label>
          <input id="card-name" className={`${inputCls} mt-1`} list="card-suggestions" value={draft} maxLength={30} onChange={(e) => setDraft(e.target.value)} />
          <datalist id="card-suggestions">{suggestions.map((p) => <option key={p} value={p} />)}</datalist>

          <p className="mt-5 text-sm font-medium text-stone-700">Choose your card appearance</p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Card appearance">
            {([["emoji", pickEmoji || "✨", "Emoji sticker", "A sticker above the name"], ["photo", "🖼️", "Background photo", "Upload your own"]] as const).map(([m, icon, t, sub]) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`flex flex-col items-center gap-0.5 rounded-2xl border p-3 text-center ${mode === m ? "border-brand bg-brand-soft" : "border-stone-200 bg-white"}`}>
                <span aria-hidden className="text-2xl">{icon}</span>
                <span className="text-sm font-medium">{t}</span>
                {mode === m ? <span className="rounded-full bg-emerald-50 px-2 text-[11px] text-emerald-700">Selected</span> : <span className="text-[11px] text-stone-500">{sub}</span>}
              </button>
            ))}
          </div>

          {mode === "emoji" ? (
            <div className="mt-3 space-y-3 rounded-2xl bg-stone-50 p-3" data-testid="sticker-panel">
              <p className="text-sm font-medium text-stone-700">Choose an emoji</p>
              {EMOJI_GROUPS.map((g) => (
                <div key={g.name}>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-500">{g.name}</p>
                  <div className="flex flex-wrap gap-1">
                    {g.items.map((e) => (
                      <button key={e} type="button" aria-label={`Use ${e} for ${sheetCard.label}`} aria-pressed={pickEmoji === e} onClick={() => setPickEmoji(e)} className={`h-10 w-10 rounded-lg text-xl hover:bg-white ${pickEmoji === e ? "bg-white ring-2 ring-brand" : ""}`}>
                        {e}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <input
                className={`${inputCls} w-full py-1`}
                placeholder="Or type or paste any emoji"
                aria-label={`Emoji for ${sheetCard.label}`}
                onChange={(e) => {
                  const em = firstEmoji(e.target.value);
                  if (em) {
                    setPickEmoji(em);
                    e.target.value = "";
                  }
                }}
              />
              {pickEmoji && <button type="button" className="text-xs text-stone-600 underline" onClick={() => setPickEmoji("")}>Remove sticker</button>}
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-stone-50 p-3" data-testid="photo-panel">
              <label className="cursor-pointer rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm hover:border-lavender">
                {pickImage ? "Choose a different photo" : "Upload a photo"}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  aria-label={`Photo for ${sheetCard.label}`}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    try {
                      setPickImage(await imageToDataUrl(f));
                      setWarn("");
                    } catch {
                      setWarn("That file couldn't be read as a picture.");
                    }
                  }}
                />
              </label>
              {pickImage && <button type="button" className="text-xs text-stone-600 underline" onClick={() => { setPickImage(undefined); setMode("emoji"); }}>Remove photo</button>}
              {!pickImage && <span className="text-xs text-stone-500">Pick a picture to put behind the name.</span>}
            </div>
          )}
          {warn && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{warn}</p>}

          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="grow" />
            <button type="button" aria-label={`Remove ${sheetCard.label}`} onClick={() => { set(cards.filter((x) => x.id !== sheetCard.id)); setSheetFor(null); }} className="text-red-700 underline">Remove card</button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Btn onClick={() => saveSheet(sheetCard)}>Save changes</Btn>
            <Btn variant="ghost" onClick={() => setSheetFor(null)}>Cancel</Btn>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose}>
      <div data-testid={testId}>
        <h3 className="font-display text-2xl">{title}</h3>
        <p className="mt-1 text-sm text-stone-500">{blurb}</p>
        <ul className="mt-4 space-y-2">
          {cards.map((c, i) => {
            const a = artFor(art, c.id);
            return (
              <li key={c.id} className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={`Edit ${c.label}`}
                  data-testid={rowTestId}
                  onClick={() => openSheet(c)}
                  className="flex min-w-0 grow items-center gap-3 rounded-2xl border border-stone-200 bg-white px-3 py-2.5 text-left shadow-sm transition hover:border-lavender"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-stone-50 text-3xl">
                    {a.image ? <img src={a.image} alt="" className="h-full w-full object-cover" /> : a.emoji ? <span aria-hidden>{a.emoji}</span> : <span className="text-sm text-stone-400">+</span>}
                  </span>
                  <span className="min-w-0 grow">
                    <span className="block truncate font-medium" data-row-label>{c.label}</span>
                    <span className="block text-xs text-stone-500">{a.image ? "Custom photo" : a.emoji ? "Emoji sticker" : "No picture"}</span>
                  </span>
                  <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700">Edit</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-stone-400" />
                </button>
                <span className="flex shrink-0 flex-col">
                  <button type="button" aria-label={`Move ${c.label} up`} disabled={i === 0} onClick={() => move(i, -1)} className="flex h-7 w-8 items-center justify-center rounded-t-lg bg-stone-100 text-stone-600 disabled:opacity-30">▲</button>
                  <button type="button" aria-label={`Move ${c.label} down`} disabled={i === cards.length - 1} onClick={() => move(i, 1)} className="mt-px flex h-7 w-8 items-center justify-center rounded-b-lg bg-stone-100 text-stone-600 disabled:opacity-30">▼</button>
                </span>
              </li>
            );
          })}
          {cards.length === 0 && <li className="text-sm text-stone-500">No cards. Add one below, or reset to the defaults.</li>}
        </ul>
        {warn && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{warn}</p>}
        <datalist id="card-suggestions">
          {suggestions.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>

        <p className="mt-5 text-sm font-medium text-stone-600">Add a card{full ? ` (the limit is ${MAX_INSPIRATION})` : ""}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {pool.map((s) => (
            <Chip key={s} active={false} onClick={() => add(s)}>
              + {s}
            </Chip>
          ))}
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add(custom);
            setCustom("");
          }}
        >
          <input className={`${inputCls} grow`} placeholder="Your own, e.g. Coastal Grandmother" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Custom card name" />
          <Btn type="submit" variant="ghost" disabled={full || !custom.trim() || has(custom.trim())}>
            Add
          </Btn>
        </form>
        <div className="mt-5 flex justify-between">
          <Btn variant="ghost" onClick={onReset}>
            Reset to defaults
          </Btn>
          <Btn onClick={onClose}>Done</Btn>
        </div>
      </div>
    </Modal>
  );
}
