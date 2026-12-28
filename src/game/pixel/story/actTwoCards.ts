/**
 * M4g: Act II's story pictures in pixel art, in the title's manner (../title.ts): hard bands of sky, rim-lit ridges and
 * the game's own figures at their battle size. Cards are 180 x 240 art px (CHAPTER_CARD at 2 nominal px each) with the
 * bottom third dark for the words (TITLE_BAND); the two endings are 195 x 422 with a quiet sky (ENDING_TEXT).
 *
 *   opening      Act II opens: the Landfall Base at night, and far over it the Pale's sweep going by
 *   chapter5     Across the River: the Silverrun between two lit settlements, the dampener on its bank
 *   chapter6     The Wreck: the probe in the glass, a Skiff's light already coming down the valley
 *   chapter7     Cinderfall: drop pods falling from the Ember on a Foundry
 *   chapter8     Glass and Ash: Takeda's camp among the shards, and one patch of green
 *   chapter9     The Long Convoy: the crawlers crossing the basin at evening, watched from the ridge
 *   plough       The Plough arrives
 *   sweep        Wren hears it: the sweep passing Harrow's limb, seen by the stars it hides
 *   wreck        The probe's choice: the cutter's light on one side, the spade on the other
 *   drop         Hale's first drop: the pod open, the Cinders out
 *   boarding     The first boarding: a Skiff clamped to the Ember's hull
 *   cliffhanger  (ending) the sweep over Harrow itself, every construct still
 *   tbc          (ending) The Long Dark: one small ship, and what turns to look
 *
 * DOM-free and deterministic. No picture carries words.
 */
import { bakeFrame, PIXEL_UNITS, type PixelUnitKind, type UnitPose } from '../atlas';
import { PixelBuffer, outline } from '../buffer';
import { crawler } from '../eden/actTwo';
import { kindlingFlight } from '../ember/kindling';
import { emberSide } from '../ember/side';
import {
  ACCENT,
  AMBER,
  ARMOR,
  BILE,
  BONE,
  CHARCOAL,
  EMBER,
  FLASH,
  GLASS,
  GRASS,
  GREEN,
  GUN,
  KHAKI,
  LAMP,
  ORANGE,
  OUTLINE,
  PEARL,
  PLANET,
  RED,
  ROCK,
  SCREEN,
  SINEW,
  SOIL,
  SPACE,
  STAR,
  TEAL,
  VIOLET,
  VISOR,
  WARM,
  WOOD,
  rgba,
  type Ramp,
} from '../palette';
import { facingOf, ploughFacing } from '../plough';
import { makeCam, renderPrims, type Prim } from '../rig';
import { SKIFF_ANCHOR, skiff } from '../ship/defense';
import { country } from '../ship/sky';

export const CARD_PX = { w: 180, h: 240 } as const;
export const ENDING_PX = { w: 195, h: 422 } as const;
/** The row a card's picture has faded out by; the words sit under it. */
export const CARD_FOOT = 168;

export const tn = (r: Ramp, t: number): number =>
  r[Math.max(0, Math.min(r.length - 1, Math.round(t)))] as number;

export function hash(x: number, y: number, s = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A smooth 1D noise in [0, 1). */
export function noise(x: number, cell: number, s: number): number {
  const g = x / cell;
  const i = Math.floor(g);
  const f = g - i;
  const u = f * f * (3 - 2 * f);
  return hash(i, 0, s) * (1 - u) + hash(i + 1, 0, s) * u;
}

/** A buffer drawn on with computed places: every coordinate is rounded to its pixel. */
export class Sheet extends PixelBuffer {
  override set(x: number, y: number, c: number): void {
    super.set(Math.round(x), Math.round(y), c);
  }
  override line(x0: number, y0: number, x1: number, y1: number, c: number): void {
    super.line(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), c);
  }
}

// --- the kit (the calls' cards use it too: ./callCards) --------------------------------------------------------------------------------------------------------
/** Hard sky bands down to `horizon`; `cols[i]` starts at `stops[i]` of it. */
export function sky(
  b: PixelBuffer,
  cols: readonly number[],
  stops: readonly number[],
  hz: number,
): void {
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const k = (y + Math.sin(x * 0.06) * 1.6 + Math.sin(x * 0.17 + 1)) / hz;
      let i = 0;
      while (i + 1 < stops.length && k >= (stops[i + 1] as number)) i++;
      b.set(x, y, cols[i] as number);
    }
}
export const NIGHT = [tn(SPACE, 0), tn(SPACE, 1), tn(SPACE, 2), tn(SPACE, 3)] as const;
export const DUSK = [
  ...NIGHT.slice(1),
  tn(VIOLET, 1),
  tn(WARM, 1),
  tn(WARM, 2),
  tn(WARM, 3),
  tn(AMBER, 0),
];
export const DUSK_STOPS = [0, 0.32, 0.52, 0.66, 0.77, 0.85, 0.92, 0.97];

export function stars(b: PixelBuffer, n: number, maxY: number, s: number): void {
  for (let i = 0; i < n; i++) {
    const x = Math.floor(hash(i, 1, s) * b.w);
    const y = Math.floor(hash(i, 2, s) * maxY);
    const t = hash(i, 3, s);
    b.set(x, y, tn(STAR, t < 0.1 ? 2 : t < 0.45 ? 1 : 0));
    if (t < 0.04)
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const)
        b.set(x + dx, y + dy, tn(STAR, 0));
  }
}

/** A ridge: its skyline rim-lit, the body flat with a few flecks, filled down to `foot`. */
export function ridge(
  b: PixelBuffer,
  o: {
    y: number;
    amp: number;
    cell: number;
    s: number;
    rim: number;
    body: number;
    fleck?: number;
    foot?: number;
  },
): void {
  for (let x = 0; x < b.w; x++) {
    const top = Math.round(
      o.y - o.amp * (noise(x, o.cell, o.s) * 0.8 + noise(x, o.cell / 3.4, o.s + 1) * 0.3),
    );
    for (let y = top; y <= (o.foot ?? b.h - 1); y++)
      b.set(
        x,
        y,
        y === top ? o.rim : o.fleck !== undefined && hash(x, y, o.s) < 0.05 ? o.fleck : o.body,
      );
  }
}

/** A flat ground from `y` down: rows of dashes that lengthen toward the viewer. */
export function ground(b: PixelBuffer, y0: number, r: Ramp, t: number, s: number): void {
  for (let y = y0; y < b.h; y++) {
    const d = (y - y0) / (b.h - y0);
    const len = 3 + Math.floor(d * 16);
    for (let x = 0; x < b.w; x++) {
      const k = hash(Math.floor((x + y * 3) / len), y, s);
      b.set(x, y, tn(r, t + (k < 0.13 ? 1 : k > 0.87 ? -1 : 0)));
    }
  }
}

