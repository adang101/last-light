/**
 * The hangar round the hangar deck, for the board's renderer: `pixel/shipbattle/hangarRoom.ts` paints it, this puts it at
 * the board's edges for each turn of the camera. Loaded with the fight, never before; nothing in it moves, so a frame
 * costs four pictures more to draw and nothing to work out.
 */
import type Phaser from 'phaser';
import { HANGAR_DECK, HANGAR_SITES } from '../../data/maps/hangar_deck';
import { PixelBuffer } from '../pixel/buffer';
import { toCanvas } from '../pixel/canvas';
import { SKIRT_PX } from '../pixel/ground';
import {
  BACK_EDGES,
  WALL_H,
  deckEdge,
  roomSide,
  shipDark,
  slant,
  underDeck,
  type RoomPlan,
  type Side,
} from '../pixel/shipbattle/hangarRoom';
import type { BoardRoom } from './IsoRenderer';
import { type GridDims, type Rotation } from './iso';

const NEAREST = 1;
/** The side that faces the light is as painted; the other is this much darker. */
const SHADE = 0.72;
const K = (name: string): string => `hangar.room.${name}`;

const nextTask = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** The four sides of the room, painted one to a task. */
export async function hangarRoom(): Promise<
  BoardRoom & { edge: { l: PixelBuffer; r: PixelBuffer } }
> {
  const plan: RoomPlan = {
    w: HANGAR_DECK.rows[0]?.length ?? 0,
    h: HANGAR_DECK.rows.length,
    door: HANGAR_SITES.door,
    hole: HANGAR_SITES.hole,
  };
  const sides = new Map<Side, (shade: number) => PixelBuffer>();
  for (const s of ['door', 'side', 'lift', 'racks'] as const) {
    sides.set(s, roomSide(s, plan));
    await nextTask();
  }
  const made = new Set<string>();

  const texture = (scene: Phaser.Scene, key: string, paint: () => PixelBuffer): string => {
    if (!scene.textures.exists(key))
      scene.textures.addCanvas(key, toCanvas(paint()))?.setFilter(NEAREST);
    made.add(key);
    return key;
  };

  return {
    edge: { l: deckEdge(true), r: deckEdge(false) },
    map: {
      open: 0x46505e,
      half: 0x77805a,
      full: 0x242a35,
      high: 0x6b7686,
      hazard: 0xb4472f,
      destructible: 0xb0632c,
    },
    dark(w, h, dpr) {
      const k = Math.max(2, Math.round(2 * dpr));
      const out = document.createElement('canvas');
      out.width = Math.round(w * dpr);
      out.height = Math.round(h * dpr);
      const g = out.getContext('2d');
      if (!g) return out;
      g.imageSmoothingEnabled = false;
      const c = toCanvas(shipDark(Math.ceil(out.width / k), Math.ceil(out.height / k)));
      g.drawImage(c, 0, 0, c.width * k, c.height * k);
      return out;
    },
    walls(scene, rot: Rotation, dims: GridDims) {
      const rd = rot % 2 === 0 ? dims : { w: dims.h, h: dims.w };
      const [left, right] = BACK_EDGES[rot] as readonly [Side, Side];
      // the board's corners, in world px: its middle is at (0, 0)
      const lx = (-(rd.w + rd.h) * 32) / 2;
      const top = { x: ((rd.h - rd.w) * 32) / 2, y: (-(rd.w + rd.h) * 16) / 2 };
      const leftY = ((rd.h - rd.w) * 16) / 2;
      const wall = (side: Side, up: boolean) => (): PixelBuffer =>
        slant((sides.get(side) as (s: number) => PixelBuffer)(up ? SHADE : 1), up);
      const under = (n: number, up: boolean) => (): PixelBuffer => slant(underDeck(n, !up), up);
      const foot = SKIRT_PX - 1;
      return [
        {
          key: texture(scene, K(`under.l.${rd.w}`), under(rd.w * 32, false)),
          x: lx,
          y: leftY + foot,
        },
        {
          key: texture(scene, K(`under.r.${rd.h}`), under(rd.h * 32, true)),
          x: lx + rd.w * 32,
          y: -leftY + foot,
        },
        { key: texture(scene, K(`l.${left}`), wall(left, true)), x: lx, y: top.y - WALL_H },
        { key: texture(scene, K(`r.${right}`), wall(right, false)), x: top.x, y: top.y - WALL_H },
      ];
    },
    close(scene) {
      for (const key of made) scene.textures.remove(key);
      made.clear();
    },
  };
}
