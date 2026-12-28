/**
 * What is left of the Kindlings on Eden (bible: The Kindlings: the lost wing); the frigates themselves are ../ship/frigate.ts.
 *   war table   the wreck marker (an amber ground ring and column, the badge of a broken frigate and the number on a
 *               plate) in the table's MODEL frame, and a heard beacon's fix (a dashed amber ring) in its DECAL frame;
 *   crash site  a landmark for the story card: the broken bow with its two prows ploughed into a scorched furrow, one
 *               prow sheared off, the burning stern, the bridge with its black-box socket, scattered plates and the
 *               survivors' tarp and crates, through the battle's camera like the P2 props, at the 4 camera rotations.
 * DOM-free and deterministic.
 */
import { PixelBuffer, type Grid } from '../buffer';
import { AF, SQ, planDisc, planRing } from '../eden/inks';
import {
  AMBER,
  CRATE,
  EMBER,
  FLASH,
  GUN,
  HULL,
  IVORY,
  ORANGE,
  OUTLINE,
  POUCH,
  ROCK,
  SCREEN,
  SHADOW,
  SOIL,
  TRANSPARENT,
  type Ramp,
} from '../palette';
import { I3, renderPrims, rotX, rotY, rotZ, type Decal, type M3, type Prim, type V3 } from '../rig';
import { hash } from '../tiles';
import { stencil, tn } from './marks';
import { PLATE } from './side';

/** The wing's numbers. */
export const KINDLING_COUNT = 16;
export const kindlingLabel = (n: number): string => `K-${String(n).padStart(2, '0')}`;
/** The wing's names (bible: The Kindlings), K-01 first. Shown beside the number in the UI; art carries the number. */
export const KINDLING_NAMES: readonly string[] = [
  'Hope Beyond Ash',
  'Song of Distant Shores',
  'Grace Under Fire',
  'Still Waters Rising',
  'Promise Kept',
  'Quiet Valor',
  'Last Light Home',
  'Patience of Stone',
  'Voice in the Static',
  'Mercy at the Edge',
  'Heart of the Storm',
  'Shepherd of Lost Stars',
  'Iron Lullaby',
  'Morning After Ruin',
  'Second Sunrise',
  'Silence Before the Dawn',
];

let partSeq = 7600;
const ids = new Map<string, number>();
const part = (name: string): number => {
  let v = ids.get(name);
  if (v === undefined) {
    v = ++partSeq;
    ids.set(name, v);
  }
  return v;
};
const box = (c: V3, s: V3, ramp: Ramp, name: string, x: Partial<Prim> = {}): Prim => ({
  shape: 'box',
  c,
  size: s,
  rot: I3,
  ramp,
  part: part(name),
  round: 0.8,
  ...x,
});
const ell = (c: V3, s: V3, ramp: Ramp, name: string, x: Partial<Prim> = {}): Prim => ({
  shape: 'ell',
  c,
  size: s,
  rot: I3,
  ramp,
  part: part(name),
  ...x,
});
/** A capsule along world x. */
const alongXCap = (
  c: V3,
  r: number,
  hl: number,
  ramp: Ramp,
  name: string,
  x: Partial<Prim> = {},
): Prim => ({
  shape: 'cap',
  c,
  size: [r, hl, 0],
  rot: [
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 0],
  ],
  ramp,
  part: part(name),
  ...x,
});

/** A pixel buffer as a decal grid (one letter a colour). */
export function bufGrid(b: PixelBuffer): Grid {
  const key: Record<string, number> = {};
  const letter = new Map<number, string>();
  const rows: string[] = [];
  for (let y = 0; y < b.h; y++) {
    let r = '';
    for (let x = 0; x < b.w; x++) {
      const c = b.get(x, y);
      if (c === TRANSPARENT) {
        r += '.';
        continue;
      }
      let ch = letter.get(c);
      if (!ch) {
        ch = String.fromCharCode(65 + letter.size);
        letter.set(c, ch);
        key[ch] = c;
      }
      r += ch;
    }
    rows.push(r);
  }
  return { rows, key };
}

