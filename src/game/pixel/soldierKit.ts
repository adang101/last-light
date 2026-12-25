/**
 * What the Marines of soldier.ts wear and carry: the sculpting helpers, the materials, the class kits, and the
 * weapons, helmets and packs built from them. Everything is sculpted in a local frame (`Frame`: the torso's, the
 * head's, the weapon's) in model units, x forward, y to the soldier's left, z up; 1 unit is 1 px on screen.
 */
import type { Grid } from './buffer';
import { partIds } from './model';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  ASPHALT,
  CHARCOAL,
  DUSTER,
  FLASH,
  GOLD,
  GREEN,
  GUN,
  IVORY,
  KHAKI,
  OLIVE_PLATE,
  ORANGE,
  POUCH,
  RED,
  ROCK,
  RUST,
  SUIT,
  VISOR,
  WOOD,
  type Ramp,
} from './palette';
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
} from './rig';

// --- sculpting ------------------------------------------------------------------------------------------------
/** A part's own axes and origin in model space. */
export interface Frame {
  r: M3;
  o: V3;
}
export const at = (f: Frame, v: V3): V3 => add(mv(f.r, v), f.o);
export const frame = (o: V3, r: M3 = I3): Frame => ({ r, o });
/** A frame inside another. */
export const inside = (f: Frame, o: V3, r: M3 = I3): Frame => ({ r: mm(f.r, r), o: at(f, o) });

const partId = partIds(0);
export const part = partId;

type Extra = Partial<Omit<Prim, 'shape' | 'c' | 'size' | 'ramp' | 'part'>>;

/** Collects primitives and decals; every call takes the frame it is sculpted in. */
export class Sculpt {
  readonly prims: Prim[] = [];
  readonly decals: Decal[] = [];

  box(f: Frame, c: V3, size: V3, ramp: Ramp, name: string, x: Extra = {}): void {
    this.prims.push({
      shape: 'box',
      size,
      ramp,
      part: part(name),
      round: Math.min(size[0], size[1], size[2]) * 0.45,
      ...x,
      c: at(f, c),
      rot: mm(f.r, x.rot ?? I3),
    });
  }

  ell(f: Frame, c: V3, size: V3, ramp: Ramp, name: string, x: Extra = {}): void {
    this.prims.push({
      shape: 'ell',
      size,
      ramp,
      part: part(name),
      ...x,
      c: at(f, c),
      rot: mm(f.r, x.rot ?? I3),
    });
  }

  /** A capsule between two points. */
  cap(f: Frame, a: V3, b: V3, r: number, ramp: Ramp, name: string, x: Extra = {}): void {
    const [p, q] = [at(f, a), at(f, b)];
    this.prims.push({
      shape: 'cap',
      c: mul(add(p, q), 0.5),
      size: [r, len(sub(q, p)) / 2, 0],
      rot: alongZ(sub(q, p)),
      ramp,
      part: part(name),
      ...x,
    });
  }

  /**
   * An armour plate along a limb: a (tapered) box from `a` to `b`, half widths `w` (along the limb's front) and `d`
   * (across), its front turned to `front`.
   */
  plate(
    a: V3,
    b: V3,
    w: number,
    d: number,
    ramp: Ramp,
    name: string,
    front: V3,
    x: Extra = {},
  ): void {
    const z = sub(b, a);
    // alongZ puts local x along up x z: hand it the side axis so that local x is the front.
    const r = alongZ(z, front);
    this.prims.push({
      shape: 'box',
      c: mul(add(a, b), 0.5),
      size: [d, w, len(z) / 2],
      round: Math.min(w, d) * 0.62,
      ramp,
      part: part(name),
      ...x,
      rot: r,
    });
  }

  /** Scale every primitive from index `i` on about a point. */
  shrink(i: number, o: V3, k: number): void {
    for (let n = i; n < this.prims.length; n++) {
      const q = this.prims[n] as Prim;
      this.prims[n] = {
        ...q,
        c: add(o, mul(sub(q.c, o), k)),
        size: mul(q.size, k),
        ...(q.round === undefined ? {} : { round: q.round * k }),
      };
    }
  }

  decal(f: Frame, p: V3, n: V3, grid: Grid, minFacing = 0.25): void {
    this.decals.push({ at: at(f, p), n: mv(f.r, n), grid, minFacing });
  }
}

// --- materials --------------------------------------------------------------------------------------------------
/** Gun steel: near-black neutral sides under bright edges, so a weapon is a dark bar with a lit line on any plate. */
export const STEEL: Ramp = [
  GUN[0] as number,
  GUN[1] as number,
  ASPHALT[2] as number,
  ASPHALT[4] as number,
  ROCK[4] as number,
  ROCK[5] as number,
];
/** Blackened gun furniture: grips, magazines, stocks. */
export const FURNITURE: Ramp = [
  GUN[0] as number,
  GUN[1] as number,
  ASPHALT[1] as number,
  ASPHALT[3] as number,
  GUN[4] as number,
];
/** Leather and canvas: the pouches, a warm note at the belt. */
export const LEATHER: Ramp = [
  DUSTER[0] as number,
  DUSTER[1] as number,
  DUSTER[3] as number,
  DUSTER[4] as number,
  KHAKI[4] as number,
];
/** M4e: ablative heat-shield material: charred to charcoal, burnt back to rust along every lit edge. */
export const SCORCH: Ramp = [
  SUIT[0] as number,
  SUIT[1] as number,
  CHARCOAL[2] as number,
  RUST[1] as number,
  RUST[3] as number,
];

