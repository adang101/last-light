/**
 * M4k: the board pieces of the calls from Eden, sculpted like the ground war's (boardWar.ts) and baked at the four
 * camera rotations into the `calls` tile set. Drawn through `callSprite` and `callSiteTheme` (boardThemes.ts). Each
 * stands on one tile but the listening core, which has the Sabotage parcel's 2x2 socket.
 *
 *   hard_light0..1, _spent        the hard-light pylon: a pearl fork holding a bar of light over a violet foot, four shield plates
 *                                 turning; spent, the fork snapped and the light out
 *   call_pod0..1, _spent          a Kindling lifeboat upright in its scorch, its beacon lamp on and off; opened
 *   call_drone0..1, _spent        the recon drone down in the dirt, its eye blinking; its data core pulled
 *   call_cache0..1, _spent        a Precursor store: two pearl leaves over a lit well; emptied and dark
 *   listening_core0..1, _spent    the listening post: a wide pearl dish on violet legs; toppled
 *   call_carrier, _spent          an Aegis carrier and its load; the load burst, the sled down
 *   call_console0..1, _spent      a sleeping patrol's console: a low pearl lectern with a dimmed screen; wiped
 *   call_salvage, call_salvage_b  what the storm bared: hull ribs out of a glass drift; a plate with a crate in its lee
 *   call_berm, call_berm_low      earth thrown up by the pod's landing (full and half cover)
 *   walk_out                      where a squad with no dropship leaves the map: a cairn and a flag
 */
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  CHARCOAL,
  CRATE,
  GLASS,
  GREEN,
  GUN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  PEARL,
  ROCK,
  RUST,
  SOIL,
  TEAL,
  VIOLET,
  WOOD,
} from './palette';
import { mm, mv, rotX, rotY, rotZ, type Decal, type Prim, type V3 } from './rig';
import { G_OAST, P, box, cap, crater, ell, resetParts } from './boardWar';

export const CALL_PROP_KINDS = [
  'hard_light0',
  'hard_light1',
  'hard_light_spent',
  'call_pod0',
  'call_pod1',
  'call_pod_spent',
  'call_drone0',
  'call_drone1',
  'call_drone_spent',
  'call_cache0',
  'call_cache1',
  'call_cache_spent',
  'listening_core0',
  'listening_core1',
  'listening_core_spent',
  'call_carrier',
  'call_carrier_spent',
  'call_console0',
  'call_console1',
  'call_console_spent',
  'call_salvage',
  'call_salvage_b',
  'call_berm',
  'call_berm_low',
  'walk_out',
] as const;
export type CallPropKind = (typeof CALL_PROP_KINDS)[number];

interface Model {
  prims: Prim[];
  decals: Decal[];
}
const only = (prims: Prim[]): Model => ({ prims, decals: [] });
const Q = rotZ(Math.PI / 4);

/** A few puffs of smoke going up from (x, y, z). */
const smoke = (x: number, y: number, z: number): Prim[] => [
  ell([x, y, z], [4, 4, 3.4], ROCK, P(), { bias: -1 }),
  ell([x + 1.6, y - 1.6, z + 8], [3.2, 3.2, 3], ROCK, P(), { bias: -1 }),
  ell([x + 1, y - 1, z + 15], [2.2, 2.2, 2.4], ROCK, P()),
];

