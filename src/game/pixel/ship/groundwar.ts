/**
 * M4e: the ground war's room overlays in the cutaway, drawn over the room textures (./groundRooms) like the Signal's
 * (./signal). Transparent but for their pieces. DOM-free and deterministic.
 *
 *   dropTube(state, frame)       one Drop Bay tube, TUBE_W wide and ROOM_H tall: draw it at (tube.cx - TUBE_W / 2, 0)
 *                                for each open tube (`DROP_BAY.tubes`, tubes 0..tier-1). `racked` a pod in the cradle,
 *                                green lamp (frames breathe); `arming` the clamps hot, vent steam, amber lamp blinking;
 *                                `launch` the drop: clamps open with a flash, the pod dropping through the deck hatch,
 *                                the bore full of fire, then smoke (TUBE_FRAMES.launch frames, played once); `empty` an
 *                                empty cradle, red lamp (a pod is being re-racked: a drop today used this tube).
 *   weaponsCharge(level, frame)  the Weapons Deck holding `level` Charge (0..5): that many capacitor columns lit gold
 *                                from the bottom, arcs crawling between lit columns, the bus and the breech window warm
 *                                with the level; two frames shimmer. A two-cell overlay.
 *   weaponsFire(frame)           an orbital strike leaving: the breech window white, the coil rings lighting one after
 *                                another down the barrel, the shot's flash at the bulkhead (FIRE_FRAMES, played once).
 *   hangarUnit(unit)             a support unit parked in the Hangar (`drone`, `turret_kit`, `mule`, `bulldog`), the
 *                                battle model seen from a little above the deck, HANGAR_UNIT_W x HANGAR_UNIT_H with its ground point at (W / 2, H - 2) at a
 *                                berth (./tallHangar `berthAt`). Fill the slots in order, one per unit held.
 */
import { PixelBuffer, outline } from '../buffer';
import {
  ALERT,
  AMBER,
  ARMOR,
  EMBER,
  FLASH,
  GOLD,
  GREEN,
  GUN,
  IVORY,
  ORANGE,
  OUTLINE,
  ROCK,
  SUIT,
  VISOR,
} from '../palette';
import { makeCam, renderPrims, rotZ, type V3 } from '../rig';
import { xform } from '../model';
import { bulldog, kitTurret, mule, reconDrone } from '../support';
import { CELL_W, ROOM_H, tn } from './box';
import { DROP_BAY, SCORCH, WEAPONS } from './groundRooms';

export const TUBE_W = 48;
export const TUBE_STATES = ['racked', 'arming', 'launch', 'empty'] as const;
export type TubeState = (typeof TUBE_STATES)[number];
export const TUBE_FRAMES: Readonly<Record<TubeState, number>> = {
  racked: 2,
  arming: 2,
  launch: 4,
  empty: 1,
};
export const CHARGE_LEVELS = 6; // 0..5
export const CHARGE_FRAMES = 2;
export const FIRE_FRAMES = 3;
/** A parked unit's frame (every unit; its ground point is (W / 2, H - 2)). */
export const HANGAR_UNIT_W = 80;
export const HANGAR_UNIT_H = 52;
export const HANGAR_UNITS = ['drone', 'turret_kit', 'mule', 'bulldog'] as const;
export type HangarUnit = (typeof HANGAR_UNITS)[number];

const wrap = (f: number, n: number): number => ((f % n) + n) % n;

