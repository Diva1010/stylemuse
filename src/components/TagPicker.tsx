import { useState } from "react";
import { splitTags } from "../lib/tagvocab";

/**
 * Chips instead of a text box. Selected tags show as chips (tap to remove); "+" opens the suggestions to tap and a field
 * to create a new tag. `single` makes it a one-choice field (subcategory, brand). The value stays a comma-separated string
 * so the editor's form state and saving are unchanged.
 */
export function TagPicker({
  id,
  value,
  onChange,
  suggestions,
  single = false,
  addLabel = "Add",
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  suggestions: string[];
  single?: boolean;
  addLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const chosen = single ? (value.trim() ? [value.trim()] : []) : splitTags(value);
  const available = suggestions.filter((t) => !chosen.includes(t));

  const add = (t: string) => {
    const v = single ? t.trim() : t.trim().toLowerCase();
    if (!v) return;
    if (single) {
      onChange(v);
      setOpen(false);
    } else if (!chosen.includes(v)) onChange([...chosen, v].join(", "));
    setDraft("");
  };
  const remove = (t: string) => onChange(chosen.filter((x) => x !== t).join(", "));

  return (
    <div data-testid={`tags-${id}`} className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {chosen.map((t) => (
          <button key={t} type="button" aria-label={`Remove ${t}`} onClick={() => remove(t)} className="rounded-full bg-brand px-3 py-1 text-xs first-letter:uppercase text-white">
            {t} <span aria-hidden>✕</span>
          </button>
        ))}
        {!(single && chosen.length) && (
          <button type="button" aria-label={`${addLabel} ${id}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-base text-brand shadow-sm">
            {open ? "–" : "+"}
          </button>
        )}
        {single && chosen.length > 0 && (
          <button type="button" aria-label={`Change ${id}`} onClick={() => setOpen((o) => !o)} className="text-xs text-brand-dark underline">
            change
          </button>
        )}
        {!chosen.length && !open && <span className="text-xs text-stone-400">None yet</span>}
      </div>
      {open && (
        <div className="space-y-2 rounded-2xl bg-white/70 p-2.5" data-testid={`tags-${id}-panel`}>
          {available.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {available.map((t) => (
                <button key={t} type="button" onClick={() => add(t)} className="rounded-full bg-white px-3 py-1 text-xs first-letter:uppercase text-stone-700 shadow-sm">
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <input
              aria-label={`New ${id}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add(draft);
                }
              }}
              placeholder="Create a new one"
              className="min-w-0 grow rounded-full border border-stone-200 bg-white px-3 py-1.5 text-sm"
            />
            <button type="button" aria-label={`Create ${id}`} onClick={() => add(draft)} disabled={!draft.trim()} className="rounded-full bg-brand px-3 py-1.5 text-sm text-white disabled:opacity-40">
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
