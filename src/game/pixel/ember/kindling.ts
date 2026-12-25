/**
 * P7: the Kindlings, the Ember's sixteen numbered gunships (K-01 to K-16), and what is left of them on Eden
 * (bible: Pixel art direction, The Ember; The Kindlings: the lost wing).
 *   in flight   a blunt arrowhead with stub wings and down-turned tips, a glazed cockpit band, a chin gun, one swept
 *               tail fin carrying the Undying Flame, twin engine glows, the number stencilled on the nose and the fin;
 *               sculpted with the rig and pixelled in any view (side, quarters, banking), plus a hand-drawn 16 x 8
 *               swarm sprite for the plot strip;
 *   war table   the wreck marker (an amber ground ring and column, a broken-wing badge and the number on a plate)
 *               in the table's MODEL frame, and a heard beacon's fix (a dashed amber ring) in its DECAL frame;
 *   battle      the crash site, a landmark piece for the Kindling recovery parcel: the broken hull ploughed into a
 *               scorched furrow, the sheared wing, the burning engine pod, the cockpit with its black-box socket,
 *               scattered plates and the survivors' tarp and crates, through the battle's camera like the P2 props,
 *               at the 4 camera rotations.
 * DOM-free and deterministic.
 */
import { PixelBuffer, type Grid } from '../buffer';
import { AF, SQ, planDisc, planRing } from '../eden/inks';
import {
  ACCENT,
  AMBER,
  CRATE,
  EMBER,
  FLASH,
  GUN,
  HULL,
  IVORY,
  LAMP,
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
import {
  I3,
  makeCam,
  cross,
  norm,
  renderPrims,
  rotX,
  rotY,
  rotZ,
  type Cam,
  type Decal,
  type M3,
  type Prim,
  type V3,
} from '../rig';
import { hash } from '../tiles';
import { undyingFlame, micro, stencil, tn } from './marks';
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

/** The fin's mark: the Undying Flame over the number in narrow figures. */
function finGrid(n: number): Grid {
  const b = new PixelBuffer(7, 13);
  undyingFlame(b, 0, 0, 7, { ring: tn(IVORY, 5) });
  micro(b, String(n).padStart(2, '0'), 1, 8, tn(IVORY, 4));
  return bufGrid(b);
}

/**
 * A Kindling in model space (x toward the nose, y to starboard, z up; 1 unit ~ 1 px at scale 1): about 40 long and
 * 34 across the wings.
 */
export function kindlingModel(n: number): { prims: Prim[]; decals: Decal[] } {
  const G = PLATE;
  const prims: Prim[] = [
    // the body: a flat slab, the blunt nose sloping down to the chin
    box([0, 0, 0], [13, 6.5, 4.2], G, 'body', { round: 2, rim: true }),
    box([14, 0, -0.6], [5, 5.4, 3.2], G, 'nose', { round: 2.2, rot: rotY(0.28), rim: true }),
    // a hazard band behind the nose
    box([9.6, 0, 0.2], [0.9, 6.7, 4.3], ORANGE, 'band', { round: 0.5, lo: 2, hi: 3 }),
    // a small warship, not a fighter (a crew of ~300): a raised bridge with a slit of windows, not a canopy
    box([7, 0, 4.6], [4.4, 4, 1.6], G, 'bridge', { round: 0.8, rim: true }),
    box([10.6, 0, 4.8], [0.9, 3.6, 0.5], SCREEN, 'bridgeGlass', { glow: 2, round: 0 }),
    // the dorsal spine and the swept tail fin
    box([-4, 0, 4.6], [8, 2.2, 1], G, 'spine', { round: 0.8 }),
    box([-10, 0, 8.5], [4.2, 0.7, 4.6], G, 'fin', { round: 0.4, rot: rotY(-0.42), rim: true }),
    // engines and their glows
    alongXCap([-14, 3.6, 0], 2.6, 3, GUN, 'engR'),
    alongXCap([-14, -3.6, 0], 2.6, 3, GUN, 'engL'),
    ell([-17.6, 3.6, 0], [0.9, 2, 2], ACCENT, 'glowR', { glow: 4 }),
    ell([-17.6, -3.6, 0], [0.9, 2, 2], ACCENT, 'glowL', { glow: 4 }),
    // the chin gun
    ell([11, 0, -4.4], [2.2, 2.2, 1.6], GUN, 'turret'),
    alongXCap([16.5, 0, -4.8], 0.7, 4, GUN, 'gun'),
  ];
  for (const sgn of [1, -1]) {
    const side = sgn > 0 ? 'R' : 'L';
    // stub wings, swept, with down-turned tips
    prims.push(
      box([-3, sgn * 11.5, -1.2], [6.5, 6.5, 0.9], G, `wing${side}`, {
        round: 0.4,
        rot: rotZ(sgn * 0.35),
        rim: true,
      }),
      box([-6.5, sgn * 17.2, -3.2], [3.4, 0.7, 2.2], G, `tip${side}`, { round: 0.3 }),
      box([-6, sgn * 17.6, -0.9], [1.2, 0.5, 0.5], sgn > 0 ? ACCENT : EMBER, `nav${side}`, {
        glow: 3,
        round: 0,
      }),
    );
  }
  // a row of lit ports along each flank: the crew decks
  for (const sgn of [1, -1])
    for (let x = -10; x <= 6; x += 4)
      if (x < -1 || x > 7)
        prims.push(
          box([x, sgn * 6.55, 2], [0.7, 0.3, 0.5], LAMP, `port${sgn}${x}`, { glow: 1, round: 0 }),
        );
  const decals: Decal[] = [
    { at: [3, 6.6, 0], n: [0, 1, 0], grid: numberGrid(n), minFacing: 0.25 },
    { at: [3, -6.6, 0], n: [0, -1, 0], grid: numberGrid(n), minFacing: 0.25 },
    { at: [-9.5, 0.8, 8.5], n: [0, 1, 0], grid: finGrid(n), minFacing: 0.35 },
    { at: [-9.5, -0.8, 8.5], n: [0, -1, 0], grid: finGrid(n), minFacing: 0.35 },
  ];
  return { prims, decals };
}

export type KindlingView = 'side' | 'quarter' | 'front' | 'rear' | 'bank' | 'climb';
export const KINDLING_VIEWS: readonly KindlingView[] = [
  'side',
  'quarter',
  'front',
  'rear',
  'bank',
  'climb',
];
/** A flight frame's size and the model's centre in it. */
export const KINDLING_FRAME = { w: 56, h: 40, ax: 28, ay: 20 } as const;

function viewCam(yaw: number, pitch: number): Cam {
  const right: V3 = [Math.cos(yaw), -Math.sin(yaw), 0];
  const dir: V3 = [
    -Math.sin(yaw) * Math.cos(pitch),
    -Math.cos(yaw) * Math.cos(pitch),
    -Math.sin(pitch),
  ];
  return makeCam(right, norm(cross(dir, right)));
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

/** Kindling `n` in flight, in one of the views (nose to the right in side, quarter, bank and climb). */
export function kindlingFlight(n: number, view: KindlingView): PixelBuffer {
  const m = kindlingModel(n);
  let cam = viewCam(0.08, 0.12);
  let r: M3 = I3;
  if (view === 'quarter') cam = viewCam(0.7, 0.75);
  else if (view === 'front') cam = viewCam(1.3, 0.35);
  else if (view === 'rear') cam = viewCam(-1.15, 0.45);
  else if (view === 'bank') {
    // rolled toward the viewer in a starboard turn: the wings' planform shows
    cam = viewCam(0.2, 0.2);
    r = rotX(0.95);
  } else if (view === 'climb') {
    cam = viewCam(0.1, 0.15);
    r = rotY(-0.45);
  }
  const F = KINDLING_FRAME;
  return renderPrims(turn(m.prims, r), {
    w: F.w,
    h: F.h,
    ox: F.ax,
    oy: F.ay,
    cam,
    decals: turnDecals(m.decals, r),
    steps: 200,
  });
}

/**
 * The 16 x 8 swarm sprite (plot strip scale, nose right): a blunt arrowhead, the cockpit glint, the chin gun, the
 * tail fin, twin engine glows. The number stays a UI label at this size (bible).
 */
export function kindlingSwarm(): PixelBuffer {
  const rows = [
    '...f............',
    '..ff............',
    '.ffpppppppss....',
    'eppppppppppppps.',
    'epddddddddhhddpo',
    '.ddddddddddddo..',
    '....ww.....gggg.',
    '................',
  ];
  const key: Record<string, number> = {
    f: tn(PLATE, 4),
    p: tn(PLATE, 3),
    d: tn(PLATE, 2),
    s: tn(SCREEN, 3),
    h: tn(ORANGE, 3),
    e: tn(ACCENT, 4),
    o: OUTLINE,
    w: tn(PLATE, 1),
    g: tn(GUN, 3),
  };
  const b = new PixelBuffer(16, 8);
  rows.forEach((row, y) => {
    for (let x = 0; x < 16; x++) {
      const ch = row[x] as string;
      if (ch !== '.') b.set(x, y, key[ch] as number);
    }
  });
  return b;
}

/** The hand-drawn swarm sprite's rows (checked by tests: one length). */
export const KINDLING_SWARM_SIZE = { w: 16, h: 8 } as const;

// --- the war table ------------------------------------------------------------------------------------------------
const M = AF.model;

/** The broken-wing badge: a Kindling's arrowhead with one wing snapped down (9 x 7). */
const BROKEN_WING = [
  '....a....',
  '...aaa...',
  'aaaa#aa..',
  '.aaa#a.a.',
  '...a#a..a',
  '...aaa...',
  '....a....',
];

/**
 * A located Kindling wreck on the war table (MODEL frame, 64 x 64, anchor 32, 44): an amber ground ring and broken
 * light column, the broken-wing badge and the number on a dark plate. `pulse` 0 or 1 brightens the ring (the beacon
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
  BROKEN_WING.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === 'a') b.set(M.ax - 4 + i, top + j, tn(AMBER, 2));
      else if (ch === '#') b.set(M.ax - 4 + i, top + j, tn(AMBER, 0));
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
  // the broken hull: the forward body nosed into the berm, rolled and pitched down
  const hull: Prim[] = [
    box([0, 0, 0], [16, 8, 5.6], G, 'cHull', { round: 2.4, rim: true }),
    box([17, 0, -1.4], [6, 7, 4.2], G, 'cNose', { round: 2.6, rot: rotY(0.3), rim: true }),
    box([8, 0, 5.8], [4.6, 4.4, 1.8], G, 'cBridge', { round: 0.8, rim: true }),
    box([11.8, 0, 6], [0.9, 4, 0.6], SCREEN, 'cGlass', { glow: 0, round: 0 }),
    box([11.5, 0, 0.2], [1, 8.2, 5.7], ORANGE, 'cBand', { round: 0.5, lo: 1, hi: 2 }),
    // the tear where the aft body broke away: a dark open end and a walk-in gash in the flank
    box([-16, 0, 0], [2.4, 6, 4], HULL, 'cTear', { cut: true, round: 0 }),
    box([-6, 8, 0.4], [5, 3, 4], HULL, 'cGash', { cut: true, round: 0.5 }),
    box([-6, 6.8, 0], [4.6, 0.6, 3.6], HULL, 'cInside', { bias: -2, round: 0 }),
    // the stub of the starboard wing, bent down into the dirt
    box([-3, 13, -2.6], [7, 6, 1.1], G, 'cWing', {
      round: 0.4,
      rot: mul3(rotZ(0.35), rotX(0.5)),
      rim: true,
    }),
    // the fin, still standing, and the black box's socket glowing amber behind the cockpit
    box([-11, 0, 9.6], [4.4, 0.8, 4.6], G, 'cFin', { round: 0.4, rot: rotY(-0.42), rim: true }),
    box([6, -2, 5.6], [1.4, 1.4, 0.6], AMBER, 'cBox', { glow: 2, round: 0 }),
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
  // the aft body, thrown clear: the engine pod on fire
  const aft: Prim[] = [
    box([0, 0, 0], [8, 7, 5], G, 'aBody', { round: 2, rim: true }),
    alongXCap([-8, 3.6, 0], 3, 3, GUN, 'aEngR'),
    alongXCap([-8, -3.6, 0], 3, 3, GUN, 'aEngL'),
    ell([-10, 3.6, 5], [3, 3, 4], FLASH, 'aFire', { glow: 2 }),
    ell([-10, 3.6, 9], [2, 2, 3], FLASH, 'aFire2', { glow: 3 }),
    ell([-12, 4, 12], [3.4, 3, 2], ROCK, 'aSmoke', { bias: -1 }),
  ];
  prims.push(
    ...turn(
      aft.map((p) => grow(p, 1.4)),
      mul3(rotZ(2.4), rotX(0.4)),
    ).map((p) => shift(p, [-46, -8, 7])),
  );
  // the sheared port wing lying flat, and plates scattered down the furrow
  prims.push(
    box([-20, -26, 1], [8, 6, 1], G, 'sWing', { round: 0.4, rot: rotZ(-0.6), rim: true }),
    box([-16, -30, 2.2], [1.4, 0.6, 2.2], G, 'sTip', { round: 0.3, rot: rotZ(-0.6) }),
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
    { at: [30, 11, 9], n: [0, 1, 0], grid: numberGrid(n), minFacing: 0.2 },
    { at: [30, -11, 13], n: [0, -1, 0], grid: numberGrid(n), minFacing: 0.2 },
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
