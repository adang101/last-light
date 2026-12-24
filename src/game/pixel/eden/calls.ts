/**
 * M4k: the calls from Eden on the war table (art px, the AF frames; keys in src/game/eden/art.ts under `eden.call.`).
 * A call stands on plain ground, so its marker is a small model on the hex centre with the time ring round it, on the
 * hex's own top like the other sites, and never a floating pin:
 *
 *   callMarker(id, f)   MODEL. What is happening there, one silhouette an archetype: a pod under a tall aerial, a train
 *                       of carriers, a cross of rotors in a crater, an open store, a dish on legs, people behind crates,
 *                       a wedge of guards, a dart on its trail, bared hull ribs under a curl of storm, a sleeping
 *                       machine under a crescent. Frame 0 is the still; frame 1 the pulse (its lights dip, its signal
 *                       steps out).
 *   callSpent(id)       MODEL. The same place afterwards: unlit, grey, struck through by a dark stake and board.
 *   callRing(n)         DECAL. The time ring, `n` of CALL_RING_STEPS blocks left, emptying clockwise from the top.
 *   callRingLast(n, f)  DECAL. The last hours: red, every block left broken in two, an hourglass at the front.
 *   callLinkMark()      MODEL. Two joined links on a plate at the ring's right shoulder: one squad cannot do both.
 *   callLeadMark()      MODEL. A gold trail pointing on, at the left shoulder: this call follows a lead.
 */
import type { ArchetypeId } from '../../../data/calls';
import { CALL_RING_STEPS } from '../../eden/art';
import { PixelBuffer, outline } from '../buffer';
import { Sketch, ink, type Rows } from '../icons/ink';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  FLASH,
  GLASS,
  GOLD,
  GUN,
  HULL,
  IVORY,
  KHAKI,
  LAMP,
  ORANGE,
  OUTLINE,
  PEARL,
  ROCK,
  RUST,
  SHADOW,
  SKIN,
  SOIL,
  STAR,
  TEAL,
  TRANSPARENT,
  VIOLET,
  WOOD,
  rgba,
  type Ramp,
} from '../palette';
import type { Prim, V3 } from '../rig';
import { AF, SQ, hash, planDisc, tn } from './inks';
import { box, cap, ell, place, renderModel, screenOf, strut } from './sculpt';

const M = AF.model;
const D = AF.decal;

/** Two (or `n`) arcs of a signal opening upward from (x, y), stepping out by `f`. */
function arcs(b: PixelBuffer, x: number, y: number, ramp: Ramp, f: number, n = 2): void {
  for (let i = 0; i < n; i++) {
    const r = 4 + i * 3 + f;
    for (let a = 0; a < 40; a++) {
      const t = Math.PI * (1.18 + (0.64 * a) / 39);
      const up = Math.PI * 0.5;
      // left and right of the aerial, not over it
      for (const s of [-1, 1])
        b.set(
          Math.round(x + s * Math.cos(t - up) * r),
          Math.round(y + Math.sin(t - up) * r * 0.9),
          tn(ramp, ramp.length - 1 - i),
        );
    }
  }
}

// --- the figures and machines, at the table's scale ----------------------------------------------------------------
/** A guard as the battle's Warden stands: broad pearl shoulders on violet legs, a swept crest, a shield on one arm. */
const guard = (x: number, y: number, h: number, glow: number, name: string): Prim[] => [
  strut([x - 2.2, y, 0], [x - 1.4, y, h * 0.4], 1.1, VIOLET, `${name}.legA`, { bias: 1 }),
  strut([x + 2.2, y, 0], [x + 1.4, y, h * 0.4], 1.1, VIOLET, `${name}.legB`, { bias: 1 }),
  box([x, y, h * 0.5], [1.8, 1.4, h * 0.14], VIOLET, `${name}.waist`),
  box([x, y, h * 0.7], [4.2, 2, h * 0.12], PEARL, `${name}.chest`, { rim: true, round: 1 }),
  box([x, y + 0.6, h * 0.92], [1.7, 1.5, h * 0.09], PEARL, `${name}.head`, { rim: true }),
  box([x, y + 2.2, h * 0.92], [1.2, 0.4, 0.6], TEAL, `${name}.eye`, { glow }),
  strut([x, y - 1, h], [x + 5, y - 1.6, h * 1.18], 0.9, PEARL, `${name}.crest`, { rim: true }),
  box([x + 4.8, y + 2, h * 0.5], [1.7, 0.7, h * 0.2], TEAL, `${name}.shield`, { glow: 1 }),
];

