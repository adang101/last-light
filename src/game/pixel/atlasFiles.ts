/**
 * The shipped form of a battle-unit atlas: one indexed PNG per kind (public/pixel/units/<kind>.png,
 * written by scripts/build-pixel.mjs) plus a JSON table (<kind>.json). DOM-free, so the build script,
 * the tests and the browser's dev fallback (bake on demand when a file is missing) share it.
 *
 * Sheet layout: the 8 x 17 frame grid of atlas.ts, then one extra strip under it holding the unit's
 * contact shadow (the `shadow` frame; frames carry no shadow of their own, see unitShadow).
 */
import { PixelBuffer } from './buffer';
import {
  PIXEL_ATLAS_VERSION,
  unitShadow,
  type AtlasFrame,
  type PixelAtlas,
  type PixelUnitKind,
} from './atlas';

export const SHADOW_FRAME = 'shadow';
/** Where the files live, relative to the site base. */
export const PIXEL_UNIT_DIR = 'pixel/units/';
/** Fraction of the head height at which tracers, glows and floating numbers sit. */
export const CHEST_FRACTION = 0.55;

/** What `<kind>.json` holds. */
export interface AtlasFile {
  version: number;
  kind: PixelUnitKind;
  /** PNG size. */
  w: number;
  h: number;
  cell: { w: number; h: number };
  /** Feet anchor inside a cell. */
  anchor: { x: number; y: number };
  /** Contact shadow centre inside the `shadow` frame. */
  shadowAnchor: { x: number; y: number };
  /** Px from the feet to the top of the tallest idle frame (hit tests and bars sit above it). */
  headTop: number;
  /** Px from the feet to the chest (tracers, floating numbers, glows). */
  chest: number;
  /** Frame name to [x, y, w, h]. */
  frames: Record<string, [number, number, number, number]>;
}

/** The sheet with the shadow strip appended, and its table. */
export function buildAtlasFile(a: PixelAtlas): { sheet: PixelBuffer; file: AtlasFile } {
  const sh = unitShadow(a.spec);
  const stripY = a.sheet.h;
  const w = a.sheet.w;
  const h = stripY + sh.buf.h;
  const sheet = new PixelBuffer(w, h);
  sheet.blit(a.sheet, 0, 0);
  sheet.blit(sh.buf, 0, stripY);
  const frames: AtlasFile['frames'] = {};
  for (const f of a.frames) frames[f.name] = [f.x, f.y, f.w, f.h];
  frames[SHADOW_FRAME] = [0, stripY, sh.buf.w, sh.buf.h];
  const headTop = a.spec.marks?.head ?? measureHeadTop(a);
  return {
    sheet,
    file: {
      version: PIXEL_ATLAS_VERSION,
      kind: a.kind,
      w,
      h,
      cell: { ...a.cell },
      anchor: { ...a.anchor },
      shadowAnchor: { x: sh.ax, y: sh.ay },
      headTop,
      chest: a.spec.marks?.chest ?? Math.round(headTop * CHEST_FRACTION),
      frames,
    },
  };
}

/** Px between the feet anchor and the topmost opaque pixel of any idle frame. */
export function measureHeadTop(a: PixelAtlas): number {
  let top = a.anchor.y;
  for (const f of a.frames) {
    if (f.pose !== 'idle') continue;
    for (let y = 0; y < a.anchor.y; y++) {
      let hit = false;
      for (let x = 0; x < f.w && !hit; x++) hit = a.sheet.get(f.x + x, f.y + y) !== 0;
      if (hit) {
        top = Math.min(top, y);
        break;
      }
    }
  }
  return a.anchor.y - top;
}

/** The frame table a kind's file must have (names and rects), for tests and sanity checks. */
export function expectedFrames(frames: readonly AtlasFrame[]): string[] {
  return [...frames.map((f) => f.name), SHADOW_FRAME];
}