/** The number in white stencil on a dark field, as a decal (stamped in screen space, so it reads from either side). */
function numberGrid(n: number): Grid {
  const b = new PixelBuffer(9, 7);
  b.rect(0, 0, 9, 7, tn(PLATE, 1));
  stencil(b, String(n).padStart(2, '0'), 1, 1, tn(IVORY, 5));
  return bufGrid(b);
}

function turn(ps: readonly Prim[], r: M3): Prim[] {
  return ps.map((p) => ({
    ...p,
    c: [
      r[0][0] * p.c[0] + r[1][0] * p.c[1] + r[2][0] * p.c[2],
      r[0][1] * p.c[0] + r[1][1] * p.c[1] + r[2][1] * p.c[2],
      r[0][2] * p.c[0] + r[1][2] * p.c[1] + r[2][2] * p.c[2],
    ] as V3,
    rot: [0, 1, 2].map((k) => {
      const v = p.rot[k] as V3;
      return [
        r[0][0] * v[0] + r[1][0] * v[1] + r[2][0] * v[2],
        r[0][1] * v[0] + r[1][1] * v[1] + r[2][1] * v[2],
        r[0][2] * v[0] + r[1][2] * v[1] + r[2][2] * v[2],
      ] as V3;
    }) as unknown as M3,
  }));
}
function turnDecals(ds: readonly Decal[], r: M3): Decal[] {
  const t = (v: V3): V3 => [
    r[0][0] * v[0] + r[1][0] * v[1] + r[2][0] * v[2],
    r[0][1] * v[0] + r[1][1] * v[1] + r[2][1] * v[2],
    r[0][2] * v[0] + r[1][2] * v[1] + r[2][2] * v[2],
  ];
  return ds.map((d) => ({ ...d, at: t(d.at), n: t(d.n) }));
}

// --- the war table ------------------------------------------------------------------------------------------------
const M = AF.model;

/** The badge: the frigate with her back broken, the two prows fallen away from the stern (17 x 7). */
const BROKEN = [
  '...aa............',
  '.aaaaaa..........',
  'aaaaaaa..aa......',
  'a##aaa..aaaaaaaa.',
  'aaaaaaa..aa......',
  '.aaaaa..aaa......',
  '........aaaaaaaaa',
];

/**
 * A located Kindling wreck on the war table (MODEL frame, 64 x 64, anchor 32, 44): an amber ground ring and broken
 * light column, the badge of the broken frigate and the number on a dark plate. `pulse` 0 or 1 brightens the ring (the beacon
 * pulses; reduced motion keeps frame 0).
 */
export function kindlingWreckMarker(n: number, pulse = 0): PixelBuffer {
  const b = new PixelBuffer(M.w, M.h);
  const ring = 12 + pulse;
  planDisc(b, M.ax, M.ay, ring - 2, ring - 2, SHADOW);
  planRing(b, M.ax, M.ay, ring, ring, (a) =>
    Math.sin(a) < -0.2 && Math.floor(a * 6) % 2 ? null : tn(AMBER, pulse ? 2 : 1),
  );
  planRing(b, M.ax, M.ay, ring - 1.5, ring - 1.5, tn(AMBER, 0));
  // the column, broken into stripes as the table's other beacons
  const h = 22;
  for (let i = 0; i < h; i++) {
    const y = M.ay - 1 - i;
    const k = i / h;
    if (i % 2 === 0 || k < 0.5) b.set(M.ax, y, tn(AMBER, k > 0.7 ? 1 : 2));
    if (k < 0.75 && (i + 1) % 3 !== 0) {
      b.set(M.ax - 1, y, tn(AMBER, 0));
      b.set(M.ax + 1, y, tn(AMBER, 0));
    }
  }
  // the badge
  const top = M.ay - h - 8;
  BROKEN.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === 'a') b.set(M.ax - 8 + i, top + j, tn(AMBER, 2));
      else if (ch === '#') b.set(M.ax - 8 + i, top + j, tn(AMBER, 0));
    }
  });
  // the number plate under it
  const s = String(n).padStart(2, '0');
  const py = top - 8;
  b.rect(M.ax - 5, py - 1, 11, 7, OUTLINE);
  b.rect(M.ax - 4, py, 9, 5, tn(HULL, 1));
  stencil(b, s, M.ax - 3, py, tn(AMBER, 2));
  // a dark rim around the badge so it reads on any terrain
  const snap = b.px.slice();
  for (let y = top - 1; y <= top + 7; y++)
    for (let x = M.ax - 6; x <= M.ax + 6; x++) {
      if (snap[y * b.w + x] !== TRANSPARENT) continue;
      const near =
        snap[y * b.w + x - 1] ||
        snap[y * b.w + x + 1] ||
        snap[(y - 1) * b.w + x] ||
        snap[(y + 1) * b.w + x];
      if (near && y < M.ay - h + 1) b.set(x, y, OUTLINE);
    }
  return b;
}

