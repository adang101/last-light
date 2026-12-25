/**
 * The P2 board atlases: every ground texture, face strip, hazard, prop and run piece of the battle board, baked at
 * build time (`npm run build:pixel` -> public/pixel/tiles/<set>.png + .json) into a few indexed sheets. DOM-free,
 * so the build script, the tests and the browser's dev fallback (bake a set when its file is missing or stale)
 * share it.
 *
 * Frame names:
 * - `s:<tex>` a surface texture (PATCH_W x PATCH_H, one whole period, see ground.ts);
 * - `f:<style>:<l|r>:<h>` a face strip FACE_W wide and h px tall (raised tiles: HIGH_PX, the board's edge: SKIRT_PX);
 * - `z:<style>:<v>` a hazard tile (64 x 33, the diamond's top corner at (32, 0));
 * - `p:<kind>:<rot>` a prop at a camera rotation, anchored at the tile centre;
 * - `r:<kind>:<mask>:<v>` a run piece for a neighbour mask (camera frame), anchored at the tile centre.
 */
import { PixelBuffer } from './buffer';
import {
  HANGAR_SURFACE_TEX,
  RANGE_SURFACE_TEX,
  WRECK_SURFACE_TEX,
  FACE_STYLES,
  HAZARD_STYLES,
  HIGH_PX,
  SKIRT_PX,
  SURFACE_TEX,
  paintFace,
  paintHazard,
  paintSurfacePatch,
  type SurfaceTex,
} from './ground';
import {
  HANGAR_PROP_KINDS,
  RANGE_PROP_KINDS,
  CALL_PROP_KINDS,
  WAR_PROP_KINDS,
  WRECK_PROP_KINDS,
  PROP_KINDS,
  PROP_ROTATIONS,
  propPiece,
  runPiece,
  runVariants,
  type PieceSprite,
  type PropKind,
  type RunKind,
} from './boardProps';
import type { ArtBiome } from '../art3d/shared';

/** Bump when any board art changes (and run `npm run build:pixel`). */
export const PIXEL_TILES_VERSION = 4;
/** Where the files live, relative to the site base. */
export const PIXEL_TILE_DIR = 'pixel/tiles/';

/**
 * The sets. `war` (M4e: the drop pod's frames, the Sabotage cores and charge, the Rescue pen and captives) is loaded
 * by the ground war's maps, `calls` (M4k: boardCall.ts) by a call's. `wreck` (P7: the Kindling crash site's furrow, hull, wing, debris, pod and objective sprites) and `range`
 * (P7: the Anvil range's floor, lanes, barriers, blast walls and targets) are loaded on top of a biome's sets by the
 * maps that need them (`setsForTheme`). `hangar` (K3, boardHangar.ts) is the Ember's hangar deck, with `ground` alone under it.
 */
export const TILE_SETS = [
  'ground',
  'props',
  'human',
  'aegis',
  'canyon',
  'farmland',
  'wreck',
  'range',
  'war',
  'calls',
  'hangar',
] as const;
export type TileSet = (typeof TILE_SETS)[number];

const SET_RUNS: Record<TileSet, readonly RunKind[]> = {
  ground: [],
  props: [],
  human: ['h_wall', 'h_window', 'h_inner', 'h_roof', 'h_roofdoor', 'block'],
  aegis: ['a_wall', 'a_window', 'a_inner', 'a_roof', 'a_roofdoor', 'vwall', 'vlow'],
  canyon: ['cliff'],
  farmland: ['hedge', 'stonewall', 'fence', 'drystone'],
  wreck: ['wreck_hull'],
  range: [],
  war: [],
  calls: [],
  hangar: [],
};

/** Extra surfaces and props of the P7 sets. */
const SET_SURFACES: Partial<Record<TileSet, readonly SurfaceTex[]>> = {
  ground: SURFACE_TEX,
  wreck: WRECK_SURFACE_TEX,
  range: RANGE_SURFACE_TEX,
  hangar: HANGAR_SURFACE_TEX,
};
const SET_PROPS: Partial<Record<TileSet, readonly PropKind[]>> = {
  props: PROP_KINDS,
  wreck: WRECK_PROP_KINDS,
  range: RANGE_PROP_KINDS,
  war: WAR_PROP_KINDS,
  calls: CALL_PROP_KINDS,
  hangar: HANGAR_PROP_KINDS,
};

/** A board theme over a biome (P7): the Kindling crash site or the Anvil range. */
export type BoardThemeId = 'crash_site' | 'range' | 'ground_war' | 'call' | 'call_pod' | 'hangar';

/** The sets a map's battle loads: its biome's, plus its theme's. */
export function setsForTheme(b: ArtBiome, theme?: BoardThemeId | null): TileSet[] {
  const base = setsForBiome(b);
  if (theme === 'crash_site') return [...base, 'wreck'];
  if (theme === 'range') return [...base, 'range'];
  // K3: the hangar deck is all its own: nothing of a biome is drawn but the board's edge.
  if (theme === 'hangar') return ['ground', 'hangar'];
  // M4e: a Sabotage or Rescue map, or a Cinder drop: the cores, the pen, the pods (boardWar.ts).
  if (theme === 'ground_war') return [...base, 'war'];
  // M4k: a call: its own pieces and the ground war's (cores, pen, charge); a lifeboat's needs the crash site's too.
  if (theme === 'call') return [...base, 'war', 'calls'];
  if (theme === 'call_pod') return [...base, 'wreck', 'war', 'calls'];
  return base;
}

