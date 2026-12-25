/**
 * P6: the colonists in the cutaway, sculpted once as a few solid primitives (the Marine rig, src/game/pixel/rig.ts,
 * on the same scale family but civilian: no armour, a slimmer build, a bare head with hair) and pixelled through a
 * side-on camera, a little above eye level, the figure turned 55 degrees toward the viewer so the face reads. Facing
 * right; the scene flips the sprite for left.
 *
 * Looks: the skin, hair style and hair colour come from the same seed as the colonist's P3 bust (`soldierFace(seedOf
 * (id))`), so a colonist and the soldier they become are one person; the outfit comes from their job (the room they
 * work in): the colony jumpsuit (slate blue-grey with rust-orange collar, cuffs and belt) for engineering crews, with a
 * hard hat in the Salvage Bay, Foundry and Reactor; a lab coat; medic scrubs; denim overalls in Hydroponics; a cook's
 * apron; the Bridge's navy uniform; fatigues for soldiers and the military rooms; casual clothes off duty.
 *
 * Frames (COLONIST_W x COLONIST_H = 48 x 72, feet at the bottom centre): idle 0-1, walk 0-3, work 0-1.
 */
import { PixelBuffer } from '../buffer';
import {
  ACCENT,
  DUSTER,
  FABRIC,
  GOLD,
  GRASS,
  GREEN,
  ARMOR as GUN_RAMP,
  FLASH,
  HAZARD,
  HULL,
  IVORY,
  KHAKI,
  OLIVE_PLATE,
  ORANGE,
  OUTLINE,
  PAINT,
  POUCH,
  RUST,
  SUIT,
  WOOD,
  type Ramp,
} from '../palette';
import { CAST_FACES, seedOf, soldierFace, type FaceSpec } from '../icons/portraits';
import {
  I3,
  add,
  alongZ,
  len,
  makeCam,
  mm,
  mul,
  mv,
  norm,
  renderPrims,
  rotY,
  rotZ,
  sub,
  type Decal,
  type Prim,
  type V3,
} from '../rig';

export const COLONIST_W = 48;
export const COLONIST_H = 72;
export const COLONIST_POSES = ['idle', 'walk', 'work'] as const;
export type ColonistPose = (typeof COLONIST_POSES)[number];
export const COLONIST_FRAMES: Readonly<Record<ColonistPose, number>> = {
  idle: 2,
  walk: 4,
  work: 2,
};

export const OUTFITS = [
  'casual',
  'jumpsuit',
  'hardhat',
  'labcoat',
  'scrubs',
  'overalls',
  'cook',
  'officer',
  'fatigues',
] as const;
export type Outfit = (typeof OUTFITS)[number];

/** The outfit a room's crew wears (a colonist off duty wears casual clothes). */
export function outfitFor(roomType: string | null | undefined, soldier: boolean): Outfit {
  if (soldier) return 'fatigues';
  switch (roomType) {
    case 'reactor':
    case 'mine_shaft':
    case 'foundry':
      return 'hardhat';
    case 'shield_array':
    case 'sensor_suite':
    case 'fabricator':
    case 'storage_depot':
      return 'jumpsuit';
    case 'lab':
      return 'labcoat';
    case 'medbay':
      return 'scrubs';
    case 'hydroponics':
      return 'overalls';
    case 'mess_hall':
      return 'cook';
    case 'command_bunker':
      return 'officer';
    case 'barracks':
    case 'training_range':
    case 'armory':
      return 'fatigues';
    default:
      return 'casual';
  }
}

export interface ColonistLook {
  skin: Ramp;
  hair: FaceSpec['hair'];
  hairRamp: Ramp;
  beard: boolean;
  outfit: Outfit;
  /** Casual clothes: shirt and trouser ramps (seeded). */
  shirt: Ramp;
  legs: Ramp;
  /** Slimmer or broader (0.9 .. 1.1). */
  build: number;
  /** Armed by the Armory (M4c): a plate carrier over the outfit and a rifle in both hands. */
  armed?: boolean;
}

