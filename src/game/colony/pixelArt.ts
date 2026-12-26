/**
 * P6: the colony's default art source, pixel art (src/game/pixel/ship). Everything is painted in the browser as
 * indexed buffers at 1 art px = 1 nominal px and registered NEAREST-filtered at native size, so the scene's
 * `setDisplaySize(nominal)` shows it 1:1 and the view's zoom snaps to whole device px per art px
 * (`pixelZoomLevels`).
 *
 * Painting is fast (a room ~5 ms), so nothing is baked at build time: the cutaway pieces, overlays and effects are
 * painted at load, the rooms lazily per room key the colony actually has (`ensureRoomArt`), and the colonists'
 * sheets per colonist and outfit (`ensureColonistArt`, ~35 ms each; `prepareColonists` paints the crew aboard in
 * slices before the first frame). A room carries two extra things for the depth effect: its window holes (the scene
 * puts a parallax starfield behind them) and a foreground layer drawn over the crew and shifted against the camera.
 * The UI markers (warning, responders, injured) and the P3 icons keep their own painters.
 */
import type { ColonyArtSource } from './art';
import {
  ROCK_VARIANTS,
  colonyKeys,
  defenseTextures,
  incidentTextures,
  labActiveTextures,
  signalTextures,
  groundTextures,
  regionTextures,
  type ShieldCharge,
} from './art';
import { defensePixelArt } from './defenseArt';
import { signalPixelArt } from './signalArt';
import { groundPixelArt } from './groundArt';
import { regionPixelArt } from './regionArt';
import { RING_END } from './shipHull';
import { paintPlaceholderSpecs, placeholderSpecs, type TextureSpec } from './placeholderArt';
import { PixelBuffer } from '../pixel/buffer';
import { toCanvas } from '../pixel/canvas';
import { shiftTable } from '../pixel/remap';
import * as P from '../pixel/palette';
import { shipRoom, type ShipRoomType } from '../pixel/ship/rooms';
import { SPACE_TILE, spaceTile } from '../pixel/ship/space';
import { tallHangarRoom } from '../pixel/ship/tallHangar';
import {
  emptyCell,
  liftCar,
  liftPit,
  liftShaft,
  ringWall,
  rockCell,
  slab,
  surfaceCell,
} from '../pixel/ship/cells';
import {
  breach,
  construction,
  fire,
  labActive,
  lance,
  shieldCharge,
  surge,
  vigil,
  wrecked,
} from '../pixel/ship/overlays';
import {
  COLONIST_W,
  colonistFrameNames,
  colonistLook,
  colonistSheet,
  outfitFor,
  type Outfit,
} from '../pixel/ship/colonist';
import type { Rect } from '../pixel/ship/box';

/** Phaser.Textures.FilterMode.NEAREST (a literal so the module stays light). */
const NEAREST = 1;
const SLICE_MS = 12;

/** Bump when the pixel colony art changes (documents the look; nothing is cached across versions). */
export const PIXEL_COLONY_VERSION = 3;

/** The hull ring's inner wall with its windows and the lift's landing, one deck high (`ringWall`). */
export const RING_KEY = 'colony.px.ring';
/** The tiling starfield behind room windows. */
export const SPACE_KEY = 'colony.px.space';
export const SPACE_TILE_SIZE = SPACE_TILE;
/** A room's foreground layer and its unpowered (lights out) variant. */
export const roomFgKey = (key: string): string => `${key}.fg`;
export const roomOffKey = (key: string): string => `${key}.off`;
/**
 * A colonist's sheet in an outfit; `armed` (M4c) is the same colonist armed by the Armory: a plate carrier and a rifle
 * (idle and walk at low ready, `work` frames aiming and firing). Same frames and size as the plain sheet.
 */
export const colonistPixelKey = (id: string, outfit: Outfit, armed = false): string =>
  `colony.px.colonist.${outfit}${armed ? '.armed' : ''}.${id}`;