/** Someone in a flight suit. */
const person = (x: number, y: number, h: number, suit: Ramp, name: string): Prim[] => [
  box([x, y, h * 0.22], [1.2, 0.9, h * 0.22], GUN, `${name}.legs`),
  box([x, y, h * 0.58], [1.8, 1.2, h * 0.18], suit, `${name}.body`, { rim: true }),
  ell([x, y, h * 0.92], [1.3, 1.3, 1.5], SKIN, `${name}.head`, { rim: true }),
];

/** One carrier: a pearl sled that floats on its violet keel, its load strapped on top; nose toward -x. */
export const carrier = (name: string, t: V3, yaw: number, glow = 3): Prim[] =>
  place(
    [
      box([0, 0, 3], [6, 3.4, 1.2], PEARL, `${name}.sled`, { rim: true, round: 1 }),
      ell([-6.4, 0, 3.4], [2.6, 2.8, 1.8], PEARL, `${name}.nose`, { rim: true }),
      box([0, 0, 1.6], [4.6, 2.4, 0.7], VIOLET, `${name}.keel`),
      ell([-7.6, 1.8, 3.6], [0.8, 1, 0.7], TEAL, `${name}.eye`, { glow }),
      box([1.2, 0, 7], [3.8, 2.8, 2.8], VIOLET, `${name}.load`, { rim: true, bias: 1, round: 0.8 }),
      box([1.2, 0, 7], [0.7, 3, 3], PEARL, `${name}.strap`, { round: 0.6 }),
    ],
    yaw,
    t,
  );

// --- the ten --------------------------------------------------------------------------------------------------------
type Look = (f: number) => PixelBuffer;

/** A lifeboat upright in its scorch, hatch lit, a tall aerial calling. */
const podBeacon: Look = (f) => {
  const under = (b: PixelBuffer): void => {
    planDisc(b, M.ax, M.ay, 15, 13, (x, y, k) =>
      k > 0.7 && hash(x, y, 2) < 0.45 ? null : tn(SOIL, k > 0.72 ? 2 : 0),
    );
  };
  const ps: Prim[] = [
    ell([-2, 0, 3], [8, 7, 4], SOIL, 'cpb.lip', { bias: -1 }),
    cap([-2, 0, 8], 5.6, 5, IVORY, 'cpb.hull', { rim: true }),
    cap([-2, 0, 11.6], 5.9, 0.6, ORANGE, 'cpb.band', { rim: true }),
    ell([-2, 0, 16.5], [3.6, 3.6, 2.6], HULL, 'cpb.cap', { rim: true }),
    box([-2, 5.4, 6.6], [2.4, 0.9, 3], LAMP, 'cpb.hatch', { glow: f ? 1 : 2 }),
    strut([5, -2, 0], [5, -2, 30], 0.6, ARMOR, 'cpb.aerial', { rim: true }),
    ell([5, -2, 31], [1.7, 1.7, 1.7], ORANGE, 'cpb.lamp', { glow: f ? 3 : 4 }),
  ];
  const at = screenOf([5, -2, 31], { yaw: 0 });
  return renderModel(ps, {
    shadow: [13, 9],
    under,
    yaw: 0,
    over: (b) => arcs(b, at.x, at.y, ORANGE, f),
  });
};

/** Three carriers nose to tail, their loads high. */
const supplyColumn: Look = (f) =>
  renderModel(
    [
      ...carrier('csc0', [-13, 7, f ? 0.7 : 0], 0.42, f ? 2 : 3),
      ...carrier('csc1', [1, 0, f ? 0 : 0.7], 0.42, 3),
      ...carrier('csc2', [15, -7, f ? 0.7 : 0], 0.42, 3),
    ],
    { shadow: [19, 10], yaw: 0 },
  );

