/**
 * M4e: the ground war's board pieces, sculpted as primitives (world units of rig.ts, 1 px of height = Z_PER_PX) and
 * baked like every prop at the 4 camera rotations into the `war` tile set (tileAtlas.ts). boardProps.ts lists them as
 * WAR_PROP_KINDS and dispatches here. The screens draw them on a mission's sockets (`groundWarSprite`, boardThemes.ts):
 *
 * - **The Cinder drop pod**: `pod_fall0..2` coming down nose first out of the sky in a burning wake (high, lower,
 *   just above the ground), `pod_impact0..2` the strike (a white flash and a ring of thrown dirt, the dust settling),
 *   `pod_landed` sunk in its crater with the heat shield glowing, `pod_open` with its four petals blown down and the
 *   cradle lit inside. A charred UTSC shell banded in hazard orange, the OAST chevron on its flank.
 * - **The Sabotage cores** (the parcel's 2x2 `P` socket; draw the sprite at the socket's centre): `foundry_core`, the
 *   Foundry's heart, a hunched black carapace of hooked ribs round a red-hot maw on a glass plinth (the war table's
 *   Foundry close up), and `pylon_core`, the Aegis pylon, a tall faceted pearl blade on a violet stepped foot, teal
 *   seams and a slowly turning ring of shards. `_spent` the same after the charge: split, burnt out and smoking.
 *   `charge0..1` the demolition charge planted on it (1 AP): an olive brick with a blinking red lamp.
 * - **The Rescue pen** (the parcel's 2x2 `R` socket, drawn at its centre): `holding_pen`, a ring of pearl bars on a
 *   violet ring-plinth joined by a teal light fence, a stasis glow on the floor; `holding_pen_open` with the bars down
 *   and the fence out. `captive` one of the taken Kindling crew, kneeling in a blue-grey flight suit with teal
 *   shackles, and `captive_free` standing, shackles gone, an arm raised.
 * DOM-free and deterministic.
 */
import {
  ARMOR,
  CHARCOAL,
  EMBER,
  FABRIC,
  FLASH,
  GLASS,
  GUN,
  HAZARD,
  LAMP,
  OLIVE,
  ORANGE,
  PEARL,
  ROCK,
  RUST,
  SKIN,
  SOIL,
  ALERT,
  SUIT,
  TEAL,
  VIOLET,
  WOOD,
  type Ramp,
} from './palette';
import {
  I3,
  Z_PER_PX,
  add,
  alongZ,
  len,
  mm,
  mul,
  rotX,
  rotY,
  rotZ,
  sub,
  type Decal,
  type Prim,
  type V3,
} from './rig';
import type { Grid } from './buffer';

export const WAR_PROP_KINDS = [
  'pod_fall0',
  'pod_fall1',
  'pod_fall2',
  'pod_impact0',
  'pod_impact1',
  'pod_impact2',
  'pod_landed',
  'pod_open',
  'foundry_core',
  'foundry_core_spent',
  'pylon_core',
  'pylon_core_spent',
  'charge0',
  'charge1',
  'holding_pen',
  'holding_pen_open',
  'captive',
  'captive_free',
] as const;
export type WarPropKind = (typeof WAR_PROP_KINDS)[number];

/** Frames of the pod's fall and impact. */
export const POD_FALL_FRAMES = 3;
export const POD_IMPACT_FRAMES = 3;
export const CHARGE_FRAMES = 2;

/** The charred heat-shield material (the Cinders' armour's, soldier.ts SCORCH). */
const SCORCH: Ramp = [
  CHARCOAL[0] as number,
  CHARCOAL[1] as number,
  RUST[1] as number,
  RUST[2] as number,
  RUST[3] as number,
];

const z = (px: number): number => px * Z_PER_PX;

let nextPart = 9000;
export const P = (): number => ++nextPart;
/** Start a model's part numbers again (every model does, so its bake never depends on what was made before it). */
export const resetParts = (): void => void (nextPart = 9000);

export function box(c: V3, s: V3, ramp: Ramp, part: number, x: Partial<Prim> = {}): Prim {
  return { shape: 'box', c, size: s, rot: I3, ramp, part, round: 0.8, ...x };
}
export function ell(c: V3, s: V3, ramp: Ramp, part: number, x: Partial<Prim> = {}): Prim {
  return { shape: 'ell', c, size: s, rot: I3, ramp, part, ...x };
}
export function cap(
  a: V3,
  b: V3,
  r: number,
  ramp: Ramp,
  part: number,
  x: Partial<Prim> = {},
): Prim {
  return {
    shape: 'cap',
    c: mul(add(a, b), 0.5),
    size: [r, len(sub(b, a)) / 2, 0],
    rot: alongZ(sub(b, a)),
    ramp,
    part,
    ...x,
  };
}