const SHIRTS: readonly Ramp[] = [RUST, GRASS, ACCENT, GOLD, DUSTER, FABRIC, KHAKI, PAINT];
const TROUSERS: readonly Ramp[] = [SUIT, DUSTER, KHAKI, FABRIC];

function pick<T>(xs: readonly T[], seed: number, salt: number): T {
  const h = Math.imul(seed ^ Math.imul(salt + 31, 0x9e3779b1), 0x85ebca6b) >>> 0;
  return xs[(h >>> 8) % xs.length] as T;
}

/** A colonist's look from their id (and the cast face for a named character such as Hale). */
export function colonistLook(
  id: string,
  outfit: Outfit,
  named?: string,
  armed = false,
): ColonistLook {
  const seed = seedOf(id);
  const cast = named ? (CAST_FACES as Record<string, FaceSpec | undefined>)[named] : undefined;
  const f = cast ?? soldierFace(seed, 'rifleman', false);
  return {
    skin: f.skin,
    hair: f.hair,
    hairRamp: f.hairRamp,
    beard: f.facialHair === 'beard',
    outfit,
    shirt: pick(SHIRTS, seed, 1),
    legs: pick(TROUSERS, seed, 2),
    build: 0.92 + ((seed >>> 4) % 5) * 0.04,
    ...(armed ? { armed: true } : {}),
  };
}

// --- the model ------------------------------------------------------------------------------------------------
let PART = 0;
const parts: Record<string, number> = {};
const part = (n: string): number => (parts[n] ??= 2000 + ++PART);

function prim(
  shape: Prim['shape'],
  c: V3,
  size: V3,
  ramp: Ramp,
  name: string,
  extra: Partial<Prim> = {},
): Prim {
  return { shape, c, size, rot: I3, ramp, part: part(name), ...extra };
}
function cap(a: V3, b: V3, r: number, ramp: Ramp, name: string, extra: Partial<Prim> = {}): Prim {
  return prim('cap', mul(add(a, b), 0.5), [r, len(sub(b, a)) / 2, 0], ramp, name, {
    rot: alongZ(sub(b, a)),
    ...extra,
  });
}

/** Where the feet and hands are, and how far the hips are down. The rest is for the crew's motions (crewMotions.ts). */
export interface ColonistStance {
  footR: V3;
  footL: V3;
  handR: V3;
  handL: V3;
  bob: number;
  /** The upper body bent forward over the hips, radians. The hands stay where they are put. */
  lean?: number;
  /** Knees bent by the length of the leg, toward this direction, instead of straight down the middle. */
  knees?: V3;
  /** The feet pitched toe down, radians (hanging, running). */
  toes?: number;
}

function poseOf(pose: ColonistPose, frame: number): ColonistStance {
  if (pose === 'walk') {
    const s = [1, 0, -1, 0][frame % 4] as number;
    const lift = [0, 1.6, 0, 1.6][frame % 4] as number;
    return {
      footR: [s * 5.5, -3, s === 0 && frame === 1 ? lift : 0],
      footL: [-s * 5.5, 3, s === 0 && frame === 3 ? lift : 0],
      handR: [-s * 4.5 + 0.5, -6.6, 20.5],
      handL: [s * 4.5 + 0.5, 6.6, 20.5],
      bob: s === 0 ? 0.8 : 0,
    };
  }
  if (pose === 'work') {
    const up = frame % 2 ? 2 : 0;
    return {
      footR: [-1, -3.2, 0],
      footL: [1.5, 3.2, 0],
      handR: [8.5, -3.5, 29 + up],
      handL: [9, 3.5, 30 - up],
      bob: 0,
    };
  }
  return {
    footR: [-0.5, -3.4, 0],
    footL: [0.8, 3.4, 0],
    handR: [0.6, -8, 21 + frame * 0.4],
    handL: [1, 8, 21 + frame * 0.4],
    bob: frame ? 0.5 : 0,
  };
}