/** The recon drone, down: its four rotors a cross over the crater, one arm in the air, smoke going up. */
const downedDrone: Look = (f) => {
  const under = (b: PixelBuffer): void => {
    planDisc(b, M.ax, M.ay, 17, 14, (x, y, k) =>
      k > 0.74 ? (hash(x, y, 4) < 0.65 ? tn(SOIL, 3) : null) : tn(SOIL, k > 0.5 ? 1 : 0),
    );
  };
  const rotor = (x: number, y: number, z: number, i: number): Prim[] => [
    strut([0, 0, 5], [x * 0.75, y * 0.75, z], 1, HULL, `cdd.arm${i}`, { rim: true }),
    ell([x, y, z + 0.6], [4.6, 4.4, 1], ARMOR, `cdd.rotor${i}`, { rim: true }),
    ell([x, y, z + 1.4], [1.2, 1.2, 0.8], ACCENT, `cdd.hub${i}`, { rim: true }),
  ];
  const ps: Prim[] = [
    ell([0, 0, 5], [5, 4, 3], ACCENT, 'cdd.body', { rim: true }),
    ell([-1, 3.6, 5.4], [1.8, 1, 1.4], AMBER, 'cdd.eye', { glow: f ? 1 : 2 }),
    ...rotor(-12, -5, 4, 0),
    ...rotor(-9, 8, 1, 1),
    ...rotor(12, 7, 5, 2),
    ...rotor(10, -8, 13, 3),
  ];
  return renderModel(ps, {
    under,
    yaw: 0,
    over: (b) => {
      for (let i = 0; i < 17; i++) {
        const x = M.ax - 2 + Math.round(Math.sin((i + f * 2) / 3) * (0.6 + i / 9));
        for (let k = 0; k < (i < 5 ? 1 : i < 12 ? 2 : 3); k++)
          if ((i + k + f) % 6) b.set(x + k, M.ay - 9 - i, tn(ROCK, i < 8 ? 2 : 3));
      }
    },
  });
};

/** A store standing open: two pearl leaves flung wide, the light coming up between them. */
const precursorCache: Look = (f) => {
  const ps: Prim[] = [
    box([0, 0, 1.6], [11, 8, 1.6], VIOLET, 'cpc.sill', { rim: true, round: 1 }),
    box([0, 0, 3.4], [6.4, 5.6, 0.4], TEAL, 'cpc.well', { glow: f ? 2 : 3, round: 0 }),
    // the leaves, leaning out
    ...[-1, 1].flatMap((s) => [
      strut([s * 8, 3.4, 3], [s * 14, 3.4, 17], 2.2, PEARL, `cpc.leaf${s}`, { rim: true }),
      strut([s * 8, -0.6, 3], [s * 14, -0.6, 17], 2.2, PEARL, `cpc.leaf${s}`, { rim: true }),
      strut([s * 8, -4.4, 3], [s * 14, -4.4, 17], 2.2, PEARL, `cpc.leaf${s}`, { rim: true }),
      strut([s * 7.4, 5.6, 5], [s * 12.6, 5.6, 16], 0.5, TEAL, `cpc.seam${s}`, { glow: 2 }),
    ]),
    // what is in it, risen
    ell([0, 0, f ? 11 : 10], [2.4, 2.4, 3.6], PEARL, 'cpc.shard', { rim: true, bias: 1 }),
  ];
  return renderModel(ps, {
    shadow: [14, 10],
    yaw: 0,
    over: (b) => {
      for (let i = 0; i < 22; i++)
        for (const s of [-1, 1])
          if ((i + f) % 3) b.set(M.ax + s * (4 + (i >> 2)), M.ay - 4 - i, tn(TEAL, i < 9 ? 3 : 2));
    },
  });
};