/** A plate ramp sooted a tone down (its brightest tone lost), so a Cinder's plates read scorched in its own hue. */
export function sootRamp(r: Ramp): Ramp {
  return [r[0] as number, ...r.slice(0, r.length - 1)];
}

// --- the class kits ---------------------------------------------------------------------------------------------
export const SOLDIER_CLASSES = [
  'rifleman',
  'marksman',
  'heavy',
  'engineer',
  'medic',
  'scout',
] as const;
export type SoldierClass = (typeof SOLDIER_CLASSES)[number];

export type HelmetId = 'standard' | 'scout' | 'bucket' | 'brim' | 'dome' | 'utility';
export type PackId = 'standard' | 'slim' | 'ammo' | 'medic' | 'tool' | 'roll';
export type WeaponId = 'rifle' | 'carbine' | 'heavygun' | 'longrifle' | 'smg' | 'shotgun';

export interface MarineKit {
  plate: Ramp;
  accent: Ramp;
  /** Visor and weapon charge-strip glow. */
  visor: Ramp;
  helmet: HelmetId;
  pack: PackId;
  weapon: WeaponId;
  /** Width of hips, torso and shoulders (1 = the Rifleman). */
  bulk: number;
  /** Thickness of arms and legs. */
  limb: number;
  /** Pauldron size (1 = the Rifleman), and its material. */
  pauldron: number;
  shoulder: 'round' | 'slab' | 'cap' | 'odd';
  shoulderRamp: Ramp;
  /** Dark plates that need help on dark ground: their lit edge is two tones up, not one (three when sooted). */
  brightEdge?: boolean;
  /** A small accent plate on the breast. */
  mark?: boolean;
  /** Width of the greaves and boots over the limb's own, and what the class adds to them (soldier.ts `leg`). */
  greave: number;
  legs: 'plain' | 'slim' | 'wide' | 'cuffed' | 'padded' | 'banded';
  /** The knee that carries the accent. */
  knee: Ramp;
  /** The Marksman's long open coat and bandolier. */
  duster?: boolean;
  /** The Scout's neck scarf and its tail. */
  scarf?: boolean;
  /** The Medic's field case, slung at the left hip. */
  medCase?: boolean;
  /** M4e: Cinder drop armour over the class kit (soldier.ts `cinderArmour`). */
  cinder?: boolean;
}

export const MARINE_KITS: Readonly<Record<SoldierClass, MarineKit>> = {
  rifleman: {
    greave: 1,
    legs: 'plain',
    plate: ARMOR,
    accent: ACCENT,
    visor: VISOR,
    helmet: 'standard',
    pack: 'standard',
    weapon: 'rifle',
    bulk: 1,
    limb: 1,
    pauldron: 1,
    shoulder: 'round',
    shoulderRamp: ACCENT,
    mark: true,
    knee: ARMOR,
  },
  scout: {
    greave: 0.88,
    legs: 'slim',
    plate: CHARCOAL,
    accent: GOLD,
    visor: GOLD,
    helmet: 'scout',
    pack: 'slim',
    weapon: 'carbine',
    bulk: 0.84,
    limb: 0.84,
    pauldron: 0.7,
    shoulder: 'odd',
    brightEdge: true,
    shoulderRamp: GOLD,
    mark: true,
    knee: CHARCOAL,
    scarf: true,
  },
  heavy: {
    greave: 1.14,
    legs: 'wide',
    plate: OLIVE_PLATE,
    accent: RED,
    visor: RED,
    helmet: 'bucket',
    pack: 'ammo',
    weapon: 'heavygun',
    bulk: 1.18,
    limb: 1.2,
    pauldron: 1.24,
    shoulder: 'slab',
    shoulderRamp: RED,
    brightEdge: true,
    knee: OLIVE_PLATE,
  },
  marksman: {
    greave: 1,
    legs: 'cuffed',
    plate: ARMOR,
    accent: DUSTER,
    visor: VISOR,
    helmet: 'brim',
    pack: 'roll',
    weapon: 'longrifle',
    bulk: 0.9,
    limb: 0.9,
    pauldron: 0.8,
    shoulder: 'cap',
    shoulderRamp: DUSTER,
    knee: ARMOR,
    duster: true,
  },
  medic: {
    greave: 1,
    legs: 'banded',
    plate: IVORY,
    accent: GREEN,
    visor: GREEN,
    helmet: 'dome',
    pack: 'medic',
    weapon: 'smg',
    bulk: 0.92,
    limb: 0.92,
    pauldron: 0.8,
    shoulder: 'round',
    shoulderRamp: GREEN,
    knee: IVORY,
    medCase: true,
  },
  engineer: {
    greave: 1.02,
    legs: 'padded',
    plate: KHAKI,
    accent: ORANGE,
    visor: ORANGE,
    helmet: 'utility',
    pack: 'tool',
    weapon: 'shotgun',
    bulk: 1,
    limb: 1,
    pauldron: 0.95,
    shoulder: 'cap',
    shoulderRamp: ORANGE,
    mark: true,
    knee: KHAKI,
  },
};

