/**
 * M4g: Act II's story on the war table (art px, the AF frames; keys in src/game/eden/art.ts under `eden.act2.`):
 *
 *   probeState(st)       MODEL. The probe wreck after the story has been at it: `skiff` (an Aegis Skiff moored over it),
 *                        `stripped` (its smooth shell cut in two and emptied, the salvage crated) or `buried` (a mound of glass and ash).
 *   actTwoSite(id)       MODEL. `survey_team` (Takeda's camp in the glass, its strobe going), `plough` (the machine in
 *                        its furrows) and `plough_down` (the same fields, the machine fallen).
 *   convoyModel(...)     MODEL. The Long Convoy: three crawlers under orange tarps. Parked, rolling (2 frames, either
 *                        way), halted, under fire, or unloaded round a mast.
 *   convoyLane(r, dir)   DECAL. One arm of a route option: the river road (a blue dotted line on the west side of the
 *                        way) or the highway (an amber double dash on the east side), so both can be read on one hex.
 */
import { PixelBuffer, outline } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  BONE,
  EMBER,
  FLASH,
  GLASS,
  GREEN,
  GUN,
  IVORY,
  KHAKI,
  LAMP,
  ORANGE,
  OUTLINE,
  PEARL,
  SINEW,
  SOIL,
  TEAL,
  VIOLET,
  VISOR,
  WOOD,
} from '../palette';
import type { Prim, V3 } from '../rig';
import type { ActTwoSite, ConvoyLook, ProbeState } from '../../eden/art';
import type { ConvoyRoute } from '../../../shared/colony/types';
import { AF, R_TOP, SQ, edgeNormal, hash, planDisc, tn } from './inks';
import { probeWreck } from './regions';
import { box, ell, place, renderModel, screenOf, strut } from './sculpt';

const D = AF.decal;
const M = AF.model;
const AP = (R_TOP * Math.sqrt(3)) / 2;

// --- the probe wreck, afterwards ----------------------------------------------------------------------------------
function skiffOver(): PixelBuffer {
  const b = probeWreck();
  // the beam that holds it, broken stripes
  for (let y = M.ay - 25; y < M.ay - 1; y++) {
    const w = 4 + ((y - M.ay + 25) >> 2);
    for (let x = -w; x <= w; x++)
      if ((x + y) % 3 === 0 && (Math.abs(x) === w || y % 4 === 0)) b.set(M.ax + x, y, tn(TEAL, 2));
  }
  const ps: Prim[] = [
    ell([0, 0, 0], [13, 6, 3], PEARL, 'sk2.body', { rim: true }),
    ell([0, 0, -1.6], [9, 4.4, 2.2], VIOLET, 'sk2.belly'),
    ell([0, 1, -3.2], [2.4, 2, 1], TEAL, 'sk2.eye', { glow: 4 }),
    ell([-12, 1, 0.4], [7, 2.4, 1.2], PEARL, 'sk2.wingL', { rim: true, bias: -1 }),
    ell([12, 1, 0.4], [7, 2.4, 1.2], PEARL, 'sk2.wingR', { rim: true, bias: -1 }),
    ell([0, -4, 2.6], [3, 3, 1.6], PEARL, 'sk2.crest', { rim: true, bias: 1 }),
    strut([-8, 5, 0], [8, 5, 0], 0.4, TEAL, 'sk2.seam', { glow: 3 }),
  ];
  b.blit(renderModel(ps, { yaw: 0.1, lift: 46 }), 0, 0);
  return b;
}