/** The sets a biome's battle loads. */
export function setsForBiome(b: ArtBiome): TileSet[] {
  if (b === 'vael_site') return ['ground', 'props', 'aegis'];
  if (b === 'canyon') return ['ground', 'props', 'human', 'canyon'];
  if (b === 'farmland') return ['ground', 'props', 'human', 'farmland'];
  return ['ground', 'props', 'human'];
}

export interface TileFrame {
  name: string;
  buf: PixelBuffer;
  /** Anchor inside the frame (tile centre for pieces; 0, 0 for textures). */
  ax: number;
  ay: number;
}

const piece = (name: string, p: PieceSprite): TileFrame => ({
  name,
  buf: p.buf,
  ax: p.ax,
  ay: p.ay,
});

/** A frame of a set, named up front and painted on demand. */
interface FrameSpec {
  name: string;
  make: () => TileFrame;
}

function setSpecs(set: TileSet): FrameSpec[] {
  const out: FrameSpec[] = [];
  const add = (name: string, make: () => TileFrame): void => {
    out.push({ name, make });
  };
  for (const t of SET_SURFACES[set] ?? [])
    add(`s:${t}`, () => ({ name: `s:${t}`, buf: paintSurfacePatch(t), ax: 0, ay: 0 }));
  if (set === 'ground') {
    for (const st of FACE_STYLES)
      for (const h of [HIGH_PX, SKIRT_PX])
        for (const side of ['l', 'r'] as const) {
          const name = `f:${st}:${side}:${h}`;
          add(name, () => ({ name, buf: paintFace(st, side === 'l', h), ax: 0, ay: 0 }));
        }
    for (const st of HAZARD_STYLES)
      for (let v = 0; v < 2; v++) {
        const name = `z:${st}:${v}`;
        add(name, () => ({ name, buf: paintHazard(st, v), ax: 32, ay: 0 }));
      }
  }
  for (const k of SET_PROPS[set] ?? [])
    for (let r = 0; r < PROP_ROTATIONS; r++) {
      const name = `p:${k}:${r}`;
      add(name, () => piece(name, propPiece(k, r)));
    }
  for (const k of SET_RUNS[set])
    for (let m = 0; m < 16; m++)
      for (let v = 0; v < runVariants(k); v++) {
        const name = `r:${k}:${m}:${v}`;
        add(name, () => piece(name, runPiece(k, m, v)));
      }
  return out;
}

/** The names of a set's frames, in a fixed order (cheap: nothing is painted). */
export function setFrameNames(set: TileSet): string[] {
  return setSpecs(set).map((f) => f.name);
}

/** Every frame of a set, painted, in a fixed order. */
export function setFrames(set: TileSet): TileFrame[] {
  return setSpecs(set).map((f) => f.make());
}

/** What `<set>.json` holds. */
export interface TileAtlasFile {
  version: number;
  set: TileSet;
  w: number;
  h: number;
  /** Frame name to [x, y, w, h, anchor x, anchor y]. */
  frames: Record<string, [number, number, number, number, number, number]>;
}

export const SHEET_W = 1024;

/** Shelf-pack frames (tallest first, then by name) into one sheet with a 1 px gutter. Deterministic. */
export function packSet(
  set: TileSet,
  frames: TileFrame[],
): { sheet: PixelBuffer; file: TileAtlasFile } {
  const order = [...frames].sort((a, b) => b.buf.h - a.buf.h || (a.name < b.name ? -1 : 1));
  const at = new Map<string, [number, number]>();
  let x = 0;
  let y = 0;
  let row = 0;
  for (const f of order) {
    if (x + f.buf.w > SHEET_W) {
      x = 0;
      y += row + 1;
      row = 0;
    }
    at.set(f.name, [x, y]);
    x += f.buf.w + 1;
    row = Math.max(row, f.buf.h);
  }
  const h = y + row;
  const sheet = new PixelBuffer(SHEET_W, Math.max(1, h));
  const table: TileAtlasFile['frames'] = {};
  for (const f of frames) {
    const [fx, fy] = at.get(f.name) as [number, number];
    sheet.blit(f.buf, fx, fy);
    table[f.name] = [fx, fy, f.buf.w, f.buf.h, f.ax, f.ay];
  }
  return {
    sheet,
    file: { version: PIXEL_TILES_VERSION, set, w: SHEET_W, h: sheet.h, frames: table },
  };
}

/** Bake one set: its sheet and table. */
export function bakeTileSet(set: TileSet): { sheet: PixelBuffer; file: TileAtlasFile } {
  return packSet(set, setFrames(set));
}

/** A loaded set: its indexed sheet and table. */
export interface TileAtlas {
  file: TileAtlasFile;
  sheet: PixelBuffer;
}

/** Copy one frame out of a sheet. */
export function frameBuffer(
  a: TileAtlas,
  name: string,
): { buf: PixelBuffer; ax: number; ay: number } | null {
  const f = a.file.frames[name];
  if (!f) return null;
  const [x, y, w, h, ax, ay] = f;
  const buf = new PixelBuffer(w, h);
  for (let j = 0; j < h; j++)
    buf.px.set(a.sheet.px.subarray((y + j) * a.sheet.w + x, (y + j) * a.sheet.w + x + w), j * w);
  return { buf, ax, ay };
}