/** The picture's foot sinks into the dark in three dithered steps; under it only the words. */
export function foot(b: PixelBuffer, y1 = CARD_FOOT): PixelBuffer {
  const dark = tn(SPACE, 0);
  for (let y = y1 - 15; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const k = Math.floor((y - (y1 - 15)) / 5);
      const on =
        k >= 3 ||
        (k === 0 && (x + 2 * (y % 2)) % 4 === 0 && y % 2 === 0) ||
        (k === 1 && (x + y) % 2 === 0) ||
        (k === 2 && !((x + 2 * (y % 2)) % 4 === 0 && y % 2 === 0));
      if (on) b.set(x, y, dark);
    }
  // a faint rule where the words begin
  if (b.h === CARD_PX.h) for (let x = 12; x < b.w - 12; x += 3) b.set(x, y1 + 1, tn(HULL_LINE, 0));
  return b;
}
const HULL_LINE: Ramp = [tn(SPACE, 3)];

/** One of the battle's figures, its feet on (x, y). */
export function unit(
  b: PixelBuffer,
  kind: PixelUnitKind,
  x: number,
  y: number,
  o: { pose?: UnitPose; facing?: number; frame?: number; shadow?: number; tint?: Ramp } = {},
): void {
  const spec = PIXEL_UNITS[kind];
  const f = bakeFrame(kind, o.pose ?? 'idle', o.facing ?? 0, o.frame ?? 0);
  if (o.shadow !== undefined) {
    const r = Math.round(spec.cell.w * 0.17);
    for (let j = -3; j <= 3; j++)
      for (let i = -r; i <= r; i++)
        if ((i / r) ** 2 + (j / 3.4) ** 2 <= 1) b.set(x + i, y + j, o.shadow);
  }
  if (o.tint) {
    // unlit: the figure in the tint's few tones, its last one along the top edges
    const rim = o.tint[o.tint.length - 1] as number;
    for (let j = 0; j < f.h; j++)
      for (let i = 0; i < f.w; i++) {
        if (!f.get(i, j)) continue;
        const [cr, cg, cb] = rgba(f.get(i, j));
        const lum = (cr * 0.3 + cg * 0.59 + cb * 0.11) / 256;
        const c = f.get(i, j - 1) ? tn(o.tint, Math.floor(lum * (o.tint.length - 1))) : rim;
        b.set(x - spec.anchor.x + i, y - spec.anchor.y + j, c);
      }
    return;
  }
  b.blit(f, x - spec.anchor.x, y - spec.anchor.y);
}

/** A prop from rig primitives, seen from the front and a little above, its origin on (x, y). */
export const FRONT = makeCam([1, 0, 0], [0, -0.42, 0.9075]);
export function prop(
  b: PixelBuffer,
  ps: readonly Prim[],
  x: number,
  y: number,
  scale: number,
): void {
  b.blit(renderPrims(ps, { w: b.w, h: b.h, ox: x, oy: y, cam: FRONT, scale, steps: 200 }), 0, 0);
}

export function disc(
  b: PixelBuffer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  c: (x: number, y: number, k: number) => number | null,
): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const k = Math.sqrt(((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2);
      if (k > 1) continue;
      const v = c(x, y, k);
      if (v !== null) b.set(x, y, v);
    }
}

/** A light cone from (x, y) down to a pool `w` wide at `y1`, in broken stripes. */
export function cone(
  b: PixelBuffer,
  x: number,
  y: number,
  x1: number,
  y1: number,
  w: number,
  c: number,
) {
  for (let j = y; j <= y1; j++) {
    const k = (j - y) / (y1 - y);
    const cx = x + (x1 - x) * k;
    const h = 1 + (w / 2) * k;
    for (let i = Math.round(cx - h); i <= cx + h; i++)
      if ((i + j * 2) % 4 === 0 || ((i === Math.round(cx - h) || i >= cx + h - 1) && j % 2 === 0))
        b.set(i, j, c);
  }
}

/** A sky thick with stars, a pale road of them across it: what the Pale go by in front of. */
export function starSea(
  b: PixelBuffer,
  maxY: number,
  s: number,
  road: (x: number) => number,
  few = 0.014,
): void {
  for (let y = 0; y < maxY; y++)
    for (let x = 0; x < b.w; x++) {
      const d = Math.abs(y - road(x) + (noise(x, 19, s) - 0.5) * 26) / 46;
      const thick = Math.max(0, 1 - d);
      if (thick > 0.25 && (x + y) % 2 === 0 && hash(x >> 1, y >> 1, s + 3) < thick)
        b.set(x, y, tn(SPACE, thick > 0.6 ? 3 : 2));
      const q = hash(x, y, s + 5);
      const many = few + thick * 0.07;
      if (q < many) b.set(x, y, tn(STAR, q < many * 0.12 ? 2 : q < many * 0.45 ? 1 : 0));
    }
}
/**
 * The Pale's sweep: a long line of small dead probes, coasting. They give no light: what shows is a band across the stars
 * where there are none, ragged at its edges, with here and there a star still between two of them.
 */
export function sweepBand(
  b: PixelBuffer,
  at: (x: number) => number,
  wide: number,
  s: number,
): void {
  for (let x = 0; x < b.w; x++) {
    const mid = at(x);
    // probe by probe: each a thicker place in the line
    const bead = 1 - Math.abs(((x + 400) % 23) / 11.5 - 1);
    const knot = Math.min(9, wide * 0.26) * bead;
    const ragged = Math.min(16, wide * 0.24);
    const up = wide * 0.36 + knot + ragged * noise(x, 7, s);
    const down = wide * 0.36 + knot + ragged * noise(x, 9, s + 1);
    for (let y = Math.floor(mid - up); y <= mid + down; y++)
      if (hash(x, y, s + 2) > 0.004) b.set(x, y, tn(SPACE, 0));
  }
}

/** A lit prefab settlement along `y`: blocks, a dome, windows and a mast light. */
export function base(b: PixelBuffer, x: number, y: number, k: number, s: number): void {
  const t = new Sheet(b.w, b.h);
  for (let i = 0; i < 7; i++) {
    const w = Math.round((6 + hash(i, 1, s) * 8) * k);
    const h = Math.round((4 + hash(i, 2, s) * 7) * k);
    const px = Math.round(x + (i - 3.5) * 9 * k + hash(i, 3, s) * 3);
    t.rect(px, y - h, w, h, tn(ARMOR, 1));
    t.hline(px, px + w - 1, y - h, tn(ARMOR, 3));
    for (let wx = px + 1; wx < px + w - 1; wx += 2)
      for (let wy = y - h + 2; wy < y - 1; wy += 2)
        if (hash(wx, wy, s) < 0.5) t.set(wx, wy, tn(LAMP, 1 + Math.floor(hash(wx, wy, 9) * 2)));
  }
  disc(t, x + 8 * k, y, 8 * k, 7 * k, (_x, py, d) =>
    py > y - 1 ? null : d > 0.82 ? tn(ARMOR, 4) : tn(ACCENT, d < 0.5 ? 3 : 2),
  );
  t.vline(x - 6 * k, y - Math.round(20 * k), y, tn(ARMOR, 2));
  outline(t, OUTLINE);
  t.set(Math.round(x - 6 * k), y - Math.round(20 * k) - 1, tn(VISOR, 3));
  b.blit(t, 0, 0);
}

