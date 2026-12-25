/**
 * Pixel battle-unit atlases (P1): bake a unit kind into one indexed sheet plus a frame table.
 *
 * INTEGRATION (wired in: the battle loads prebuilt files, see scripts/build-pixel.mjs, atlasFiles.ts and
 * src/game/battle/pixelUnits.ts; the recipe below is the in-browser path those files replace)
 *
 *   import { bakeAtlasAsync, atlasCanvas, pixelKindOfUnit, frameName, POSE_MS } from '../pixel/atlas';
 *
 *   // 1. Which kinds a battle needs: the same list battleKinds() builds, mapped with pixelKindFor /
 *   //    PIXEL_KIND_OF_ART (every ArtKind has a pixel kind; Kel-Vas and the Pale have their own).
 *   // 2. Bake each lazily (cached per kind + recolour; 0.15-1.4 s a kind in the browser, see
 *   //    BAKE NOTES) and register it with Phaser:
 *   const a = await bakeAtlasAsync(kind);                // or bakeAtlas(kind) synchronously
 *   const tex = scene.textures.addCanvas(`px_${kind}`, atlasCanvas(a));
 *   for (const f of a.frames) tex.add(f.name, 0, f.x, f.y, f.w, f.h);
 *   tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
 *   // 3. A UnitArt for the provider seam (src/game/art/provider.ts):
 *   //    key `px_${kind}`, frame(pose, vx, vy, rot) =>
 *   //      frameName(pose, facingIndex(vx, vy, rot), animFrame)   // facingIndex: 0 = toward camera
 *   //    originX = a.anchor.x / a.cell.w, originY = a.anchor.y / a.cell.h, scale = 1, baked = false
 *   //    (draw `unitShadow(spec)` under the sprite; frames carry no shadow).
 *   // 4. Animate with POSE_MS: idle and downed loop, walk loops while moving, shoot plays its three
 *   //    frames once then holds aim, hit holds one frame. The hit flash is a runtime white tint.
 *   // 5. Integer scales only: the battle camera zoom must be a whole number (1x, 2x, 3x) with NEAREST
 *   //    filtering and positions rounded to whole screen pixels, or the pixels shimmer.
 *
 * LAYOUT
 *   Columns are the 8 SCREEN facings in the battle's own order (provider.ts facingIndex): 0 = toward
 *   the camera (screen south), then clockwise on screen: SW, W, NW, N (away), NE, E, SE. Rows are the
 *   pose frames in UNIT_POSES order: idle 0-3, walk 0-5, aim 0, shoot 0-2, hit 0, downed 0-1 (17 rows).
 *   Every frame is `cell` sized with the feet on `anchor`; downed frames draw the lying body centred
 *   `downedLift` px above it. Frame names are `${pose}${frame}_${facing}`, e.g. `walk2_5`.
 *
 * VARIANTS (rank / squad tint hooks)
 *   The sheet is indexed (palette.ts), so a recolour is an index map applied once at bake time:
 *   `bakeAtlas('rifleman', { recolour: rampSwap(ACCENT, RED) })` gives a red-pauldron rifleman; the
 *   variant key keeps it cached separately. State looks the battle swaps to (a Stalker's cloak, an
 *   enraged Bulwark, a crippled Breaker) are their own kinds, as in unitArt.ts.
 *
 * BAKE NOTES
 *   Every frame is ray-marched (rig.ts), so a kind is ~110 frames x 5-25 ms. Measured in Chromium
 *   (software GL, this container): 0.15 s (Mote) to 1.35 s (Breaker), 14.7 s for all 24 kinds; see
 *   the lab (`pixel-lab.html?only=timing`). Baking all 24 kinds
 *   takes far more than a second, so: bake lazily per kind (only the kinds on the map, squad first),
 *   use bakeAtlasAsync so the loading bar keeps moving, keep the memo cache across battles, and
 *   persist `atlasBytes` (the indexed sheet, ~0.5-2 MB a kind) in the existing art cache keyed by
 *   kind + PIXEL_ATLAS_VERSION to skip re-baking on later sessions.
 */