export const G_OAST: Grid = {
  rows: ['a...a', 'aa.aa', '.aaa.', '..a..'],
  key: { a: ORANGE[3] as number },
};

// --- the drop pod ---------------------------------------------------------------------------------------------------
/** The pod standing on its base at height `h` (world z of its lowest point), tilted by `tilt`; `glow` the shield's heat. */
function pod(h: number, glow: number, tilt = 0): { prims: Prim[]; decals: Decal[] } {
  const r = rotY(tilt);
  const at = (v: V3): V3 => {
    const q: V3 = [r[0][0] * v[0] + r[2][0] * v[2], v[1], r[0][2] * v[0] + r[2][2] * v[2]];
    return [q[0], q[1], q[2] + h];
  };
  const prims: Prim[] = [
    // the heat shield: a blunt charred dish at the base, glowing at its rim when hot
    ell(at([0, 0, 5]), [10, 10, 5], SCORCH, 1, { rot: r, rim: true }),
    ell(at([0, 0, 2.2]), [8, 8, 2.4], EMBER, 2, { rot: r, glow: glow }),
    // the hull: a tapering capsule banded in hazard orange
    box(at([0, 0, 22]), [8.4, 8.4, 14], ARMOR, 3, { rot: r, round: 6, rim: true }),
    box(at([0, 0, 13]), [9, 9, 1.6], ORANGE, 4, { rot: r, round: 1, lo: 2, hi: 3 }),
    box(at([0, 0, 37]), [6.2, 6.2, 3], SCORCH, 5, { rot: r, round: 3, rim: true }),
    ell(at([0, 0, 41]), [3.4, 3.4, 2.4], GUN, 6, { rot: r }),
    box(at([0, 0, 44]), [0.5, 0.5, 2.6], GUN, 7, { rot: r, round: 0.2 }),
    ell(at([0, 0, 47]), [0.9, 0.9, 0.9], ALERT, 8, { glow: 2 }),
  ];
  // four stabiliser fins
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const rr = rotZ(a);
    prims.push(
      box(at([Math.cos(a) * 9, Math.sin(a) * 9, 10]), [3.6, 0.7, 6], SCORCH, 9, {
        rot: rr,
        round: 0.4,
        rim: true,
      }),
    );
  }
  const decals: Decal[] = [
    { at: at([7.2, -5, 24]), n: [0.7, -0.7, 0], grid: G_OAST, minFacing: 0.3 },
    { at: at([-5, 7.2, 24]), n: [-0.7, 0.7, 0], grid: G_OAST, minFacing: 0.3 },
  ];
  return { prims, decals };
}

/** The burning wake above a falling pod: a stack of flame then smoke ellipsoids, longer the higher it is. */
function wake(h: number, n: number): Prim[] {
  const out: Prim[] = [];
  for (let i = 0; i < n; i++) {
    const zz = h + 54 + i * 11;
    const hot = i < 2;
    out.push(
      ell(
        [i * 1.4, -i * 1.1, zz],
        hot ? [3.6 + i, 3.6 + i, 8] : [5.4 + i * 0.4, 5.4 + i * 0.4, 7],
        hot ? FLASH : i < 4 ? EMBER : ROCK,
        P(),
        {
          glow: hot ? 3 - i : i < 4 ? 2 : undefined,
          bias: hot ? undefined : -1,
        },
      ),
    );
  }
  return out;
}

/** A crater: a dark scorched bowl with a lip of thrown soil. */
export function crater(r: number): Prim[] {
  return [
    ell([0, 0, 0.6], [r + 6, r + 6, 2], SOIL, P(), { rim: true }),
    ell([0, 0, 1.4], [r, r, 1.2], CHARCOAL, P(), { bias: -1 }),
  ];
}

function podFall(f: number): { prims: Prim[]; decals: Decal[] } {
  const h = [z(66), z(38), z(14)][f] as number;
  const m = pod(h, 4, 0.12);
  return { prims: [...m.prims, ...wake(h, 3 + f)], decals: m.decals };
}

