/**
 * K3: the ship battle's art as Phaser textures (contract: src/game/pixel/shipbattle/index.ts). Load this file with a dynamic
 * import when an opening or a battle starts. A picture is painted once, at native size and NEAREST filtered; screens
 * draw it at whole scales.
 *
 *   await prepareBattleArt(scene, battleKeys({...}), { onProgress })   behind the opening's text or a loading line
 *   ensureBattleTexture(scene, key)                                    for one picture, now
 *   ensureCrewMotion(scene, key, look, motion)                         one crew member's motion, frames '0' .. 'n-1'
 */
import type Phaser from 'phaser';
import { toCanvas } from '../pixel/canvas';
import type { PixelBuffer } from '../pixel/buffer';
import {
  dropEmberHull,
  emberPieces,
  paintEmberHull,
  shipbattleArt,
  shipbattleKeys,
  type EmberGrid,
} from '../pixel/shipbattle';

/** Phaser.Textures.FilterMode.NEAREST. */
const NEAREST = 1;

function add(
  scene: Phaser.Scene,
  key: string,
  b: PixelBuffer,
): Phaser.Textures.CanvasTexture | null {
  const t = scene.textures.addCanvas(key, toCanvas(b, 1));
  t?.setFilter(NEAREST);
  return t;
}

/** Make sure a battle key is a texture (painted now if it is not). True when it exists after. */
export function ensureBattleTexture(scene: Phaser.Scene, key: string): boolean {
  if (scene.textures.exists(key)) return true;
  const b = shipbattleArt(key);
  return b !== null && add(scene, key, b) !== null;
}

export interface PrepareOptions {
  /** Time painted between two breaths, ms. One picture is never split, so a slice can run over by one. */
  slice?: number;
  /** The Ember among the keys: she is painted first, whole and in steps, and her pieces are cut from that. */
  hull?: EmberGrid & { half: boolean };
  onProgress?: (done: number, of: number) => void;
}
/**
 * Paint `keys` in slices, letting the page breathe between them. Resolves true when all are there, false when the scene
 * shut down first (what is painted by then stays, and is not painted again).
 */
export async function prepareBattleArt(
  scene: Phaser.Scene,
  keys: readonly string[],
  o: PrepareOptions = {},
): Promise<boolean> {
  let live = true;
  scene.events.once('shutdown', () => (live = false));
  let t0 = performance.now();
  const breathe = async (): Promise<void> => {
    if (performance.now() - t0 < (o.slice ?? 8)) return;
    await new Promise((r) => setTimeout(r, 0));
    t0 = performance.now();
  };
  const { hull } = o;
  if (hull) {
    const had = (_: unknown, i: number): boolean =>
      scene.textures.exists(shipbattleKeys.piece(hull, i, hull.half));
    if (!emberPieces(hull).every(had))
      for (const _ of paintEmberHull(hull, hull.half)) {
        void _;
        await breathe();
        if (!live) return false;
      }
  }
  for (const [i, key] of keys.entries()) {
    if (!live) return false;
    ensureBattleTexture(scene, key);
    if (performance.now() - t0 >= (o.slice ?? 8)) {
      o.onProgress?.(i + 1, keys.length);
      await breathe();
    }
  }
  if (hull) dropEmberHull();
  o.onProgress?.(keys.length, keys.length);
  return live;
}

/** Give back what a battle painted, once it is over; the few small icons stay. The next one paints its own. */
export function dropBattleArt(scene: Phaser.Scene): void {
  for (const k of scene.textures.getTextureKeys())
    if (k.startsWith('shipbattle.') && !k.startsWith('shipbattle.icon.')) scene.textures.remove(k);
}

// the crew's loaders live where the ship can have them without the battle's art
export { ensureCarried, ensureCrewMotion } from '../colony/feel/crewArt';
