/**
 * P7: Steadfast, humanity's last bastion world, as a backdrop (bible: Steadfast and the prologue's ships). A grey-brown
 * planet lit from the upper left: continents of rust and ash-brown over slate seas, foundry towns netted with yard
 * lights and the orange glow of arms works on the night side, the Anvil's ranges as a pale scar ruled with range lights,
 * and the Cradle in orbit: a tilted ring of gantries and slipways with hulls in their cradles, its far arc behind the
 * planet and its near arc in front.
 *
 * Its fall is a palette remap of the same painting, not new art: at `stage` 1..4, band by band from the north, the
 * land drains to ash grey and the seas to dead grey, the lights go out and the works stop burning; along the draining
 * front the Pale's harvest glows a faint chartreuse and fires burn, and the Cradle's lights die and its gantries break.
 * DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import {
  BILE,
  BONE,
  EMBER,
  FLASH,
  HULL,
  LAMP,
  ORANGE,
  OUTLINE,
  ROCK,
  SOIL,
  SPACE,
  STAR,
  FABRIC,
  WARM,
  type Ramp,
} from '../palette';
import { hash } from '../tiles';
import { tn } from './kit';

export const STEADFAST_SIZE = { w: 320, h: 180 } as const;
/** The fall's stages: 0 the living world, 4 all of it ash. */
export const STEADFAST_STAGES = 5;
/** Latitude bands the fall drains, two a stage. */
const BANDS = 8;

function vnoise(x: number, y: number, cell: number, s: number): number {
  const gx = x / cell;
  const gy = y / cell;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s);
  const b = hash(ix + 1, iy, s);
  const c = hash(ix, iy + 1, s);
  const d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number, s: number): number =>
  (vnoise(x, y, 22, s) * 4 + vnoise(x, y, 11, s + 3) * 2 + vnoise(x, y, 5, s + 7)) / 7;

/** Seas: a dark grey-brown. */
const SEA: Ramp = [HULL[0], WARM[0], WARM[1], WARM[2]] as unknown as Ramp;

interface Geo {
  cx: number;
  cy: number;
  r: number;
}

/** The Cradle's ring: tilted, wider than the planet. */
const RING = { rx: 1.62, ry: 0.3, tilt: -0.12 };

function ringPoint(g: Geo, a: number): { x: number; y: number; front: boolean } {
  const x = Math.cos(a) * g.r * RING.rx;
  const y = Math.sin(a) * g.r * RING.ry;
  const c = Math.cos(RING.tilt);
  const s = Math.sin(RING.tilt);
  return { x: g.cx + x * c - y * s, y: g.cy + x * s + y * c, front: Math.sin(a) > 0 };
}

/** The Cradle's arcs (far or near): the ring band, gantries, slipways with docked hulls, yard lights. */
function cradle(b: PixelBuffer, g: Geo, front: boolean, stage: number): void {
  const dead = stage >= 3;
  const lightsOn = stage < 2;
  const steps = 900;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const p = ringPoint(g, a);
    if (p.front !== front) continue;
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    // behind the planet's disc the far arc is hidden
    if (!front && Math.hypot(x - g.cx, y - g.cy) < g.r) continue;
    const lit = Math.cos(a) < 0.2;
    b.set(x, y, tn(ROCK, lit ? 4 : 2));
    b.set(x, y + 1, tn(ROCK, 1));
    b.set(x, y - 1, OUTLINE);
    b.set(x, y + 2, OUTLINE);
  }
  // gantries every 9 degrees: towers standing off the ring, a yard light on each
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2 + 0.03;
    const p = ringPoint(g, a);
    if (p.front !== front) continue;
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    if (!front && Math.hypot(x - g.cx, y - g.cy) < g.r + 2) continue;
    const broken = dead && hash(k, 1, 7) < 0.5;
    const h = broken ? 1 + Math.floor(hash(k, 2, 7) * 2) : 3 + (k % 3 === 0 ? 2 : 0);
    for (let j = 1; j <= h; j++) {
      b.set(x, y - 1 - j, tn(ROCK, 3));
      b.set(x + 1, y - 1 - j, tn(ROCK, 2));
      b.set(x - 1, y - 1 - j, OUTLINE);
      b.set(x + 2, y - 1 - j, OUTLINE);
    }
    b.set(x, y - 2 - h, OUTLINE);
    b.set(x + 1, y - 2 - h, OUTLINE);
    if (lightsOn) b.set(x, y - 1 - h, hash(k, 3, 7) < 0.3 ? tn(ORANGE, 4) : tn(LAMP, 2));
    else if (stage === 2 && hash(k, 4, 7) < 0.3) b.set(x, y - 1 - h, tn(LAMP, 1));
    if (dead && hash(k, 5, 7) < 0.25) b.set(x, y - 2, tn(EMBER, 3));
    // a slipway with a hull in its cradle on every fourth gantry of the near arc
    if (front && k % 4 === 1 && !broken) {
      for (let j = 0; j < 7; j++) {
        b.set(x + 2 + j, y - 3, tn(ROCK, j < 2 ? 4 : 3));
        b.set(x + 2 + j, y - 2, tn(ROCK, 2));
      }
      b.set(x + 9, y - 3, tn(ROCK, 2));
      b.hline(x + 2, x + 9, y - 4, OUTLINE);
      if (lightsOn) b.set(x + 5, y - 2, tn(LAMP, 1));
    }
  }
}