function hardLight(f: number, spent: boolean): Prim[] {
  const out: Prim[] = [
    box([0, 0, 2.2], [13, 13, 2.2], VIOLET, P(), { rot: Q, round: 1.6, rim: true }),
    box([0, 0, 5], [9, 9, 1], TEAL, P(), { rot: Q, round: 0.6, glow: spent ? 0 : 2 }),
    box([0, 0, 8], [7, 7, 2.4], PEARL, P(), { rot: Q, round: 1.4, rim: true }),
  ];
  if (spent) {
    out.push(
      box([0, 6.5, 17], [2, 2.4, 9], PEARL, P(), { round: 1, rim: true }),
      box([0, -6.5, 14], [2, 2.4, 6], PEARL, P(), { round: 1, rim: true }),
      box([13, 3, 3], [2.2, 2.2, 11], PEARL, P(), {
        round: 1,
        rim: true,
        rot: mm(rotZ(1.9), rotY(1.45)),
      }),
      box([4, 0, 11], [3, 3, 1], CHARCOAL, P(), { round: 0.6 }),
      ...smoke(0, 0, 25),
    );
    return out;
  }
  // the fork, and the bar of light it holds
  for (const s of [-1, 1])
    out.push(
      cap([0, s * 6, 9], [0, s * 10, 26], 2, PEARL, P(), { rim: true }),
      cap([0, s * 10, 26], [0, s * 5.4, 52], 1.7, PEARL, P(), { rim: true }),
      ell([0, s * 10, 26], [2.6, 2.6, 2.6], VIOLET, P(), { rim: true, bias: 1 }),
    );
  out.push(
    box([0, 0, 33], [2.2, 2.2, 18], TEAL, P(), { round: 1.8, glow: f ? 4 : 3 }),
    ell([0, 0, 56], [3, 3, 4], TEAL, P(), { glow: 4 }),
  );
  // four plates of the shield it throws, standing round it and turning
  for (let i = 0; i < 4; i++) {
    const a = ((i + f * 0.5) / 4) * Math.PI * 2 + 0.2;
    out.push(
      box([Math.cos(a) * 16, Math.sin(a) * 16, 32], [0.6, 5, 5.4], TEAL, P(), {
        rot: rotZ(a),
        round: 0.5,
        glow: 1,
      }),
      box([Math.cos(a) * 16, Math.sin(a) * 16, 37.6], [0.7, 5, 0.6], TEAL, P(), {
        rot: rotZ(a),
        round: 0.3,
        glow: 3,
      }),
    );
  }
  return out;
}

function callPod(f: number, spent: boolean): Model {
  const prims: Prim[] = [
    ...crater(15),
    // the hull: a stubby white lifeboat, an orange band, a blackened foot sunk in the ground
    box([0, 0, 6], [11, 11, 6], CHARCOAL, P(), { round: 7, rim: true }),
    box([0, 0, 20], [10.6, 10.6, 13], IVORY, P(), { round: 7.6, rim: true }),
    box([0, 0, 28], [10.8, 10.8, 2], ORANGE, P(), { round: 1.9, lo: 2, hi: 3 }),
    ell([0, 0, 35], [7.6, 7.6, 5], HULL, P(), { rim: true, bias: 1 }),
  ];
  // a hatch on the two sides that face the squad at some turn of the camera
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const at = (r: number, zz: number, o = 0): V3 => [
      Math.cos(a) * r - Math.sin(a) * o,
      Math.sin(a) * r + Math.cos(a) * o,
      zz,
    ];
    const door = a === 0;
    prims.push(
      box(at(10.6, 17), [0.8, door ? 4.6 : 2.6, door ? 7 : 2.4], spent && door ? GUN : LAMP, P(), {
        rot: rotZ(a),
        round: 0.8,
        ...(spent ? { bias: -1 } : { glow: door ? 2 : 1 }),
      }),
    );
  }
  if (spent)
    // the hatch blown down as a ramp
    prims.push(box([18, 0, 4], [7, 5, 0.8], IVORY, P(), { rot: rotY(0.5), round: 0.6, rim: true }));
  // the beacon: a whip aerial and its lamp
  prims.push(
    cap([-3, 0, 38], [-3, 0, 57], 0.6, ARMOR, P(), { rim: true }),
    ell([-3, 0, 59], [2.2, 2.2, 2.4], spent ? RUST : ORANGE, P(), spent ? {} : { glow: f ? 2 : 4 }),
  );
  if (!spent && !f)
    for (const s of [-1, 1])
      prims.push(ell([-3 + s * 3.8, -s * 3.8, 59], [0.8, 0.8, 2.4], ORANGE, P(), { glow: 4 }));
  return { prims, decals: [{ at: [0, 10.7, 24], n: [0, 1, 0], grid: G_OAST, minFacing: 0.3 }] };
}