function stripped(): PixelBuffer {
  const under = (b: PixelBuffer): void => {
    planDisc(b, M.ax - 2, M.ay, 21, 14, (x, y, k) =>
      k > 0.82 ? (hash(x, y, 5) < 0.6 ? tn(GLASS, 5) : null) : tn(GLASS, 0),
    );
  };
  const ps: Prim[] = [
    // the shell cut along its seam: the lower half still in the furrow, empty, the lens gone from its nose
    ell([-4, 0, 4.4], [13, 6, 4.6], BONE, 'pst.shell', { bias: -1 }),
    ell([6, 0, 6], [8, 4, 3], BONE, 'pst.shell', { bias: -1 }),
    ell([-3, 1.4, 8.4], [11, 5.2, 4.4], SINEW, 'pst.cut', { cut: true }),
    // the upper half, lifted off and set down beside it
    ell([6, -10, 2], [10, 4.4, 4], BONE, 'pst.lid', { rim: true, bias: -1 }),
    strut([13, 0, 8], [18, 0, 14], 1, BONE, 'pst.vane', { rim: true, bias: -1 }),
    // crates of what came out of it, one still open on a teal glow
    box([10, 9, 3], [4, 3, 3], KHAKI, 'pst.crateA', { rim: true }),
    box([10, 9, 3], [4.2, 0.8, 3.2], AMBER, 'pst.strapA', { bias: -1 }),
    box([17, 5, 2.4], [3, 2.6, 2.4], KHAKI, 'pst.crateB', { rim: true, bias: -1 }),
    box([-2, 12, 2], [4, 2.8, 2], KHAKI, 'pst.crateC', { rim: true }),
    box([-2, 12, 4.2], [3.2, 2, 0.6], TEAL, 'pst.glow', { glow: 3 }),
    // a work lamp on its stand
    strut([-14, -5, 0], [-14, -5, 15], 0.7, ARMOR, 'pst.pole', { rim: true }),
    box([-12.6, -4.4, 16], [2.2, 1.4, 1.4], LAMP, 'pst.lamp', { glow: 3 }),
  ];
  const over = (b: PixelBuffer): void => {
    // the hollow, dark, with a few cut cords left in it
    const c = screenOf([-3.4, 0.6, 5.6], { yaw: 0.22 });
    for (let y = -4; y <= 4; y++)
      for (let x = -12; x <= 12; x++) {
        const u = x - y * 0.4;
        const k = (u / 11.4) ** 2 + ((y - x * 0.08) / 3.1) ** 2;
        if (k > 1) continue;
        const cord = y === 1 && x > -8 && x < 7 && x % 4 !== 0;
        b.set(c.x + x, c.y + y, tn(SINEW, cord ? 4 : y < -1 ? 0 : 1));
      }
  };
  return renderModel(ps, { shadow: [18, 10], under, over, yaw: 0.22 });
}

function buried(): PixelBuffer {
  const under = (b: PixelBuffer): void => {
    // tracks of the crawler that pushed the ground over it
    for (const s of [-3, 3])
      for (let i = 0; i < 22; i++)
        if (i % 3) b.set(M.ax + 6 + i, M.ay + 3 + s + (i >> 2), tn(SOIL, 1));
  };
  const ps: Prim[] = [
    ell([-6, -1, 0], [13, 9, 9], SOIL, 'pbu.moundA', { rim: true }),
    ell([6, -2, 0], [12, 8, 7], SOIL, 'pbu.moundB', { rim: true, bias: -1 }),
    ell([3, 6, 0], [10, 6, 5], SOIL, 'pbu.moundC', { rim: true }),
    ell([-11, 7, 0], [7, 4.6, 4], GLASS, 'pbu.glassA', { rim: true, bias: 1 }),
    ...(
      [
        [-13, -3, 5],
        [-1, 1, 7],
        [14, 1, 4],
        [9, 9, 3],
      ] as const
    ).map(([x, y, z], i) =>
      box([x, y, z], [2, 1.6, 1.4], GLASS, `pbu.rock${i}`, { rim: true, bias: 1 }),
    ),
    // the tip of its vane still out of the ground
    strut([7, -4, 7], [11, -4, 14], 0.9, BONE, 'pbu.vane', { rim: true, bias: -1 }),
    strut([4, -4, 7], [8, -4, 14.4], 0.9, BONE, 'pbu.vane', { rim: true, bias: -1 }),
    // stakes and a rope round it, a warning board
    ...(
      [
        [-19, 5],
        [-8, 15],
        [8, 14],
        [20, 5],
      ] as const
    ).map(([x, y], i) =>
      strut([x, y, 0], [x, y, 6], 0.7, WOOD, `pbu.stake${i}`, { rim: true, bias: 1 }),
    ),
    strut([-19, 5, 5], [-8, 15, 5], 0.35, IVORY, 'pbu.rope0'),
    strut([-8, 15, 5], [8, 14, 5], 0.35, IVORY, 'pbu.rope1'),
    strut([8, 14, 5], [20, 5, 5], 0.35, IVORY, 'pbu.rope2'),
    box([0, 15.2, 8], [3.4, 0.6, 2.4], AMBER, 'pbu.sign', { rim: true }),
  ];
  return renderModel(ps, { shadow: [21, 13], under, yaw: 0 });
}