/** The new ear: a wide pearl dish on three thin legs, listening to the right. */
const listeningPost: Look = (f) => {
  const ps: Prim[] = [
    ...[0.6, 2.7, 4.7].map((a, i) =>
      strut([Math.cos(a) * 9, Math.sin(a) * 8, 0], [0, 0, 13], 1, VIOLET, `clp.leg${i}`, {
        rim: true,
        bias: 1,
      }),
    ),
    ell([0, 0, 13], [2.6, 2.6, 2.6], PEARL, 'clp.joint', { rim: true }),
  ];
  return renderModel(ps, {
    shadow: [10, 8],
    yaw: 0,
    over: (b) => {
      // the dish: a deep bowl, its dark mouth up and to the right, drawn by hand so it reads as an ear at any size
      const t = new PixelBuffer(b.w, b.h);
      const [cx, cy] = [M.ax + 3, M.ay - 17];
      for (let y = -13; y <= 13; y++)
        for (let x = -13; x <= 13; x++) {
          if (x * x + y * y > 11.6 * 11.6) continue;
          const u = x - 5;
          const v = y + 4.4;
          if (x - y > 9) continue;
          if (u * u + v * v < 9.6 * 9.6) {
            t.set(cx + x, cy + y, tn(VIOLET, x - y > 7 ? 4 : x + y < -4 ? 1 : 2));
            continue;
          }
          const lip = u * u + v * v < 11 * 11;
          t.set(cx + x, cy + y, lip ? tn(PEARL, 2) : tn(PEARL, x + y < -9 ? 5 : x + y < 2 ? 4 : 3));
        }
      outline(t, OUTLINE);
      b.blit(t, 0, 0);
      // the horn at its focus
      b.line(cx - 4, cy + 4, cx + 3, cy - 3, tn(VIOLET, 3));
      b.rect(cx + 2, cy - 5, 3, 3, tn(TEAL, f ? 2 : 4));
      // what it hears, coming in
      for (let i = 0; i < 2; i++)
        for (let a = -5; a <= 5; a++) {
          const t2 = -Math.PI / 4 + (a / 5) * 0.62;
          const r = 11 + i * 4 - f;
          if (a === 0 && i === 1) continue;
          b.set(
            Math.round(cx + 1 + Math.cos(t2) * r),
            Math.round(cy - 1 + Math.sin(t2) * r),
            tn(TEAL, 3 - i),
          );
        }
    },
  });
};

/** Three people behind a wall of crates, one with a light held up, and the pens' posts closing round them. */
const cutOffCrew: Look = (f) => {
  const post = (x: number, y: number, h: number, i: number): Prim[] => [
    strut([x, y, 0], [x, y, h], 1.2, PEARL, `ccc.post${i}`, { rim: true }),
    ell([x, y, h + 1], [1, 1, 1], TEAL, `ccc.tip${i}`, { glow: f ? 2 : 3 }),
  ];
  const ps: Prim[] = [
    ...post(-16, -5, 13, 0),
    ...post(16, -5, 13, 1),
    ...post(-17, 8, 11, 2),
    ...post(17, 8, 11, 3),
    ...person(-6, -1, 13, ACCENT, 'ccc.a'),
    ...person(6, -1, 12, KHAKI, 'ccc.b'),
    ...person(0, -3, 15, ORANGE, 'ccc.c'),
    // the raised arm and its flare
    strut([1.6, -3, 10], [3.2, -3, 19], 0.9, ORANGE, 'ccc.arm', { rim: true }),
    box([-6, 6, 2.6], [4.4, 2.4, 2.6], KHAKI, 'ccc.crateA', { rim: true }),
    box([4, 6.6, 2.2], [4.6, 2.4, 2.2], KHAKI, 'ccc.crateB', { rim: true, bias: -1 }),
  ];
  const at = screenOf([3.2, -3, 21], { yaw: 0 });
  return renderModel(ps, {
    shadow: [18, 11],
    yaw: 0,
    over: (b) => {
      b.rect(at.x - 1, at.y - 1, 3, 3, tn(FLASH, 3));
      const r = f ? 4 : 3;
      for (const [dx, dy] of [
        [0, -1],
        [-1, 0],
        [1, 0],
        [-0.7, -0.7],
        [0.7, -0.7],
      ] as const)
        b.set(at.x + Math.round(dx * r), at.y + Math.round(dy * r), tn(FLASH, 2));
    },
  });
};

/** A patrol forming up: three guards in a wedge, the leader a head taller, and the way they mean to go marked ahead. */
const garrisonRelief: Look = (f) => {
  const g = f ? 2 : 4;
  return renderModel(
    [
      ...guard(-12, -5, 17, g, 'cgr.a'),
      ...guard(12, -5, 17, g, 'cgr.b'),
      ...guard(0, 5, 23, g, 'cgr.c'),
    ],
    {
      shadow: [17, 10],
      yaw: 0,
      under: (b) => {
        // two chevrons on the ground ahead of them
        for (let i = 0; i < 2; i++)
          for (let x = -6; x <= 6; x++)
            for (let k = 0; k < 2; k++)
              b.set(
                M.ax + x,
                Math.round(M.ay + 10 + i * 4 + f - Math.abs(x) * 0.5) + k,
                tn(ALERT, i ? 1 : 2),
              );
      },
    },
  );
};