/** Steadfast at fall `stage` (0 alive .. 4 all ash), 320 x 180 with space round it. */
export function steadfastBackdrop(stage = 0): PixelBuffer {
  const { w, h } = STEADFAST_SIZE;
  const b = new PixelBuffer(w, h);
  const st = Math.max(0, Math.min(STEADFAST_STAGES - 1, Math.round(stage)));
  const g: Geo = { cx: 172, cy: 98, r: 66 };
  // space and stars
  b.px.fill(tn(SPACE, 1));
  for (let i = 0; i < 160; i++) {
    const x = Math.floor(hash(i, 1, 3) * w);
    const y = Math.floor(hash(i, 2, 3) * h);
    const t = hash(i, 3, 3);
    b.set(x, y, t < 0.7 ? tn(STAR, 0) : t < 0.94 ? tn(STAR, 1) : tn(STAR, 2));
  }
  cradle(b, g, false, st);
  // the light: from the upper left
  const L = [-0.62, -0.5, 0.6];
  const ln = Math.hypot(...L);
  /** How far past the draining front a pixel is (> 0 drained, 0 the front band), with a ragged edge. */
  const drained = (y: number, x = 0): number => {
    const f = ((y - (g.cy - g.r)) / (2 * g.r)) * BANDS + (vnoise(x, y, 7, 55) - 0.5) * 1.4;
    return st * 2 - Math.floor(f);
  };
  // the Anvil: a pale range scar on the lit western continent
  const anvil = { x: g.cx - 26, y: g.cy + 14 };
  for (let y = g.cy - g.r; y <= g.cy + g.r; y++)
    for (let x = g.cx - g.r; x <= g.cx + g.r; x++) {
      const dx = (x + 0.5 - g.cx) / g.r;
      const dy = (y + 0.5 - g.cy) / g.r;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      const lam = (dx * L[0]! + dy * L[1]! + nz * L[2]!) / ln;
      // surface coordinates turn with the sphere (squeeze near the limb)
      const u =
        Math.asin(Math.max(-1, Math.min(1, dx / Math.max(0.2, Math.sqrt(1 - dy * dy))))) * 70;
      const v = Math.asin(dy) * 70;
      const land = fbm(u + 100, v + 40, 17);
      const isLand = land > 0.47;
      const ridge = fbm(u * 2, v * 2, 29);
      const night = lam < 0.05;
      let tone = lam > 0.75 ? 4 : lam > 0.45 ? 3 : lam > 0.2 ? 2 : lam > 0.05 ? 1 : 0;
      if (isLand && ridge > 0.62) tone += 1;
      const k = drained(y, x);
      const ash = k > 0;
      let c: number;
      if (isLand)
        c = ash
          ? tn(BONE, Math.min(3, tone))
          : land > 0.6
            ? tn(ROCK, tone + 0.4)
            : tn(SOIL, tone + 0.3);
      else c = ash ? tn(ROCK, Math.max(0, tone - 1.5)) : tn(SEA, tone - 0.5);
      // the Anvil ranges: pale ground ruled into lanes
      const ax = x - anvil.x;
      const ay = y - anvil.y;
      const inAnvil = Math.hypot(ax / 8, ay / 4) < 1 + (hash(x, y, 50) - 0.5) * 0.3;
      if (inAnvil && !ash) c = (ax + 20) % 3 === 0 ? tn(SOIL, tone + 1) : tn(SOIL, tone + 2);
      // the night side: foundry towns, yard lights and the arms works' glow
      if (night && isLand && !ash) {
        const town = fbm(u * 3, v * 3, 41);
        if (town > 0.6 && hash(x, y, 43) < 0.55)
          c = hash(x, y, 44) < 0.2 ? tn(ORANGE, 3) : tn(LAMP, 1);
        else if (town > 0.66) c = tn(EMBER, 1);
      }
      if (!night && isLand && !ash && hash(x, y, 45) < 0.012) c = tn(LAMP, 1);
      if (inAnvil && !ash && (ax + 20) % 3 === 0 && (ay + 20) % 2 === 0) c = tn(LAMP, 1);
      // the harvest front: the drain glows, fires burn
      if (k === 0 && isLand && hash(x, y, 46) < 0.08) c = tn(BILE, hash(x, y, 47) < 0.3 ? 3 : 2);
      if ((k === 0 || k === 1) && isLand && hash(x >> 1, y, 48) < 0.025)
        c = hash(x, y, 49) < 0.5 ? tn(EMBER, 3) : tn(FLASH, 2);
      b.set(x, y, c);
    }
  // the atmosphere: a thin lit rim on the day side, greying as the world dies
  for (let i = 0; i < 1200; i++) {
    const a = (i / 1200) * Math.PI * 2;
    const x = Math.round(g.cx + Math.cos(a) * (g.r + 0.6));
    const y = Math.round(g.cy + Math.sin(a) * (g.r + 0.6));
    const lit = Math.cos(a) * L[0]! + Math.sin(a) * L[1]! > 0.1;
    if (!lit) continue;
    b.set(x, y, drained(y, x) > 0 ? tn(BONE, 2) : tn(FABRIC, 4));
  }
  cradle(b, g, true, st);
  return b;
}
