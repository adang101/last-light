/**
 * K3: what the crew do when there is more to do than walk and work (bible: M4k part 1, a livelier crew): picked up and
 * dangling, dropped, running, turning, climbing, fighting a fire, patching a hull breach, being hurt and carried, glad for
 * a moment, and a second way of working for every kind of room.
 *
 * Every motion is the same figure as `colonistFrame` (ship/colonist.ts), so it works for every face, build and outfit the
 * generator makes. A motion is a strip of MOTION_W x MOTION_H frames, feet at (MOTION_FOOT), facing right; the scene
 * flips it. Strips are painted one at a time when first needed (~25 ms a frame): paint `CREW_READY` for the crew
 * aboard in slices when the ship opens and the rest on demand. With reduced motion the frame `still` is shown. DOM-free.
 */
import { PixelBuffer } from '../buffer';
import {
  ALERT,
  AMBER,
  ARMOR,
  CRATE,
  FLASH,
  GREEN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  ROCK,
  RUST,
  SCREEN,
  SUIT,
  VISOR,
  WOOD,
  type Ramp,
} from '../palette';
import {
  I3,
  add,
  alongZ,
  len,
  mm,
  mul,
  mv,
  rotX,
  rotY,
  rotZ,
  sub,
  type Decal,
  type M3,
  type Prim,
  type V3,
} from '../rig';
import { hash } from '../tiles';
import { colonistBody, shootColonist, type ColonistLook, type ColonistStance } from './colonist';

export const MOTION_W = 80;
export const MOTION_H = 88;
/** Where the feet stand in a frame. */
export const MOTION_FOOT = { x: 40, y: 86 } as const;
/** Where the hand (or the pointer) holds somebody who dangles. */
export const DANGLE_GRIP = { x: 41, y: 17 } as const;

export interface MotionDef {
  frames: number;
  ms: number;
  cycles: boolean;
  /** The frame shown with reduced motion. */
  still: number;
}

export const CREW_MOTIONS = {
  /** Held by both hands from above, legs swinging. */
  dangle: { frames: 4, ms: 150, cycles: true, still: 0 },
  /** Let go: arms up, knees coming under. */
  fall: { frames: 2, ms: 90, cycles: true, still: 0 },
  /** Down on the deck: deep, half up, dusting off. */
  land: { frames: 3, ms: 100, cycles: false, still: 2 },
  run: { frames: 6, ms: 80, cycles: true, still: 0 },
  /** Play 0, 1, flip the sprite, then 1, 0. */
  turn: { frames: 2, ms: 55, cycles: false, still: 1 },
  /** Up a ladder, their back to us (the lift shaft). */
  climb: { frames: 4, ms: 130, cycles: true, still: 0 },
  /** Standing in the lift, a hand on the rail. */
  ride: { frames: 2, ms: 600, cycles: true, still: 0 },
  /** Fighting a fire: the foam comes out at FOAM_AT (`motionFx.foam`). */
  douse: { frames: 4, ms: 110, cycles: true, still: 0 },
  /** At a hull breach: a plate held up with one hand, welded with the other. */
  patch: { frames: 4, ms: 100, cycles: true, still: 1 },
  /** Just hit: a stagger. */
  stagger: { frames: 3, ms: 110, cycles: false, still: 1 },
  /** Sitting against nothing much, one hand on the arm that hurts. */
  hurt: { frames: 2, ms: 700, cycles: true, still: 0 },
  /** Out cold on the deck. */
  down: { frames: 1, ms: 0, cycles: false, still: 0 },
  /** A small one: a fist, both feet just off the deck. */
  cheer: { frames: 4, ms: 130, cycles: true, still: 1 },
  // --- second ways of working ------------------------------------------------------------------------------------------
  radio: { frames: 4, ms: 320, cycles: true, still: 0 },
  tend: { frames: 4, ms: 260, cycles: true, still: 0 },
  wrench: { frames: 4, ms: 170, cycles: true, still: 0 },
  stir: { frames: 4, ms: 170, cycles: true, still: 0 },
  hammer: { frames: 4, ms: 130, cycles: true, still: 1 },
  lift: { frames: 4, ms: 240, cycles: true, still: 1 },
  inspect: { frames: 4, ms: 380, cycles: true, still: 0 },
  chart: { frames: 4, ms: 300, cycles: true, still: 0 },
  drill: { frames: 4, ms: 150, cycles: true, still: 0 },
  clean: { frames: 4, ms: 190, cycles: true, still: 0 },
  read: { frames: 4, ms: 520, cycles: true, still: 0 },
  pry: { frames: 4, ms: 200, cycles: true, still: 0 },
  signal: { frames: 4, ms: 220, cycles: true, still: 0 },
  bow: { frames: 2, ms: 1200, cycles: true, still: 0 },
} as const satisfies Record<string, MotionDef>;
export type CrewMotion = keyof typeof CREW_MOTIONS;
export const CREW_MOTION_NAMES = Object.keys(CREW_MOTIONS) as CrewMotion[];