function elbow(sh: V3, hand: V3, l1: number, l2: number, hint: V3): V3 {
  const d = sub(hand, sh);
  const dist = Math.min(len(d), l1 + l2 - 0.01);
  const dir = norm(d);
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const perp = norm(sub(hint, mul(dir, hint[0] * dir[0] + hint[1] * dir[1] + hint[2] * dir[2])));
  return add(add(sh, mul(dir, a)), mul(perp, h));
}

interface Kit {
  top: Ramp;
  sleeve: Ramp;
  legs: Ramp;
  boots: Ramp;
  trim?: Ramp;
  coat?: Ramp;
  apron?: Ramp;
  bib?: Ramp;
  hat?: Ramp;
}

function kitOf(l: ColonistLook): Kit {
  switch (l.outfit) {
    case 'jumpsuit':
      return { top: FABRIC, sleeve: FABRIC, legs: FABRIC, boots: HULL, trim: ORANGE };
    case 'hardhat':
      return { top: FABRIC, sleeve: FABRIC, legs: FABRIC, boots: HULL, trim: ORANGE, hat: HAZARD };
    case 'labcoat':
      return { top: l.shirt, sleeve: IVORY, legs: l.legs, boots: HULL, coat: IVORY };
    case 'scrubs':
      return { top: PAINT, sleeve: PAINT, legs: PAINT, boots: IVORY, trim: GREEN };
    case 'overalls':
      return { top: KHAKI, sleeve: KHAKI, legs: ACCENT, boots: WOOD, bib: ACCENT };
    case 'cook':
      return { top: IVORY, sleeve: IVORY, legs: SUIT, boots: HULL, apron: WOOD };
    case 'officer':
      return { top: FABRIC, sleeve: FABRIC, legs: SUIT, boots: SUIT, trim: GOLD };
    case 'fatigues':
      return { top: OLIVE_PLATE, sleeve: OLIVE_PLATE, legs: OLIVE_PLATE, boots: SUIT, bib: POUCH };
    default:
      return { top: l.shirt, sleeve: l.shirt, legs: l.legs, boots: WOOD };
  }
}

/** The figure in model space (x forward, y left, z up), feet on z = 0. */
export function colonistPrims(
  l: ColonistLook,
  pose: ColonistPose,
  frame: number,
): { prims: Prim[]; decals: Decal[] } {
  const p = l.armed ? armedPose(poseOf(pose, frame), pose, frame) : poseOf(pose, frame);
  const out = colonistBody(l, p);
  if (l.armed) armedKit(out.prims, l, pose, frame, p.bob);
  return out;
}

