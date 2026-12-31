import type { ReactNode } from "react";

type P = { className?: string; filled?: boolean };
const base = (children: ReactNode, { className = "h-5 w-5", filled }: P) => (
  <svg viewBox="0 0 24 24" className={className} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const HomeIcon = (p: P) => base(<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z" />, p);
export const HangerIcon = (p: P) => base(<><path d="M12 8V7a2 2 0 1 1 2 2" /><path d="M12 8.5 3.2 15.2a1.3 1.3 0 0 0 .8 2.3h16a1.3 1.3 0 0 0 .8-2.3z" /></>, p);
export const SparkleIcon = (p: P) => base(<><path d="M11 3.5l1.7 4.8 4.8 1.7-4.8 1.7L11 16.5l-1.7-4.8L4.5 10l4.8-1.7z" /><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" /></>, p);
export const HeartIcon = (p: P) => base(<path d="M12 20s-7.5-4.6-7.5-10.2A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 2.2C19.5 15.4 12 20 12 20z" />, p);
export const BookmarkIcon = (p: P) => base(<path d="M6.5 3.5h11v17.5L12 17l-5.5 4z" />, p);
export const UserIcon = (p: P) => base(<><circle cx="12" cy="8" r="3.8" /><path d="M4.5 20.5c.6-3.8 3.7-5.8 7.5-5.8s6.9 2 7.5 5.8" /></>, p);
export const SearchIcon = (p: P) => base(<><circle cx="11" cy="11" r="6" /><path d="m16 16 4.5 4.5" /></>, p);
export const PlusIcon = (p: P) => base(<path d="M12 5v14M5 12h14" />, p);
export const BackIcon = (p: P) => base(<path d="m14.5 5-7 7 7 7" />, p);
export const ChevronRight = (p: P) => base(<path d="m9.5 5 7 7-7 7" />, p);
export const ChevronDown = (p: P) => base(<path d="m5 9.5 7 7 7-7" />, p);
export const SendIcon = (p: P) => base(<path d="M4 12 20 4l-5.5 16-3-6.5z" />, p);
export const CalendarIcon = (p: P) => base(<><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M8 3v4M16 3v4M3.5 10h17" /></>, p);
export const ChartIcon = (p: P) => base(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>, p);
export const TopIcon = (p: P) => base(<path d="M8.5 3.5 3 6.5l2 4.2 2.8-1.2V20.5h8.4V9.5l2.8 1.2 2-4.2-5.5-3a3.5 3.5 0 0 1-7 0z" />, p);
export const BottomIcon = (p: P) => base(<path d="M7 3.5h10l1.2 17h-5l-1.2-9.5L10.8 20.5h-5z" />, p);
export const DressIcon = (p: P) => base(<path d="M9.5 3.5h5l-.8 5.5 4.3 11.5H6L10.3 9z" />, p);
export const CoatIcon = (p: P) => base(<path d="M9 3.5 4 6.5v14h5V10l3 3 3-3v10.5h5v-14l-5-3-3 3.5z" />, p);
export const ShoeIcon = (p: P) => base(<path d="M3 16.5V9l4 1.5 2.5-2 3.5 3 6 1.5a2 2 0 0 1 2 2v2.5H3z" />, p);
export const BagIcon = (p: P) => base(<><path d="M5.5 8.5h13l1 12h-15z" /><path d="M9 8.5a3 3 0 0 1 6 0" /></>, p);
export const GridIcon = (p: P) => base(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></>, p);
export const SuitcaseIcon = (p: P) => base(<><rect x="3.5" y="7.5" width="17" height="12" rx="2.5" /><path d="M9 7.5v-2a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2" /></>, p);
export const CheckIcon = (p: P) => base(<path d="m5 12.5 4.5 4.5L19 7.5" />, p);

/** The little hanger-in-a-circle badge used as a page ornament. */
export function HangerBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`relative inline-flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-white to-blush text-brand shadow-[0_8px_24px_-10px_rgba(106,74,140,0.5)] ring-1 ring-white ${className}`}>
      <HangerIcon className="h-8 w-8" />
      <SparkleIcon className="absolute -right-2 -top-1 h-4 w-4 text-gold" />
    </span>
  );
}
export const ShuffleIcon = (p: P) => base(<><path d="M16 4h4v4M4 20 20 4M16 20h4v-4M14.500 14.500 20 20M4 4l5 5" /></>, p);
export const RefreshIcon = (p: P) => base(<><path d="M19.500 9A8 8 0 0 0 5 8M4.500 15A8 8 0 0 0 19 16" /><path d="M19.500 4v5h-5M4.500 20v-5h5" /></>, p);
export const GearIcon = (p: P) => base(<><circle cx="12" cy="12" r="3.200" /><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100" /><circle cx="12" cy="12" r="6.500" /></>, p);