/** Somebody carrying somebody: two looks in one strip (`carriedFrame`). */
export const CARRY: MotionDef = { frames: 4, ms: 140, cycles: true, still: 0 };

/** What the ship should have painted before anybody is touched. */
export const CREW_READY: readonly CrewMotion[] = ['dangle', 'fall', 'land', 'turn', 'run'];

/** The second way of working in each room (the first is `work` in the colonist's own sheet). */
export const SECOND_WORK: Readonly<Record<string, CrewMotion>> = {
  command_bunker: 'radio',
  quarters: 'read',
  mess_hall: 'stir',
  reactor: 'wrench',
  hydroponics: 'tend',
  mine_shaft: 'pry',
  lab: 'inspect',
  storage_depot: 'lift',
  medbay: 'chart',
  shield_array: 'wrench',
  sensor_suite: 'radio',
  barracks: 'drill',
  training_range: 'drill',
  armory: 'clean',
  fabricator: 'hammer',
  foundry: 'hammer',
  point_defense: 'lift',
  chapel: 'bow',
  dampener_core: 'wrench',
  comms_array: 'radio',
  drop_bay: 'signal',
  weapons_deck: 'lift',
  hangar: 'signal',
  rec_deck: 'drill',
};
export const secondWork = (roomType: string | null | undefined): CrewMotion =>
  (roomType ? SECOND_WORK[roomType] : undefined) ?? 'read';

// --- the model ---------------------------------------------------------------------------------------------------------
const deg = (d: number): number => (d * Math.PI) / 180;
const SIDE = rotZ(deg(55));
const PROFILE = rotZ(deg(24));
const BACK = rotZ(deg(-90));
const FWD: V3 = [1, 0, -0.1];

/** Things held have their own parts, clear of the body's. */
let PART = 0;
const parts: Record<string, number> = {};
const part = (n: string): number => (parts[n] ??= 3000 + ++PART);
const solid = (
  shape: Prim['shape'],
  c: V3,
  size: V3,
  ramp: Ramp,
  name: string,
  extra: Partial<Prim> = {},
): Prim => ({
  shape,
  c,
  size,
  rot: I3,
  ramp,
  part: part(name),
  ...extra,
});
const rod = (a: V3, b: V3, r: number, ramp: Ramp, name: string, extra: Partial<Prim> = {}): Prim =>
  solid('cap', mul(add(a, b), 0.5), [r, len(sub(b, a)) / 2, 0], ramp, name, {
    rot: alongZ(sub(b, a)),
    ...extra,
  });

interface Shot {
  stance: ColonistStance;
  yaw?: M3;
  props?: Prim[];
  /** Turns and moves the whole figure (lying down, over a shoulder). */
  root?: { rot: M3; at: V3 };
}

const STAND = { footR: [-0.5, -3.4, 0] as V3, footL: [0.8, 3.4, 0] as V3 };