/** A shard of the fused flats, lit down its left edge. */
export function shard(
  b: PixelBuffer,
  x: number,
  y: number,
  h: number,
  w: number,
  lean: number,
): void {
  for (let j = 0; j < h; j++) {
    const k = j / h;
    const hw = (w / 2) * (1 - k * k);
    const cx = x + lean * k;
    for (let i = Math.round(cx - hw); i <= Math.round(cx + hw); i++) {
      const u = (i - cx) / Math.max(0.6, hw);
      b.set(i, y - j, u < -0.6 ? tn(GLASS, 5) : u < 0.1 ? tn(GLASS, 3) : tn(GLASS, 1));
    }
  }
}

/** The whisper probe close up: small, grey and smooth, one dead lens; `open` when its shell is cut. */
function probe(b: PixelBuffer, x: number, y: number, k: number, open: boolean): void {
  const t = new Sheet(b.w, b.h);
  const L = 26 * k;
  for (let i = -L; i <= L; i++) {
    const u = i / L;
    const r = 9.5 * k * Math.sqrt(Math.max(0, 1 - u * u)) * (u < 0 ? 1 : 1 - u * 0.45);
    const cy = y - u * 7 * k;
    for (let j = -r; j <= r; j++) {
      const v = j / Math.max(1, r);
      const c = v < -0.62 ? 5 : v < -0.2 ? 4 : v < 0.35 ? 3 : v < 0.75 ? 2 : 1;
      t.set(Math.round(x + i), Math.round(cy + j), tn(BONE, c));
    }
  }
  // the tail vane
  for (let i = 0; i < 11 * k; i++)
    t.line(
      Math.round(x + L - 7 * k + i * 0.7),
      Math.round(y - 9 * k - i),
      Math.round(x + L - 1 * k + i * 0.7),
      Math.round(y - 7 * k - i),
      tn(BONE, i % 4 ? 3 : 2),
    );
  outline(t, OUTLINE);
  // one hairline seam and the lens
  for (let i = -L * 0.5; i < L * 0.72; i++)
    t.set(Math.round(x + i), Math.round(y - (i / L) * 7 * k - 1 * k), tn(BONE, 1));
  disc(t, x - L * 0.66, y + 4 * k, 4.4 * k, 4 * k, (_x, _y, d) =>
    d > 0.75 ? tn(BONE, 1) : d > 0.45 ? tn(SINEW, 1) : tn(BILE, 1),
  );
  t.set(Math.round(x - L * 0.72), Math.round(y + 3 * k), tn(BILE, 3));
  if (open)
    for (let i = -L * 0.2; i < L * 0.35; i++) {
      const cy = y - (i / L) * 7 * k;
      for (let j = 0; j < 5 * k; j++)
        t.set(
          Math.round(x + i),
          Math.round(cy + j),
          Math.floor(i) % 4 === 0 ? tn(BONE, 4) : tn(SINEW, j < 2 * k ? 1 : 3),
        );
    }
  b.blit(t, 0, 0);
}

/** A drop pod on its burn, streaking down-left; `k` its size. */
function fallingPod(b: PixelBuffer, x: number, y: number, k: number): void {
  // the trail first, up and to the right
  for (let i = 0; i < 46 * k; i++) {
    const u = i / (46 * k);
    const w = Math.max(0, (1 - u) * 2.6 * k);
    for (let j = -w; j <= w; j++) {
      if (u > 0.5 && hash(i, Math.round(j), 5) < u - 0.3) continue;
      const c =
        u < 0.14 ? tn(FLASH, 3) : u < 0.34 ? tn(FLASH, 1) : u < 0.62 ? tn(EMBER, 2) : tn(EMBER, 1);
      b.set(Math.round(x + i * 0.52 + j), Math.round(y - i), c);
    }
  }
  const t = new Sheet(b.w, b.h);
  for (let j = 0; j < 11 * k; j++) {
    const w = (j < 3 * k ? 2 + j / k : 5 - (j / k - 3) * 0.16) * k;
    for (let i = -w; i <= w; i++)
      t.set(
        Math.round(x + i - j * 0.2),
        Math.round(y - 11 * k + j),
        i < -w * 0.4 ? tn(CHARCOAL, 4) : i < w * 0.4 ? tn(CHARCOAL, 3) : tn(CHARCOAL, 1),
      );
  }
  outline(t, OUTLINE);
  b.blit(t, 0, 0);
  // the heat under its shield
  for (let i = -5 * k; i <= 4 * k; i++) {
    b.set(Math.round(x - 2 * k + i), Math.round(y + 1), tn(FLASH, 3));
    b.set(Math.round(x - 2 * k + i), Math.round(y + 2), tn(FLASH, 1));
    if (Math.abs(i) < 3 * k) b.set(Math.round(x - 2.4 * k + i), Math.round(y + 3), tn(EMBER, 3));
  }
}