/** The courier: a pearl dart leaning into its run, wings swept hard back, the lines of its speed behind it. */
const courierHunt: Look = (f) => {
  const ps: Prim[] = [
    ell([-5, 0, 12], [11, 3, 2.8], PEARL, 'cch.body', { rim: true }),
    ell([-14, 0, 11.4], [4, 1.8, 1.6], PEARL, 'cch.nose', { rim: true }),
    ell([-10.6, 2.6, 12.4], [2, 0.8, 0.9], TEAL, 'cch.eye', { glow: 4 }),
    ...[0, 1, 2].flatMap((i) => [
      strut([-4 + i * 2, -1.6, 12.4], [7 + i * 1.4, -13 + i * 2, 15], 1, PEARL, 'cch.wingA', {
        rim: true,
      }),
      strut([-4 + i * 2, 1.6, 12], [7 + i * 1.4, 13 - i * 2, 10], 1, PEARL, 'cch.wingB', {
        rim: true,
      }),
    ]),
    strut([1, 0, 14], [8, 0, 20], 1.1, VIOLET, 'cch.fin', { rim: true, bias: 1 }),
    ell([6, 0, 12], [1.6, 1.6, 1.6], TEAL, 'cch.drive', { glow: f ? 2 : 3 }),
  ];
  return renderModel(ps, {
    shadow: [12, 6],
    yaw: 0.12,
    over: (b) => {
      for (const [x0, y0, n] of [
        [12, -11, 11],
        [9, -7, 15],
        [13, -3, 9],
      ] as const)
        for (let i = 0; i < n; i++)
          if ((i + 6 - f * 2) % 6 < 5)
            b.set(M.ax + x0 + i, M.ay + y0, tn(TEAL, i < n * 0.4 ? 4 : i < n * 0.75 ? 3 : 2));
    },
  });
};

/** An old hull bared by the wind: a row of rust ribs out of the drift, the storm's curl going over. */
const stormSalvage: Look = (f) => {
  const ps: Prim[] = [
    ell([0, 4, 0], [17, 8, 3.4], GLASS, 'css.drift', { rim: true, bias: 1 }),
    strut([-13, 0, 2], [13, 0, 4], 1.6, RUST, 'css.keel', { rim: true }),
  ];
  for (let i = 0; i < 4; i++) {
    const x = -11 + i * 7;
    const h = 11 + (i === 1 || i === 2 ? 4 : 0);
    ps.push(
      strut([x, 4, 0], [x + 1, 5.4, h * 0.7], 1.1, RUST, `css.ribA${i}`, { rim: true, bias: 1 }),
      strut([x + 1, 5.4, h * 0.7], [x + 2, 0.6, h], 1.1, RUST, `css.ribB${i}`, { rim: true }),
    );
  }
  ps.push(box([9, 7, 3.6], [2.6, 1.8, 1.8], PEARL, 'css.prize', { rim: true }));
  return renderModel(ps, {
    shadow: [18, 10],
    yaw: 0,
    over: (b) => {
      // the curl: two long strokes that turn in on themselves, over the ribs
      const t = new PixelBuffer(b.w, b.h);
      const [cx, cy] = [M.ax + 6 - f, M.ay - 23];
      for (let i = 0; i < 90; i++) {
        const a = -0.5 + (i / 90) * Math.PI * 2.4;
        const r = 2 + (i / 90) * 5;
        const x = cx + Math.cos(a) * r * 1.3;
        const y = cy + Math.sin(a) * r;
        t.set(Math.round(x), Math.round(y), tn(STAR, 1));
        t.set(Math.round(x), Math.round(y) + 1, tn(STAR, 1));
      }
      for (let x = -20; x <= 2; x++) {
        t.set(cx + x, cy + 6 + (x < -14 ? 1 : 0), tn(STAR, x < -12 ? 1 : 2));
        if (x > -14) t.set(cx + x, cy + 9, tn(STAR, 1));
      }
      outline(t, OUTLINE);
      b.blit(t, 0, 0);
    },
  });
};