function shotOf(m: CrewMotion, f: number): Shot {
  const p = f / CREW_MOTIONS[m].frames;
  const s = Math.sin(p * Math.PI * 2);
  const c = Math.cos(p * Math.PI * 2);
  switch (m) {
    case 'dangle':
      return {
        yaw: rotZ(deg(64)),
        stance: {
          footR: [1 - 5 * s, -3.4, 13.5 + 2.4 * Math.max(0, s)],
          footL: [1 + 5 * s, 3.4, 13.5 + 2.4 * Math.max(0, -s)],
          handR: [0.8, -4.2, 61],
          handL: [0.8, 4.2, 61],
          bob: -11,
          knees: FWD,
          toes: 0.6,
          lean: 0.07 * c,
        },
      };
    case 'fall':
      return {
        yaw: SIDE,
        stance: {
          footR: [-2 - f, -3.6, 7 + f * 2],
          footL: [4 + f, 3.6, 9 - f],
          handR: [3, -11, 47 + f * 2],
          handL: [3, 11, 49 - f * 2],
          bob: -5,
          knees: FWD,
          toes: 0.35,
          lean: 0.12,
        },
      };
    case 'land': {
      const down = [11.5, 6, 0.6][f] as number;
      const hands: readonly [V3, V3] =
        f === 0
          ? [
              [9, -5, 5],
              [8, 8, 15],
            ]
          : f === 1
            ? [
                [8, -7, 15],
                [7, 8, 18],
              ]
            : [
                [5, -4, 23 + 1],
                [4.5, 4, 27],
              ];
      return {
        stance: {
          footR: [-2.4, -4.4, 0],
          footL: [2.6, 4.4, 0],
          handR: hands[0],
          handL: hands[1],
          bob: down,
          knees: FWD,
          lean: [0.85, 0.5, 0.1][f] as number,
        },
        props: f === 0 ? dust() : [],
      };
    }
    case 'run': {
      // three beats for each leg: reach, under, push
      const foot = (q: number): { x: number; z: number; t: number } => {
        const a = q * Math.PI * 2;
        const x = Math.cos(a) * 9.5;
        const up = Math.sin(a) < 0 ? -Math.sin(a) * 8.5 : 0;
        return { x: x - 1, z: up, t: x < 0 ? 0.6 : -0.15 };
      };
      const r = foot(p);
      const l = foot(p + 0.5);
      return {
        yaw: rotZ(deg(40)),
        stance: {
          footR: [r.x, -2.8, r.z],
          footL: [l.x, 2.8, l.z],
          handR: [4 - 7.5 * c, -6.4, 27 - 3 * c],
          handL: [4 + 7.5 * c, 6.4, 27 + 3 * c],
          bob: 1.6 - 1.8 * Math.abs(s),
          knees: FWD,
          lean: 0.3,
        },
      };
    }
    case 'turn':
      return {
        yaw: rotZ(deg(f ? 90 : 72)),
        stance: {
          ...STAND,
          footR: [f ? 0 : 1.5, -3.4, f ? 1.2 : 0],
          handR: [1.6, -8, 21.5],
          handL: [1.6, 8, 21.5],
          bob: 0.6,
        },
      };
    case 'climb': {
      const a = f % 2 === 0 ? 0 : 2.2;
      const left = f < 2;
      const hi: V3 = [6.5, 0, 46 + a];
      const lo: V3 = [6.5, 0, 36 + a];
      return {
        yaw: BACK,
        stance: {
          footR: [4, -3.4, left ? 9 - a : a * 0.6],
          footL: [4, 3.4, left ? a * 0.6 : 9 - a],
          handR: [left ? 6.5 : 6.5, -5, (left ? lo : hi)[2]],
          handL: [6.5, 5, (left ? hi : lo)[2]],
          bob: 1.6,
          knees: FWD,
          toes: -0.1,
          lean: 0.08,
        },
      };
    }
    case 'ride':
      return {
        stance: {
          ...STAND,
          handR: [1.5, -8, 21 + f * 0.4],
          handL: [6, 10.5, 27],
          bob: f ? 0.6 : 0,
        },
        props: [
          rod([6, 11.6, 4], [6, 11.6, 27.5], 0.9, HAZARD, 'rail'),
          rod([-8, 11.6, 27.5], [14, 11.6, 27.5], 0.9, HAZARD, 'rail'),
        ],
      };
    case 'douse': {
      const sweep = s * 2.4;
      const nozzle: V3 = [14, 1 + sweep, 27 + s];
      return {
        yaw: PROFILE,
        stance: {
          footR: [-5, -3.6, 0],
          footL: [5.4, 3.6, 0],
          handR: [11, 0.6 + sweep, 27 + s],
          handL: [0.6, 8.4, 20.6],
          bob: 3,
          knees: FWD,
          lean: 0.16,
        },
        props: [
          solid('box', [0.8, 9.2, 13], [3, 3, 6.4], ALERT, 'tank', {
            round: 2.4,
            rim: true,
            hi: 1,
          }),
          solid('box', [0.8, 9.2, 10.6], [3.2, 3.2, 1], IVORY, 'tankband', { round: 2.4, hi: 4 }),
          solid('box', [0.8, 9.2, 20.2], [1.6, 1.4, 1], SUIT, 'valve', { round: 0.4 }),
          rod([2.2, 9.2, 20], [8, 6 + sweep * 0.5, 16.6], 0.9, SUIT, 'hose', { hi: 3 }),
          rod([8, 6 + sweep * 0.5, 16.6], nozzle, 0.9, SUIT, 'hose', { hi: 3 }),
          rod(nozzle, add(nozzle, [4, 0, 0.6]), 1.7, ROCK, 'horn', { hi: 5 }),
        ],
      };
    }
    case 'patch': {
      const at: V3 = [14, 3.4 - (f % 4) * 1.7, 31 + (f === 1 || f === 2 ? 1 : 0)];
      const props: Prim[] = [
        solid('box', [15.4, 1, 38], [0.9, 7.6, 8.4], ROCK, 'plate', { rim: true, hi: 4 }),
        solid('box', [14.4, 1, 44.6], [0.5, 6.4, 0.8], HAZARD, 'tape', { glow: 1 }),
        rod([9.6, at[1] + 0.4, 27], add(at, [-1, 0, 0]), 0.9, SUIT, 'torch', { hi: 3 }),
        solid(
          'ell',
          add(at, [0.4, 0, 0.6]),
          f % 2 ? [2.4, 2.4, 2.4] : [1.6, 1.6, 1.6],
          VISOR,
          'arc',
          { glow: 4, noCast: true },
        ),
      ];
      for (let i = 0; i < 7; i++) {
        const a = hash(i, f, 1) * 6.28;
        const d = 3 + 6 * hash(i, f, 2);
        props.push(
          solid(
            'box',
            add(at, [-1 - 3 * hash(i, f, 3), Math.cos(a) * d, Math.sin(a) * d - 2]),
            [0.55, 0.55, 0.55],
            FLASH,
            'spark',
            { glow: i % 2 ? 3 : 2, noCast: true },
          ),
        );
      }
      return {
        yaw: rotZ(deg(30)),
        stance: {
          footR: [-4.4, -3.6, 0],
          footL: [4.6, 3.6, 0],
          handR: [9.6, at[1] - 0.6, 26.6],
          handL: [13.4, 5.4, 41],
          bob: 2.2,
          knees: FWD,
          lean: 0.1,
        },
        props,
      };
    }
    case 'stagger':
      return {
        stance: {
          footR: [[-1, -6, -4][f] as number, -4, 0],
          footL: [[6, 4, 2][f] as number, 4, f === 0 ? 3 : 0],
          handR: [[10, 4, 2][f] as number, -10, [36, 38, 26][f] as number],
          handL: [[9, 6, 4][f] as number, 10, [32, 40, 27][f] as number],
          bob: [1, 3.4, 1.6][f] as number,
          knees: FWD,
          lean: [-0.32, -0.12, 0.2][f] as number,
        },
      };
    case 'hurt':
      // sat down on the deck: the legs out in front, a hand clamped on the other arm
      return {
        yaw: rotZ(deg(48)),
        stance: {
          footR: [17, -4.4, 0],
          footL: [11, 3.8, 0],
          handR: [5.4, -4, 11.5 + f * 0.4],
          handL: [5.6, -5.2, 14.6 + f * 0.4],
          bob: 19 - f * 0.4,
          knees: [0.2, 0, 1],
          toes: -0.9,
          lean: 0.22 + f * 0.03,
        },
        props: [
          solid('box', [2.2, -7.4, 13.6], [2.2, 2, 1.1], ALERT, 'cut', {
            round: 0.8,
            hi: 1,
            lo: 1,
          }),
        ],
      };
    case 'down':
      return {
        yaw: rotZ(deg(20)),
        stance: {
          footR: [0, -3.8, 0],
          footL: [3, 3.4, 0],
          handR: [6, -9, 31],
          handL: [2, 10, 24],
          bob: 0,
          knees: FWD,
          toes: 0.7,
        },
        root: { rot: mm(rotY(deg(-90)), I3), at: [22, 0, 4.4] },
      };
    case 'cheer': {
      const up = [0, 3.4, 4.4, 1][f] as number;
      return {
        yaw: rotZ(deg(66)),
        stance: {
          footR: [-0.6, -3.8, f === 1 || f === 2 ? up * 0.8 : 0],
          footL: [1, 3.8, f === 1 || f === 2 ? up * 0.8 + 1 : 0],
          handR: [3, -9.4, [30, 49, 52, 38][f] as number],
          handL: [4, 7, [24, 27, 28, 25][f] as number],
          bob: f === 0 ? 4 : f === 3 ? 1.6 : -up,
          knees: FWD,
          toes: f === 1 || f === 2 ? 0.5 : 0,
          lean: f === 0 ? 0.24 : -0.08,
        },
      };
    }
    case 'radio': {
      // a hand to the ear, the other pointing something out
      const point = f === 1 || f === 2;
      return {
        yaw: rotZ(deg(40)),
        stance: {
          ...STAND,
          handR: [3.2, -5.4, 42.6],
          handL: point ? [15.6, 3, 37 + (f === 2 ? 1 : 0)] : [7, 5, 25],
          bob: f === 3 ? 0.6 : 0,
          lean: point ? 0.1 : 0.02,
        },
        props: [
          solid('ell', [1.2, -4.8, 43.4], [1.6, 1.2, 1.9], SUIT, 'phone', { hi: 3 }),
          rod([1.2, -4.6, 42], [5, -2, 40.4], 0.45, SUIT, 'mike', { hi: 3 }),
        ],
      };
    }
    case 'tend': {
      // down on one knee, working at something low
      const d = [0, 1.4, 2, 0.8][f] as number;
      return {
        yaw: rotZ(deg(38)),
        stance: {
          footR: [-9, -3.2, 0.6],
          footL: [5, 3.6, 0],
          handR: [12, -2 + d, 11 - d],
          handL: [12.5, 3 - d * 0.5, 13 + d],
          bob: 10.5,
          knees: [1, 0, 0.1],
          lean: 0.42,
        },
        props: [
          rod([12, -2 + d, 11 - d], [15.4, -1 + d, 7 - d], 0.8, HAZARD, 'trowel', { hi: 2 }),
          solid('ell', [15.6, 3, 11], [2.6, 2.2, 2.2], GREEN, 'leaf', { hi: 3, lo: 1 }),
          solid('ell', [14.4, 0.8, 8.4], [2, 2.2, 1.8], GREEN, 'leaf2', { hi: 3, lo: 1 }),
          solid('box', [15.4, 1.6, 3.4], [3.4, 3.4, 3.4], RUST, 'pot', { round: 0.8, rim: true }),
        ],
      };
    }
    case 'wrench': {
      // leaning on a long wrench: up, pull, down, back
      const a = [0.75, 0.35, -0.1, 0.4][f] as number;
      const pivot: V3 = [17, 1, 27];
      const end: V3 = add(pivot, [-Math.cos(a) * 14, 0, Math.sin(a) * 14]);
      return {
        yaw: rotZ(deg(34)),
        stance: {
          footR: [-6, -3.6, 0],
          footL: [4, 3.6, 0],
          handR: add(end, [1.8, -0.8, -Math.sin(a) * 1.8]),
          handL: add(end, [3.4, 0.8, -Math.sin(a) * 3]),
          bob: [1, 2, 4, 2][f] as number,
          knees: FWD,
          lean: [0.12, 0.2, 0.34, 0.22][f] as number,
        },
        props: [
          rod(end, pivot, 1, IVORY, 'wrench', { hi: 4 }),
          solid('ell', pivot, [2.4, 2, 2.4], IVORY, 'jaw', { hi: 4 }),
          solid('box', add(pivot, [1.6, 0, 0]), [1.2, 2.6, 2.6], ORANGE, 'bolt', { round: 0.4 }),
        ],
      };
    }
    case 'stir': {
      const h: V3 = [11 + 1.8 * c, 1.6 + 1.8 * s, 29];
      return {
        stance: { ...STAND, handR: h, handL: [9, 6.6, 23], bob: 0, lean: 0.16 },
        props: [
          rod(h, [11, 1.6, 21], 0.7, WOOD, 'spoon', { hi: 3 }),
          solid('box', [11.4, 2, 19.4], [4.6, 4.6, 3.6], ROCK, 'pot', {
            round: 2.4,
            rim: true,
            hi: 5,
          }),
          solid('ell', [11.4, 2, 23], [3.6, 3.6, 0.7], AMBER, 'stew', { hi: 1 }),
          solid('ell', [11 + s, 2, 34 + f * 1.6], [1.3, 1.3, 1.5], ROCK, 'steam', {
            glow: 4,
            noCast: true,
          }),
        ],
      };
    }
    case 'hammer': {
      // up, down, struck, back
      const hand: V3 = (
        [
          [4, -5, 44],
          [10, -3, 34],
          [13, -2, 26.4],
          [8, -4, 34],
        ] as const
      )[f] as V3;
      const head: V3 = add(
        hand,
        (
          [
            [-4.4, 0, 4.4],
            [4.6, 0.6, 3.4],
            [5.4, 0.6, -0.6],
            [2.4, 0, 5.4],
          ] as const
        )[f] as V3,
      );
      const props = [
        rod(hand, head, 0.8, WOOD, 'haft', { hi: 3 }),
        solid('box', head, [1.7, 2.4, 2], ROCK, 'head2', { round: 0.4, rim: true }),
        solid('box', [17, 2, 20.6], [4.4, 3, 1.7], RUST, 'work', { round: 0.5, hi: 4 }),
        solid('box', [17, 2, 15.4], [3, 2.4, 3.4], HULL, 'anvil', { round: 0.4, hi: 5, bias: 1 }),
      ];
      if (f === 2)
        for (let i = 0; i < 9; i++)
          props.push(
            solid(
              'box',
              [
                17 + 7 * (hash(i, 1, 9) - 0.5),
                2 + 9 * (hash(i, 2, 9) - 0.5),
                24 + 8 * hash(i, 3, 9),
              ],
              [0.6, 0.6, 0.6],
              FLASH,
              'spark',
              { glow: i % 2 ? 3 : 2, noCast: true },
            ),
          );
      return {
        yaw: rotZ(deg(36)),
        stance: {
          footR: [-5, -3.8, 0],
          footL: [5, 3.8, 0],
          handR: hand,
          handL: [12, 4.6, 23],
          bob: f === 2 ? 2.6 : 1.2,
          knees: FWD,
          lean: [-0.06, 0.14, 0.32, 0.12][f] as number,
        },
        props,
      };
    }
    case 'lift': {
      // a crate off the deck, up against the chest, and down again
      const k = [0, 0.5, 1, 0.5][f] as number;
      const z = 6 + 21 * k;
      const x = 13 - 2.6 * k;
      return {
        yaw: rotZ(deg(40)),
        stance: {
          footR: [-3, -4.6, 0],
          footL: [2.6, 4.6, 0],
          handR: [x, -5.8, z - 1],
          handL: [x, 5.8, z - 1],
          bob: 12 * (1 - k) + 1,
          knees: FWD,
          lean: 0.62 - 0.6 * k,
        },
        props: [
          solid('box', [x + 1, 0, z], [4.6, 5.4, 4.6], CRATE, 'crate', { round: 0.4, rim: true }),
          solid('box', [x + 1, 0, z + 2.4], [4.9, 5.7, 0.7], CRATE, 'crateband', {
            lo: 1,
            bias: -1,
          }),
          solid('box', [x + 5.8, 0, z - 0.6], [0.3, 2, 1.4], HAZARD, 'label', { glow: 1 }),
        ],
      };
    }
    case 'inspect': {
      // a vial held up to the light, turned, and written down
      const up = f < 3;
      const h: V3 = up ? [13.4, 2 + (f === 1 ? 1.2 : 0), 39.5 + (f === 2 ? 1 : 0)] : [9, 4, 32];
      return {
        stance: {
          ...STAND,
          handR: up ? [6.4, -4.6, 26] : [8.6, -0.6, 30],
          handL: h,
          bob: 0,
          lean: up ? -0.05 : 0.16,
        },
        props: [
          rod(add(h, [0.6, 0, 0.6]), add(h, [1, 0, 5.8]), 1.15, SCREEN, 'vial', { hi: 3, lo: 2 }),
          solid('ell', add(h, [0.8, 0, 2.6]), [1.25, 1.25, 1.6], ORANGE, 'sample', {
            hi: 4,
            lo: 3,
          }),
          solid('box', up ? [8, -4, 27.4] : [10.4, -0.4, 30.8], [2.4, 2.8, 0.4], IVORY, 'pad', {
            hi: 5,
            rot: rotY(-0.6),
          }),
        ],
      };
    }
    case 'chart': {
      const w = f % 2 ? 0.9 : -0.6;
      return {
        stance: {
          ...STAND,
          handR: [9.6, -0.4 + w, 32.6 + (f > 1 ? -1.4 : 0)],
          handL: [8.4, 4.4, 28.6],
          bob: f === 3 ? 0.5 : 0,
          lean: 0.08,
        },
        props: [
          solid('box', [10.4, 2.4, 31.4], [0.5, 3.8, 5], WOOD, 'board', {
            rot: rotY(0.55),
            rim: true,
          }),
          solid('box', [9.8, 2.4, 31.4], [0.4, 3.1, 4.1], IVORY, 'sheet', {
            rot: rotY(0.55),
            hi: 5,
            lo: 4,
          }),
          rod([9.6, -0.4 + w, 33.2], [10, 1.4 + w, 31], 0.45, SUIT, 'pen'),
        ],
      };
    }
    case 'drill': {
      // guard, jab, guard, cross
      const jab = f === 1;
      const cross = f === 3;
      return {
        yaw: rotZ(deg(38)),
        stance: {
          footR: [-5.4, -3.4, 0],
          footL: [4.6, 3.4, 0],
          handR: cross ? [15, -1.6, 37] : [5.6, -4.4, 37],
          handL: jab ? [16.4, 1.6, 38] : [7.8, 3.4, 37.6],
          bob: jab || cross ? 2.6 : 1.4,
          knees: FWD,
          lean: jab ? 0.12 : cross ? 0.2 : 0.06,
        },
      };
    }
    case 'clean': {
      const t = [0, 1, 2, 1][f] as number;
      const a: V3 = [8.4, -11, 26];
      const b: V3 = [8.4, 13, 31];
      const at = (k: number): V3 => add(a, mul(sub(b, a), k));
      const cloth = at(0.5 + t * 0.13);
      return {
        yaw: rotZ(deg(76)),
        stance: { ...STAND, handR: at(0.2), handL: add(cloth, [0.8, 0, 0.6]), bob: 0, lean: 0.14 },
        props: [
          rod(a, at(0.16), 1.9, WOOD, 'gunstock', { hi: 3, rim: true }),
          rod(at(0.14), at(0.62), 1.5, ARMOR, 'gun', { rim: true, lo: 3 }),
          rod(at(0.62), b, 0.7, ARMOR, 'gunbarrel', { lo: 4 }),
          solid('box', add(at(0.36), [0, 0, -2.4]), [0.8, 1, 1.8], ARMOR, 'gunmag', { lo: 2 }),
          solid('box', cloth, [2, 2, 1.9], LAMP, 'cloth', { round: 0.8, hi: 2, lo: 1 }),
        ],
      };
    }
    case 'read':
      return {
        stance: {
          ...STAND,
          handR: f === 2 ? [9.4, 0, 33.4] : [9, -3.4, 30],
          handL: [9, 3.6, 30],
          bob: f === 1 ? 0.5 : 0,
          lean: 0.06,
        },
        props: [
          solid('box', [10.6, -1.9, 32.2], [0.5, 2.1, 3.2], RUST, 'coverR', {
            rot: mm(rotY(0.5), rotZ(0.28)),
            hi: 4,
          }),
          solid('box', [10.6, 1.9, 32.2], [0.5, 2.1, 3.2], RUST, 'coverL', {
            rot: mm(rotY(0.5), rotZ(-0.28)),
            hi: 4,
          }),
          solid('box', [10, -1.8, 32.3], [0.4, 1.7, 2.6], IVORY, 'page', {
            rot: mm(rotY(0.5), rotZ(0.28)),
            hi: 5,
            lo: 4,
          }),
          solid('box', [10, 1.8, 32.3], [0.4, 1.7, 2.6], IVORY, 'page', {
            rot: mm(rotY(0.5), rotZ(-0.28)),
            hi: 5,
            lo: 4,
          }),
        ],
      };
    case 'pry': {
      const a = [0.9, 0.65, 0.35, 0.65][f] as number;
      const foot: V3 = [15, 1, 8];
      const top: V3 = add(foot, [-Math.cos(a) * 20, 0, Math.sin(a) * 20]);
      const at = (k: number): V3 => add(foot, mul(sub(top, foot), k));
      return {
        yaw: rotZ(deg(34)),
        stance: {
          footR: [-7.4, -3.8, 0],
          footL: [1, 3.8, 0],
          handR: at(0.95),
          handL: at(0.66),
          bob: [2, 3.6, 6.6, 3.6][f] as number,
          knees: FWD,
          lean: [0.2, 0.3, 0.42, 0.3][f] as number,
        },
        props: [
          rod(foot, top, 0.95, HAZARD, 'bar', { hi: 2 }),
          solid('box', [18.4, 1, 5.4 + (0.9 - a) * 4], [4.8, 4.6, 4.2], RUST, 'scrap', {
            round: 0.6,
            rim: true,
            rot: rotY((0.9 - a) * -0.5),
          }),
          solid('box', [16.6, -3.6, 3], [2.6, 2, 2.8], ROCK, 'scrap2', { round: 0.4 }),
        ],
      };
    }
    case 'signal': {
      // two lit wands, for somebody backing a boat into a cradle: out, up, crossed overhead, up
      const y = [13, 10.4, 6.4, 9][f] as number;
      const z = [40, 44.5, 47.5, 46][f] as number;
      const out = [7, 3.6, -5, 0.6][f] as number;
      const up = [3, 6.4, 6.4, 7.4][f] as number;
      const hr: V3 = [3 + f * 0.3, -y, z];
      const hl: V3 = [3 + f * 0.3, y, z];
      return {
        yaw: rotZ(deg(76)),
        stance: { ...STAND, handR: hr, handL: hl, bob: [0.5, 0.2, 0, 0.2][f] as number },
        props: [
          rod(hr, add(hr, [0.4, -out, up]), 1.1, ORANGE, 'wandR', { glow: 4 }),
          rod(hl, add(hl, [0.4, out, up]), 1.1, ORANGE, 'wandL', { glow: 4 }),
        ],
      };
    }
    case 'bow':
      return {
        stance: {
          ...STAND,
          handR: [5.6, -0.8, 27],
          handL: [5.6, 0.8, 27],
          bob: f * 0.5,
          lean: 0.16 + f * 0.05,
        },
      };
  }
}