function drone(f: number, spent: boolean): Prim[] {
  const tilt = mm(rotZ(0.35), mm(rotY(0.22), rotX(-0.14)));
  const t = (v: V3): V3 => {
    const q = mv(tilt, v);
    return [q[0], q[1], q[2] + 8];
  };
  const out: Prim[] = [
    ell([0, 0, 0.8], [20, 17, 2.6], SOIL, P(), { rim: true }),
    ell([1, 0, 1.8], [14, 12, 1.8], CHARCOAL, P(), { bias: -1 }),
    // the recon drone's own hull (support.ts): a blue lozenge, steel arms, four rotors
    ell(t([0, 0, 0]), [8.4, 5.6, 4], ACCENT, P(), { rot: tilt, rim: true }),
    box(t([-1, 0, 3.4]), [4, 3, 1.2], HULL, P(), { rot: tilt, round: 1, bias: 1 }),
  ];
  if (spent)
    out.push(
      box(t([-1, 0, 4.4]), [2.4, 2, 0.6], GUN, P(), { rot: tilt }),
      box([14, 12, 3], [2.4, 2.4, 2.4], AMBER, P(), { round: 0.6, rim: true }),
    );
  else
    out.push(
      ell(t([7.4, 0, 0.4]), [2.4, 2.8, 2.2], ALERT, P(), { rot: tilt, glow: f ? 0 : 2 }),
      ell(t([-1, 0, 6]), [1.2, 1.2, 1.2], AMBER, P(), { glow: f ? 2 : 0 }),
    );
  for (const [x, y, lift] of [
    [10, 11, 0],
    [10, -11, 2],
    [-11, 11, 1],
    [-11, -11, 9],
  ] as const) {
    const at = t([x, y, lift]);
    out.push(
      cap(t([x * 0.35, y * 0.3, 0]), at, 1.2, ARMOR, P(), { rim: true }),
      ell(at, [6, 6, 1.1], HULL, P(), { rot: tilt, bias: 2, rim: true }),
      ell([at[0], at[1], at[2] + 1.4], [1.6, 1.6, 1.2], ACCENT, P(), { rim: true }),
    );
  }
  return [...out, ...smoke(-9, -9, 27)];
}

function cache(f: number, spent: boolean): Prim[] {
  const out: Prim[] = [
    box([0, 0, 2.4], [18, 16, 2.4], VIOLET, P(), { round: 1.6, rim: true, hi: 3 }),
    box([0, 0, 6], [13, 12, 2], PEARL, P(), { round: 1.2, rim: true }),
    box([0, 0, 8.2], [9.6, 9, 0.6], spent ? GLASS : TEAL, P(), spent ? {} : { glow: f ? 2 : 3 }),
  ];
  // the leaves, folded out on two sides like a book left open
  for (const s of [-1, 1])
    out.push(
      box([s * 16, 0, 17], [1.6, 11, 11], PEARL, P(), {
        rot: rotY(s * 0.5),
        round: 1.2,
        rim: true,
      }),
      box([s * 14.6, 0, 17], [0.6, 7, 6.4], spent ? VIOLET : TEAL, P(), {
        rot: rotY(s * 0.5),
        round: 0.6,
        ...(spent ? { bias: -1 } : { glow: 2 }),
      }),
    );
  if (!spent) {
    // three shards standing in the light
    for (const [x, y, h] of [
      [0, 0, 7],
      [-4.6, 4, 4.6],
      [4.6, -4, 5.4],
    ] as const)
      out.push(
        box([x, y, 12 + h + f * 1.6], [2, 2, h], PEARL, P(), {
          rot: Q,
          round: 1.4,
          rim: true,
          bias: 1,
        }),
      );
    out.push(ell([0, 0, 29 + f * 1.6], [1.4, 1.4, 1.6], TEAL, P(), { glow: 4 }));
  }
  return out;
}

function listeningCore(f: number, spent: boolean): Prim[] {
  const out: Prim[] = [
    box([0, 0, 2.4], [20, 20, 2.4], VIOLET, P(), { rot: Q, round: 2, hi: 3 }),
    box([0, 0, 5], [12, 12, 0.6], TEAL, P(), { rot: Q, glow: spent ? 0 : 2 }),
  ];
  const legs = (top: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      out.push(
        cap(
          [Math.cos(a) * 19, Math.sin(a) * 19, 3],
          [Math.cos(a) * 3, Math.sin(a) * 3, top],
          2,
          VIOLET,
          P(),
          {
            rim: true,
            bias: 1,
          },
        ),
        ell([Math.cos(a) * 19, Math.sin(a) * 19, 3.6], [3, 3, 2], PEARL, P(), { rim: true }),
      );
    }
  };
  // the dish: a pearl bowl leaning at the sky; `at` its centre, `r` its lean
  const dish = (at: V3, r: ReturnType<typeof rotZ>, lit: number): void => {
    const n = mv(r, [0, 0, 1]);
    const off = (k: number): V3 => [at[0] + n[0] * k, at[1] + n[1] * k, at[2] + n[2] * k];
    out.push(
      ell(off(-6), [17, 17, 6.4], PEARL, P(), { rot: r, rim: true }),
      ell(at, [22, 22, 2.4], PEARL, P(), { rot: r, rim: true }),
      // the bowl, darker toward its middle so it reads as hollow
      ell(off(1.6), [18.6, 18.6, 1.8], VIOLET, P(), { rot: r, lo: 3, hi: 3 }),
      ell(off(2.4), [13.5, 13.5, 1.8], VIOLET, P(), { rot: r, lo: 2, hi: 2 }),
      ell(off(3.2), [7, 7, 1.8], VIOLET, P(), { rot: r, lo: 1, hi: 1 }),
      cap(off(2), off(15), 1.2, PEARL, P(), { rim: true }),
      ell(off(16), [2.8, 2.8, 2.8], TEAL, P(), { glow: lit }),
    );
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const e = mv(r, [Math.cos(a) * 19, Math.sin(a) * 19, 3]);
      const rim: V3 = [at[0] + e[0], at[1] + e[1], at[2] + e[2]];
      out.push(cap(rim, off(15), 0.6, PEARL, P(), { rim: true }));
    }
  };
  if (spent) {
    legs(16, 2);
    dish([9, 8, 12], mm(rotZ(0.7), rotY(1.15)), 0);
    out.push(...smoke(-6, -6, 24));
  } else {
    legs(38, 3);
    out.push(ell([0, 0, 38], [5, 5, 5], PEARL, P(), { rim: true }));
    dish([1, 1, 50], mm(rotZ(0.785), rotY(0.55)), f ? 2 : 4);
  }
  return out;
}