/** A machine lying down asleep, its legs folded, and a crescent over the road. */
const quietGround: Look = (f) => {
  const ps: Prim[] = [
    // a Skitter lying down: its plates one after another, the head on the ground, the tail wrapped round behind
    ...[-9, -4, 1, 6].map((x, i) =>
      ell([x, 0, 3.6 + (i === 1 || i === 2 ? 1 : 0)], [3.4, 4.6, 3.2], PEARL, `cqg.plate${i}`, {
        rim: true,
        bias: -1,
      }),
    ),
    ell([11.6, 1.4, 1.8], [3.6, 3, 2], PEARL, 'cqg.head', { rim: true, bias: -1 }),
    box([12.4, 4.2, 1.8], [1.8, 0.4, 0.4], VIOLET, 'cqg.lid', { bias: 1 }),
    // its legs folded flat, knees out
    ...[-7, -1, 5].flatMap((x, i) => [
      strut([x, 4, 3], [x - 3, 9.6, 3.2], 0.8, VIOLET, `cqg.thigh${i}`, { rim: true, bias: 1 }),
      strut([x - 3, 9.6, 3.2], [x + 2, 11, 0.4], 0.8, VIOLET, `cqg.shin${i}`, {
        rim: true,
        bias: 1,
      }),
    ]),
    strut([-12, 0, 3], [-17, 3, 1.6], 1.3, PEARL, 'cqg.tail', { rim: true, bias: -1 }),
    strut([-17, 3, 1.6], [-14, 9, 1], 1, PEARL, 'cqg.tail', { rim: true, bias: -1 }),
  ];
  return renderModel(ps, {
    shadow: [14, 9],
    yaw: 0,
    over: (b) => {
      const t = new PixelBuffer(b.w, b.h);
      const [cx, cy] = [M.ax + 2, M.ay - 20];
      for (let y = -8; y <= 8; y++)
        for (let x = -8; x <= 8; x++) {
          if (x * x + y * y > 56) continue;
          if ((x - 4) ** 2 + (y + 2) ** 2 < 42) continue;
          t.set(cx + x, cy + y, tn(STAR, x < -4 ? 2 : 1));
        }
      outline(t, OUTLINE);
      b.blit(t, 0, 0);
      // two stars; one goes out on the pulse
      b.set(cx + 6, cy - 5, tn(STAR, 2));
      if (!f) b.set(cx + 11, cy + 2, tn(STAR, 2));
    },
  });
};

const MARKERS: Readonly<Record<ArchetypeId, Look>> = {
  pod_beacon: podBeacon,
  supply_column: supplyColumn,
  downed_drone: downedDrone,
  precursor_cache: precursorCache,
  listening_post: listeningPost,
  cut_off_crew: cutOffCrew,
  garrison_relief: garrisonRelief,
  courier_hunt: courierHunt,
  storm_salvage: stormSalvage,
  quiet_ground: quietGround,
};

export const callMarker = (id: ArchetypeId, frame = 0): PixelBuffer => MARKERS[id](frame & 1);

// --- afterwards ----------------------------------------------------------------------------------------------------
/** The stake and board: a dark cross on a pale plate, so a spent call never reads by its grey alone. */
const SPENT_SIGN: Rows = [
  'sssssssss',
  's#sssss#s',
  'ss##s##ss',
  'sss###sss',
  'ss##s##ss',
  's#sssss#s',
  'sssssssss',
];

export function callSpent(id: ArchetypeId): PixelBuffer {
  const b = callMarker(id, 0);
  for (let i = 0; i < b.px.length; i++) {
    const c = b.px[i] as number;
    if (c === TRANSPARENT || c === OUTLINE || c === SHADOW) continue;
    const [r, g, bl] = rgba(c);
    b.px[i] = tn(ROCK, 1 + Math.min(3, Math.floor(((r * 0.3 + g * 0.59 + bl * 0.11) / 256) * 4)));
  }
  const x = M.ax + 9;
  const y = M.ay + 1;
  b.rect(x + 3, y + 6, 3, 8, OUTLINE);
  b.vline(x + 4, y + 6, y + 12, tn(WOOD, 3));
  b.blit(
    ink(new Sketch(11, 9).put(SPENT_SIGN, 1, 1), { legend: { s: IVORY }, bias: -1 }),
    x - 1,
    y - 1,
  );
  return b;
}