function dust(): Prim[] {
  return Array.from({ length: 8 }, (_, i) => {
    const e = i < 4 ? -1 : 1;
    return solid(
      'ell',
      [2 + 2 * hash(i, 1, 4), e * (8 + 3 * (i % 4)), 1.4 + 1.6 * hash(i, 2, 4)],
      [1.4 + hash(i, 3, 4), 1.6, 1.3],
      ROCK,
      `dust${i % 3}`,
      { glow: 3 + (i % 2), noCast: true },
    );
  });
}

const settle = (
  m: { prims: Prim[]; decals: Decal[] },
  r?: Shot['root'],
): { prims: Prim[]; decals: Decal[] } =>
  r
    ? {
        prims: m.prims.map((q) => ({ ...q, c: add(r.at, mv(r.rot, q.c)), rot: mm(r.rot, q.rot) })),
        decals: m.decals.map((d) => ({ ...d, at: add(r.at, mv(r.rot, d.at)), n: mv(r.rot, d.n) })),
      }
    : m;

/** One frame of a motion for one person. */
export function crewFrame(l: ColonistLook, m: CrewMotion, frame: number): PixelBuffer {
  const shot = shotOf(m, frame % CREW_MOTIONS[m].frames);
  const body = settle(colonistBody(l, shot.stance), shot.root);
  return shootColonist(
    { prims: [...body.prims, ...(shot.props ?? [])], decals: body.decals },
    MOTION_W,
    MOTION_H,
    shot.yaw ?? SIDE,
  );
}

