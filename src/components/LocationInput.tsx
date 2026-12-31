import { useEffect, useId, useRef, useState } from "react";
import { MIN_QUERY, searchPlaces, validPlace, type Place } from "../lib/places";
import { inputCls } from "./ui";

/**
 * Text box with place suggestions after 3 letters. `place` is set only when the user picks a suggestion;
 * editing the text afterwards clears it, so a typo can never silently look like a chosen place.
 */
export function LocationInput({
  id,
  value,
  place,
  onChange,
  placeholder,
  fetchImpl,
  className = inputCls,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  value: string;
  place: Place | null | undefined;
  onChange: (text: string, place: Place | null) => void;
  placeholder?: string;
  fetchImpl?: typeof fetch;
}) {
  const listId = useId();
  const [options, setOptions] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [state, setState] = useState<"idle" | "loading" | "none" | "error">("idle");
  const seq = useRef(0);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = () => {
    clearTimeout(closeTimer.current); // a pending blur-close must not hide a list the user just re-opened
    setOpen(true);
  };
  const picked = validPlace(value, place);
  const typed = value.trim();

  useEffect(() => {
    if (picked || typed.length < MIN_QUERY) {
      setOptions([]);
      setState("idle");
      return;
    }
    const mine = ++seq.current;
    const ctl = new AbortController();
    setState("loading");
    const t = setTimeout(() => {
      searchPlaces(typed, fetchImpl, ctl.signal)
        .then((r) => {
          if (mine !== seq.current) return; // a newer keystroke owns the list
          setOptions(r);
          setActive(-1);
          setState(r.length ? "idle" : "none");
        })
        .catch((e) => {
          if (mine !== seq.current || (e as Error).name === "AbortError") return;
          setOptions([]);
          setState("error");
        });
    }, 250);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [typed, picked, fetchImpl]);

  function choose(p: Place) {
    onChange(p.label, p);
    setOpen(false);
    setOptions([]);
  }

  return (
    <div className="relative">
      <input
        id={id}
        className={className}
        style={style}
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value, null);
          show();
        }}
        onFocus={show}
        onBlur={() => {
          closeTimer.current = setTimeout(() => setOpen(false), 150);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && options.length) {
            e.preventDefault();
            show();
            setActive((a) => (a + 1) % options.length);
          } else if (e.key === "ArrowUp" && options.length) {
            e.preventDefault();
            setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
          } else if (e.key === "Enter" && open && options.length) {
            e.preventDefault();
            choose(options[active >= 0 ? active : 0]);
          } else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && options.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-stone-300 bg-white shadow-lg" data-testid="place-options">
          {options.map((o, i) => (
            <li key={o.label} role="option" aria-selected={i === active}>
              <button
                type="button"
                className={`w-full px-3 py-2 text-left text-sm ${i === active ? "bg-stone-100" : "hover:bg-stone-50"}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 min-h-4 text-xs" data-testid="place-status" aria-live="polite">
        {picked ? (
          <span className="text-emerald-700">✓ {place!.label}</span>
        ) : typed.length === 0 ? null : typed.length < MIN_QUERY ? (
          <span className="text-stone-500">Keep typing: suggestions appear after {MIN_QUERY} letters.</span>
        ) : state === "loading" ? (
          <span className="text-stone-500">Searching…</span>
        ) : state === "none" ? (
          <span className="text-red-700">No place found for "{typed}". Check the spelling.</span>
        ) : state === "error" ? (
          <span className="text-amber-700">Couldn't reach the place search (offline?). Weather will try to match the text you typed.</span>
        ) : (
          <span className="text-amber-700">Pick a place from the list so weather uses the right location.</span>
        )}
      </p>
    </div>
  );
}
