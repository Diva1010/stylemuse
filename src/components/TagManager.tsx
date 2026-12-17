import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { TAG_KINDS, listTags, retag, type TagKind } from "../lib/tagmanage";
import { Modal } from "./ui";

/** Rename, merge or delete a tag on every piece at once. */
export function TagManager({ onClose }: { onClose: () => void }) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const [kind, setKind] = useState<TagKind>("style");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState("");
  const tags = items ? listTags(items, kind) : [];
  const target = draft.trim() ? tags.find((t) => t.tag.toLowerCase() === draft.trim().toLowerCase() && t.tag.toLowerCase() !== (editing ?? "").toLowerCase()) : undefined;

  async function apply(from: string, to: string, what: string) {
    if (!items) return;
    const changes = retag(items, kind, from, to);
    await db.transaction("rw", db.items, async () => {
      for (const c of changes) await db.items.update(c.id, { ...c.patch, updatedAt: Date.now() });
    });
    setMsg(`${what} on ${changes.length} piece${changes.length === 1 ? "" : "s"}.`);
    setEditing(null);
    setDraft("");
  }

  return (
    <Modal onClose={onClose}>
      <div className="space-y-3" data-testid="tag-manager">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl">Manage tags</h3>
            <p className="text-sm text-stone-500">Rename, merge or delete a tag on every piece at once.</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-full bg-stone-100 px-3 py-1 text-stone-600">✕</button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TAG_KINDS.map((k) => (
            <button key={k.kind} type="button" aria-pressed={kind === k.kind} onClick={() => { setKind(k.kind); setEditing(null); setDraft(""); setMsg(""); }} className={`rounded-full px-3 py-1 text-xs ${kind === k.kind ? "bg-brand text-white" : "bg-white text-stone-600 shadow-sm"}`}>
              {k.label}
            </button>
          ))}
        </div>
        {msg && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800" data-testid="tag-msg">{msg}</p>}
        {!items ? (
          <p className="text-sm text-stone-500">Loading…</p>
        ) : tags.length === 0 ? (
          <p className="text-sm text-stone-500">Nothing here yet. Tags you add to pieces appear in this list.</p>
        ) : (
          <ul className="max-h-[55vh] space-y-1.5 overflow-y-auto" data-testid="tag-list">
            {tags.map((t) => (
              <li key={t.tag} className="rounded-xl bg-white p-2.5 shadow-sm" data-testid="tag-row" data-tag={t.tag}>
                {editing === t.tag ? (
                  <div className="space-y-2">
                    <input autoFocus aria-label={`New name for ${t.tag}`} value={draft} onChange={(e) => setDraft(e.target.value)} className="w-full rounded-full border border-stone-200 px-3 py-1.5 text-sm" />
                    {target && <p className="text-xs text-amber-800" data-testid="merge-hint">"{target.tag}" already exists ({target.count}): the two will be merged.</p>}
                    <div className="flex gap-2">
                      <button type="button" disabled={!draft.trim() || draft.trim() === t.tag} onClick={() => apply(t.tag, draft, target ? "Merged" : "Renamed")} className="rounded-full bg-brand px-3 py-1 text-xs text-white disabled:opacity-40">{target ? "Merge" : "Rename"}</button>
                      <button type="button" onClick={() => { setEditing(null); setDraft(""); }} className="rounded-full bg-stone-100 px-3 py-1 text-xs">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 grow truncate text-sm first-letter:uppercase">{t.tag}</span>
                    <span className="text-xs text-stone-400">{t.count} piece{t.count === 1 ? "" : "s"}</span>
                    <button type="button" aria-label={`Rename ${t.tag}`} onClick={() => { setEditing(t.tag); setDraft(t.tag); setMsg(""); }} className="text-xs text-brand-dark underline">Rename</button>
                    <button
                      type="button"
                      aria-label={`Delete ${t.tag}`}
                      onClick={() => {
                        if (confirm(`Remove "${t.tag}" from ${t.count} piece${t.count === 1 ? "" : "s"}? The pieces stay.`)) void apply(t.tag, "", "Removed");
                      }}
                      className="text-xs text-red-700 underline"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