/** One frame of somebody (`l`) carrying somebody else (`who`) over a shoulder, walking right. */
export function carriedFrame(l: ColonistLook, who: ColonistLook, frame: number): PixelBuffer {
  const f = frame % CARRY.frames;
  const s = [1, 0, -1, 0][f] as number;
  const bob = 2.4 - (s === 0 ? 1 : 0);
  const bearer = colonistBody(l, {
    footR: [s * 5.4, -3.2, s === 0 && f === 1 ? 1.8 : 0],
    footL: [-s * 5.4, 3.2, s === 0 && f === 3 ? 1.8 : 0],
    handR: [2 - s * 3.6, -8, 22],
    handL: [8.6, 6.4, 35 - bob],
    bob,
    knees: FWD,
    lean: 0.2,
  });
  // face down over the near shoulder: hips on it, the head hanging behind, the legs in front
  const limp = colonistBody(who, {
    footR: [-4.6 + s * 0.5, -3, 1.6],
    footL: [-3.4 - s * 0.5, 3, 1.6],
    handR: [9 + s * 0.8, -5.4, 47],
    handL: [8 - s * 0.8, 5.4, 48],
    bob: 0,
    knees: FWD,
    toes: 0.6,
    lean: 0.55,
  });
  const over = settle(limp, { rot: mm(rotX(deg(0)), rotY(deg(-112))), at: [21, 5.4, 47.4 - bob] });
  const body = over.prims.map((q) => ({ ...q, part: q.part + 500 }));
  return shootColonist(
    { prims: [...bearer.prims, ...body], decals: [...bearer.decals, ...over.decals] },
    MOTION_W,
    MOTION_H,
    rotZ(deg(40)),
  );
}