/** The Cinder version of a class kit: the same soldier, sooted, in heavier drop plates. */
export function cinderKit(cls: SoldierClass): MarineKit {
  const k = MARINE_KITS[cls];
  // A bright edge keeps the clean plate's top tone, for the edge and the odd glint only.
  const top = k.brightEdge ? k.plate.slice(-1) : [];
  const plate = [...sootRamp(k.plate), ...top];
  return {
    ...k,
    plate,
    shoulderRamp: k.shoulderRamp === k.plate ? plate : k.shoulderRamp,
    cinder: true,
  };
}

// --- hand-authored decals -----------------------------------------------------------------------------------------
const DARK = SUIT[0] as number;
/** UTSC chevron on the left pauldron, and the squad tally on the right. */
export const G_CHEVRON: Grid = {
  rows: ['h...h', '.h.h.', '..h..'],
  key: { h: ARMOR[5] as number },
};
export const G_TALLY: Grid = { rows: ['a.a.a'], key: { a: AMBER[1] as number } };
/** The medic's green cross (shoulder and helmet), and the big one on the medical pack. */
export const G_CROSS: Grid = { rows: ['.g.', 'ggg', '.g.'], key: { g: IVORY[5] as number } };
export const G_CROSS_HELM: Grid = { rows: ['.g.', 'ggg', '.g.'], key: { g: GREEN[3] as number } };
const G_CROSS_BIG: Grid = {
  rows: ['..g..', '..g..', 'ggggg', '..g..', '..g..'],
  key: { g: GREEN[3] as number },
};
/** Pack vents over a status light. */
const G_VENTS: Grid = {
  rows: ['ddddd', '.....', 'ddddd', '.....', 'ddddd'],
  key: { d: DARK },
};
/** The Heavy's ammo-pack stencil. */
const G_STENCIL: Grid = {
  rows: ['hhh.h', 'h.h.h', 'hhh.h'],
  key: { h: POUCH[3] as number },
};
/** The Cinder flash on the heat shield: a downward ember chevron (the OAST mark). */
export const G_CINDER: Grid = {
  rows: ['e...e', 'ee.ee', '.eee.', '..e..'],
  key: { e: FLASH[1] as number },
};

// --- the weapons --------------------------------------------------------------------------------------------------
export interface WeaponSpec {
  /** Sculpted in weapon space: x down the barrel, the origin at the top of the pistol grip. */
  build(s: Sculpt, f: Frame, glow: Ramp): void;
  /** Support-hand point and muzzle, weapon space. */
  foregrip: V3;
  muzzle: V3;
  /** Idle hold: the grip's place in the torso frame, the barrel's direction, the roll about it. */
  idleAt: V3;
  idleDir: V3;
  roll?: number;
  /** Aim: the grip's place in model space (standing on the aim pose's pelvis), and the head's nudge to the sight. */
  aimAt: V3;
  aimHead: V3;
  bigFlash?: boolean;
}

const G = 'gun';