import type { ArtKind } from '../art/unitArt';
import { PixelBuffer } from './buffer';
import { toCanvas } from './canvas';
import type { Ramp } from './palette';
import type { Facing } from './soldier';
import {
  PIXEL_UNITS,
  POSE_FRAMES,
  UNIT_POSES,
  unitFrame,
  type PixelUnitKind,
  type PixelUnitSpec,
  type UnitPose,
} from './units';

export {
  PIXEL_UNITS,
  PIXEL_UNIT_KINDS,
  POSE_FRAMES,
  POSE_MS,
  UNIT_POSES,
  unitShadow,
  type PixelUnitKind,
  type PixelUnitSpec,
  type UnitPose,
} from './units';

/** Bump when any unit's look changes, to invalidate persisted atlases. */
export const PIXEL_ATLAS_VERSION = 4;

/**
 * The grid direction (soldier.ts facing name) a unit looks along in each screen facing column:
 * index 0 faces the camera (grid +x +y, straight down the screen), then clockwise on screen.
 */
export const SCREEN_FACING_GRID: readonly Facing[] = ['SE', 'S', 'SW', 'W', 'NW', 'N', 'NE', 'E'];
/** Screen compass names of the columns (for labels). */
export const SCREEN_FACING_NAMES = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'] as const;

/** Total rows of a sheet (pose frames). */
export const ATLAS_ROWS = UNIT_POSES.reduce((n, p) => n + POSE_FRAMES[p], 0);
/** First row of each pose. */
export const POSE_ROW: Readonly<Record<UnitPose, number>> = (() => {
  const r = {} as Record<UnitPose, number>;
  let n = 0;
  for (const p of UNIT_POSES) {
    r[p] = n;
    n += POSE_FRAMES[p];
  }
  return r;
})();

