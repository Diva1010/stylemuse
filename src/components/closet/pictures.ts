import type { ClosetSet, SectionId } from "../../lib/closet";
import womenWide from "../../data/closet/women-overview-wide.json";
import womenTall from "../../data/closet/women-overview-tall.json";
import menWide from "../../data/closet/men-overview-wide.json";
import menTall from "../../data/closet/men-overview-tall.json";
import neutralWide from "../../data/closet/neutral-overview-wide.json";
import neutralTall from "../../data/closet/neutral-overview-tall.json";
import womenRail from "../../data/closet/women-rail.json";
import menRail from "../../data/closet/men-rail.json";
import neutralRail from "../../data/closet/neutral-rail.json";

/** A place in a picture, in percent of its width and height. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Shape = "wide" | "tall";
export type Spots = Partial<Record<SectionId, Rect>>;

export const SPOTS: Record<ClosetSet, Record<Shape, Spots>> = {
  women: { wide: womenWide.sections, tall: womenTall.sections },
  men: { wide: menWide.sections, tall: menTall.sections },
  neutral: { wide: neutralWide.sections, tall: neutralTall.sections },
};

export const overviewSrc = (set: ClosetSet, shape: Shape) => `${import.meta.env.BASE_URL}art/closet/${set}-overview-${shape}.webp`;

/** Heights (percent of the picture) of the rail and of the shelf's top, and how far the rail runs. */
export const RAILS: Record<ClosetSet, { y: number; left: number; right: number; shelf: number }> = {
  women: womenRail.rail,
  men: menRail.rail,
  neutral: neutralRail.rail,
};

export const railSrc = (set: ClosetSet) => `${import.meta.env.BASE_URL}art/closet/${set}-rail.webp`;