export const WEAPONS: Readonly<Record<WeaponId, WeaponSpec>> = {
  // A blocky bullpup-lined battle rifle: deep receiver, slab handguard with the charge strip, short heavy muzzle.
  rifle: {
    build: (s, f, glow) => {
      s.box(f, [-7.2, 0, -0.2], [3.4, 1.7, 2.6], FURNITURE, 'gunfur', {
        round: 0.9,
        taper: [0, 0],
      });
      s.box(f, [1.8, 0, 1], [6.4, 2.2, 2.9], STEEL, G, { round: 0.7, rim: true, bias: -1 });
      s.box(f, [12.6, 0, 1.2], [5, 2, 2.4], STEEL, 'guard', { round: 0.6, rim: true, bias: -1 });
      s.box(f, [12.2, 0, -1.2], [3.6, 1.4, 0.9], FURNITURE, 'gunfur', { round: 0.4 });
      s.cap(f, [17, 0, 1.6], [20.5, 0, 1.6], 1.1, STEEL, G, { bias: -1 });
      s.box(f, [21.4, 0, 1.6], [1.6, 1.7, 1.7], STEEL, 'brake', { round: 0.5, rim: true });
      s.box(f, [5.2, 0, -4], [1.9, 1.4, 3], FURNITURE, 'mag', {
        round: 0.5,
        rot: rotY(-0.25),
        rim: true,
      });
      s.box(f, [2.4, 0, 4.9], [3.4, 1.1, 1.2], STEEL, 'optic', { round: 0.5, rim: true });
      s.box(f, [5.9, 0, 5], [0.4, 0.8, 0.8], glow, 'gunglow', { glow: 3 });
      for (const y of [-2, 2])
        s.box(f, [12.6, y, 1.3], [3.6, 0.4, 0.65], glow, 'gunglow', { glow: 3 });
    },
    foregrip: [11.6, 0, -1.4],
    muzzle: [23.4, 0, 1.6],
    idleAt: [7.2, -7, -1.4],
    idleDir: [0.32, 0.86, -0.36],
    aimAt: [7, -6.4, 41.6],
    aimHead: [1.6, -0.8, -0.2],
  },
  // Slim and short, more than half of it suppressor.
  carbine: {
    build: (s, f, glow) => {
      s.box(f, [-5.6, 0, 0.6], [2.8, 0.8, 0.8], FURNITURE, 'gunfur', { round: 0.4 });
      s.box(f, [-8.2, 0, -0.4], [0.9, 1.2, 2.2], FURNITURE, 'gunfur', { round: 0.5 });
      s.box(f, [1.4, 0, 0.8], [5, 1.7, 2.2], STEEL, G, { round: 0.6, rim: true });
      s.cap(f, [8, 0, 1.1], [17, 0, 1.1], 1.75, STEEL, 'guard', { rim: true, bias: 1, hi: 4 });
      s.box(f, [4.2, 0, -3], [1.4, 1.2, 2.6], FURNITURE, 'mag', { round: 0.4, rot: rotY(-0.3) });
      s.box(f, [1.8, 0, 3.8], [1.8, 0.9, 1], STEEL, 'optic', { round: 0.4, rim: true });
      for (const y of [-1.6, 1.6])
        s.box(f, [3, y, 1.2], [1.8, 0.35, 0.5], glow, 'gunglow', { glow: 3 });
    },
    foregrip: [9, 0, -0.6],
    muzzle: [19, 0, 1.1],
    idleAt: [7, -4.6, 0.4],
    idleDir: [0.5, 0.7, -0.5],
    aimAt: [7.4, -6, 42],
    aimHead: [1.6, -0.8, -0.2],
  },
  // A stubby machine pistol: a black body under a fat ringed barrel shroud, a long straight magazine.
  smg: {
    build: (s, f, glow) => {
      s.box(f, [1.4, 0, 1], [6, 2.2, 2.7], FURNITURE, G, { round: 0.7, rim: true });
      s.cap(f, [8, 0, 1.4], [13.4, 0, 1.4], 1.9, STEEL, 'guard', { rim: true, bias: -1 });
      s.box(f, [15.4, 0, 1.4], [1.2, 1.4, 1.4], STEEL, 'brake', { round: 0.4, rim: true });
      s.box(f, [5, 0, -4.4], [1.6, 1.3, 4], FURNITURE, 'mag', { round: 0.4, rim: true });
      s.box(f, [-6.4, 0, 0.8], [2.2, 1.1, 1.8], FURNITURE, 'gunfur', { round: 0.4 });
      for (const y of [-2.1, 2.1])
        s.box(f, [2.4, y, 1.4], [3, 0.35, 0.65], glow, 'gunglow', { glow: 3 });
    },
    foregrip: [10, 0, -0.8],
    muzzle: [17, 0, 1.4],
    idleAt: [7.6, -5.6, -0.4],
    idleDir: [0.4, 0.84, -0.3],
    aimAt: [9, -5.8, 41.8],
    aimHead: [1.6, -0.8, -0.2],
  },
  // Twin fat tubes, an orange pump, a wooden-brown stock.
  shotgun: {
    build: (s, f) => {
      s.box(f, [-7.4, 0, -0.8], [4, 1.6, 2.3], WOOD, 'stock', { round: 0.9, rim: true });
      s.box(f, [1.4, 0, 0.8], [5, 2.1, 2.8], STEEL, G, { round: 0.7, rim: true });
      s.cap(f, [6, 0, 2.1], [19.4, 0, 2.1], 1.6, STEEL, G, { rim: true });
      s.cap(f, [6, 0, -0.7], [16, 0, -0.7], 1.3, STEEL, 'tube', { bias: -1 });
      s.box(f, [11, 0, -0.7], [3.2, 2.1, 1.9], ORANGE, 'pump', { round: 0.7, hi: 3, rim: true });
      s.box(f, [2.4, -2, 0.8], [2.4, 0.5, 0.6], AMBER, 'gunglow', { glow: 1 });
      s.box(f, [2.4, 2, 0.8], [2.4, 0.5, 0.6], AMBER, 'gunglow', { glow: 1 });
    },
    foregrip: [10.6, 0, -1.8],
    muzzle: [21.2, 0, 2.1],
    idleAt: [7.4, -6, 1],
    idleDir: [0.42, 0.84, -0.32],
    aimAt: [7, -6.4, 41.4],
    aimHead: [1.6, -0.8, -0.2],
    bigFlash: true,
  },
  // Longer than its owner's torso and legs: thin barrel, big brake, a scope as long as a forearm.
  longrifle: {
    build: (s, f, glow) => {
      s.box(f, [-8.4, 0, -0.8], [4.4, 1.4, 2.4], WOOD, 'stock', { round: 0.8, rim: true });
      s.box(f, [1.6, 0, 0.8], [5.8, 1.8, 2.3], STEEL, G, { round: 0.6, rim: true });
      s.box(f, [10.8, 0, 0.5], [4.4, 1.6, 1.8], WOOD, 'guard', { round: 0.6, rim: true });
      s.cap(f, [14, 0, 1.4], [25, 0, 1.4], 0.95, STEEL, 'barrel', { rim: true });
      s.box(f, [26.2, 0, 1.4], [1.9, 1.6, 1.6], STEEL, 'brake', { round: 0.4, rim: true });
      s.cap(f, [-1.4, 0, 5], [7, 0, 5], 1.5, STEEL, 'optic', { rim: true });
      s.ell(f, [8.6, 0, 5], [0.7, 1.5, 1.5], glow, 'gunglow', { glow: 3 });
      s.box(f, [4.6, 0, -2.8], [1.5, 1.2, 1.7], FURNITURE, 'mag', { round: 0.4 });
    },
    foregrip: [10, 0, -1.2],
    muzzle: [28.4, 0, 1.4],
    idleAt: [7.6, -4, 0.2],
    idleDir: [0.14, 0.72, 0.68],
    aimAt: [6.4, -6.4, 41.4],
    aimHead: [1.6, -0.8, -0.2],
  },
  // A rotary squad gun on a carry handle, fed by a belt from the pack.
  heavygun: {
    build: (s, f, glow) => {
      s.box(f, [0.4, 0, 0.6], [7, 3.1, 3.7], STEEL, G, { round: 0.9, rim: true });
      s.box(f, [-7.6, 0, 0.4], [1.6, 2.2, 2.6], FURNITURE, 'gunfur', { round: 0.7 });
      for (const [y, z] of [
        [1.5, 2.2],
        [-1.5, 2.2],
        [1.5, -0.6],
        [-1.5, -0.6],
      ] as const)
        s.cap(f, [7, y, z], [20.6, y, z], 1.25, STEEL, `barrel${z}`, { rim: true });
      s.box(f, [11, 0, 0.8], [1.1, 3.3, 3.3], STEEL, 'clamp', { round: 1.2, rim: true });
      s.box(f, [19, 0, 0.8], [1.3, 3.2, 3.2], STEEL, 'clamp', { round: 1.2, rim: true });
      s.cap(f, [-3, 0, 6.6], [6, 0, 6.6], 0.9, FURNITURE, 'handle');
      s.box(f, [6, 0, 5.4], [0.8, 0.8, 1.4], FURNITURE, 'handle');
      s.box(f, [1, 4.2, -2.4], [3.4, 2, 3.4], POUCH, 'ammobox', { round: 0.6, rim: true });
      for (const y of [-2.9, 2.9])
        s.box(f, [2, y, 1.8], [3.6, 0.5, 0.7], glow, 'gunglow', { glow: 3 });
    },
    foregrip: [5.6, 0, 6.6],
    muzzle: [22, 0, 0.8],
    idleAt: [6.4, -8.4, -3.6],
    idleDir: [0.52, 0.84, -0.14],
    aimAt: [6, -8.6, 33.5],
    aimHead: [0.8, -0.4, -0.4],
    bigFlash: true,
  },
};