function register(scene: Phaser.Scene, key: string, b: PixelBuffer, remap?: Uint8Array): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, toCanvas(b, 1, remap))?.setFilter(NEAREST);
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** The pixel painter for a contract key, or null (the painted 2D art then draws it). */
export function pixelColonyKey(key: string): PixelBuffer | null {
  let m: RegExpExecArray | null;
  if (key === colonyKeys.empty) return emptyCell();
  if (key === colonyKeys.surface) return surfaceCell();
  if (key === colonyKeys.slab) return slab();
  if (key === colonyKeys.liftShaft) return liftShaft();
  if (key === colonyKeys.liftPit) return liftPit();
  if (key === colonyKeys.liftCar) return liftCar();
  if ((m = /^colony\.cell\.rock\.(\d)$/.exec(key))) return rockCell(Number(m[1]));
  if ((m = /^colony\.construction\.(\d)$/.exec(key))) return construction(Number(m[1]));
  if ((m = /^colony\.repair\.(\d)$/.exec(key))) return construction(Number(m[1]), true);
  if ((m = /^colony\.wrecked\.(\d)$/.exec(key))) return wrecked(Number(m[1]));
  if ((m = /^colony\.fx\.fire\.(\d)$/.exec(key))) return fire(Number(m[1]));
  if ((m = /^colony\.fx\.breach\.(\d)$/.exec(key))) return breach(Number(m[1]));
  if ((m = /^colony\.fx\.surge\.(\d)$/.exec(key))) return surge(Number(m[1]));
  if ((m = /^colony\.fx\.lance\.(\d)$/.exec(key))) return lance(Number(m[1]));
  if ((m = /^colony\.shield\.charge\.(\d)$/.exec(key)))
    return shieldCharge(Number(m[1]) as ShieldCharge);
  if ((m = /^colony\.lab\.active\.(\d)\.(\d)$/.exec(key)))
    return labActive(Number(m[1]), Number(m[2]));
  if ((m = /^colony\.vigil\.(\d)$/.exec(key))) return vigil(Number(m[1]));
  // M4c: the boarders, the Skiff, flak and the Memorial Wall (the icons go the P3 way: painted, then replaced)
  // M4d: the Signal's room overlays; M4e: the ground war's; M4f: the regions'
  if (!key.startsWith('colony.icon.'))
    return (
      defensePixelArt(key) ?? signalPixelArt(key) ?? groundPixelArt(key) ?? regionPixelArt(key)
    );
  return null;
}

/** Every eagerly painted key (cells, lift, backdrop, overlays and effects), in load order. */
export function pixelColonyKeys(): string[] {
  const keys: string[] = [
    colonyKeys.empty,
    colonyKeys.surface,
    colonyKeys.slab,
    colonyKeys.liftShaft,
    colonyKeys.liftPit,
    colonyKeys.liftCar,
  ];
  for (let v = 0; v < ROCK_VARIANTS; v++) keys.push(colonyKeys.rock(v));
  for (let n = 1; n <= 3; n++) keys.push(colonyKeys.construction(n));
  for (const t of incidentTextures()) keys.push(t.key);
  for (const t of labActiveTextures()) keys.push(t.key);
  for (const t of defenseTextures()) keys.push(t.key);
  for (const t of signalTextures()) keys.push(t.key);
  for (const t of groundTextures()) keys.push(t.key);
  for (const t of regionTextures()) keys.push(t.key);
  return keys;
}

/** Room windows by room key (texture px), filled when a room is painted. */
const windowsOf = new Map<string, Rect[]>();

/** The window holes of a painted room (empty for a room with none, or one not painted by this source). */
export function roomWindows(key: string): readonly Rect[] {
  return windowsOf.get(key) ?? [];
}