const PROBE: Readonly<Record<ProbeState, () => PixelBuffer>> = {
  skiff: skiffOver,
  stripped,
  buried,
};
export const probeState = (s: ProbeState): PixelBuffer => PROBE[s]();

// --- story sites --------------------------------------------------------------------------------------------------
function surveyTeam(): PixelBuffer {
  const ps: Prim[] = [
    // spears of glass standing round the camp
    ...(
      [
        [-18, -7, 15],
        [-12, -11, 21],
        [15, -9, 18],
        [20, -2, 12],
      ] as const
    ).map(([x, y, h], i) =>
      strut([x, y, 0], [x + (i % 2 ? 3 : -2), y, h], 2.2, GLASS, `sv.glass${i}`, { rim: true }),
    ),
    // two ridge tents
    box([-6, -2, 3], [5, 4, 3], ORANGE, 'sv.tentA', { rim: true, round: 2.4 }),
    box([6, 3, 2.6], [4.4, 3.6, 2.6], KHAKI, 'sv.tentB', { rim: true, round: 2.2 }),
    // the theodolite on its three legs
    ...[0, 2.1, 4.2].map((a, i) =>
      strut(
        [-14 + Math.cos(a) * 3, 9 + Math.sin(a) * 3, 0],
        [-14, 9, 8],
        0.5,
        ARMOR,
        `sv.tri${i}`,
        { rim: true },
      ),
    ),
    box([-14, 9, 9.4], [1.8, 1.2, 1.2], AMBER, 'sv.scope', { rim: true }),
    // the strobe mast
    strut([1, 11, 0], [1, 11, 16], 0.7, ARMOR, 'sv.mast', { rim: true }),
    ell([1, 11, 17.4], [1.7, 1.7, 1.7], ALERT, 'sv.strobe', { glow: 2 }),
    box([13, 11, 1.6], [2.6, 2, 1.6], KHAKI, 'sv.crate', { rim: true }),
  ];
  const at = screenOf([1, 11, 17.4], { yaw: 0 });
  return renderModel(ps, {
    shadow: [20, 13],
    yaw: 0,
    over: (b) => {
      for (const [dx, dy] of [
        [-5, 0],
        [5, 0],
        [0, -5],
        [-4, -4],
        [4, -4],
      ] as const)
        b.set(at.x + dx, at.y + dy, tn(ALERT, 1));
    },
  });
}

/** Furrows opened across the hex, their lips catching the light. */
function furrows(b: PixelBuffer): void {
  planDisc(b, M.ax, M.ay, 25, 25, (x, y) => {
    const u = x - M.ax + (y - M.ay) * 1.5 + 200;
    const k = Math.floor(u) % 7;
    if (hash(x >> 1, y >> 1, 41) < 0.08) return tn(SOIL, 3);
    return k === 0 ? tn(SOIL, 0) : k === 1 ? tn(SOIL, 0) : k === 2 ? tn(SOIL, 4) : tn(SOIL, 2);
  });
}

