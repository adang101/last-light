/**
 * Loads the pixel battle-unit atlases and serves them as `UnitArt`s.
 *
 * The atlases are baked at build time (`npm run build:pixel` -> public/pixel/units/<kind>.png + .json,
 * ~1 MB for all 24 kinds); a battle fetches only the kinds on its map. If a file is missing (a unit was
 * edited and the files not rebuilt) or its version differs from PIXEL_ATLAS_VERSION, the kind is baked in
 * the browser instead (`bakeAtlasAsync`, 0.2 to 2 s a kind) so development never shows a stale sprite.
 * Textures are registered NEAREST-filtered under `px_<kind>`, one frame per name of the table, plus a
 * `shadow` frame (the unit's contact shadow).
 */
import Phaser from 'phaser';
import { facingIndex, type Pose, type UnitArt } from '../art/provider';
import {
  PIXEL_ATLAS_VERSION,
  bakeAtlas,
  bakeAtlasAsync,
  frameName,
  withPixelVariants,
  type PixelUnitKind,
} from '../pixel/atlas';
import { buildAtlasFile, PIXEL_UNIT_DIR, type AtlasFile } from '../pixel/atlasFiles';
import { toCanvas } from '../pixel/canvas';
import { RANGE_DRONE_KINDS, rangeDroneBake } from '../pixel/rangeDrones';

export const pixelTextureKey = (kind: PixelUnitKind): string => `px_${kind}`;

const files = new Map<PixelUnitKind, AtlasFile>();
const pending = new Map<PixelUnitKind, Promise<void>>();

/** What a kind's file says (anchors, head and chest heights), once loaded. */
export function pixelFile(kind: PixelUnitKind): AtlasFile | undefined {
  return files.get(kind);
}

/** A UnitArt for a loaded pixel kind, with the extras the sprite needs. */
export interface PixelUnitArt extends UnitArt {
  kind: PixelUnitKind;
  file: AtlasFile;
}

/**
 * The art seam for a pixel kind: key, frame name by pose and facing vector, feet origin, scale 1 (the
 * world container carries the integer zoom). `baked` is false because frames carry no shadow.
 */
export function pixelUnitArt(kind: PixelUnitKind): PixelUnitArt {
  const file = files.get(kind);
  if (!file) throw new Error(`pixel unit ${kind} is not loaded`);
  return {
    kind,
    file,
    key: pixelTextureKey(kind),
    frame: (pose: Pose, vx, vy, rot) => frameName(pose, facingIndex(vx, vy, rot), 0),
    originX: file.anchor.x / file.cell.w,
    originY: file.anchor.y / file.cell.h,
    scale: 1,
    baked: false,
  };
}

function register(
  scene: Phaser.Scene,
  file: AtlasFile,
  source: HTMLImageElement | HTMLCanvasElement,
) {
  const key = pixelTextureKey(file.kind);
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex =
    source instanceof HTMLCanvasElement
      ? scene.textures.addCanvas(key, source)
      : scene.textures.addImage(key, source);
  if (!tex) throw new Error(`pixel texture ${key} was not created`);
  for (const [name, [x, y, w, h]] of Object.entries(file.frames)) tex.add(name, 0, x, y, w, h);
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  files.set(file.kind, file);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${url}`));
    img.src = url;
  });
}

async function fromFiles(scene: Phaser.Scene, kind: PixelUnitKind): Promise<boolean> {
  try {
    const base = `${import.meta.env.BASE_URL}${PIXEL_UNIT_DIR}${kind}`;
    const res = await fetch(`${base}.json`);
    if (!res.ok) return false;
    const file = (await res.json()) as AtlasFile;
    if (file.version !== PIXEL_ATLAS_VERSION || file.kind !== kind) return false;
    register(scene, file, await loadImage(`${base}.png`));
    return true;
  } catch {
    return false; // missing file (the dev server answers with index.html) or a bad one
  }
}

async function loadKind(scene: Phaser.Scene, kind: PixelUnitKind): Promise<void> {
  if (files.has(kind) && scene.textures.exists(pixelTextureKey(kind))) return;
  if (await fromFiles(scene, kind)) return;
  console.warn(`[pixel] no current atlas file for ${kind}, baking it (run npm run build:pixel)`);
  const a = await bakeAtlasAsync(kind);
  const { sheet, file } = buildAtlasFile(a);
  register(scene, file, toCanvas(sheet));
}

/**
 * Make sure these kinds (and the state looks that go with them: cloak, rage, broken legs) are textures.
 * Idempotent and shared between callers; resolves when all are ready.
 */
export async function ensurePixelKinds(
  scene: Phaser.Scene,
  kinds: Iterable<PixelUnitKind>,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const want = withPixelVariants(kinds);
  let done = 0;
  await Promise.all(
    want.map((kind) => {
      let p = pending.get(kind);
      if (!p) {
        p = loadKind(scene, kind).finally(() => pending.delete(kind));
        pending.set(kind, p);
      }
      return p.then(() => onProgress?.(++done / want.length));
    }),
  );
}

/** Synchronous last resort for a kind that was never prepared (a unit joining mid-battle): bakes it now. */
export function ensurePixelNow(scene: Phaser.Scene, kind: PixelUnitKind): void {
  if (files.has(kind) && scene.textures.exists(pixelTextureKey(kind))) return;
  const { sheet, file } = buildAtlasFile(bakeAtlas(kind));
  register(scene, file, toCanvas(sheet));
}

/** The kinds currently wearing the range's paint (they share the real kinds' texture keys until released). */
const painted = new Set<PixelUnitKind>();

/**
 * The Anvil range's drones (P7): the Mote and Picket atlases with the training-target recolour, registered under the
 * real kinds' keys so the renderer needs no change. `releaseRangeDrones` puts the real ones back for the next battle.
 */
export async function ensureRangeDrones(scene: Phaser.Scene): Promise<void> {
  for (const kind of RANGE_DRONE_KINDS) {
    const a = await bakeAtlasAsync(kind, rangeDroneBake);
    const { sheet, file } = buildAtlasFile(a);
    register(scene, file, toCanvas(sheet));
    painted.add(kind);
  }
}

/** Forget the range's painted drones: the real Mote and Picket load again the next time a battle asks. */
export function releaseRangeDrones(scene: Phaser.Scene): void {
  for (const kind of painted) {
    files.delete(kind);
    if (scene.textures.exists(pixelTextureKey(kind))) scene.textures.remove(pixelTextureKey(kind));
  }
  painted.clear();
}