// --- the helmets --------------------------------------------------------------------------------------------------
export interface FaceState {
  /** Visor tone (3 lit, 2 dim, 4 flare) and the idle glint. */
  visor: number;
  glint: boolean;
}

/** Sculpts a helmet in the head frame (its origin at the middle of the skull, about 6 units from the crown). */
export function helmet(s: Sculpt, h: Frame, kit: MarineKit, p: FaceState): void {
  const PL = kit.plate;
  const AC = kit.accent;
  const VI = kit.visor;
  // Cyan is bright at tone 3; the warmer visors need their top tone to glow, and a white glint over it.
  const top = VI === VISOR ? p.visor : Math.min(VI.length - 1, p.visor + 1);
  const lower = Math.max(1, top - 1);
  const [GL, gl] = VI === VISOR ? [VI, 4] : [FLASH, 3];
  switch (kit.helmet) {
    case 'standard':
      // A broad shell under a low keel, a hard brow over a tall wraparound visor, a jaw guard with two vents.
      s.ell(h, [-0.8, 0, 0.4], [6.2, 5.9, 5.8], PL, 'helmet', { rim: true });
      s.box(h, [-1.6, 0, 5.2], [4.4, 1.5, 1], AC, 'crest', { round: 0.6, rim: true });
      s.box(h, [2.4, 0, -1.4], [3.4, 5.5, 3], SUIT, 'face', { round: 1.4, hi: 1 });
      s.box(h, [3.7, 0, -0.1], [2.8, 5.35, 1.5], VI, 'visor', { round: 1, glow: top });
      s.box(h, [4.6, 0, -2.2], [1.9, 3.8, 0.9], VI, 'visor', { round: 0.5, glow: lower });
      s.box(h, [3.2, 0, 2.6], [2.4, 5.4, 1], PL, 'brow', { round: 0.7, rim: true, rot: rotY(0.3) });
      s.box(h, [4, 0, -5], [2.2, 2.7, 1.7], PL, 'jaw', {
        round: 0.9,
        taper: [0.1, 0.3],
        rim: true,
      });
      for (const y of [-1, 1])
        s.box(h, [1.4, y * 4.8, -3.4], [2.8, 1, 2.2], PL, `cheek${y}`, { round: 0.8, rim: true });
      for (const y of [-1, 1])
        s.ell(h, [-1.6, y * 5.8, -0.4], [2.3, 1, 2.3], AC, `comm${y}`, { rim: true });
      if (p.glint) s.box(h, [6.4, 2.6, 0.5], [0.4, 1.2, 0.6], GL, 'visor', { glow: gl });
      return;
    case 'scout':
      // Narrow and swept back to a fin, with a chevron visor that points down the nose.
      s.ell(h, [-0.8, 0, 0.6], [6, 4.7, 5.6], PL, 'helmet', { rim: true });
      s.box(h, [-5, 0, 3.6], [4.8, 1, 1.7], PL, 'crest', {
        round: 0.6,
        rim: true,
        rot: rotY(0.5),
      });
      s.box(h, [3.2, 0, -1], [2.4, 4, 2.6], SUIT, 'face', { round: 1.1, hi: 1 });
      for (const y of [-1, 1]) {
        s.box(h, [4.4, y * 1.9, 0], [1.5, 2.2, 1], VI, 'visor', {
          round: 0.4,
          rot: rotX(y * 0.42),
          glow: top,
        });
        s.box(h, [1.4, y * 4, -2.6], [2.8, 0.9, 1.8], PL, 'cheek', { round: 0.6, rim: true });
      }
      s.box(h, [4, 0, -4.2], [1.8, 1.9, 1.7], PL, 'jaw', { round: 0.8, rim: true });
      if (p.glint) s.box(h, [6, 1.8, 0.5], [0.4, 0.9, 0.5], GL, 'visor', { glow: gl });
      return;
    case 'bucket':
      // A flat-topped armoured bucket sunk between the shoulders, a T-slit, a flared neck guard.
      s.box(h, [-0.4, 0, 0], [6, 6, 5.4], PL, 'helmet', {
        round: 1.8,
        rim: true,
        taper: [-0.1, -0.12],
      });
      s.box(h, [-1.4, 0, -4.4], [6, 6.8, 1.4], PL, 'jaw', { round: 0.8, rim: true });
      s.box(h, [-0.2, 0, 5.2], [5, 1.7, 0.9], PL, 'crest', { round: 0.4, rim: true });
      s.box(h, [5.1, 0, 0.9], [0.9, 4.9, 1.6], SUIT, 'face', { round: 0.4, hi: 1 });
      s.box(h, [5.1, 0, -2], [1, 1.9, 2.6], SUIT, 'face', { round: 0.4, hi: 1 });
      s.box(h, [5.9, 0, 1], [0.8, 4, 0.85], VI, 'visor', { round: 0.3, glow: top });
      s.box(h, [5.9, 0, -1.6], [0.8, 0.85, 1.9], VI, 'visor', { round: 0.3, glow: lower });
      if (p.glint) s.box(h, [6.6, 2.4, 1.2], [0.4, 0.9, 0.5], GL, 'visor', { glow: gl });
      return;
    case 'brim':
      // A steel helmet with a wide sloping brim, twin goggles in its shade, a respirator with a side canister.
      s.ell(h, [-0.4, 0, 1.4], [5.8, 5.4, 5], PL, 'helmet', { rim: true });
      s.ell(h, [-0.4, 0, 2.6], [9.4, 9.8, 1.1], PL, 'brim', {
        rim: true,
        rot: rotY(-0.1),
        bias: -1,
      });
      s.box(h, [-0.4, 0, 3.8], [5.8, 5.5, 0.7], AC, 'crest', { round: 0.6 });
      s.box(h, [2.4, 0, -1.8], [3, 4.4, 3.4], SUIT, 'face', { round: 1.4, hi: 2 });
      s.box(h, [4.6, 0, -4.8], [2, 2, 1.4], PL, 'jaw', { round: 0.8 });
      s.cap(h, [4.6, -2, -5], [5, -4.4, -5.4], 1.3, STEEL, 'canister', { rim: true });
      for (const y of [-1, 1])
        s.ell(h, [5.4, y * 2.4, -1.4], [1.3, 2.1, 1.9], VI, 'visor', { glow: top });
      if (p.glint) s.ell(h, [6.4, 2.6, -0.8], [0.6, 0.7, 0.7], GL, 'visor', { glow: gl });
      return;
    case 'dome':
      // A big smooth dome: a deep rounded faceplate in a raised ring, a cross on each temple.
      s.ell(h, [-0.6, 0, 0.8], [6.6, 6.2, 6.4], PL, 'helmet', { rim: true });
      s.box(h, [3, 0, -1], [2.6, 5.2, 3.7], PL, 'jaw', { round: 2.2, rim: true });
      s.box(h, [4.6, 0, -0.8], [1.2, 5, 3.3], SUIT, 'face', { round: 1.6, hi: 1 });
      s.box(h, [5.3, 0, 0.3], [1.1, 4.5, 1.6], VI, 'visor', { round: 0.8, glow: top });
      s.box(h, [5.4, 0, -2], [1, 3.8, 1], VI, 'visor', { round: 0.7, glow: lower });
      for (const y of [-1, 1]) s.decal(h, [-1, y * 6.3, 1], [0, y, 0], G_CROSS_HELM, 0.3);
      if (p.glint) s.box(h, [6.4, 2, 0.5], [0.4, 1, 0.5], GL, 'visor', { glow: gl });
      return;
    case 'utility':
      // A hard hat of a helmet: a heavy brow visor tipped up, a slot of light, one work lens, a headlamp.
      s.ell(h, [-0.6, 0, 0.4], [6.1, 5.6, 5.6], PL, 'helmet', { rim: true });
      s.box(h, [2.6, 0, 4], [3, 5.6, 0.9], PL, 'crest', {
        round: 0.6,
        rim: true,
        rot: rotY(-0.55),
      });
      s.box(h, [3.4, 0, -1], [2.3, 4.7, 2.5], SUIT, 'face', { round: 1.1, hi: 1 });
      s.box(h, [4.6, 0.9, -0.2], [1.6, 4, 1.4], VI, 'visor', { round: 0.4, glow: top });
      s.ell(h, [5.2, -3.4, -0.2], [1.4, 1.8, 1.8], VI, 'lens', { glow: 4 });
      s.box(h, [4, 0, -4.2], [2.2, 3.2, 1.8], PL, 'jaw', { round: 1, rim: true });
      s.box(h, [4.4, 2.4, 5.4], [1, 1.3, 1], AMBER, 'lamp', { glow: 2 });
      for (const y of [-1, 1])
        s.ell(h, [-1.2, y * 5.4, -0.8], [2.4, 1.2, 2.4], PL, `comm${y}`, { rim: true });
      return;
  }
}