function ploughSite(): PixelBuffer {
  const ps: Prim[] = [
    ell([0, 0, 31], [13, 11, 5], PEARL, 'plm.hull', { rim: true }),
    ell([0, 0, 28], [12, 10, 4], VIOLET, 'plm.under'),
    box([0, 10, 30], [6, 3, 2.4], PEARL, 'plm.brow', { rim: true, round: 1 }),
    box([0, 13, 29.4], [4.6, 0.6, 0.7], TEAL, 'plm.eye', { glow: 4 }),
    strut([0, -5, 34], [0, -2, 43], 2.6, PEARL, 'plm.mortar', { rim: true }),
    ell([0, -2, 44], [3, 3, 1.4], VIOLET, 'plm.ring'),
    strut([0, 0, 26], [1, 3, 9], 1, VIOLET, 'plm.spar'),
    strut([1, 3, 10], [3, 9, 1], 1.7, PEARL, 'plm.share', { rim: true }),
    ...[-4, -1.4, 1.4, 4].map((x, i) =>
      strut([x, 11, 28], [x, 13, 20], 0.6, PEARL, `plm.tine${i}`, { bias: -1 }),
    ),
  ];
  const leg = (a: number, i: number): void => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const knee: V3 = [c * 23, s * 23, 37];
    const foot: V3 = [c * 20, s * 20, 1.6];
    ps.push(
      strut([c * 8, s * 8, 31], knee, 1.9, PEARL, `plm.thigh${i}`, { rim: true }),
      strut(knee, foot, 1.9, PEARL, `plm.shin${i}`, { rim: true }),
      strut([knee[0] * 0.98, knee[1] + 2, 33], [foot[0], foot[1] + 2, 8], 0.5, TEAL, `plm.s${i}`, {
        glow: 3,
      }),
      ell(knee, [2.6, 2.6, 2.6], VIOLET, `plm.knee${i}`),
      strut(knee, [c * 26, s * 26, 44], 1.2, PEARL, `plm.fin${i}`, { rim: true }),
      ell(foot, [4, 4, 1.6], PEARL, `plm.foot${i}`, { rim: true, bias: -1 }),
    );
  };
  [0.5, Math.PI - 0.5, -Math.PI / 2 - 0.35].forEach(leg);
  return renderModel(ps, { under: furrows, yaw: 0.12 });
}

function ploughDown(): PixelBuffer {
  const ps: Prim[] = [
    ell([-1, -1, 5], [14, 11, 5.4], PEARL, 'pld.hull', { rim: true }),
    ell([0, 1, 3], [13, 11, 4], VIOLET, 'pld.under'),
    ell([1, 2, 10], [5, 4, 2.4], EMBER, 'pld.heart', { glow: 1 }),
    strut([-6, -6, 8], [-13, -9, 13], 2.6, PEARL, 'pld.mortar', { rim: true }),
    // legs in pieces, one still standing on nothing
    strut([14, 10, 2], [23, 2, 2], 1.9, PEARL, 'pld.shinA', { rim: true }),
    strut([-18, 11, 1.6], [-7, 14, 1.6], 1.9, PEARL, 'pld.shinB', { rim: true }),
    ell([-19, 11, 2], [2.6, 2.6, 2.4], VIOLET, 'pld.kneeB'),
    strut([19, -8, 0], [22, -9, 17], 1.9, PEARL, 'pld.shinC', { rim: true, bias: -1 }),
    ell([22, -9, 18], [1.8, 1.8, 1.4], EMBER, 'pld.stump', { glow: 2 }),
  ];
  return renderModel(ps, {
    under: furrows,
    shadow: [19, 13],
    yaw: 0,
    over: (b) => {
      // smoke going straight up
      for (let i = 0; i < 20; i++) {
        const x = M.ax + 1 + Math.round(Math.sin(i / 4) * 1.6);
        const y = M.ay - 12 - i;
        const w = i < 6 ? 1 : 2;
        for (let k = 0; k < w; k++) if ((i + k) % 5) b.set(x + k, y, tn(GUN, i < 10 ? 2 : 3));
      }
    },
  });
}

const SITES: Readonly<Record<ActTwoSite, () => PixelBuffer>> = {
  survey_team: surveyTeam,
  plough: ploughSite,
  plough_down: ploughDown,
};
export const actTwoSite = (id: ActTwoSite): PixelBuffer => SITES[id]();