/** Lights out: lamps, screens and pools go dark, everything a tone down (an unpowered room). */
const UNLIT: Uint8Array = (() => {
  const t = shiftTable(1, 0, false);
  const dark = (r: P.Ramp, to: P.Ramp, k = 0) =>
    r.forEach((c, i) => (t[c] = to[Math.max(0, Math.min(to.length - 1, i - 1 - k))] as number));
  dark(P.WARM, P.HULL);
  dark(P.LAMP, P.HULL, 1);
  dark(P.SCREEN, P.HULL, 1);
  dark(P.VISOR, P.HULL, 1);
  dark(P.TEAL, P.HULL, 1);
  dark(P.FLASH, P.RUST, 1);
  dark(P.EMBER, P.RUST, 1);
  dark(P.PEARL, P.GLASS);
  dark(P.PAINT, P.HULL);
  dark(P.KHAKI, P.HULL);
  dark(P.FABRIC, P.HULL);
  return t;
})();

/**
 * Paint and register a room texture (and its foreground and unpowered variants) if it is not registered yet. True
 * when the key exists after. Keys that are not rooms are left alone.
 */
export function ensureRoomArt(scene: Phaser.Scene, key: string): boolean {
  if (scene.textures.exists(key) && (windowsOf.has(key) || !isPixelColony(scene))) return true;
  const m = /^colony\.room\.([a-z_]+)\.(\d)\.(\d)$/.exec(key);
  if (!m) return scene.textures.exists(key);
  // the Hangar is three decks tall: its picture is its own
  const art =
    m[1] === 'hangar'
      ? tallHangarRoom(Number(m[2]))
      : shipRoom(m[1] as ShipRoomType, Number(m[2]), Number(m[3]));
  register(scene, key, art.base);
  register(scene, roomOffKey(key), art.base, UNLIT);
  register(scene, roomFgKey(key), art.fg);
  windowsOf.set(key, art.windows);
  return true;
}

/** Register a colonist's sheet in an outfit, armed or not (painted now if missing); returns its texture key. */
export function ensureColonistArt(
  scene: Phaser.Scene,
  c: { id: string; named?: string },
  outfit: Outfit,
  armed = false,
): string {
  const key = colonistPixelKey(c.id, outfit, armed);
  if (scene.textures.exists(key)) return key;
  const sheet = colonistSheet(colonistLook(c.id, outfit, c.named, armed));
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.addCanvas(key, toCanvas(sheet, 1));
  tex?.setFilter(NEAREST);
  colonistFrameNames().forEach((name, i) =>
    tex?.add(name, 0, i * COLONIST_W, 0, COLONIST_W, sheet.h),
  );
  return key;
}

/** The outfit for a colonist (by the room type they work in; soldiers wear fatigues). */
export { outfitFor };

/** Paint the sheets of the given crew in slices (before the first frame). */
export async function prepareColonists(
  scene: Phaser.Scene,
  crew: readonly { id: string; named?: string; outfit: Outfit }[],
): Promise<void> {
  let t0 = performance.now();
  for (const c of crew) {
    ensureColonistArt(scene, c, c.outfit);
    if (performance.now() - t0 > SLICE_MS) {
      await tick();
      t0 = performance.now();
    }
  }
}

const loadedInto = new WeakSet<object>();

/** True when this game's colony is drawn by the pixel source. */
export function isPixelColony(scene: Phaser.Scene): boolean {
  return loadedInto.has(scene.textures);
}

export const pixelColonyArt: ColonyArtSource = {
  baked: false,
  async load(scene, dpr) {
    let t0 = performance.now();
    register(scene, SPACE_KEY, spaceTile());
    register(scene, RING_KEY, ringWall(RING_END));
    const flat: TextureSpec[] = [];
    for (const spec of placeholderSpecs()) {
      if (spec.kind === 'room') continue; // painted per room on demand (ensureRoomArt)
      if (spec.key === colonyKeys.backdrop || spec.key === colonyKeys.liftHead) continue; // RING_KEY
      const b = pixelColonyKey(spec.key);
      if (!b) {
        // UI markers, tray and stock icons (P3 swaps those for pixel icons) and the legacy colonist variants
        flat.push(spec);
        continue;
      }
      register(scene, spec.key, b);
      if (performance.now() - t0 > SLICE_MS) {
        await tick();
        t0 = performance.now();
      }
    }
    paintPlaceholderSpecs(scene, dpr, flat);
    loadedInto.add(scene.textures);
  },
};
