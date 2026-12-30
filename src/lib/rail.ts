// The arithmetic of the closet rail: how far it scrolls, where it comes to rest and which pieces are near enough to draw.
// `step` is the distance from one piece to the next, `piece` the width of one, `view` the width of the stage. All in pixels.

export interface RailSize {
  count: number;
  step: number;
  piece: number;
  view: number;
  /** Clear space kept at each end. */
  pad: number;
}

const span = (r: RailSize) => Math.max(0, r.count - 1) * r.step + r.piece;

export const maxOffset = (r: RailSize): number => Math.max(0, span(r) - (r.view - 2 * r.pad));

export const clampOffset = (offset: number, r: RailSize): number => Math.min(maxOffset(r), Math.max(0, offset));

/** The resting place nearest to `offset`: a whole number of pieces along, or the far end. */
export function snapOffset(offset: number, r: RailSize): number {
  const max = maxOffset(r);
  const at = clampOffset(offset, r);
  const whole = Math.min(max, Math.round(at / r.step) * r.step);
  return Math.abs(max - at) < Math.abs(whole - at) ? max : whole;
}

/** Left edge of piece `i`. A rail with room to spare hangs its pieces in the middle. */
export function pieceLeft(i: number, offset: number, r: RailSize): number {
  const start = maxOffset(r) === 0 ? (r.view - span(r)) / 2 : r.pad;
  return start + i * r.step - offset;
}

/** The smallest move that brings piece `i` fully into view, with room to turn it. */
export function offsetToShow(i: number, offset: number, r: RailSize): number {
  const room = r.piece * 0.3;
  const left = pieceLeft(i, offset, r);
  if (left < r.pad + room) return snapOffset(offset - (r.pad + room - left) - r.step / 2, r);
  const over = left + r.piece - (r.view - r.pad - room);
  return over > 0 ? snapOffset(offset + over + r.step / 2, r) : clampOffset(offset, r);
}

/** Where a flick comes to rest. `velocity` is in pixels of offset per millisecond. */
export const flingTarget = (offset: number, velocity: number, r: RailSize): number => snapOffset(offset + velocity * 260, r);

export const VIRTUAL_OVER = 40;

/** The indexes to draw: all of a short rail, only those in or near the view on a long one. */
export function drawnRange(offset: number, r: RailSize): [number, number] {
  if (r.count <= VIRTUAL_OVER) return [0, r.count - 1];
  const first = Math.floor((offset - r.pad) / r.step) - 4;
  const last = Math.ceil((offset + r.view) / r.step) + 4;
  return [Math.max(0, first), Math.min(r.count - 1, last)];
}