// --- the Long Convoy ----------------------------------------------------------------------------------------------
/** A crawler: a cab and a tarped bed on tracks, nose toward -x (west), centred on its tile point. */
export function crawler(
  name: string,
  t: V3,
  yaw: number,
  o: { lamps: boolean; tarp: boolean },
): Prim[] {
  return place(
    [
      box([0, 2.6, 1.4], [6.4, 0.9, 1.4], GUN, `${name}.trackA`, { round: 0.8, rim: true }),
      box([0, -2.6, 1.4], [6.4, 0.9, 1.4], GUN, `${name}.trackB`, { round: 0.8 }),
      box([0, 0, 2.8], [6, 3, 1], ARMOR, `${name}.bed`, { rim: true }),
      box([-4, 0, 5], [2, 2.7, 2], ARMOR, `${name}.cab`, { rim: true, round: 0.6 }),
      box([-5.8, 0, 5.4], [0.5, 2.1, 0.9], VISOR, `${name}.glass`, { glow: 2 }),
      ...(o.tarp
        ? [
            box([2, 0, 5.4], [3.8, 2.8, 2.4], ORANGE, `${name}.tarp`, { rim: true, round: 1.4 }),
            box([2, 0, 5.4], [0.5, 2.9, 2.5], IVORY, `${name}.band`, { round: 1.4, bias: -1 }),
          ]
        : [box([2, 0, 4], [3.6, 2.5, 0.4], KHAKI, `${name}.floor`)]),
      ...(o.lamps
        ? [
            ell([-6.8, 1.9, 3.4], [0.7, 0.7, 0.7], LAMP, `${name}.lampA`, { glow: 3 }),
            ell([-6.8, -1.9, 3.4], [0.7, 0.7, 0.7], LAMP, `${name}.lampB`, { glow: 3 }),
          ]
        : []),
    ],
    yaw,
    t,
  );
}

/** The escort: a trooper beside the column. */
const trooper = (x: number, y: number, name: string): Prim[] => [
  box([x, y, 2], [0.9, 0.7, 2], ARMOR, `${name}.legs`),
  box([x, y, 4.8], [1.3, 0.9, 1.2], ACCENT, `${name}.body`, { rim: true }),
  ell([x, y, 7], [0.9, 0.9, 0.9], ARMOR, `${name}.head`, { rim: true }),
];

function dust(b: PixelBuffer, frame: number, west: boolean): void {
  const s = west ? 1 : -1;
  for (let i = 0; i < 26; i++) {
    const x = M.ax + s * (17 + hash(i, frame, 91) * 12);
    const y = M.ay + 2 - hash(i, frame, 92) * 8;
    b.set(Math.round(x), Math.round(y), tn(SOIL, hash(i, 3, 93) < 0.5 ? 4 : 5));
  }
}

const badgeRows: Readonly<Record<'halt' | 'fight', readonly string[]>> = {
  halt: ['aa.aa', 'aa.aa', 'aa.aa', 'aa.aa', 'aa.aa'],
  fight: ['..a..', '..a..', '..a..', '.....', '..a..'],
};

/** A small sign over the column, on a dark plate, so its state never rides on motion or colour alone. */
function sign(b: PixelBuffer, kind: 'halt' | 'fight'): void {
  const x0 = M.ax - 4;
  const y0 = M.ay - 27;
  const ramp = kind === 'halt' ? AMBER : ALERT;
  b.rect(x0 - 1, y0 - 1, 11, 11, OUTLINE);
  b.rect(x0, y0, 9, 9, tn(ramp, 0));
  badgeRows[kind].forEach((r, y) =>
    [...r].forEach((c, x) => {
      if (c === 'a') b.set(x0 + 2 + x, y0 + 2 + y, tn(ramp, 2));
    }),
  );
}