/** The figure in any stance, without what they carry. */
export function colonistBody(
  l: ColonistLook,
  p: ColonistStance,
): { prims: Prim[]; decals: Decal[] } {
  const k = kitOf(l);
  const w = l.build;
  const out: Prim[] = [];
  const dec: Decal[] = [];
  const z = (v: V3): V3 => [v[0], v[1], v[2] - p.bob];
  // legs and boots
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const foot = side < 0 ? p.footR : p.footL;
    const hip: V3 = z([0, side * 3.2 * w, 23]);
    const ankle: V3 = [foot[0], foot[1], 3.6 + foot[2]];
    const knee: V3 = p.knees
      ? elbow(hip, ankle, 9.9, 9.9, p.knees)
      : [(hip[0] + ankle[0]) / 2 + 1.2, (hip[1] + ankle[1]) / 2, 12.4 + foot[2] * 0.5];
    const t = p.toes ?? 0;
    out.push(
      prim(
        'box',
        t
          ? [foot[0] + 1.4 * Math.cos(t), foot[1], 1.8 + foot[2] - 1.4 * Math.sin(t)]
          : [foot[0] + 1.4, foot[1], 1.8 + foot[2]],
        [3.6, 2.2, 1.8],
        k.boots,
        `boot${s}`,
        { round: 0.9, rim: true, ...(t ? { rot: rotY(t) } : {}) },
      ),
      cap(knee, ankle, 2.2, k.legs, `shin${s}`),
      cap(hip, knee, 2.7, k.legs, `thigh${s}`, { bias: -1 }),
    );
  }
  // hips, torso, collar
  const upper = out.length;
  out.push(
    prim('box', z([0, 0, 23.5]), [3.2, 5.8 * w, 2.6], k.legs, 'hips', { round: 1.4 }),
    prim('box', z([0.2, 0, 30.5]), [3.6, 6.2 * w, 6.4], k.top, 'torso', { round: 2.4, rim: true }),
  );
  if (k.trim)
    out.push(
      prim('box', z([0.3, 0, 24.8]), [3.6, 5.8 * w, 0.8], k.trim, 'belt', { round: 0.5, hi: 3 }),
    );
  if (k.trim)
    out.push(
      prim('box', z([0.2, 0, 36.6]), [2.8, 3.6, 0.9], k.trim, 'collar', { round: 0.6, hi: 3 }),
    );
  if (k.coat)
    out.push(
      prim('box', z([0.1, 0, 26]), [3.9, 6.2 * w, 10.5], k.coat, 'coat', { round: 2.2, rim: true }),
      prim('box', z([3.6, 0, 31]), [0.6, 2.2, 5], k.top, 'shirtfront', { round: 0.3 }),
    );
  if (k.apron)
    out.push(
      prim('box', z([3.2, 0, 23]), [0.8, 4.8 * w, 8.5], k.apron, 'apron', {
        round: 0.5,
        rim: true,
      }),
    );
  if (k.bib)
    out.push(
      prim('box', z([3.2, 0, 29]), [0.8, 3.4, 4], k.bib, 'bib', { round: 0.5 }),
      prim('box', z([2.8, 3, 33]), [0.6, 0.7, 4], k.bib, 'strap', {}),
      prim('box', z([2.8, -3, 33]), [0.6, 0.7, 4], k.bib, 'strap', {}),
    );
  // neck and head
  const head: V3 = z([0.6, 0, 43.4]);
  out.push(
    cap(z([0, 0, 36]), z([0.3, 0, 39]), 1.7, l.skin, 'neck'),
    prim('ell', head, [4.4, 4.5, 5.3], l.skin, 'head', { rim: true }),
    prim('ell', add(head, [4.2, 0, -0.8]), [1, 1, 1.2], l.skin, 'nose', { bias: 1 }),
  );
  hair(out, l, head, k.hat);
  // face: eyes and brows on the side toward the viewer (decals only show where the surface faces the camera)
  for (const side of [-1, 1] as const) {
    const at = add(head, [3.6, side * 1.9, 0.4]);
    dec.push({
      at,
      n: norm([1, side * 0.5, 0]),
      grid: { rows: ['e'], key: { e: OUTLINE } },
      minFacing: 0.05,
    });
  }
  dec.push({
    at: add(head, [3.8, 0.6, -2.6]),
    n: [1, 0, 0],
    grid: { rows: ['mm'], key: { m: l.skin[0] as number } },
    minFacing: 0.05,
  });
  if (l.beard)
    out.push(prim('ell', add(head, [2.4, 0, -3.2]), [2.6, 3.4, 2], l.hairRamp, 'beard', {}));
  // a bent back turns everything above the hips about them
  const hinge: V3 = z([0, 0, 23]);
  const back = p.lean ? rotY(p.lean) : null;
  const bent = (v: V3): V3 => (back ? add(hinge, mv(back, sub(v, hinge))) : v);
  if (back) {
    for (let i = upper; i < out.length; i++) {
      const q = out[i] as Prim;
      out[i] = { ...q, c: bent(q.c), rot: mm(back, q.rot) };
    }
    for (const d of dec) {
      d.at = bent(d.at);
      d.n = mv(back, d.n);
    }
  }
  // arms
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const sh: V3 = bent(z([0, side * 6.2 * w, 35.4]));
    const hand = z(side < 0 ? p.handR : p.handL);
    const el = elbow(sh, hand, 7.6, 7.6, [-1, side * 0.6, -0.4]);
    out.push(
      cap(sh, el, 1.9, k.coat ?? k.sleeve, `upper${s}`, { rim: true }),
      cap(el, hand, 1.6, k.coat ?? k.sleeve, `fore${s}`, {}),
      prim('ell', hand, [1.6, 1.4, 1.7], l.skin, `hand${s}`, {}),
    );
  }
  return { prims: out, decals: dec };
}