// --- the Drop Bay ---------------------------------------------------------------------------------------------------
/** The drop pod side on: charred nose, steel body banded orange, the OAST chevron, a glowing heat shield at its foot. */
function podSide(b: PixelBuffer, cx: number, top: number, clipY: number, heat: number): void {
  const H = 62;
  const put = (x: number, y: number, c: number) => {
    if (y < clipY) b.set(x, y, c);
  };
  for (let y = 0; y < H; y++) {
    // half width: a rounded nose, a straight body, the shield flaring a little at the foot
    const hw = y < 8 ? 4 + Math.round(y * 0.75) : y < H - 8 ? 10 : 10 + Math.min(2, y - (H - 8));
    const yy = top + y;
    put(cx - hw - 1, yy, OUTLINE);
    put(cx + hw, yy, OUTLINE);
    for (let x = -hw; x < hw; x++) {
      const k = (x + hw) / (2 * hw); // 0 left .. 1 right
      let c: number;
      if (y < 9)
        c = tn(SCORCH, k < 0.3 ? 4 : k < 0.7 ? 3 : 1); // the charred nose
      else if (y >= H - 7)
        c = tn(SCORCH, k < 0.3 ? 3 : k < 0.7 ? 2 : 1); // the heat shield
      else c = tn(ARMOR, k < 0.2 ? 4 : k < 0.6 ? 3 : k < 0.85 ? 2 : 1);
      put(cx + x, yy, c);
    }
  }
  for (let x = -5; x < 4; x++) put(cx + x, top - 1, OUTLINE);
  // the orange band and the chevron
  for (let x = -10; x < 10; x++) {
    put(cx + x, top + 20, tn(ORANGE, 3));
    put(cx + x, top + 21, tn(ORANGE, 2));
  }
  for (const [dx, dy] of [
    [-3, 30],
    [3, 30],
    [-2, 31],
    [2, 31],
    [-1, 32],
    [1, 32],
    [0, 33],
  ] as const)
    put(cx + dx, top + dy, tn(ORANGE, 3));
  // the hatch seam, a rivet line, the beacon on the nose
  for (let y = 24; y < H - 9; y++) put(cx - 6, top + y, tn(ARMOR, 1));
  put(cx, top - 2, tn(ALERT, 2));
  // fins at the foot
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      put(cx + s * (11 + (k >> 1)), top + H - 12 + k, tn(SCORCH, 2));
      put(cx + s * (12 + (k >> 1)), top + H - 12 + k, OUTLINE);
    }
  }
  // the hot rim of the shield
  if (heat > 0) for (let x = -10; x < 10; x++) put(cx + x, top + H - 1, tn(EMBER, 1 + heat));
}

/** One Drop Bay tube in a state, frame (TUBE_W x ROOM_H; x = 0 is the tube's cx - TUBE_W / 2). */
export function dropTube(state: TubeState, frame: number): PixelBuffer {
  const f = wrap(frame, TUBE_FRAMES[state]);
  const b = new PixelBuffer(TUBE_W, ROOM_H);
  const t = DROP_BAY.tubes[0];
  const cx = TUBE_W >> 1;
  const top = t.top + 8;
  const hatchY = t.bottom; // the deck line the pod drops through
  const lamp = (c: number, hot: number) => {
    b.rect(cx - 2, DROP_BAY.lampY - 1, 5, 3, c);
    b.set(cx, DROP_BAY.lampY, hot);
  };
  // the cradle arms either side (in every state but mid-drop)
  const cradle = (open: boolean) => {
    for (const s of [-1, 1]) {
      const x = cx + s * (open ? 14 : 11);
      b.rect(x - 1, top + 26, 3, 10, OUTLINE);
      b.rect(x, top + 27, 1, 8, tn(GUN, 4));
    }
  };
  if (state === 'racked') {
    podSide(b, cx, top, hatchY, f);
    cradle(false);
    lamp(tn(GREEN, 3), tn(GREEN, 4));
  } else if (state === 'arming') {
    podSide(b, cx, top, hatchY, 2);
    cradle(false);
    // the clamp ring glowing, steam venting from the foot of the bore
    for (let x = -15; x < 15; x++) b.set(cx + x, t.top + 2, tn(EMBER, 3 + f));
    for (let k = 0; k < 5; k++) {
      const x = cx + (k - 2) * 7 + (f ? 2 : -2);
      const y = hatchY - 4 - k * 3 - f * 2;
      b.rect(x - 1, y, 3, 2, tn(IVORY, 4 - (k > 2 ? 1 : 0)));
    }
    lamp(f ? tn(AMBER, 2) : tn(AMBER, 0), f ? tn(FLASH, 3) : tn(AMBER, 1));
  } else if (state === 'launch') {
    const drop = [0, 26, 90, 90][f] as number;
    cradle(true);
    // the clamps blown: a white flash ring at the top on the first frame
    if (f === 0) for (let x = -16; x < 16; x++) b.set(cx + x, t.top + 2, tn(FLASH, 3));
    // fire in the bore above the pod, then filling it, then smoke
    if (f >= 1) {
      const y0 = f === 1 ? top + drop - 10 : t.top + 6;
      for (let y = y0; y < hatchY; y++)
        for (let x = -9; x < 9; x++) {
          const d = Math.abs(x) / 9;
          const k = (y - y0) / Math.max(1, hatchY - y0);
          if (f === 3) {
            if ((x + y) % 3 === 0 && k > 0.2) b.set(cx + x, y, tn(ROCK, d < 0.5 ? 4 : 3));
            continue;
          }
          const hot = d < 0.35 ? 3 : d < 0.7 ? 2 : 1;
          b.set(
            cx + x,
            y,
            f === 1 && k < 0.3 ? tn(EMBER, hot) : tn(FLASH, Math.min(3, hot + (k > 0.6 ? 0 : -1))),
          );
        }
    }
    // the pod in front of its own exhaust
    if (f < 2) podSide(b, cx, top + drop, hatchY, 4);
    // the deck hatch blowing: a burst of flame on the deck in front of the bore
    if (f === 1 || f === 2) {
      const r = f === 1 ? 12 : 18;
      for (let y = hatchY - 2; y < hatchY + 8; y++)
        for (let x = -r - 4; x <= r + 4; x++) {
          const e = (x * x) / (r * r) + ((y - hatchY - 2) * (y - hatchY - 2)) / 25;
          if (e > 1) continue;
          b.set(cx + x, y, e < 0.35 ? tn(FLASH, 3) : e < 0.7 ? tn(FLASH, 2) : tn(EMBER, 3));
        }
    }
    lamp(tn(ALERT, 2), tn(FLASH, 3));
  } else {
    cradle(true);
    lamp(tn(ALERT, 1), tn(ALERT, 2));
  }
  return b;
}