/** The whole Plough at its battle size, its core's foot on (x, y). */
function ploughAt(b: PixelBuffer, x: number, y: number, pose: UnitPose, tint?: Ramp): void {
  const legs = [
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const;
  const parts = legs.map(([gx, gy]) => ({
    x: x + (gx - gy) * 32,
    y: y + (gx + gy) * 16,
    kind: 'plough_leg' as PixelUnitKind,
    facing: facingOf(ploughFacing({ x: gx, y: gy }, { x: 0, y: 0 })),
  }));
  parts.push({ x, y, kind: 'plough_core', facing: 0 });
  parts.sort((p, q) => p.y - q.y);
  for (const p of parts)
    unit(b, p.kind, p.x, p.y, { pose, facing: p.facing, frame: 1, ...(tint ? { tint } : {}) });
}

const card = (): PixelBuffer => new Sheet(CARD_PX.w, CARD_PX.h);

// --- the cards ------------------------------------------------------------------------------------------------------
function opening(): PixelBuffer {
  const b = card();
  sky(b, [...NIGHT, tn(VIOLET, 0), tn(FABRIC_NIGHT, 0)], [0, 0.25, 0.5, 0.72, 0.88, 0.96], 138);
  // the sweep, far out: a thread of nothing across the whole sky
  const line = (x: number): number => 24 + x * 0.17;
  starSea(b, 128, 21, (x) => line(x) + 6);
  sweepBand(b, line, 17, 31);
  const e = emberSide(64, { charge: 0 });
  b.blit(e.buf, 14, 74);
  ridge(b, {
    y: 140,
    amp: 24,
    cell: 34,
    s: 3,
    rim: tn(ROCK, 2),
    body: tn(ROCK, 0),
    fleck: tn(ROCK, 1),
  });
  ridge(b, {
    y: 146,
    amp: 9,
    cell: 21,
    s: 6,
    rim: tn(SOIL, 2),
    body: tn(SOIL, 0),
    fleck: tn(SOIL, 1),
  });
  base(b, 88, 148, 1.15, 4);
  for (let y = 148; y < 162; y++)
    for (let x = 0; x < b.w; x++)
      b.set(
        x,
        y,
        tn(SOIL, hash(x >> 2, y, 8) < 0.12 ? 2 : Math.abs(x - 88) < 46 - (y - 148) ? 1 : 0),
      );
  // two of the watch, looking up at it
  unit(b, 'rifleman', 34, 160, { facing: 4 });
  unit(b, 'marksman', 57, 163, { facing: 5 });
  return foot(b);
}
const FABRIC_NIGHT: Ramp = [tn(ACCENT, 0)];

/** Their heads are under the near settlement's foot and their boots clear of the water: both read at any size. */
function chapter5(): PixelBuffer {
  const b = card();
  const hz = 62;
  sky(b, DUSK, DUSK_STOPS, hz - 2);
  stars(b, 40, 28, 4);
  ridge(b, {
    y: hz,
    amp: 24,
    cell: 40,
    s: 12,
    rim: tn(WARM, 3),
    body: tn(ROCK, 1),
    fleck: tn(ROCK, 2),
  });
  ridge(b, {
    y: hz + 4,
    amp: 7,
    cell: 18,
    s: 14,
    rim: tn(GRASS, 3),
    body: tn(GRASS, 1),
    fleck: tn(GRASS, 2),
  });
  ground(b, hz + 4, GRASS, 2, 15);
  // tilled strips on both banks
  for (let y = hz + 10; y < 168; y++)
    for (let x = 0; x < b.w; x++) {
      const z = (y - hz) / 106;
      const u = (x - 96) / (0.35 + z) + 400;
      if (Math.abs(u - 400) > 62 && Math.floor(u / 34) % 2 && Math.floor(u) % 5 < 2)
        b.set(x, y, tn(SOIL, 2));
    }
  // the Silverrun, winding down from the hills and widening toward the viewer
  for (let y = hz + 4; y < 170; y++) {
    const z = (y - hz - 4) / 104;
    const cx = 100 + Math.sin(z * 5.4 + 3.1) * (6 + 20 * z);
    const w = 2 + z * z * 20 + z * 7;
    for (let x = Math.round(cx - w - 2); x <= cx + w + 2; x++) {
      const d = Math.abs(x - cx) / w;
      if (d > 1) b.set(x, y, tn(SOIL, 4));
      else {
        const gl = hash(Math.floor((x + y) / (3 + z * 7)), y, 17);
        b.set(
          x,
          y,
          gl < 0.16
            ? tn(VISOR, 3)
            : gl < 0.4
              ? tn(SCREEN, 3)
              : d > 0.86
                ? tn(SCREEN, 1)
                : tn(SCREEN, 2),
        );
      }
    }
  }
  base(b, 39, 95, 1, 7);
  base(b, 146, 84, 0.8, 11);
  // the dampener: a pearl stave with quiet rings
  const [dx, dy] = [153, 137];
  for (let i = 0; i < 3; i++)
    for (let a = 0; a < 90; a++) {
      const t = (a / 90) * Math.PI * 2;
      if (a % (3 + i))
        b.set(
          dx + Math.cos(t) * (10 + i * 6),
          dy + Math.sin(t) * (3.6 + i * 2.2),
          tn(TEAL, 2 - i * 0.6),
        );
    }
  const st = new Sheet(b.w, b.h);
  for (let y = dy - 38; y <= dy; y++) {
    const w = 1.4 + (y - dy + 38) * 0.09;
    for (let x = -w; x <= w; x++) st.set(dx + x, y, tn(PEARL, x < 0 ? 5 : x < w * 0.5 ? 4 : 2));
  }
  st.rect(dx - 5, dy - 28, 11, 2, tn(VIOLET, 3));
  st.rect(dx - 4, dy - 20, 9, 2, tn(VIOLET, 2));
  outline(st, OUTLINE);
  st.rect(dx - 1, dy - 36, 3, 4, tn(TEAL, 4));
  b.blit(st, 0, 0);
  // the squad on the near bank
  unit(b, 'heavy', 20, 160, { facing: 4 });
  unit(b, 'scout', 43, 157, { facing: 5 });
  unit(b, 'rifleman', 64, 161, { facing: 4 });
  return foot(b);
}

function chapter6(): PixelBuffer {
  const b = card();
  sky(b, [...NIGHT, tn(GLASS, 3), tn(VIOLET, 1)], [0, 0.24, 0.5, 0.74, 0.88, 0.96], 92);
  stars(b, 90, 70, 9);
  ridge(b, {
    y: 94,
    amp: 26,
    cell: 22,
    s: 23,
    rim: tn(GLASS, 4),
    body: tn(GLASS, 1),
    fleck: tn(GLASS, 2),
  });
  // the Skiff over the pass, its light on the ground
  cone(b, 138, 42, 116, 118, 44, tn(TEAL, 2));
  ground(b, 94, GLASS, 2, 25);
  disc(b, 116, 118, 24, 6, (x, y) => ((x + y) % 2 ? tn(TEAL, 1) : tn(TEAL, 0)));
  // cracks in the fused sheet
  for (let i = 0; i < 9; i++) {
    let x = 20 * i + 6;
    for (let y = 100 + (i % 3) * 7; y < 164; y++) {
      if (hash(x, y, 27) < 0.55) x += i % 2 ? 1 : -1;
      b.set(x, y, tn(GLASS, 0));
      if (y % 5 === 0) b.set(x + 1, y, tn(GLASS, 5));
    }
  }
  unit(b, 'skiff', 140, 74, { facing: 1 });
  // its furrow, and the thing itself
  for (let i = 0; i < 80; i++) {
    const w = 2 + i * 0.09;
    for (let j = -w; j <= w; j++)
      b.set(168 - i, 112 + i * 0.32 + j, j < -w + 1.4 ? tn(GLASS, 5) : tn(GLASS, 0));
  }
  disc(b, 84, 141, 40, 11, (x, y, k) =>
    k > 0.88 ? (hash(x, y, 3) < 0.6 ? tn(GLASS, 5) : null) : tn(GLASS, 0),
  );
  probe(b, 86, 134, 0.95, false);
  shard(b, 12, 160, 44, 11, 5);
  shard(b, 24, 164, 26, 9, -4);
  shard(b, 170, 164, 50, 13, -6);
  unit(b, 'scout', 44, 163, { facing: 6, pose: 'aim' });
  return foot(b);
}

function chapter7(): PixelBuffer {
  const b = card();
  sky(
    b,
    [...NIGHT, tn(RED, 0), tn(EMBER, 0), tn(RED, 1)],
    [0, 0.2, 0.42, 0.62, 0.8, 0.91, 0.97],
    140,
  );
  stars(b, 120, 80, 14);
  const e = emberSide(118, { charge: 0, underlight: true });
  b.blit(e.buf, 28, 8);
  ridge(b, {
    y: 142,
    amp: 20,
    cell: 30,
    s: 33,
    rim: tn(EMBER, 1),
    body: tn(GLASS, 1),
    fleck: tn(GLASS, 2),
  });
  // the Foundry: a crown of black ribs round its fire
  const t = new Sheet(b.w, b.h);
  for (let i = -5; i <= 5; i++) {
    const h = 40 - Math.abs(i) * 4 + (i % 2 ? 7 : 0);
    for (let j = 0; j < h; j++) {
      const w = 4.6 * (1 - (j / h) * 0.85);
      const cx = 46 + i * 8 + (i * j) / 44;
      for (let x = cx - w; x <= cx + w; x++) t.set(x, 152 - j, tn(GLASS, x < cx - w * 0.3 ? 4 : 1));
    }
  }
  outline(t, OUTLINE);
  b.blit(t, 0, 0);
  disc(b, 46, 150, 27, 14, (x, y, k) =>
    y > 151
      ? null
      : k < 0.4
        ? tn(FLASH, 2)
        : k < 0.66
          ? tn(EMBER, 3)
          : (x + y) % 2
            ? tn(EMBER, 2)
            : null,
  );
  for (let i = 0; i < 40; i++)
    b.set(
      46 + (hash(i, 1, 3) - 0.5) * 54,
      146 - hash(i, 2, 3) * 60,
      tn(EMBER, 2 + Math.round(hash(i, 3, 3))),
    );
  for (let y = 152; y < 170; y++)
    for (let x = 0; x < b.w; x++)
      b.set(
        x,
        y,
        hash(x >> 2, y, 2) < 0.14
          ? tn(GLASS, 3)
          : Math.abs(x - 46) < 40 - (y - 152) * 2
            ? tn(EMBER, 0)
            : tn(GLASS, 1),
      );
  // the drop
  fallingPod(b, 150, 64, 0.8);
  fallingPod(b, 92, 78, 0.95);
  fallingPod(b, 132, 112, 1.5);
  return foot(b);
}

function chapter8(): PixelBuffer {
  const b = card();
  sky(
    b,
    [tn(ROCK, 0), tn(ROCK, 1), tn(ROCK, 2), tn(CHARCOAL, 4), tn(ROCK, 3)],
    [0, 0.3, 0.6, 0.82, 0.95],
    84,
  );
  // a pale sun through the ash
  disc(b, 128, 38, 13, 13, (x, y, k) =>
    k > 0.86 && (x + y) % 2 ? null : tn(ROCK, k > 0.7 ? 4 : 5),
  );
  for (let i = 0; i < 6; i++)
    for (let x = 108; x < 150; x++)
      if (hash(x >> 2, i, 5) < 0.55) b.set(x, 31 + i * 3, tn(ROCK, 2));
  ridge(b, {
    y: 86,
    amp: 26,
    cell: 37,
    s: 41,
    rim: tn(ROCK, 3),
    body: tn(ROCK, 1),
    fleck: tn(ROCK, 2),
  });
  ground(b, 84, ROCK, 2, 43);
  for (const [x, y, h, w, l] of [
    [20, 118, 62, 15, 6],
    [38, 124, 36, 10, -4],
    [158, 120, 70, 16, -8],
    [142, 116, 38, 10, 3],
    [172, 130, 40, 12, 3],
  ] as const)
    shard(b, x, y, h, w, l);
  // the camp
  const tent = (cx: number, y: number, r: Ramp, k: number): void => {
    const p = new Sheet(b.w, b.h);
    for (let j = 0; j < 16 * k; j++) {
      const w = 3 * k + j * 0.95;
      for (let i = -w; i <= w; i++)
        p.set(cx + i, y - 16 * k + j, tn(r, i < -w * 0.35 ? 5 : i < w * 0.4 ? 4 : 2));
    }
    for (let j = 0; j < 9 * k; j++)
      for (let i = -j * 0.4; i <= j * 0.4; i++) p.set(cx + 3 + i, y - 9 * k + j, tn(OUTLINE_R, 0));
    outline(p, OUTLINE);
    b.blit(p, 0, 0);
  };
  tent(72, 122, ORANGE, 1.1);
  tent(108, 118, KHAKI, 0.9);
  b.vline(91, 92, 122, tn(ARMOR, 2));
  b.rect(90, 89, 3, 3, tn(RED, 4));
  // the patch with its life back: grass coming through where Takeda kneels
  disc(b, 92, 150, 46, 13, (x, y, k) => {
    const n = hash(x, y, 47);
    return k > 0.8
      ? n < 0.5
        ? tn(GRASS, 2)
        : null
      : n < 0.2
        ? tn(GRASS, 5)
        : n < 0.5
          ? tn(GREEN, 2)
          : tn(GRASS, 3);
  });
  for (let i = 0; i < 46; i++) {
    const a = hash(i, 1, 51) * Math.PI * 2;
    const r = Math.sqrt(hash(i, 2, 51));
    const x = Math.round(92 + Math.cos(a) * 42 * r);
    const y = Math.round(150 + Math.sin(a) * 11 * r);
    const h = 3 + Math.floor(hash(i, 3, 51) * 4);
    b.vline(x, y - h, y, tn(GREEN, 3));
    b.set(x - 1, y - h, tn(GREEN, 4));
    b.set(x + 1, y - h + 1, tn(GREEN, 4));
  }
  unit(b, 'medic', 66, 152, { facing: 7, pose: 'aim' });
  unit(b, 'engineer', 122, 158, { facing: 1 });
  return foot(b);
}
const OUTLINE_R: Ramp = [OUTLINE];

function chapter9(): PixelBuffer {
  const b = card();
  sky(b, [...DUSK, tn(AMBER, 1)], [0, 0.18, 0.36, 0.52, 0.66, 0.77, 0.86, 0.93, 0.98], 92);
  stars(b, 40, 30, 61);
  disc(b, 128, 82, 15, 15, (_x, y, k) =>
    y > 80 && y % 3 === 0 ? null : k > 0.85 ? tn(AMBER, 1) : tn(AMBER, 2),
  );
  ridge(b, {
    y: 94,
    amp: 22,
    cell: 33,
    s: 63,
    rim: tn(WARM, 4),
    body: tn(WARM, 1),
    fleck: tn(WARM, 2),
  });
  // who watches from it
  for (const [x, y, k] of [
    [26, 80, 1],
    [44, 78, 1.35],
    [66, 80, 1],
  ] as const) {
    for (const side of [-1, 1])
      b.line(x + side * 2 * k, y - 8 * k, x + side * 4 * k, y + 3, tn(VIOLET, 0));
    disc(b, x, y - 10 * k, 4.4 * k, 4 * k, () => tn(VIOLET, 0));
    b.line(x + 3 * k, y - 13 * k, x + 7 * k, y - 18 * k, tn(VIOLET, 0));
    b.set(x + 1, y - 10 * k, tn(TEAL, 3));
    b.set(x + 2, y - 10 * k, tn(TEAL, 3));
  }
  ground(b, 94, GRASS, 2, 65);
  // the road, from the left foot to the sun
  for (let y = 95; y < 170; y++) {
    const z = (y - 94) / 74;
    const cx = 130 - z * 62 + Math.sin(z * 4) * 9;
    const w = 2 + z * 34;
    for (let x = Math.round(cx - w); x <= cx + w; x++) {
      const u = (x - cx) / w;
      b.set(
        x,
        y,
        Math.abs(u) > 0.93
          ? tn(SOIL, 1)
          : Math.abs(Math.abs(u) - 0.45) < 0.08
            ? tn(SOIL, 2)
            : tn(SOIL, hash(x >> 1, y, 67) < 0.1 ? 4 : 3),
      );
    }
  }
  // three crawlers coming down it, each nearer and larger
  const nose = -Math.PI / 2 + 2.6;
  const o = { lamps: true, tarp: true };
  prop(b, crawler('cc0', [0, 0, 0], nose, o), 117, 107, 1.15);
  prop(b, crawler('cc1', [0, 0, 0], nose, o), 103, 125, 2);
  prop(b, crawler('cc2', [0, 0, 0], nose, o), 66, 151, 3.3);
  // the escort, beside them
  unit(b, 'rifleman', 128, 146, { facing: 1, pose: 'walk', frame: 1 });
  unit(b, 'heavy', 22, 158, { facing: 1, pose: 'walk', frame: 3 });
  return foot(b);
}

function plough(): PixelBuffer {
  const b = card();
  sky(b, DUSK, [0, 0.24, 0.42, 0.56, 0.7, 0.81, 0.9, 0.96], 112);
  stars(b, 50, 40, 71);
  ridge(b, {
    y: 114,
    amp: 13,
    cell: 31,
    s: 73,
    rim: tn(WARM, 3),
    body: tn(ROCK, 0),
    fleck: tn(ROCK, 1),
  });
  ground(b, 114, SOIL, 2, 75);
  // furrows torn toward the viewer, all from one point on the horizon
  for (let y = 115; y < 170; y++)
    for (let x = 0; x < b.w; x++) {
      const u = (x - 90) / (y - 106);
      const k = (((u * 7) % 1) + 1) % 1;
      b.set(
        x,
        y,
        k < 0.2 ? tn(SOIL, 0) : k < 0.34 ? tn(SOIL, 4) : tn(SOIL, hash(x, y, 77) < 0.12 ? 3 : 1),
      );
    }
  ploughAt(b, 92, 149, 'walk');
  // earth thrown up at its share
  for (let i = 0; i < 70; i++) {
    const a = Math.PI * (1.08 + 0.84 * hash(i, 1, 79));
    const r = 6 + hash(i, 2, 79) * 26;
    b.set(
      92 + Math.cos(a) * r * 1.2,
      152 + Math.sin(a) * r * 0.55,
      tn(SOIL, 3 + Math.floor(hash(i, 3, 79) * 3)),
    );
  }
  // small against it
  unit(b, 'rifleman', 18, 158, { facing: 5, pose: 'aim' });
  unit(b, 'heavy', 166, 160, { facing: 3, pose: 'aim' });
  return foot(b);
}

function sweep(): PixelBuffer {
  const b = card();
  sky(b, [...NIGHT.slice(0, 2)], [0, 0.7], 168);
  const line = (x: number): number => 40 + x * 0.3;
  starSea(b, 168, 81, line);
  // Harrow's night side along the foot, its limb lit
  disc(b, 96, 266, 170, 130, (x, y, k) => {
    if (k > 0.985) return tn(VISOR, 3);
    if (k > 0.965) return tn(SCREEN, 2);
    const n = noise(x + y * 0.6, 14, 83) * 0.6 + noise(x - y, 6, 85) * 0.4;
    return k > 0.9 ? tn(PLANET, n < 0.5 ? 1 : 2) : tn(PLANET, n < 0.62 ? 0 : 1);
  });
  // it goes by beyond the limb, and does not turn
  sweepBand(b, line, 40, 87);
  const e = emberSide(70, { charge: 0 });
  b.blit(e.buf, 89, 128);
  // her listening rings round the ship
  for (let i = 0; i < 3; i++)
    for (let a = 0; a < 120; a++) {
      const t = (a / 120) * Math.PI * 2;
      if ((a + i * 3) % 5 < 3)
        b.set(
          128 + Math.cos(t) * (44 + i * 13),
          138 + Math.sin(t) * (16 + i * 6),
          tn(VISOR, 2 - i * 0.5),
        );
    }
  return foot(b);
}

function wreck(): PixelBuffer {
  const b = card();
  sky(b, [tn(SPACE, 0), tn(GLASS, 0), tn(GLASS, 1)], [0, 0.3, 0.7], 80);
  stars(b, 50, 40, 91);
  // the pit's walls, lit amber on Moreau's side and green on Takeda's
  for (let y = 40; y < 170; y++)
    for (let x = 0; x < b.w; x++) {
      const lip = 60 + noise(x, 17, 93) * 12 - ((x - 90) / 90) ** 2 * 16;
      if (y < lip) continue;
      const side = (x - 90) / 90;
      const near = Math.hypot((x - (side < 0 ? 40 : 142)) / 1.15, y - 108);
      const lampR = side < 0 ? AMBER : GREEN;
      const step = near < 26 ? 1 : near < 42 && (x + y) % 2 ? 0 : -1;
      const g =
        y - lip < 2 ? tn(GLASS, 5) : hash(x >> 2, y >> 1, 95) < 0.14 ? tn(GLASS, 3) : tn(GLASS, 1);
      b.set(x, y, step >= 0 && y - lip >= 2 && hash(x >> 1, y, 97) < 0.4 ? tn(lampR, 0) : g);
    }
  disc(b, 90, 146, 78, 17, (x, y, k) =>
    k > 0.93 ? tn(GLASS, 4) : (x * 3 + y) % 11 === 0 ? tn(GLASS, 2) : tn(GLASS, 0),
  );
  probe(b, 92, 126, 1.65, false);
  // the cutter's flame touching the hull on the left; earth already over the tail on the right
  const spark = [46, 131] as const;
  for (let i = 0; i < 26; i++) {
    const a = hash(i, 1, 99) * Math.PI * 2;
    const r = hash(i, 2, 99) * 13;
    b.set(spark[0] + Math.cos(a) * r, spark[1] + Math.sin(a) * r * 0.8, tn(FLASH, r < 5 ? 3 : 2));
  }
  disc(b, spark[0], spark[1], 3, 3, () => tn(FLASH, 3));
  for (let x = 116; x < 172; x++) {
    const h = 24 * Math.sin(((x - 116) / 56) * Math.PI) * (0.8 + noise(x, 6, 101) * 0.35);
    for (let j = 0; j < h; j++)
      b.set(x, 150 - j, j > h - 2 ? tn(SOIL, 5) : tn(SOIL, hash(x, j, 103) < 0.14 ? 4 : 2));
  }
  unit(b, 'engineer', 22, 152, { facing: 7, pose: 'aim' });
  unit(b, 'medic', 156, 134, { facing: 1 });
  // her spade, standing in the mound
  b.rect(136, 106, 2, 24, tn(WOOD, 3));
  b.rect(133, 104, 8, 2, tn(WOOD, 4));
  b.rect(134, 126, 6, 7, tn(ARMOR, 4));
  return foot(b);
}

function drop(): PixelBuffer {
  const b = card();
  sky(
    b,
    [tn(SPACE, 0), tn(SPACE, 1), tn(RED, 0), tn(EMBER, 0), tn(RED, 1), tn(EMBER, 1)],
    [0, 0.22, 0.46, 0.68, 0.85, 0.95],
    100,
  );
  stars(b, 50, 40, 111);
  fallingPod(b, 28, 44, 0.8);
  fallingPod(b, 150, 60, 1);
  ridge(b, {
    y: 104,
    amp: 24,
    cell: 19,
    s: 113,
    rim: tn(EMBER, 2),
    body: tn(GLASS, 0),
    fleck: tn(GLASS, 1),
  });
  ground(b, 104, GLASS, 1, 115);
  // the crater, its rim still running
  disc(b, 92, 140, 66, 19, (x, y, k) => {
    const n = hash(x, y, 117);
    if (k > 0.9) return n < 0.55 ? tn(EMBER, 3) : tn(EMBER, 1);
    if (k > 0.78) return n < 0.4 ? tn(EMBER, 1) : tn(GLASS, 0);
    return tn(CHARCOAL, n < 0.12 ? 2 : 0);
  });
  // the pod on end, its doors blown down, the light on inside
  const p = new Sheet(b.w, b.h);
  for (let j = 0; j < 72; j++) {
    const w = j < 16 ? 7 + j * 0.85 : 20.5 + (j - 16) * 0.05;
    for (let i = -w; i <= w; i++)
      p.set(
        92 + i,
        64 + j,
        tn(CHARCOAL, i < -w * 0.55 ? 4 : i < w * 0.2 ? 3 : i < w * 0.7 ? 2 : 1),
      );
    if (j === 16 || j === 50) for (let i = -w; i <= w; i++) p.set(92 + i, 64 + j, tn(CHARCOAL, 0));
  }
  for (const s of [-1, 1])
    for (let j = 0; j < 26; j++)
      p.line(
        92 + s * 21,
        78 + j,
        Math.round(92 + s * (25 + j * 0.24)),
        80 + j,
        tn(CHARCOAL, s < 0 ? 4 : 1),
      );
  outline(p, OUTLINE);
  p.rect(80, 86, 25, 46, tn(EMBER, 0));
  p.rect(82, 88, 21, 44, tn(EMBER, 1));
  p.rect(86, 90, 13, 42, tn(EMBER, 2));
  p.rect(84, 70, 17, 2, tn(ORANGE, 4));
  // scorch up from the shield
  for (let x = 68; x < 118; x++)
    for (let j = 0; j < 16 * noise(x, 4, 119); j++)
      if (p.get(x, 135 - j)) p.set(x, 135 - j, tn(CHARCOAL, 0));
  b.blit(p, 0, 0);
  // the doors, down as ramps
  for (const s of [-1, 1])
    for (let j = 0; j < 9; j++)
      b.hline(92 + s * (14 + j), 92 + s * (28 + j), 132 + j, tn(CHARCOAL, j < 2 ? 4 : 2));
  // Hale first out, the others going wide; smoke off the shoulders
  unit(b, 'cinder_rifleman', 92, 151, { facing: 0, pose: 'aim', shadow: tn(CHARCOAL, 0) });
  unit(b, 'cinder_heavy', 44, 150, { facing: 1, pose: 'walk', frame: 1, shadow: tn(CHARCOAL, 0) });
  unit(b, 'cinder_scout', 140, 150, { facing: 7, pose: 'walk', frame: 2, shadow: tn(CHARCOAL, 0) });
  for (let i = 0; i < 60; i++)
    b.set(
      92 + (hash(i, 1, 121) - 0.5) * 150,
      140 - hash(i, 2, 121) * 100,
      tn(EMBER, 2 + Math.round(hash(i, 3, 121) * 1.4)),
    );
  return foot(b);
}

function boarding(): PixelBuffer {
  const b = card();
  sky(b, [...NIGHT.slice(0, 2)], [0, 0.6], 168);
  stars(b, 150, 110, 131);
  // Eden off the shoulder, as she looks from the ship everywhere else: the day on her upper left, the night under it
  const [ex, ey, er, far] = [18, 26, 70, 2.3];
  disc(b, ex, ey, er, er, (x, y, k) => {
    const e = (1 - k) * er;
    const u = (x - ex + y - ey) / er;
    if (e < 1.4) return tn(SCREEN, u > 0.95 ? 1 : u > 0.5 ? 2 : 3);
    if (e < 2.6 && u < 0.95) return tn(PLANET, 4);
    return country(x * far + 1500, y * far + 60, e * far, 0.72 - u * 0.5, x, y);
  });
  // the hull's top, plate by plate, running away to the right
  const top = (x: number): number => 116 + Math.round((90 - x) * 0.06);
  for (let x = 0; x < b.w; x++)
    for (let y = top(x); y < b.h; y++) {
      const d = y - top(x);
      const row = Math.floor(d / 13);
      const seam = d % 13 === 0 || (x + row * 17) % 38 === 0;
      const lit = d < 2;
      b.set(
        x,
        y,
        lit
          ? tn(ROCK, 5)
          : seam
            ? tn(ROCK, 0)
            : tn(ROCK, d < 13 ? 3 : hash(Math.floor((x + row * 17) / 38), row, 135) < 0.4 ? 1 : 2),
      );
    }
  // windows under it, amber: the room they are cutting into
  for (let i = 0; i < 9; i++) {
    const x = 10 + i * 19;
    const hot = i > 3 && i < 6;
    b.rect(x, top(x) + 18, 9, 5, tn(ROCK, 0));
    b.rect(x + 1, top(x) + 19, 7, 3, hot ? tn(RED, 3) : tn(LAMP, i % 3 ? 1 : 2));
  }
  b.blit(skiff(1), 92 - SKIFF_ANCHOR.x, top(92) + 2 - SKIFF_ANCHOR.y);
  // the point defense still firing at the next one in
  for (let i = 0; i < 7; i++) {
    const [x, y] = [150 + i * 3.4, 98 - i * 10.5];
    b.line(
      Math.round(x),
      Math.round(y),
      Math.round(x + 1),
      Math.round(y - 4),
      tn(FLASH, i % 2 ? 2 : 3),
    );
  }
  const gun = new Sheet(b.w, b.h);
  gun.rect(142, 104, 14, 9, tn(ARMOR, 3));
  gun.rect(142, 104, 14, 2, tn(ARMOR, 5));
  gun.line(149, 104, 152, 95, tn(GUN, 4));
  gun.line(150, 104, 153, 95, tn(GUN, 3));
  outline(gun, OUTLINE);
  b.blit(gun, 0, 0);
  b.blit(kindlingFlight(1, 'side'), 20, 82);
  return foot(b);
}

// --- the endings ----------------------------------------------------------------------------------------------------
function cliffhanger(): PixelBuffer {
  const b = new Sheet(ENDING_PX.w, ENDING_PX.h);
  const hz = 296;
  sky(b, [tn(SPACE, 0), tn(SPACE, 1), tn(SPACE, 2), tn(SPACE, 3)], [0, 0.4, 0.72, 0.93], hz);
  // over the world itself now: a third of the sky has no stars in it
  starSea(b, hz, 141, (x) => 196 + x * 0.16, 0.009);
  sweepBand(b, (x) => 190 + x * 0.16, 118, 143);
  ridge(b, {
    y: hz + 2,
    amp: 30,
    cell: 41,
    s: 145,
    rim: tn(STAR, 0),
    body: tn(GLASS, 0),
    fleck: tn(GLASS, 1),
    foot: hz + 14,
  });
  // the ash, dune behind dune, its crests in what starlight is left
  for (let y = hz + 2; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const z = (y - hz) / (b.h - hz);
      const w = Math.sin(x * (0.07 - z * 0.03) + y * 0.32 * (1 - z * 0.6) + noise(x, 30, 147) * 3);
      b.set(
        x,
        y,
        w > 0.93 ? tn(ROCK, 3) : w > 0.6 ? tn(ROCK, 2) : w > -0.3 ? tn(ROCK, 1) : tn(ROCK, 0),
      );
    }
  // every construct where it stood, its lights out
  const still = [tn(VIOLET, 0), tn(PEARL, 0), tn(PEARL, 1), tn(PEARL, 2), tn(PEARL, 3)] as const;
  ploughAt(b, 138, 324, 'idle', still);
  unit(b, 'warden', 34, 330, { tint: still, facing: 1 });
  unit(b, 'sentry', 64, 322, { tint: still, facing: 0 });
  unit(b, 'colossus', 18, 356, { tint: still, facing: 7 });
  // Takeda's instrument in the ash, and what it reads under it: ribs, hands, a small round skull, again and again
  const life = (x: number, y: number, k: number, lean: number): void => {
    const c = tn(GHOST_SOLID, k > 1 ? 2 : 1);
    const at = (dx: number, dy: number): [number, number] => [x + (dx + dy * lean) * k, y + dy * k];
    const bone = (x0: number, y0: number, x1: number, y1: number): void =>
      b.line(...at(x0, y0), ...at(x1, y1), c);
    disc(b, x, y, 3.2 * k, 3.6 * k, (px, py, d) =>
      d > 0.74 || (py > y - 1 && py < y + 1 && Math.abs(px - x) > 0.6) ? c : null,
    );
    bone(0, 5, 0, 17);
    for (let r = 0; r < 3; r++)
      for (const side of [-1, 1]) {
        bone(side, 7 + r * 3, side * (5 - r), 8 + r * 3);
        bone(side * (5 - r), 8 + r * 3, side * (4 - r), 10 + r * 3);
      }
    for (const side of [-1, 1]) bone(side * 2, 6, side * 8, 15);
    bone(-3, 18, 3, 18);
  };
  life(66, 364, 1.1, 0.25);
  life(126, 358, 1, -0.3);
  life(98, 380, 1.4, 0.1);
  life(152, 372, 1.3, -0.15);
  life(30, 378, 1.2, 0.3);
  life(178, 360, 0.8, -0.3);
  const inst = new Sheet(b.w, b.h);
  inst.line(97, 340, 90, 360, tn(ARMOR, 3));
  inst.line(97, 340, 104, 360, tn(ARMOR, 3));
  inst.line(97, 340, 97, 362, tn(ARMOR, 4));
  inst.rect(91, 328, 13, 12, tn(ARMOR, 2));
  inst.rect(91, 328, 13, 2, tn(ARMOR, 5));
  outline(inst, OUTLINE);
  inst.rect(93, 331, 9, 7, tn(GREEN, 1));
  for (const [x, y] of [
    [93, 335],
    [94, 334],
    [95, 335],
    [96, 332],
    [97, 336],
    [98, 333],
    [99, 335],
    [100, 334],
    [101, 335],
  ] as const)
    inst.set(x, y, tn(GREEN, 4));
  b.blit(inst, 0, 0);
  return foot(b, 418);
}
/** The scanner's teal, solid (the ghost ramp is translucent). */
const GHOST_SOLID: Ramp = [tn(TEAL, 0), tn(TEAL, 1), tn(TEAL, 2)];

function tbc(): PixelBuffer {
  const b = new Sheet(ENDING_PX.w, ENDING_PX.h);
  b.rect(0, 0, b.w, b.h, tn(SPACE, 0));
  // the dark between the stars has a shape: where it lies there are none
  const inside = (x: number, y: number): boolean => {
    const dx = (x - 98) / 118;
    const dy = (y - 196) / 74;
    return dx * dx + dy * dy < 0.8 + noise(Math.atan2(dy, dx) * 40 + 200, 6, 151) * 0.45;
  };
  for (let i = 0; i < 1500; i++) {
    const x = Math.floor(hash(i, 1, 153) * b.w);
    const y = Math.floor(hash(i, 2, 153) * b.h);
    if (inside(x, y)) continue;
    const t = hash(i, 3, 153);
    b.set(x, y, tn(STAR, t < 0.08 ? 2 : t < 0.4 ? 1 : 0));
  }
  // it has no lamps and no eyes: only where the ship's own light reaches is there an edge to it, and it has turned
  for (let i = 0; i < 9; i++) {
    const x0 = 34 + i * 17 + hash(i, 1, 157) * 6;
    const y0 = 236 + hash(i, 2, 157) * 16 - Math.abs(i - 4) * 5;
    const long = 34 + hash(i, 3, 157) * 26;
    const to = (98 - x0) * 0.3;
    for (let j = 0; j < long; j++) {
      const k = j / long;
      // a hooked limb, reaching down and in
      const x = x0 + to * k * k + Math.sin(k * 3.1) * (i < 4 ? -7 : 7);
      const y = y0 + j;
      const half = 3.2 * (1 - k) + 0.6;
      for (let d = -half; d <= half; d++) b.set(Math.round(x + d), Math.round(y), tn(SPACE, 0));
      const face = i < 4 ? half : -half;
      if (k > 0.35)
        b.set(Math.round(x + face), Math.round(y), tn(BONE, k > 0.8 ? 2 : k > 0.6 ? 1 : 0));
    }
  }
  // one ship under it, its lamps lit
  const e = emberSide(74, { charge: 0.2 });
  b.blit(e.buf, Math.round((b.w - e.buf.w) / 2), 318);
  return b;
}

export const ACT_TWO_PICTURES = {
  opening,
  chapter5,
  chapter6,
  chapter7,
  chapter8,
  chapter9,
  plough,
  sweep,
  wreck,
  drop,
  boarding,
  cliffhanger,
  tbc,
} as const;
export type ActTwoPicture = keyof typeof ACT_TWO_PICTURES;

/** A story picture by id, or null. */
export const actTwoPicture = (id: string): PixelBuffer | null =>
  id in ACT_TWO_PICTURES ? ACT_TWO_PICTURES[id as ActTwoPicture]() : null;