/** Where an armed colonist's rifle lies: stock and muzzle (model space) by pose; the hands hold it. */
function rifleLine(pose: ColonistPose, frame: number): { stock: V3; muzzle: V3 } {
  if (pose === 'work') {
    // aimed and firing: the stock in the shoulder, level, a little recoil on frame 1
    const r = frame % 2 ? -0.8 : 0;
    return { stock: [0.8 + r, -3.6, 37], muzzle: [19 + r, -1.8, 37.6] };
  }
  // low ready: across the body, the muzzle forward and down
  return { stock: [2.2, -5.2, 32], muzzle: [18.5, -3.4, 27] };
}

function armedPose(p: ColonistStance, pose: ColonistPose, frame: number): ColonistStance {
  const { stock, muzzle } = rifleLine(pose, frame);
  const at = (t: number): V3 => [
    stock[0] + (muzzle[0] - stock[0]) * t,
    stock[1] + (muzzle[1] - stock[1]) * t,
    stock[2] + (muzzle[2] - stock[2]) * t,
  ];
  const grip = at(0.28);
  const fore = at(0.58);
  const sway = pose === 'walk' ? ([0, 0.4, 0, -0.4][frame % 4] as number) : 0;
  return {
    ...p,
    handR: [grip[0], grip[1], grip[2] - 1 + sway],
    handL: [fore[0], fore[1] + 1.4, fore[2] - 1 + sway],
  };
}

/** The Armory's kit: an olive plate carrier with pouches, and the rifle (receiver, barrel, magazine, optic). */
function armedKit(
  out: Prim[],
  l: ColonistLook,
  pose: ColonistPose,
  frame: number,
  bob: number,
): void {
  const w = l.build;
  const z = (v: V3): V3 => [v[0], v[1], v[2] - bob];
  out.push(
    prim('box', z([0.9, 0, 31]), [3.4, 5.6 * w, 4.6], OLIVE_PLATE, 'carrier', {
      round: 1.2,
      rim: true,
    }),
    prim('box', z([3.9, 0, 28.4]), [0.9, 4.4 * w, 1.6], POUCH, 'pouches', { round: 0.5 }),
  );
  const { stock, muzzle } = rifleLine(pose, frame);
  const s = z(stock);
  const m = z(muzzle);
  const d = sub(m, s);
  const at = (t: number): V3 => add(s, mul(d, t));
  out.push(
    cap(at(0), at(0.62), 1.15, GUN_RAMP, 'rifle', { rim: true }),
    cap(at(0.62), at(1), 0.55, GUN_RAMP, 'barrel'),
    prim('box', add(at(0.44), [0, 0, -1.8]), [0.7, 0.6, 1.4], GUN_RAMP, 'mag', { round: 0.3 }),
    prim('box', add(at(0.36), [0, 0, 1.4]), [1.2, 0.5, 0.5], GUN_RAMP, 'optic', {
      round: 0.3,
      hi: 3,
    }),
  );
  // the muzzle flash on the firing frame
  if (pose === 'work' && frame % 2 === 1)
    out.push(prim('ell', add(m, mul(norm(d), 1.6)), [1.6, 1.2, 1.2], FLASH, 'flash', { glow: 3 }));
}