const D = AF.decal;

/** A heard beacon's fix (DECAL frame, 64 x 56): a dashed amber ring where to look, not where it is. */
export function kindlingBeaconFix(): PixelBuffer {
  const b = new PixelBuffer(D.w, D.h);
  const r = 26;
  planRing(b, D.ax, D.ay, r, r, (a) =>
    Math.floor((a / (Math.PI * 2)) * 20) % 2 ? null : tn(AMBER, 1),
  );
  planRing(b, D.ax, D.ay, r - 1, r - 1, (a) =>
    Math.floor((a / (Math.PI * 2)) * 20) % 2 ? null : tn(AMBER, 0),
  );
  // a tick at the centre of the fix
  b.hline(D.ax - 2, D.ax + 2, D.ay, tn(AMBER, 1));
  b.vline(D.ax, D.ay - Math.round(2 * SQ), D.ay + Math.round(2 * SQ), tn(AMBER, 1));
  return b;
}

// --- the battle's crash site --------------------------------------------------------------------------------------
/** The crash site piece: a landmark about 3 x 2 tiles, through the battle's camera, anchored on its centre. */
export interface CrashSitePiece {
  buf: PixelBuffer;
  ax: number;
  ay: number;
}

/** Ground and debris for the crash site, in the battle's world units (a tile side is ~45). */
function crashPrims(n: number): { prims: Prim[]; decals: Decal[] } {
  const G = PLATE;
  const prims: Prim[] = [];
  // earth thrown up either side of the furrow (the furrow itself is painted on the ground, see kindlingCrashSite)
  for (const sgn of [1, -1])
    for (let i = 0; i < 5; i++)
      prims.push(
        ell(
          [-40 + i * 19 + hash(i, sgn, 3) * 8, sgn * (19 + hash(i, sgn, 4) * 5 - i), 0.5],
          [6 + hash(i, sgn, 5) * 5, 3.5 + hash(i, sgn, 7) * 2, 2 + hash(i, sgn, 6) * 2],
          SOIL,
          `berm${sgn}${i}`,
          { rim: true },
        ),
      );
  // the plough-up at the nose: a heap of earth the hull drove into
  prims.push(ell([50, 0, 1], [9, 16, 6], SOIL, 'heap', { rim: true }));
  // the broken hull: her waist and two long prows driven into the berm, rolled and pitched down
  const hull: Prim[] = [
    box([-2, 0, 0], [11, 7, 5.4], G, 'cHull', { round: 1, rim: true }),
    box([-3, 8.6, -1], [8, 2, 3.6], G, 'cPod', { round: 0.8, rim: true }),
    box([-3, -8.6, -1], [8, 2, 3.6], G, 'cPodL', { round: 0.8, rim: true }),
    // the near prow whole, the other broken off short
    box([18, 4.4, -0.8], [12, 3.2, 3.4], G, 'cProw', { round: 0.8, rim: true }),
    box([31, 4.4, -1.8], [3, 2.4, 2], G, 'cTip', { round: 0.8, rot: rotY(0.3), rim: true }),
    box([14, -4.4, 0.4], [7, 3, 3.2], G, 'cProwL', { round: 0.8, rim: true }),
    box([21.4, -4.4, 0.4], [1, 2.2, 2.2], HULL, 'cStump', { cut: true, round: 0 }),
    box([25, 4.4, -0.8], [1.3, 3.5, 3.7], ORANGE, 'cBand', { round: 0.3, lo: 1, hi: 2 }),
    // the bridge in its steps, dark
    box([-6, 0, 6.6], [5.4, 4.6, 1.6], G, 'cBridge', { round: 0.4, rim: true }),
    box([-7, 0, 9.2], [3.2, 3.2, 1.3], G, 'cBridge2', { round: 0.4, rim: true }),
    box([-3.6, 0, 9.4], [0.6, 2.8, 0.6], SCREEN, 'cGlass', { glow: 0, round: 0 }),
    box([5, 0, 6], [2.2, 2.2, 1], G, 'cTurret', { round: 0.4, rim: true }),
    alongXCap([9, 0, 6.6], 0.6, 3, GUN, 'cTurretGun'),
    // the tear where the stern broke away: a dark open end and a walk-in gash in the flank
    box([-13, 0, 0], [2.4, 5.4, 4], HULL, 'cTear', { cut: true, round: 0 }),
    box([4.4, 7, 0.4], [3.4, 3, 4], HULL, 'cGash', { cut: true, round: 0.5 }),
    box([4.4, 5.8, 0], [3.2, 0.6, 3.6], HULL, 'cInside', { bias: -2, round: 0 }),
    // the black box's socket glowing amber behind the bridge
    box([-11, -2, 6], [1.4, 1.4, 0.6], AMBER, 'cBox', { glow: 2, round: 0 }),
  ];
  prims.push(
    ...turn(
      turn(
        hull.map((p) => grow(p, 1.5)),
        rotX(-0.22),
      ),
      rotY(0.16),
    ).map((p) => shift(p, [20, 0, 8])),
  );
  // the stern, thrown clear: a deep block with its bells, on fire
  const aft: Prim[] = [
    box([0, 0, 0], [8, 8, 5.6], G, 'aBody', { round: 1, rim: true }),
    box([1, 0, 6.6], [5, 5, 1.4], G, 'aTop', { round: 0.4, rim: true }),
    alongXCap([-9, 4.6, 0], 2.6, 2, GUN, 'aEngR'),
    alongXCap([-9, 0, 0], 2.6, 2, GUN, 'aEngM'),
    alongXCap([-9, -4.6, 0], 2.6, 2, GUN, 'aEngL'),
    ell([-6, 3.6, 7], [3, 3, 4], FLASH, 'aFire', { glow: 2 }),
    ell([-6, 3.6, 11], [2, 2, 3], FLASH, 'aFire2', { glow: 3 }),
    ell([-8, 4, 14], [3.4, 3, 2], ROCK, 'aSmoke', { bias: -1 }),
  ];
  prims.push(
    ...turn(
      aft.map((p) => grow(p, 1.4)),
      mul3(rotZ(2.4), rotX(0.4)),
    ).map((p) => shift(p, [-46, -8, 7])),
  );
  // the other prow lying where it was sheared off, and plates scattered down the furrow
  prims.push(
    box([-18, -30, 3.4], [15, 4, 3.6], G, 'sProw', { round: 0.8, rot: rotZ(-0.5), rim: true }),
    box([-8.6, -35.2, 3.4], [1.6, 4.3, 3.9], ORANGE, 'sBand', { round: 0.3, rot: rotZ(-0.5), lo: 1, hi: 2 }), // prettier-ignore
  );
  for (let i = 0; i < 7; i++)
    prims.push(
      box(
        [-60 + i * 15 + hash(i, 1, 9) * 8, (hash(i, 2, 9) - 0.5) * 30, 0.8],
        [2 + hash(i, 3, 9) * 3, 1.5 + hash(i, 4, 9) * 2, 0.6],
        G,
        `plate${i}`,
        { round: 0.2, rot: rotZ(hash(i, 5, 9) * 3) },
      ),
    );
  // the survivors' camp: a tarp lean-to and two crates off the hull's port side
  prims.push(
    box([34, -24, 5], [8, 0.6, 6], POUCH, 'tarp', { round: 0.3, rot: rotX(0.7), rim: true }),
    box([30, -16, 2.2], [3.4, 3, 2.2], CRATE, 'crate1', { rim: true }),
    box([38, -14, 1.8], [2.6, 2.6, 1.8], CRATE, 'crate2', { rim: true }),
    box([22, -20, 0.6], [1.4, 1.4, 0.6], EMBER, 'stove', { glow: 2, round: 0.5 }),
  );
  const decals: Decal[] = [
    { at: [14, 15, 9], n: [0, 1, 0], grid: numberGrid(n), minFacing: 0.2 },
    { at: [14, -15, 12], n: [0, -1, 0], grid: numberGrid(n), minFacing: 0.2 },
  ];
  return { prims, decals };
}