function podImpact(f: number): { prims: Prim[]; decals: Decal[] } {
  const m = pod(-2, 4 - f);
  const out = [...crater(12), ...m.prims];
  // the strike: a white flash low round the base, then a ring of dirt thrown out, then settling dust
  const ring = [14, 22, 28][f] as number;
  const k = 14;
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2 + f * 0.2;
    const up = [6, 10, 4][f] as number;
    out.push(
      ell(
        [Math.cos(a) * ring, Math.sin(a) * ring, up],
        [2.8 - f * 0.4, 2.8 - f * 0.4, 2.4 + (f === 1 ? 1.6 : 0)],
        f === 0 ? FLASH : SOIL,
        P(),
        {
          ...(f === 0 ? { glow: 3 } : { rim: true }),
        },
      ),
    );
  }
  if (f === 0) out.push(ell([0, 0, 4], [16, 16, 4], FLASH, P(), { glow: 2 }));
  return { prims: out, decals: m.decals };
}

function podLanded(): { prims: Prim[]; decals: Decal[] } {
  const m = pod(-3, 1);
  return { prims: [...crater(12), ...m.prims], decals: m.decals };
}

function podOpen(): { prims: Prim[]; decals: Decal[] } {
  const out: Prim[] = [...crater(12)];
  // the base and the open cradle: a seat and the lit inside
  out.push(
    ell([0, 0, 2], [10, 10, 4], SCORCH, P(), { rim: true }),
    box([0, 0, 9], [6, 6, 5], SUIT, P(), { round: 2 }),
    box([0, 0, 14], [4, 4, 0.8], LAMP, P(), { glow: 2, round: 0.6 }),
    box([-3.4, 0, 22], [1.2, 4, 9], FABRIC, P(), { round: 1, rim: true }),
    box([-1.6, 0, 15], [3.4, 4, 1.4], FABRIC, P(), { round: 0.8 }),
    box([-4, 0, 32], [0.5, 0.5, 2], GUN, P()),
  );
  // the four petals blown down and out, their scorched outsides up
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const rr = rotZ(a);
    const c: V3 = [Math.cos(a) * 14, Math.sin(a) * 14, 5];
    const lean = mm(rr, rotY(-0.55));
    out.push(
      box(c, [6, 5.6, 1.2], ARMOR, P(), { rot: lean, round: 1.2, rim: true }),
      box(add(c, [Math.cos(a) * -4.6, Math.sin(a) * -4.6, -2.4]), [1.2, 5.8, 1], ORANGE, P(), {
        rot: lean,
        round: 0.4,
        lo: 2,
        hi: 3,
      }),
    );
  }
  return { prims: out, decals: [] };
}

// --- the Sabotage cores ---------------------------------------------------------------------------------------------
function foundryCore(spent: boolean): Prim[] {
  const out: Prim[] = [
    // the fused-glass plinth, stepped
    box([0, 0, 2], [26, 26, 2], GLASS, P(), { round: 3, rim: true, rot: rotZ(Math.PI / 4) }),
    box([0, 0, 5], [19, 19, 1.6], GLASS, P(), { round: 2, rim: true, rot: rotZ(Math.PI / 4) }),
  ];
  if (!spent) {
    out.push(
      ell([0, 0, 18], [16, 16, 18], CHARCOAL, P(), { rim: true }),
      // the maw toward the camera, the core inside it
      ell([10, 10, 18], [6, 6, 8], EMBER, P(), { glow: 3 }),
      ell([11.4, 11.4, 18], [3.4, 3.4, 4.6], EMBER, P(), { glow: 4 }),
      // the stack on top, a red eye
      cap([0, 0, 34], [0, 0, 46], 3.2, GLASS, P(), { rim: true }),
      ell([0, 0, 48], [2.4, 2.4, 2.4], ALERT, P(), { glow: 2 }),
    );
  } else {
    // split open: two halves of the shell leaning apart, the core dark, ash and a column of smoke
    out.push(
      ell([-6, 5, 14], [11, 9, 13], CHARCOAL, P(), { rim: true, rot: rotX(-0.35) }),
      ell([6, -5, 12], [10, 9, 11], CHARCOAL, P(), { rim: true, rot: rotY(0.4) }),
      ell([2, 2, 7], [6, 6, 3], RUST, P(), { glow: 1 }),
      ell([0, 0, 34], [6, 6, 5], ROCK, P(), { bias: -1 }),
      ell([2, -2, 44], [5, 5, 4], ROCK, P(), { bias: -1 }),
      ell([4, -3, 52], [3.6, 3.6, 3], ROCK, P(), { bias: 0 }),
    );
  }
  // the hooked ribs round the shell (spent: three left, snapped short)
  const n = spent ? 3 : 6;
  for (let i = 0; i < n; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const base: V3 = [Math.cos(a) * 15, Math.sin(a) * 15, 6];
    const top: V3 = [Math.cos(a) * 12, Math.sin(a) * 12, spent ? 20 : 32];
    const hook: V3 = [Math.cos(a) * 17, Math.sin(a) * 17, spent ? 22 : 38];
    out.push(cap(base, top, 1.6, GLASS, P(), { rim: true }));
    if (!spent) out.push(cap(top, hook, 1.1, GLASS, P(), { rim: true }));
  }
  return out;
}