function callCarrier(spent: boolean): Prim[] {
  const h = spent ? 0 : 5;
  const lean = spent ? rotX(0.16) : rotX(0);
  const out: Prim[] = [
    box([0, 0, 3 + h], [15, 7, 1.8], VIOLET, P(), { rot: lean, round: 1.2, hi: 3 }),
    box([0, 0, 6.4 + h], [17, 9.4, 2.4], PEARL, P(), { rot: lean, round: 2, rim: true }),
    ell([17, 0, 6.6 + h], [5, 7.6, 3.6], PEARL, P(), { rim: true }),
    box([20.6, 0, 7.4 + h], [1, 4, 0.9], TEAL, P(), { glow: spent ? 0 : 3 }),
  ];
  if (!spent)
    for (const [x, y] of [
      [-11, -6],
      [-11, 6],
      [9, -6],
      [9, 6],
    ] as const)
      out.push(ell([x, y, 3.4], [3, 2.4, 1.4], TEAL, P(), { glow: 2 }));
  if (spent)
    out.push(
      box([-6, 0, 12], [8, 8, 3.4], VIOLET, P(), { round: 1.4, rim: true, bias: 1 }),
      box([6, 13, 3], [4.4, 4, 3], VIOLET, P(), { rot: rotZ(0.5), round: 1, rim: true, bias: 1 }),
      box([-12, -13, 2.4], [3, 4, 2.4], AMBER, P(), { rot: rotZ(1.1), round: 0.8, rim: true }),
      ...smoke(8, 0, 16),
    );
  else
    out.push(
      box([-4, 0, 17 + h], [10.6, 8.4, 8], VIOLET, P(), { round: 1.8, rim: true, bias: 1 }),
      ...[-10, 2].map((x) =>
        box([x, 0, 17 + h], [1, 8.9, 8.5], PEARL, P(), { round: 1, rim: true }),
      ),
      box([-4, 0, 25.6 + h], [3, 3, 0.8], AMBER, P(), { glow: 1 }),
    );
  return out;
}

function callConsole(f: number, spent: boolean): Prim[] {
  const face = mm(rotZ(0.785), rotY(0.6));
  return [
    box([0, 0, 1.8], [12, 12, 1.8], VIOLET, P(), { rot: Q, round: 1.4, hi: 3 }),
    box([-1, -1, 12], [4.4, 5.6, 10], PEARL, P(), { rot: Q, round: 2.4, rim: true }),
    box([1, 1, 23], [6, 9.6, 1.8], PEARL, P(), { rot: face, round: 1, rim: true }),
    box([2, 2, 24.6], [4.2, 7.6, 0.6], spent ? GREEN : VIOLET, P(), {
      rot: face,
      round: 0.4,
      glow: spent ? 2 : f ? 1 : 2,
    }),
    ...(spent ? [] : [ell([-4, -4, 31], [1.6, 1.6, 2.6], VIOLET, P(), { glow: f ? 2 : 4 })]),
    cap([-4, -4, 22], [-4, -4, 29], 0.8, PEARL, P(), { rim: true }),
  ];
}