export function convoyModel(look: ConvoyLook, frame = 0, west = false): PixelBuffer {
  if (look === 'arrived') {
    // drawn up round a mast, beds empty, tents going up
    const ps = [
      ...crawler('cvA', [-13, -4, 0], 0.5, { lamps: false, tarp: false }),
      ...crawler('cvB', [13, -5, 0], 2.6, { lamps: false, tarp: false }),
      box([-7, 8, 2.6], [4.4, 3.4, 2.6], ORANGE, 'cv.tentA', { rim: true, round: 2.2 }),
      box([8, 9, 2.6], [4.4, 3.4, 2.6], IVORY, 'cv.tentB', { rim: true, round: 2.2, bias: -1 }),
      strut([0, 0, 0], [0, 0, 26], 0.8, ARMOR, 'cv.mast', { rim: true }),
      box([4, 0, 23], [3.6, 0.4, 2.2], ACCENT, 'cv.flag', { rim: true }),
      ell([0, 0, 27], [1.2, 1.2, 1.2], GREEN, 'cv.light', { glow: 4 }),
      ...trooper(1, 13, 'cvT'),
    ];
    return renderModel(ps, { shadow: [19, 12], yaw: 0 });
  }
  const rolling = look === 'moving';
  const parked = look === 'ready';
  const bob = (i: number): number => (rolling && (frame + i) % 2 ? 0.8 : 0);
  // three in line, the lead slewed across the road when they are stopped by fire
  const nose = west ? 0 : Math.PI;
  const s = west ? 1 : -1;
  const ps: Prim[] = [
    ...crawler('cv0', [-15 * s, 1, bob(0)], nose + (look === 'ambushed' ? 0.7 : 0.05), {
      lamps: !parked,
      tarp: true,
    }),
    ...crawler('cv1', [0, -1, bob(1)], nose, { lamps: !parked, tarp: true }),
    ...crawler('cv2', [15 * s, 1, bob(2)], nose - (look === 'ambushed' ? 0.5 : 0.05), {
      lamps: !parked,
      tarp: true,
    }),
    ...trooper(-7 * s, 8, 'cvT0'),
    ...trooper(7 * s, 9, 'cvT1'),
  ];
  return renderModel(ps, {
    shadow: [23, 8],
    yaw: 0,
    under: (b) => {
      if (rolling) dust(b, frame, west);
    },
    over: (b) => {
      if (look === 'halted') sign(b, 'halt');
      if (look !== 'ambushed') return;
      sign(b, 'fight');
      for (const [x, y] of [
        [-22, 6],
        [20, -8],
        [4, 12],
      ] as const) {
        // shell bursts round it
        b.set(M.ax + x, M.ay + y, tn(FLASH, 3));
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const)
          b.set(M.ax + x + dx, M.ay + y + dy, tn(EMBER, 3));
        for (const [dx, dy] of [
          [2, 2],
          [-2, -2],
          [2, -2],
          [-2, 2],
          [3, 0],
          [-3, 0],
        ] as const)
          b.set(M.ax + x + dx, M.ay + y + dy, tn(EMBER, 2));
      }
    },
  });
}

/** One arm of a route option, from the hex centre to edge `dir`. The two lanes run side by side across any seam. */
export function convoyLane(route: ConvoyRoute, dir: number): PixelBuffer {
  const b = new PixelBuffer(D.w, D.h);
  const n = edgeNormal(dir);
  // the lane's side is the same seen from either hex: the normal's own half of the compass decides it
  const flip = dir % 6 < 3 ? 1 : -1;
  const side = (route === 'river' ? 1 : -1) * 3.6;
  for (let y = 0; y < D.h; y++)
    for (let x = 0; x < D.w; x++) {
      const px = x + 0.5 - D.ax;
      const py = (y + 0.5 - D.ay) / SQ;
      const along = px * n.x + py * n.y;
      const off = (px * -n.y + py * n.x) * flip - side;
      if (along < 0 || along > AP + 1.5) continue;
      const u = AP + 1.5 - along;
      if (route === 'river') {
        // beads of water
        const k = ((u + 3) % 6) - 3;
        if (k * k + off * off < 3.4) b.set(x, y, tn(VISOR, 3));
      } else if (Math.abs(off) < 1.7 && u % 7 >= 1 && u % 7 < 6) b.set(x, y, tn(AMBER, 2));
    }
  outline(b, OUTLINE);
  return b;
}