// --- the packs ----------------------------------------------------------------------------------------------------
/** Sculpts a pack in the torso frame. `flash`: the weapon is firing (the tool arm steadies it). */
export function pack(s: Sculpt, t: Frame, kit: MarineKit, tick: number): void {
  const PL = kit.plate;
  const AC = kit.accent;
  switch (kit.pack) {
    case 'standard':
      // A power pack with two upright cells standing past the shoulders, a vent bank, a stub aerial.
      s.box(t, [-8.4, 0, 9], [3.2, 6.2, 6.6], PL, 'pack', {
        round: 1.6,
        taper: [0, 0.12],
        rim: true,
      });
      for (const y of [-1, 1]) {
        s.cap(t, [-9.6, y * 5.6, 7], [-9.6, y * 5.8, 15.6], 2.3, PL, `cell${y}`, { rim: true });
        s.cap(t, [-9.6, y * 5.8, 17.4], [-9.6, y * 5.8, 17.9], 1.5, SUIT, `cell${y}`);
      }
      s.box(t, [-11.2, 0, 13.6], [0.9, 2.8, 0.9], AC, 'packmark', { round: 0.4 });
      s.box(t, [-11.6, 0, 3.4], [0.5, 1.4, 0.5], VISOR, 'packlight', { glow: 2 + (tick % 2) });
      s.cap(t, [-8.6, -3, 15], [-9.4, -3.2, 21.6], 0.5, SUIT, 'antenna', { noCast: true });
      s.decal(t, [-11.6, 0, 8.4], [-1, 0, 0], G_VENTS);
      return;
    case 'slim':
      // A flat recon pack, a whip aerial taller than the soldier, a magazine rig on the chest.
      s.box(t, [-6.6, 0, 9.4], [2.2, 4.8, 5], PL, 'pack', { round: 1.2, rim: true });
      s.box(t, [-8.8, 0, 6.6], [1, 3.4, 2], LEATHER, 'packroll', { round: 0.7, rim: true });
      s.cap(t, [-7.4, 3.6, 12], [-10.4, 4.4, 28], 0.5, SUIT, 'antenna', { noCast: true });
      s.box(t, [-10.4, 4.4, 28.6], [0.6, 0.6, 0.6], AC, 'antennatip', { glow: 3 });
      for (const y of [-3, 0, 3])
        s.box(t, [6, y, 4.6], [1.2, 1.3, 2.2], LEATHER, `mag${y}`, { round: 0.5, rim: true });
      return;
    case 'roll':
      // A slim pack under a rolled blanket worn across the shoulders.
      s.box(t, [-6.8, 0, 8], [2.4, 5, 5], PL, 'pack', { round: 1.2, rim: true });
      s.cap(t, [-7.6, -5.4, 14.6], [-7.6, 5.4, 14.6], 2.4, LEATHER, 'packroll', { rim: true });
      for (const y of [-3, 3])
        s.box(t, [-7.6, y, 14.6], [2.6, 0.5, 2.6], SUIT, 'packstrap', { round: 0.4 });
      return;
    case 'ammo':
      // A magazine the size of a footlocker, a drum on its left shoulder feeding the gun.
      s.box(t, [-9.6, 0, 8.4], [4.4, 8.2, 7.6], PL, 'pack', { round: 1.4, rim: true });
      s.box(t, [-9.6, 0, 16.6], [3.4, 6, 1.2], STEEL, 'packtop', { round: 0.6, rim: true });
      s.cap(t, [-12, 6.6, 18], [-7, 6.6, 18], 4, STEEL, 'drum', { rim: true });
      s.box(t, [-9.4, 6.6, 18], [1.2, 4.3, 4.3], AC, 'drumband', { round: 1.4 });
      s.decal(t, [-14, 0, 9], [-1, 0, 0], G_STENCIL);
      return;
    case 'medic':
      // A white field pack broader than its owner's back, two gas bottles standing up past the shoulders at its
      // corners, a stretcher rolled under it.
      s.box(t, [-9.2, 0, 11], [3.8, 8.6, 8.4], IVORY, 'pack', { round: 1.6, rim: true });
      s.box(t, [-9.2, 0, 15.6], [4, 8.8, 0.9], GREEN, 'packband', { round: 0.4 });
      s.cap(t, [-9, -9, 0.6], [-9, 9, 0.6], 2.1, LEATHER, 'packroll', { rim: true });
      for (const y of [-1, 1]) {
        s.cap(t, [-9.4, y * 11, 7], [-9.4, y * 11.4, 19.4], 3, IVORY, `vial${y}`, { rim: true });
        s.box(t, [-9.4, y * 11.3, 16.4], [3.3, 3.3, 1.1], GREEN, `vialband${y}`, { round: 0.9 });
        s.box(t, [-9.4, y * 11.5, 23], [1.8, 1.8, 0.8], STEEL, `valve${y}`, { round: 0.4 });
      }
      s.decal(t, [-13, 0, 10], [-1, 0, 0], G_CROSS_BIG);
      return;
    case 'tool': {
      // The tool rig: a jointed arm that reaches up over the right shoulder and forward, a drone docked on the left.
      s.box(t, [-8.6, 0, 8.6], [3.6, 6.8, 6.4], PL, 'pack', { round: 1.4, rim: true });
      s.box(t, [-12, 0, 5], [0.9, 4.6, 2], AC, 'packmark', { round: 0.4, rim: true });
      const joint: V3 = [-7, -13, 24.5];
      const tip: V3 = [-1, -20.5, 28.4 + (tick % 2)];
      s.cap(t, [-8.8, -6, 14], joint, 1.5, STEEL, 'toolarm', { rim: true });
      s.cap(t, joint, tip, 1.3, STEEL, 'toolarm2', { rim: true });
      s.ell(t, joint, [2.3, 2.3, 2.3], AC, 'toolarmjoint', { rim: true });
      for (const y of [-1.2, 1.2])
        s.box(t, add(tip, [2.4, y * 1.2, 0]), [2.6, 0.7, 1.1], AC, 'claw', {
          round: 0.3,
          rot: rotZ(y * 0.2),
        });
      s.ell(t, [-9.6, 4.4, 16.6], [3.6, 3.6, 1.8], PL, 'drone', { rim: true });
      s.box(t, [-6.4, 4.4, 16.6], [0.5, 1.3, 0.7], AC, 'dronelight', { glow: 3 });
      s.decal(t, [-12.2, 0, 10.4], [-1, 0, 0], G_VENTS);
      return;
    }
  }
}

/** The red distress beacon of a downed soldier. */
export function beacon(s: Sculpt, f: Frame, c: V3, tone: number): void {
  s.ell(f, c, [1.9, 1.9, 1.9], ALERT, 'beacon', { glow: tone, noCast: true });
}

/** Muzzle flashes: a hot core with a ragged star, the big one for the shotgun and the Heavy's gun. */
const flash = (rows: readonly string[]): Grid => ({
  rows,
  key: {
    a: FLASH[0] as number,
    b: FLASH[1] as number,
    c: FLASH[2] as number,
    d: FLASH[3] as number,
  },
});
export const G_FLASH = flash([
  '...a...',
  '.b.c.b.',
  '..cdc..',
  'acdddca',
  '..cdc..',
  '.b.c.b.',
  '...a...',
]);
export const G_FLASH_BIG = flash([
  '....a....',
  '.a..b..a.',
  '..bcccb..',
  '..cdddc..',
  'abcdddcba',
  '..cdddc..',
  '..bcccb..',
  '.a..b..a.',
  '....a....',
]);