function mul3(a: M3, b: M3): M3 {
  const mvv = (m: M3, v: V3): V3 => [
    m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
    m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
    m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
  ];
  return [mvv(a, b[0]), mvv(a, b[1]), mvv(a, b[2])];
}
/** Scale a primitive about the model origin. */
function grow(p: Prim, k: number): Prim {
  const size: V3 =
    p.shape === 'cap'
      ? [p.size[0] * k, p.size[1] * k, 0]
      : [p.size[0] * k, p.size[1] * k, p.size[2] * k];
  return {
    ...p,
    c: [p.c[0] * k, p.c[1] * k, p.c[2] * k],
    size,
    ...(p.round !== undefined ? { round: p.round * k } : {}),
  };
}
function shift(p: Prim, t: V3): Prim {
  return { ...p, c: [p.c[0] + t[0], p.c[1] + t[1], p.c[2] + t[2]] };
}

/** The crash site of Kindling `n` at camera rotation `rot` (0..3), cropped, anchored on the site's centre. */
export function kindlingCrashSite(n: number, rot = 0): CrashSitePiece {
  const m = crashPrims(n);
  const r = rotZ((((rot % 4) + 4) % 4) * (Math.PI / 2));
  const W = 280;
  const H = 200;
  const ox = 140;
  const oy = 120;
  const full = new PixelBuffer(W, H);
  // the scorched furrow on the ground: ragged, darkest along its centre line, ash at the edges
  const q = (((rot % 4) + 4) % 4) * (Math.PI / 2);
  const cq = Math.cos(q);
  const sq = Math.sin(q);
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      // invert the battle camera on the ground plane (z = 0), then undo the rotation
      const sx = (px + 0.5 - ox) / Math.SQRT1_2;
      const sy = (py + 0.5 - oy) / (0.5 * Math.SQRT1_2);
      const wx = (sx + sy) / 2;
      const wy = (sy - sx) / 2;
      const x = wx * cq + wy * sq;
      const y = -wx * sq + wy * cq;
      if (x < -82 || x > 56) continue;
      const k = (x + 82) / 138;
      const half = 8 + k * 16 + (hash(Math.round(x / 3), 1, 31) - 0.5) * 6;
      const d = Math.abs(y + Math.sin(x * 0.05) * 3) / half;
      if (d > 1) continue;
      const c =
        d < 0.35
          ? tn(ROCK, 0)
          : d < 0.7
            ? tn(SOIL, 0)
            : hash(px, py, 5) < 0.5
              ? tn(SOIL, 1)
              : tn(ROCK, 1);
      full.set(px, py, c);
    }
  const model = renderPrims(turn(m.prims, r), {
    w: W,
    h: H,
    ox,
    oy,
    decals: turnDecals(m.decals, r),
    steps: 400,
  });
  full.blit(model, 0, 0);
  const bd = full.bounds();
  if (!bd) return { buf: new PixelBuffer(1, 1), ax: 0, ay: 0 };
  const buf = new PixelBuffer(bd.x1 - bd.x0 + 1, bd.y1 - bd.y0 + 1);
  for (let y = 0; y < buf.h; y++)
    for (let x = 0; x < buf.w; x++) buf.set(x, y, full.get(bd.x0 + x, bd.y0 + y));
  // smoke from the engine pod: a broken grey column drifting up (screen space, over everything)
  return { buf, ax: ox - bd.x0, ay: oy - bd.y0 };
}
