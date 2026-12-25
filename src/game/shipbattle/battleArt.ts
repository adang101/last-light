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
import type { ColonistLook } from '../pixel/ship/colonist';
import {
  CARRY,
  CREW_MOTIONS,
  MOTION_H,
  MOTION_W,
  carriedStrip,
  crewStrip,
  type CrewMotion,
} from '../pixel/ship/crewMotions';
import { shipbattleArt } from '../pixel/shipbattle';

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
  for (const [i, key] of keys.entries()) {
    if (!live) return false;
    ensureBattleTexture(scene, key);
    if (performance.now() - t0 >= (o.slice ?? 8)) {
      o.onProgress?.(i + 1, keys.length);
      await new Promise((r) => setTimeout(r, 0));
      t0 = performance.now();
    }
  }
  o.onProgress?.(keys.length, keys.length);
  return live;
}

/** Forget battle textures, e.g. an enemy's when the battle is over. */
export function dropBattleArt(scene: Phaser.Scene, keys: readonly string[]): void {
  for (const k of keys) if (scene.textures.exists(k)) scene.textures.remove(k);
}

function strip(scene: Phaser.Scene, key: string, frames: number, make: () => PixelBuffer): string {
  if (scene.textures.exists(key)) return key;
  const t = add(scene, key, make());
  for (let f = 0; f < frames; f++) t?.add(String(f), 0, f * MOTION_W, 0, MOTION_W, MOTION_H);
  return key;
}
/** One motion of one look as a strip texture `<crew>.<motion>`; `crew` is the key the caller keeps this look's textures under. */
export const ensureCrewMotion = (
  scene: Phaser.Scene,
  crew: string,
  look: ColonistLook,
  motion: CrewMotion,
): string =>
  strip(scene, `${crew}.${motion}`, CREW_MOTIONS[motion].frames, () => crewStrip(look, motion));
/** `look` carrying `who`: `<crew>.carry.<whom>`. */
export const ensureCarried = (
  scene: Phaser.Scene,
  crew: string,
  look: ColonistLook,
  whom: string,
  who: ColonistLook,
): string => strip(scene, `${crew}.carry.${whom}`, CARRY.frames, () => carriedStrip(look, who));