function salvage(alt: boolean): Prim[] {
  const out: Prim[] = [ell([0, 0, 0], [21, 19, 3], GLASS, P(), { rim: true, bias: 1 })];
  if (alt)
    out.push(
      box([-4, -3, 12], [13, 1.4, 12], RUST, P(), { rot: mm(rotZ(0.3), rotX(-0.4)), rim: true }),
      box([-1, -4, 22], [8, 1.6, 1], ORANGE, P(), {
        rot: mm(rotZ(0.3), rotX(-0.4)),
        lo: 1,
        hi: 2,
      }),
      box([6, 9, 8], [6.4, 5, 4.4], CRATE, P(), {
        rot: rotZ(-0.3),
        round: 0.8,
        rim: true,
        bias: 1,
      }),
      box([6, 9, 9], [6.7, 5.3, 1], HAZARD, P(), { rot: rotZ(-0.3), round: 0.4, hi: 1 }),
    );
  else {
    out.push(cap([-18, 0, 5], [18, 0, 7], 2.2, RUST, P(), { rim: true }));
    for (let i = 0; i < 4; i++) {
      const x = -14 + i * 9.4;
      const h = [22, 33, 36, 27][i] as number;
      for (const s of [-1, 1])
        out.push(
          cap([x, s * 4, 5], [x + 1, s * 13, h * 0.6], 1.5, RUST, P(), { rim: true, bias: 1 }),
          cap(
            [x + 1, s * 13, h * 0.6],
            [x + 2, s * (s > 0 && i === 2 ? 9 : 4), h],
            1.3,
            RUST,
            P(),
            { rim: true, bias: 1 },
          ),
        );
    }
    out.push(box([-5, -11, 15], [8, 0.9, 6], ARMOR, P(), { rot: rotX(0.3), rim: true }));
  }
  return out;
}

function berm(low: boolean): Prim[] {
  const h = low ? 15 : 34;
  return [
    // a skirt on the ground, then the heap in steps
    ell([0, 0, 1], [23, 21, 3], SOIL, P(), { bias: -1 }),
    ell([0, 0, h * 0.3], [20, 18, h * 0.42], SOIL, P(), { rim: true }),
    ell([-3, -3, h * 0.62], [14, 13, h * 0.42], SOIL, P(), { rim: true }),
    ell([9, 7, h * 0.36], [9, 9, h * 0.38], SOIL, P(), { rim: true, bias: -1 }),
    ...[
      [-4, -4, h * 0.98, 4.6],
      [10, 9, h * 0.45, 5],
      [-14, 6, h * 0.5, 3.6],
    ].map(([x, y, zz, r]) =>
      box([x!, y!, zz!], [r!, r! * 0.8, r! * 0.7], ROCK, P(), {
        rot: mm(rotZ(x! * 0.7), rotX(0.4)),
        round: 1.6,
        rim: true,
      }),
    ),
  ];
}

function walkOut(): Prim[] {
  return [
    ell([0, 0, 2], [11, 10, 4], ROCK, P(), { rim: true }),
    ell([-3, 3, 5], [6, 5.4, 4], ROCK, P(), { rim: true, bias: 1 }),
    ell([2, -1, 9], [4.6, 4.6, 3.4], ROCK, P(), { rim: true }),
    cap([0, 0, 8], [0, 0, 46], 0.9, WOOD, P(), { rim: true, bias: 1 }),
    box([0, 8, 40], [0.7, 8, 5], GREEN, P(), { rim: true, round: 0.4 }),
    box([0.2, 8, 40], [0.9, 4.4, 1.2], IVORY, P(), { round: 0.3 }),
  ];
}

/** The model of a call's piece (unrotated). */
export function callPropModel(kind: CallPropKind): Model {
  resetParts();
  const spent = kind.endsWith('_spent');
  const f = kind.endsWith('1') ? 1 : 0;
  switch (kind.replace(/(\d|_spent)$/, '')) {
    case 'hard_light':
      return only(hardLight(f, spent));
    case 'call_pod':
      return callPod(f, spent);
    case 'call_drone':
      return only(drone(f, spent));
    case 'call_cache':
      return only(cache(f, spent));
    case 'listening_core':
      return only(listeningCore(f, spent));
    case 'call_carrier':
      return only(callCarrier(spent));
    case 'call_console':
      return only(callConsole(f, spent));
    case 'call_salvage':
      return only(salvage(false));
    case 'call_salvage_b':
      return only(salvage(true));
    case 'call_berm':
      return only(berm(false));
    case 'call_berm_low':
      return only(berm(true));
    default:
      return only(walkOut());
  }
}
