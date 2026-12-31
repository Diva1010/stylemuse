import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { useObjectUrl } from "../hooks";

export function Chip({
  active,
  onClick,
  children,
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3.5 py-1.5 text-sm transition ${
        active ? "border-brand bg-brand text-white shadow-sm" : "border-stone-200 bg-white text-stone-700 hover:border-lavender"
      }`}
    >
      {children}
    </button>
  );
}

export function Btn({
  children,
  onClick,
  variant = "primary",
  disabled,
  type = "button",
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  type?: "button" | "submit";
  title?: string;
}) {
  const styles = {
    primary: "bg-brand text-white shadow-sm shadow-brand/30 hover:bg-brand-dark",
    ghost: "border border-stone-200 bg-white text-stone-800 hover:border-lavender",
    danger: "border border-red-300 bg-white text-red-700 hover:bg-red-50",
  }[variant];
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-xl px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${styles}`}
    >
      {children}
    </button>
  );
}

export function Thumb({ blob, alt, className = "" }: { blob: Blob; alt: string; className?: string }) {
  const url = useObjectUrl(blob);
  if (!url) return <div className={`checker ${className}`} />;
  return <img src={url} alt={alt} className={`checker object-contain ${className}`} />;
}

export function Modal({ children, onClose, wide }: { children: ReactNode; onClose: () => void; wide?: boolean }) {
  // on <body>: a frosted card would otherwise hold the sheet inside itself
  return createPortal(
    <div data-glass="backdrop" className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6" onClick={onClose}>
      <div
        data-glass="sheet"
        className={`max-h-[92vh] w-full ${wide ? "max-w-4xl" : "max-w-2xl"} overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Field({ label, children, group = false }: { label: string; children: ReactNode; group?: boolean }) {
  // a group holds several buttons: a <label> would forward clicks on its title to the first one
  if (group)
    return (
      <div role="group" aria-label={label} className="block text-sm">
        <span className="mb-1 block font-medium text-stone-600">{label}</span>
        {children}
      </div>
    );
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-stone-600">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "w-full card px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15";