function pylonCore(spent: boolean): Prim[] {
  const out: Prim[] = [
    // the stepped violet foot
    box([0, 0, 2.4], [22, 22, 2.4], VIOLET, P(), { round: 2, hi: 2, rot: rotZ(Math.PI / 4) }),
    box([0, 0, 6], [15, 15, 1.6], VIOLET, P(), { round: 1.6, hi: 3, rot: rotZ(Math.PI / 4) }),
    box([0, 0, 6.2], [15.6, 15.6, 0.5], TEAL, P(), {
      glow: spent ? 0 : 2,
      rot: rotZ(Math.PI / 4),
      round: 0.4,
    }),
  ];
  const h = spent ? 22 : 72;
  // the blade: a tall faceted pearl diamond, a teal seam down its faces
  out.push(
    box([0, 0, 8 + h / 2], [7, 7, h / 2], PEARL, P(), {
      round: 2.6,
      rim: true,
      rot: rotZ(Math.PI / 4),
    }),
    box([0, 0, 8 + h / 2], [7.4, 0.8, h / 2 - 3], TEAL, P(), {
      glow: spent ? 0 : 3,
      round: 0.4,
      rot: rotZ(Math.PI / 4),
    }),
  );
  if (!spent) {
    out.push(
      box([0, 0, 8 + h + 6], [4, 4, 6], PEARL, P(), {
        round: 2,
        rim: true,
        rot: rotZ(Math.PI / 4),
      }),
      ell([0, 0, 8 + h + 15], [3, 3, 3], TEAL, P(), { glow: 4 }),
    );
    // a ring of four floating shards round the blade's waist
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      out.push(
        box([Math.cos(a) * 14, Math.sin(a) * 14, 46], [1.4, 1.4, 5], VIOLET, P(), {
          round: 0.6,
          rim: true,
          rot: rotZ(a + 0.4),
        }),
        ell([Math.cos(a) * 14, Math.sin(a) * 14, 52.5], [0.9, 0.9, 0.9], TEAL, P(), { glow: 3 }),
      );
    }
  } else {
    // the snapped top on the ground, scorch and smoke
    out.push(
      box([12, -6, 5], [5, 5, 14], PEARL, P(), {
        round: 2,
        rim: true,
        rot: mm(rotZ(0.8), rotY(1.4)),
      }),
      ell([0, 0, 8 + h + 6], [5, 5, 4], ROCK, P(), { bias: -1 }),
      ell([2, -2, 8 + h + 15], [3.6, 3.6, 3], ROCK, P()),
    );
  }
  return out;
}

function charge(f: number): Prim[] {
  return [
    box([0, 0, 3], [5, 3.6, 3], OLIVE, P(), { round: 0.8, rim: true }),
    box([0, 0, 3], [5.2, 3.8, 0.8], HAZARD, P(), { round: 0.3, hi: 1 }),
    box([1.6, 0, 6.4], [1.2, 1.2, 0.6], f ? ALERT : RUST, P(), { glow: f ? 2 : 0, round: 0.3 }),
    cap([-2, 1, 6], [-4, 4, 9], 0.35, GUN, P()),
  ];
}

// --- the Rescue pen -------------------------------------------------------------------------------------------------
function holdingPen(open: boolean): Prim[] {
  const R = 22;
  const out: Prim[] = [
    ell([0, 0, 1.5], [R + 4, R + 4, 2.4], VIOLET, P(), { rim: true }),
    ell([0, 0, 3.2], [R - 4, R - 4, 1], open ? GLASS : TEAL, P(), open ? {} : { glow: 1 }),
  ];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * R;
    const y = Math.sin(a) * R;
    if (open) {
      // the bars sunk back into the plinth: stubs with dark caps
      out.push(box([x, y, 4.6], [1.6, 1.6, 1.8], PEARL, P(), { round: 0.8, rim: true }));
    } else {
      out.push(
        box([x, y, 22], [1.4, 1.4, 20], PEARL, P(), { round: 0.7, rim: true }),
        ell([x, y, 43], [1.2, 1.2, 1.2], TEAL, P(), { glow: 3 }),
      );
    }
  }
  if (!open)
    // the light fence: two teal strands round the ring (only the front arc, to keep the inside readable)
    for (const zz of [14, 30])
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2;
        const a1 = ((i + 1) / n) * Math.PI * 2;
        const mid = (a0 + a1) / 2;
        if (Math.cos(mid) + Math.sin(mid) < -0.2) continue;
        out.push(
          cap(
            [Math.cos(a0) * R, Math.sin(a0) * R, zz],
            [Math.cos(a1) * R, Math.sin(a1) * R, zz],
            0.35,
            TEAL,
            P(),
            { glow: 3 },
          ),
        );
      }
  return out;
}