function hair(out: Prim[], l: ColonistLook, head: V3, hat?: Ramp): void {
  const H = l.hairRamp;
  if (hat) {
    out.push(
      prim('ell', add(head, [-0.2, 0, 2]), [5, 5, 4.2], hat, 'hat', { rim: true, hi: 3 }),
      prim('box', add(head, [1.2, 0, 1]), [5.6, 5.4, 0.7], hat, 'hatbrim', { round: 0.6, hi: 3 }),
    );
    return;
  }
  const cap0 = (s: V3, d: V3 = [0, 0, 0]) =>
    prim('ell', add(head, add([-0.7, 0, 1.4], d)), s, H, 'hair', { rim: true });
  switch (l.hair) {
    case 'shaved':
      return;
    case 'buzz':
      out.push(cap0([4.4, 4.6, 4.8], [-0.3, 0, 0.3]));
      return;
    case 'crop':
      out.push(cap0([4.7, 4.8, 5]));
      return;
    case 'swept':
      out.push(
        cap0([4.8, 4.9, 5.2]),
        prim('ell', add(head, [2.4, 0, 4.4]), [3, 3.8, 2], H, 'hair', { rim: true }),
      );
      return;
    case 'mohawk':
      out.push(
        prim('box', add(head, [-0.5, 0, 4.6]), [4.6, 1, 2.2], H, 'hair', { round: 0.8, rim: true }),
      );
      return;
    case 'curly':
      out.push(cap0([5.6, 5.8, 5.8], [-0.6, 0, 0.6]));
      return;
    case 'bun':
      out.push(
        cap0([4.8, 4.8, 5]),
        prim('ell', add(head, [-4.4, 0, 3.2]), [2.2, 2.2, 2.2], H, 'hair2', { rim: true }),
      );
      return;
    case 'bob':
      out.push(cap0([5, 5.2, 5.6], [-0.6, 0, -0.4]));
      return;
    case 'long':
      out.push(
        cap0([4.9, 5, 5.3]),
        prim('box', add(head, [-3.6, 0, -4]), [1.6, 4.2, 5.4], H, 'hair2', { round: 1.4 }),
      );
      return;
    case 'braid':
      out.push(
        cap0([4.8, 4.8, 5]),
        cap(add(head, [-4.4, 0, -1]), add(head, [-4, 0, -12]), 1.3, H, 'hair2'),
      );
      return;
  }
}

/** The colony view's camera: screen right is world +x, looking a little down; light from the upper left. */
const CAM = makeCam([1, 0, 0], norm([0, -0.28, 1]));
const YAW = rotZ((55 * Math.PI) / 180);

/** One frame (48 x 72, feet at the bottom centre, facing right). */
export function colonistFrame(l: ColonistLook, pose: ColonistPose, frame: number): PixelBuffer {
  return shootColonist(colonistPrims(l, pose, frame), COLONIST_W, COLONIST_H);
}

/** Any model through the colony's camera: feet `foot` px above the bottom, in the middle; `yaw` turns them. */
export function shootColonist(
  m: { prims: Prim[]; decals: Decal[] },
  w: number,
  h: number,
  yaw = YAW,
  foot = 2,
): PixelBuffer {
  const prims = m.prims.map((q) => ({
    ...q,
    c: mv(yaw, q.c),
    rot: [mv(yaw, q.rot[0]), mv(yaw, q.rot[1]), mv(yaw, q.rot[2])] as Prim['rot'],
  }));
  const decals = m.decals.map((d) => ({ ...d, at: mv(yaw, d.at), n: mv(yaw, d.n) }));
  return renderPrims(prims, {
    w,
    h,
    ox: w / 2,
    oy: h - foot,
    scale: 0.98,
    cam: CAM,
    decals,
    steps: 120,
  });
}

/** Frame names in sheet order (`idle0`, `idle1`, `walk0` ... `work1`), as the colony scene expects. */
export function colonistFrameNames(): string[] {
  const names: string[] = [];
  for (const pose of COLONIST_POSES)
    for (let i = 0; i < COLONIST_FRAMES[pose]; i++) names.push(`${pose}${i}`);
  return names;
}

/** A whole sheet: frames side by side, COLONIST_W apart. */
export function colonistSheet(l: ColonistLook): PixelBuffer {
  const names = colonistFrameNames();
  const b = new PixelBuffer(COLONIST_W * names.length, COLONIST_H);
  names.forEach((n, i) => {
    const m = /^([a-z]+)(\d)$/.exec(n) as RegExpExecArray;
    b.blit(colonistFrame(l, m[1] as ColonistPose, Number(m[2])), i * COLONIST_W, 0);
  });
  return b;
}