// --- the time ring ---------------------------------------------------------------------------------------------------
/** Outer plan radius of the ring: just inside the hex's edge, clear of the models. */
const RING_R = 25;

/** Run over the ring's pixels: plan radius, the block it is in (0 at the top, clockwise) and how far across it. */
function ringPixels(
  b: PixelBuffer,
  f: (x: number, y: number, r: number, k: number, u: number) => void,
) {
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const px = x + 0.5 - D.ax;
      const py = (y + 0.5 - D.ay) / SQ;
      const turn = (Math.atan2(px, -py) / (Math.PI * 2) + 1) % 1;
      const at = turn * CALL_RING_STEPS;
      f(x, y, Math.hypot(px, py), Math.floor(at), at % 1);
    }
}

export function callRing(left: number): PixelBuffer {
  const b = new PixelBuffer(D.w, D.h);
  ringPixels(b, (x, y, r, k, u) => {
    if (r > RING_R + 1.2) return;
    if (r < RING_R - 5) return void b.set(x, y, SHADOW);
    const edge = r > RING_R || r < RING_R - 4 || u < 0.09 || u > 0.91;
    // the blocks empty clockwise from the top, so what is left always ends at the top
    const on = k >= CALL_RING_STEPS - left;
    if (edge) b.set(x, y, OUTLINE);
    else if (on) b.set(x, y, tn(AMBER, r > RING_R - 1.6 ? 2 : 1));
    else b.set(x, y, tn(GUN, r > RING_R - 1.6 ? 1 : 2));
  });
  return b;
}

const HOURGLASS: Rows = [
  'wwwwwww',
  '.wrrrw.',
  '..wrw..',
  '...w...',
  '..w.w..',
  '.w.r.w.',
  'wwwwwww',
];

export function callRingLast(left: number, frame = 0): PixelBuffer {
  const b = callRing(0);
  const f = frame & 1;
  ringPixels(b, (x, y, r, k, u) => {
    if (k < CALL_RING_STEPS - left || r < RING_R - 4 || r > RING_R || u < 0.09 || u > 0.91) return;
    // each block broken into two short beats
    if (Math.abs(u - 0.5) < 0.1) b.set(x, y, OUTLINE);
    else b.set(x, y, tn(ALERT, f || r > RING_R - 1.6 ? 2 : 1));
  });
  const g = ink(new Sketch(9, 9).put(HOURGLASS, 1, 1), { legend: { w: IVORY, r: ALERT } });
  // on its own dark plate at the front
  planDisc(b, D.ax, D.ay + 18, 8, 8, OUTLINE);
  b.blit(g, D.ax - 5, D.ay + 13);
  return b;
}

// --- the small marks -------------------------------------------------------------------------------------------------
/** A mark on a dark round plate rimmed in `ramp`, at a shoulder of the ring. */
function plate(b: PixelBuffer, cx: number, cy: number, rows: Rows, ramp: Ramp): void {
  for (let y = -7; y <= 7; y++)
    for (let x = -7; x <= 7; x++) {
      const d = Math.hypot(x, y);
      if (d <= 7.3) b.set(cx + x, cy + y, d > 6.3 ? OUTLINE : d > 5.2 ? tn(ramp, 2) : tn(HULL, 1));
    }
  const g = ink(new Sketch(rows[0]!.length, rows.length).put(rows), {
    accent: ramp,
    outline: false,
  });
  b.blit(g, cx - (g.w >> 1), cy - (g.h >> 1));
}

const LINK: Rows = [
  '..AAA....', //
  '.A...A...',
  '.A..aA...',
  '.A.a.Aa..',
  '..AAA..a.',
  '...a...a.',
  '...a...a.',
  '....aaa..',
];
const TRAIL: Rows = [
  '....A....', //
  '....AA...',
  'A.A.AAA..',
  'A.A.AAAA.',
  'A.A.AAA..',
  '....AA...',
  '....A....',
];

export function callLinkMark(): PixelBuffer {
  const b = new PixelBuffer(M.w, M.h);
  plate(b, M.ax + 22, M.ay - 15, LINK, ACCENT);
  return b;
}

export function callLeadMark(): PixelBuffer {
  const b = new PixelBuffer(M.w, M.h);
  plate(b, M.ax - 22, M.ay - 15, TRAIL, GOLD);
  return b;
}