export interface AtlasFrame {
  name: string;
  pose: UnitPose;
  frame: number;
  /** Screen facing column, 0..7 (0 = toward the camera). */
  facing: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PixelAtlas {
  kind: PixelUnitKind;
  spec: PixelUnitSpec;
  cell: { w: number; h: number };
  anchor: { x: number; y: number };
  /** The whole sheet as palette indices (DOM-free; atlasCanvas() turns it into a canvas). */
  sheet: PixelBuffer;
  frames: readonly AtlasFrame[];
  /** Bake time in ms (0 when it came from the cache). */
  ms: number;
}

export function frameName(pose: UnitPose, facing: number, frame = 0): string {
  const n = POSE_FRAMES[pose];
  return `${pose}${((frame % n) + n) % n}_${((facing % 8) + 8) % 8}`;
}

/** The frame table of a spec (same layout for every kind; only the cell size differs). */
export function frameTable(spec: PixelUnitSpec): AtlasFrame[] {
  const out: AtlasFrame[] = [];
  for (const pose of UNIT_POSES)
    for (let fr = 0; fr < POSE_FRAMES[pose]; fr++)
      for (let facing = 0; facing < 8; facing++)
        out.push({
          name: frameName(pose, facing, fr),
          pose,
          frame: fr,
          facing,
          x: facing * spec.cell.w,
          y: (POSE_ROW[pose] + fr) * spec.cell.h,
          w: spec.cell.w,
          h: spec.cell.h,
        });
  return out;
}

/** An index remap that swaps one ramp's tones for another's (tone by tone, clamped). */
export function rampSwap(from: Ramp, to: Ramp): Map<number, number> {
  const m = new Map<number, number>();
  from.forEach((c, i) => m.set(c, to[Math.min(i, to.length - 1)] as number));
  return m;
}

export interface BakeOptions {
  /** Palette index remap applied to every frame (rank or squad tint hook). */
  recolour?: ReadonlyMap<number, number>;
  /** A name for the recolour, so variants cache separately (required with `recolour`). */
  variant?: string;
}

const cache = new Map<string, PixelAtlas>();
const keyOf = (kind: PixelUnitKind, o: BakeOptions): string => `${kind}|${o.variant ?? ''}`;

/** One frame by screen facing (0 = toward the camera). */
export function bakeFrame(
  kind: PixelUnitKind,
  pose: UnitPose,
  facing: number,
  frame = 0,
): PixelBuffer {
  const f = SCREEN_FACING_GRID[((facing % 8) + 8) % 8] as Facing;
  return unitFrame(PIXEL_UNITS[kind], f, pose, frame % POSE_FRAMES[pose]);
}

function emptyAtlas(kind: PixelUnitKind): PixelAtlas {
  const spec = PIXEL_UNITS[kind];
  return {
    kind,
    spec,
    cell: { ...spec.cell },
    anchor: { ...spec.anchor },
    sheet: new PixelBuffer(spec.cell.w * 8, spec.cell.h * ATLAS_ROWS),
    frames: frameTable(spec),
    ms: 0,
  };
}

function paint(a: PixelAtlas, f: AtlasFrame, o: BakeOptions): void {
  const b = bakeFrame(a.kind, f.pose, f.facing, f.frame);
  if (o.recolour)
    for (let i = 0; i < b.px.length; i++) {
      const r = o.recolour.get(b.px[i] as number);
      if (r !== undefined) b.px[i] = r;
    }
  a.sheet.blit(b, f.x, f.y);
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Bake (or fetch from the cache) a unit kind's whole atlas, synchronously. Deterministic. */
export function bakeAtlas(kind: PixelUnitKind, o: BakeOptions = {}): PixelAtlas {
  const key = keyOf(kind, o);
  const hit = cache.get(key);
  if (hit) return hit;
  const t0 = now();
  const a = emptyAtlas(kind);
  for (const f of a.frames) paint(a, f, o);
  a.ms = now() - t0;
  cache.set(key, a);
  return a;
}

/**
 * Bake a kind without blocking: frames are painted in slices of about `sliceMs`, yielding to the event
 * loop between slices. Resolves to the same cached atlas as bakeAtlas().
 */
export async function bakeAtlasAsync(
  kind: PixelUnitKind,
  o: BakeOptions & {
    sliceMs?: number;
    onProgress?: (fraction: number) => void;
    cancelled?: () => boolean;
  } = {},
): Promise<PixelAtlas> {
  const key = keyOf(kind, o);
  const hit = cache.get(key);
  if (hit) return hit;
  const a = emptyAtlas(kind);
  const slice = o.sliceMs ?? 12;
  let busy = 0;
  let t = now();
  for (let i = 0; i < a.frames.length; i++) {
    if (o.cancelled?.()) throw new Error(`pixel atlas bake of ${kind} cancelled`);
    paint(a, a.frames[i] as AtlasFrame, o);
    if (now() - t > slice) {
      busy += now() - t;
      o.onProgress?.((i + 1) / a.frames.length);
      await new Promise<void>((r) => setTimeout(r, 0));
      t = now();
    }
  }
  a.ms = busy + (now() - t);
  o.onProgress?.(1);
  const again = cache.get(key);
  if (again) return again;
  cache.set(key, a);
  return a;
}

/** Forget baked atlases (all, or one kind's variants). */
export function clearAtlasCache(kind?: PixelUnitKind): void {
  if (!kind) cache.clear();
  else for (const k of [...cache.keys()]) if (k.startsWith(`${kind}|`)) cache.delete(k);
}

/** The atlas as a canvas at 1x (DOM only). Scale it by whole numbers with NEAREST filtering. */
export function atlasCanvas(a: PixelAtlas, scale = 1): HTMLCanvasElement {
  return toCanvas(a.sheet, scale);
}

/** The indexed sheet's bytes for a persistent cache (restore with atlasFromBytes). */
export function atlasBytes(a: PixelAtlas): Uint8Array {
  return a.sheet.px.slice();
}

export function atlasFromBytes(
  kind: PixelUnitKind,
  bytes: Uint8Array,
  variant?: string,
): PixelAtlas {
  const a = emptyAtlas(kind);
  if (bytes.length !== a.sheet.px.length) throw new Error(`pixel atlas ${kind}: wrong byte length`);
  a.sheet.px.set(bytes);
  cache.set(keyOf(kind, { ...(variant ? { variant } : {}) }), a);
  return a;
}

// --- game unit kinds to pixel kinds --------------------------------------------------------------
/**
 * Every art kind of src/game/art/unitArt.ts (ART_KINDS) and the pixel kind that draws it. Typed over
 * the art kind union, so a new art kind will not compile until it is mapped here.
 */
export const PIXEL_KIND_OF_ART = {
  rifleman: 'rifleman',
  marksman: 'marksman',
  heavy: 'heavy',
  medic: 'medic',
  engineer: 'engineer',
  scout: 'scout',
  mote: 'mote',
  skitter: 'skitter',
  warden: 'warden',
  kel_vas: 'kel_vas',
  sentry: 'sentry',
  stalker: 'stalker',
  colossus: 'colossus',
  walker: 'walker',
  skiff: 'skiff',
  hierarch: 'hierarch',
  stalker_cloak: 'stalker_cloak',
  colossus_enraged: 'colossus_enraged',
  walker_crippled: 'walker_crippled',
  turret: 'turret',
} as const satisfies Readonly<Record<ArtKind, PixelUnitKind>>;

/** The pixel kind for an engine unit def id (soldier class, enemy or boss id, `turret`). */
export function pixelKindFor(defId: string, team: 'player' | 'enemy'): PixelUnitKind {
  if ((PIXEL_UNIT_KINDS_SET as ReadonlySet<string>).has(defId)) return defId as PixelUnitKind;
  return team === 'player' ? 'rifleman' : 'skitter';
}
const PIXEL_UNIT_KINDS_SET: ReadonlySet<string> = new Set(Object.keys(PIXEL_UNITS));

/**
 * M4e: the look of a squad gun the Hangar sent (they are all engine `turret` units, told apart as
 * src/shared/battle/ground.ts makes them): the Mule and the Bulldog by name, the turret kit's guns by their `k` ids.
 * Null for any other unit (the Engineer's Field Turrets keep the tripod).
 */
export function supportKindOf(u: {
  defId: string;
  id?: string;
  nameKey?: string;
}): PixelUnitKind | null {
  if (u.defId !== 'turret') return null;
  if (u.nameKey === 'battle.unit.mule') return 'mule';
  if (u.nameKey === 'battle.unit.bulldog') return 'bulldog';
  if (u.id !== undefined && /^k\d+$/.test(u.id)) return 'kit_turret';
  return null;
}

/** M4e: the Cinder look of a soldier class, or the class itself when it has none. */
export function cinderKindOf(k: PixelUnitKind): PixelUnitKind {
  const c = `cinder_${k}`;
  return (PIXEL_UNIT_KINDS_SET as ReadonlySet<string>).has(c) ? (c as PixelUnitKind) : k;
}

/**
 * The pixel kind a unit wears right now (state looks as in unitArt.ts artKindOfUnit; M4e: a support unit's own look,
 * and a soldier who came down in a Cinder drop, `cinder`, in drop armour).
 */
export function pixelKindOfUnit(u: {
  defId: string;
  team: 'player' | 'enemy';
  id?: string;
  nameKey?: string;
  cinder?: boolean;
  cloaked?: boolean;
  enraged?: boolean;
  legsDown?: boolean;
  hp?: number;
  maxHp?: number;
  /** The Plough's core once two legs are down. */
  exposed?: boolean;
}): PixelUnitKind {
  const support = supportKindOf(u);
  if (support) return support;
  const k = pixelKindFor(u.defId, u.team);
  if (u.cinder && u.team === 'player') return cinderKindOf(k);
  if (k === 'stalker' && u.cloaked) return 'stalker_cloak';
  if (k === 'colossus' && u.enraged) return 'colossus_enraged';
  if (k === 'walker' && u.legsDown) return 'walker_crippled';
  if (k === 'plough_core' && u.exposed) return 'plough_core_open';
  if (k === 'plough_leg' && u.hp !== undefined && u.hp * 2 <= (u.maxHp ?? 0))
    return 'plough_leg_damaged';
  return k;
}

/** Every kind a battle may need for these base kinds: the kinds plus their state looks. */
export function withPixelVariants(kinds: Iterable<PixelUnitKind>): PixelUnitKind[] {
  const out = new Set<PixelUnitKind>();
  for (const k of kinds) {
    out.add(k);
    if (k === 'stalker') out.add('stalker_cloak');
    if (k === 'colossus') out.add('colossus_enraged');
    if (k === 'walker') out.add('walker_crippled');
    if (k === 'plough_core') out.add('plough_core_open');
    if (k === 'plough_leg') out.add('plough_leg_damaged');
  }
  return [...out];
}