// --- the Weapons Deck -----------------------------------------------------------------------------------------------
/** The Weapons Deck holding `level` Charge (0..5), frame 0..CHARGE_FRAMES-1 (a two-cell overlay). */
export function weaponsCharge(level: number, frame: number): PixelBuffer {
  const lv = Math.max(0, Math.min(CHARGE_LEVELS - 1, Math.round(level)));
  const f = wrap(frame, CHARGE_FRAMES);
  const b = new PixelBuffer(2 * CELL_W, ROOM_H);
  const W = WEAPONS;
  W.caps.forEach((c, i) => {
    if (i >= lv) return;
    for (let y = c.top; y < c.bottom - 1; y++) {
      const band = (y - c.top + f * 3) % 10;
      for (let x = c.x; x < c.x + c.w; x++) {
        const d = Math.abs(x + 0.5 - (c.x + c.w / 2)) / (c.w / 2);
        const core = d < 0.3 ? 3 : d < 0.7 ? 2 : 1;
        b.set(x, y, band < 2 ? tn(FLASH, Math.min(3, core + 1)) : tn(GOLD, core + 1));
      }
    }
    b.vline(c.x + 1, c.top, c.bottom - 2, tn(GOLD, 4)); // glare
    // the cable to the bus hums
    for (let y = W.bus.y + 8; y < c.top - 6; y += 2) b.set(c.x + (c.w >> 1), y, tn(AMBER, 2));
  });
  // arcs between lit neighbours: a jagged bolt across each gap, alternating height by frame
  for (let i = 0; i + 1 < lv; i++) {
    const a = W.caps[i]!;
    const c = W.caps[i + 1]!;
    const y = a.top + 14 + ((i + f) % 2) * 22;
    let yy = y;
    for (let x = a.x + a.w; x < c.x; x++) {
      yy += (x + f + i) % 3 === 0 ? 1 : (x + i) % 3 === 1 ? -1 : 0;
      b.set(x, yy, tn(VISOR, 4));
      b.set(x, yy + 1, tn(VISOR, 2));
    }
  }
  // the bus bars and the breech window warm with the level
  if (lv > 0) {
    for (let x = W.bus.x0; x < W.bus.x1; x++)
      if ((x + f * 4) % 8 < 3) {
        b.set(x, W.bus.y, tn(FLASH, 2));
        b.set(x, W.bus.y + 5, tn(FLASH, 2));
      }
    const br = W.breech;
    const t = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
    b.rect(br.x, br.y, br.w - 4, br.h, tn(GOLD, t + 1));
    b.rect(br.x + 3, br.y + 3, br.w - 10, br.h - 6, tn(FLASH, Math.min(3, t + f)));
  }
  return b;
}