function captive(free: boolean): Prim[] {
  const suit = FABRIC;
  if (!free)
    // kneeling, head bowed, hands shackled before them
    return [
      box([-3, 2.4, 4], [4, 1.9, 1.8], suit, P(), { round: 1.4 }),
      box([-3, -2.4, 4], [4, 1.9, 1.8], suit, P(), { round: 1.4 }),
      box([-6.4, 2.4, 1.2], [1.4, 2, 1.2], GUN, P(), { round: 0.5 }),
      box([-6.4, -2.4, 1.2], [1.4, 2, 1.2], GUN, P(), { round: 0.5 }),
      box([0, 0, 13], [2.6, 4.4, 6], suit, P(), { round: 2, rim: true, rot: rotY(0.25) }),
      box([1, 0, 19.2], [2.2, 3.4, 0.9], ORANGE, P(), { round: 0.6, lo: 2, hi: 3 }),
      ell([2.6, 0, 22.4], [2.5, 2.3, 2.8], SKIN, P(), { rim: true }),
      ell([2, 0, 24], [2.4, 2.4, 1.5], WOOD, P()),
      box([4, 0, 10.6], [1.4, 3.6, 1.2], suit, P(), { round: 1 }),
      box([5.4, 0, 10.6], [1, 2.6, 1], TEAL, P(), { glow: 3, round: 0.4 }),
    ];
  return [
    box([0, 2.4, 7], [1.9, 1.9, 7], suit, P(), { round: 1.6 }),
    box([0, -2.4, 7], [1.9, 1.9, 7], suit, P(), { round: 1.6 }),
    box([0.6, 2.4, 1], [2.6, 2, 1], GUN, P(), { round: 0.6 }),
    box([0.6, -2.4, 1], [2.6, 2, 1], GUN, P(), { round: 0.6 }),
    box([0, 0, 20], [2.6, 4.6, 6.4], suit, P(), { round: 2, rim: true }),
    box([0, 0, 26.6], [2.4, 3.6, 0.9], ORANGE, P(), { round: 0.6, lo: 2, hi: 3 }),
    ell([0, 0, 30.5], [2.6, 2.4, 3], SKIN, P(), { rim: true }),
    ell([-0.6, 0, 32.2], [2.5, 2.5, 1.6], WOOD, P()),
    box([0, -5.6, 19], [1.4, 1.4, 6], suit, P(), { round: 1.2 }),
    box([0, 6.4, 30], [1.4, 1.4, 6], suit, P(), { round: 1.2, rot: rotX(-0.35) }),
    ell([0, 7.6, 36.5], [1.2, 1.2, 1.2], SKIN, P()),
  ];
}

/** The model of a ground-war piece (unrotated). */
export function warPropModel(kind: WarPropKind): { prims: Prim[]; decals: Decal[] } {
  resetParts();
  const m = /^(pod_fall|pod_impact|charge)(\d)$/.exec(kind);
  if (m) {
    const f = Number(m[2]);
    if (m[1] === 'pod_fall') return podFall(f);
    if (m[1] === 'pod_impact') return podImpact(f);
    return { prims: charge(f), decals: [] };
  }
  switch (kind) {
    case 'pod_landed':
      return podLanded();
    case 'pod_open':
      return podOpen();
    case 'foundry_core':
    case 'foundry_core_spent':
      return { prims: foundryCore(kind.endsWith('spent')), decals: [] };
    case 'pylon_core':
    case 'pylon_core_spent':
      return { prims: pylonCore(kind.endsWith('spent')), decals: [] };
    case 'holding_pen':
    case 'holding_pen_open':
      return { prims: holdingPen(kind.endsWith('open')), decals: [] };
    case 'captive':
    case 'captive_free':
      return { prims: captive(kind === 'captive_free'), decals: [] };
    default:
      return { prims: [], decals: [] };
  }
}