/** A strip of a motion: frames side by side, MOTION_W apart. */
export function crewStrip(l: ColonistLook, m: CrewMotion): PixelBuffer {
  const n = CREW_MOTIONS[m].frames;
  const b = new PixelBuffer(MOTION_W * n, MOTION_H);
  for (let i = 0; i < n; i++) b.blit(crewFrame(l, m, i), i * MOTION_W, 0);
  return b;
}
export function carriedStrip(l: ColonistLook, who: ColonistLook): PixelBuffer {
  const b = new PixelBuffer(MOTION_W * CARRY.frames, MOTION_H);
  for (let i = 0; i < CARRY.frames; i++) b.blit(carriedFrame(l, who, i), i * MOTION_W, 0);
  return b;
}

/** Which frame shows `ms` into a motion; a motion that plays once stays on its last frame. */
export function motionFrame(m: CrewMotion | 'carry', ms: number, reduced = false): number {
  const d: MotionDef = m === 'carry' ? CARRY : CREW_MOTIONS[m];
  if (reduced || d.ms === 0) return d.still;
  const i = Math.max(0, Math.floor(ms / d.ms));
  return d.cycles ? i % d.frames : Math.min(d.frames - 1, i);
}

// --- what comes out of the extinguisher -------------------------------------------------------------------------------------
/** Foam from the nozzle, travelling right: put (0, 24) at `FOAM_AT` in the crew frame. Four frames, 80 ms, still 1. */
export const FOAM = { w: 72, h: 48, frames: 4, ms: 80, still: 1 } as const;
export const FOAM_AT = { x: 58, y: 62 } as const;
export function foam(frame: number): PixelBuffer {
  const b = new PixelBuffer(FOAM.w, FOAM.h);
  for (let i = 0; i < 46; i++) {
    const k = (hash(i, 1, 40) + frame / FOAM.frames) % 1;
    const a = (hash(i, 2, 40) - 0.5) * 0.62;
    const d = k * 64;
    const x = Math.round(Math.cos(a) * d);
    const y = Math.round(24 + Math.sin(a) * d + 9 * k * k);
    const r = 1 + Math.round(k * 4 * (k > 0.85 ? 0.5 : 1));
    for (let v = -r; v <= r; v++)
      for (let u = -r; u <= r; u++) {
        if (u * u + v * v > r * r + 0.5) continue;
        b.set(
          x + u,
          y + v,
          (u + v < -r * 0.3 ? IVORY[5] : u + v < r * 0.8 ? IVORY[4] : IVORY[3]) as number,
        );
      }
  }
  return b;
}