/** An orbital strike leaving the Weapons Deck, frame 0..FIRE_FRAMES-1 (a two-cell overlay). */
export function weaponsFire(frame: number): PixelBuffer {
  const f = wrap(frame, FIRE_FRAMES);
  const b = new PixelBuffer(2 * CELL_W, ROOM_H);
  const W = WEAPONS;
  const br = W.breech;
  b.rect(br.x, br.y, br.w - 4, br.h, tn(FLASH, 3));
  const by = W.barrel.y;
  // the coil rings light from the breech toward the prow, one stretch a frame
  const reach = W.barrel.x0 + ((W.barrel.x1 - W.barrel.x0) * (f + 1)) / FIRE_FRAMES;
  for (let x = W.barrel.x0 + 14; x < W.barrel.x1; x += 22) {
    if (x > reach) break;
    b.rect(x + 1, by - 14, 4, 29, x > reach - 30 ? tn(FLASH, 3) : tn(VISOR, 3));
  }
  // the bore's glow along the barrel
  for (let x = W.barrel.x0; x < reach; x++) b.hline(x, x, by, tn(VISOR, 4));
  // the flash at the bulkhead on the last frame, a shake of sparks on the breech
  if (f === FIRE_FRAMES - 1)
    for (let y = by - 18; y <= by + 18; y++)
      for (let x = W.barrel.x1 - 14; x <= W.barrel.x1; x++) {
        const e = ((x - W.barrel.x1) / 14) ** 2 + ((y - by) / 18) ** 2;
        if (e <= 1) b.set(x, y, e < 0.3 ? tn(FLASH, 3) : e < 0.7 ? tn(FLASH, 2) : tn(EMBER, 3));
      }
  for (let k = 0; k < 6; k++) b.set(br.x - 10 + k * 9, br.y - 8 - ((k + f) % 3) * 3, tn(FLASH, 2));
  return b;
}

// --- the Hangar -------------------------------------------------------------------------------------------------------
/** The cutaway's view of a model: from the front of the room, a little above the deck, the unit three-quarter right. */
const HANGAR_CAM = (() => {
  const e = 0.26; // elevation
  const right: V3 = [Math.SQRT1_2, -Math.SQRT1_2, 0];
  const up: V3 = [-Math.sin(e) * Math.SQRT1_2, -Math.sin(e) * Math.SQRT1_2, Math.cos(e)];
  return makeCam(right, up);
})();

/** A support unit parked in the Hangar: bottom centre is its ground point (it is drawn at ./tallHangar `berthAt`). */
export function hangarUnit(unit: HangarUnit): PixelBuffer {
  const build =
    unit === 'drone'
      ? reconDrone
      : unit === 'turret_kit'
        ? kitTurret
        : unit === 'mule'
          ? mule
          : bulldog;
  const scale = unit === 'bulldog' ? 1.35 : unit === 'mule' ? 1.4 : 1.5;
  let prims = build('idle', 0).prims;
  // the drone rests on its landing pad: brought down onto the deck
  if (unit === 'drone')
    prims = prims.map((p) => ({ ...p, c: [p.c[0], p.c[1], p.c[2] - 17] as V3 }));
  prims = xform(prims, rotZ(-Math.PI / 4 + 0.45), [0, 0, 0]);
  const W = 128;
  const H = 96;
  const full = renderPrims(prims, {
    w: W,
    h: H,
    ox: W / 2,
    oy: H - 4,
    scale,
    cam: HANGAR_CAM,
    steps: 300,
  });
  // crop to the figure into the fixed frame, the ground point at the bottom centre
  const out = new PixelBuffer(HANGAR_UNIT_W, HANGAR_UNIT_H);
  out.blit(full, HANGAR_UNIT_W / 2 - W / 2, HANGAR_UNIT_H - 2 - (H - 4));
  const half = HANGAR_UNIT_W / 2;
  if (unit === 'drone') {
    // its landing pad: a low hazard-ringed disc under it
    const cx = half;
    const y = out.h - 2;
    for (let x = -9; x <= 9; x++) {
      out.set(cx + x, y, (x >> 1) % 2 ? tn(GOLD, 2) : tn(SUIT, 2));
      out.set(cx + x, y + 1, OUTLINE);
    }
    outline(out);
  }
  return out;
}
