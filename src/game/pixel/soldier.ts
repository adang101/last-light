/**
 * The UTSC Marines in pixel art: armoured figures of heroic build (long legs with their own thigh, knee, shin and
 * boot, a waist, broad layered pauldrons, a chest with a clear centre plate) over a near-black under-suit that shows
 * at every joint, described once as primitives in model space (x forward, y to the soldier's left, z up, 1 unit ~ 1 px)
 * and rendered through rig.ts for every facing and pose, with its plate shading: cast shadows under pauldrons, chin and
 * weapon, a lit upper-left edge, small specular hits.
 *
 * The six classes are kits on one body (soldierKit.ts; bible: Base classes, Soldiers), each told apart at 1x by its
 * outline first, then its weapon, then its colour:
 *   rifleman  gunmetal, blue pauldrons; a keeled helmet over a broad visor, twin power cells, a blocky battle rifle;
 *   scout     charcoal and gold, the slightest; a swept fin, one shoulder plate, a scarf, a whip aerial, a carbine
 *             that is mostly suppressor;
 *   heavy     olive and red, the widest; slab pauldrons higher than the chin, a sunken bucket helmet with a T-slit, a
 *             drum on the shoulder feeding a rotary gun carried at the hip;
 *   marksman  dark plates under a long brown duster, a wide brim, a rolled blanket across the shoulders, a rifle held
 *             upright that is longer than its owner's legs and back;
 *   medic     field white and green; a big dome with a deep faceplate, a square white pack, a case in the free hand;
 *   engineer  khaki and orange; a tipped-up brow visor and a work lens, a jointed tool arm over the shoulder, a drone
 *             on the pack, a twin-tube shotgun.
 *
 * Poses (all 8 facings): `idle` (4 frames: breath, a visor glint, the weapon settling), `walk` (6: contact, down, pass
 * for each foot, the torso turning against the stride), `aim` (braced, bladed to the target), `shoot` (3: flash, the
 * recoil travelling through the shoulder, settle), `hit` (1: staggered back a step) and `downed` (2: propped on an
 * elbow, one knee up, a hand on the wound, the visor and a red beacon blinking, the weapon on the ground).
 */
import type { PixelBuffer } from './buffer';
import { ik, lowest, xformModel, type Model } from './model';
import { FLASH, SUIT } from './palette';
import {
  CAM_DIR,
  I3,
  Z_PER_PX,
  add,
  alongX,
  dot,
  mm,
  mtv,
  mul,
  mv,
  norm,
  renderPrims,
  rotX,
  rotY,
  rotZ,
  sub,
  type M3,
  type PlateShading,
  type Prim,
  type V3,
} from './rig';
import {
  G_CHEVRON,
  G_CINDER,
  G_CROSS,
  G_FLASH,
  G_FLASH_BIG,
  G_TALLY,
  LEATHER,
  MARINE_KITS,
  SCORCH,
  STEEL,
  Sculpt,
  WEAPONS,
  at,
  beacon,
  cinderKit,
  frame,
  helmet,
  inside,
  pack,
  type Frame,
  type MarineKit,
  type SoldierClass,
} from './soldierKit';

export {
  MARINE_KITS,
  SCORCH,
  SOLDIER_CLASSES,
  cinderKit,
  sootRamp,
  type MarineKit,
  type SoldierClass,
} from './soldierKit';

/** The 8 battle facings, as grid directions (iso.ts: +x runs down-right on screen, +y down-left). */
export const FACINGS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type Facing = (typeof FACINGS)[number];
export const FACING_VEC: Readonly<Record<Facing, readonly [number, number]>> = {
  N: [0, -1],
  NE: [1, -1],
  E: [1, 0],
  SE: [1, 1],
  S: [0, 1],
  SW: [-1, 1],
  W: [-1, 0],
  NW: [-1, -1],
};

/** The style test's poses (the lab's rifleman sheet). */
export type SoldierPose = 'idle' | 'aim' | 'downed';
export const SOLDIER_POSES: readonly SoldierPose[] = ['idle', 'aim', 'downed'];
export const SOLDIER_FRAMES: Readonly<Record<SoldierPose, number>> = { idle: 4, aim: 1, downed: 2 };

/** Every battle pose of a Marine. */
export type MarinePose = 'idle' | 'walk' | 'aim' | 'shoot' | 'hit' | 'downed';
/** Frames of the walk cycle (two steps). */
export const WALK_FRAMES = 6;

/** The small units' frame cell and scale (constructs and aliens are sculpted a little larger than drawn). */
export const UNIT_CELL = 64;
export const UNIT_SCALE = 0.9;
/** A Marine's frame cell (room for the long guns in every facing) and the feet anchor inside it. */
export const MARINE_CELL = { w: 80, h: 80 } as const;
export const UNIT_ANCHOR = { x: 40, y: 66 } as const;
export const MARINE_SCALE = 0.95;
/** One screen pixel of height, in the Marine's model units (bobs are whole pixels, so the figure never shimmers). */
const PX_UP = Z_PER_PX / MARINE_SCALE;
/** The lying figure is drawn this many px above the anchor (below it: the propped torso stands up off the ground). */
export const DOWNED_LIFT = -2;

/** The light on armour (rig.ts PlateShading). */
export const MARINE_SHADING: PlateShading = {
  bands: [-0.2, 0.07, 0.6],
  spec: 0.97,
  cast: 8,
  shade: 2,
  ink: 4.5,
};

/** Model-to-world frame for a facing: columns are the soldier's forward, left and up. */
export function facingFrame(f: Facing): M3 {
  const [dx, dy] = FACING_VEC[f];
  const t = Math.atan2(dy, dx);
  return [
    [Math.cos(t), Math.sin(t), 0],
    [Math.sin(t), -Math.cos(t), 0],
    [0, 0, 1],
  ];
}

// --- the pose -------------------------------------------------------------------------------------------------------
interface Foot {
  /** Ground point under the ankle; z lifts the foot. */
  p: V3;
  /** Toes up (+) or heel up (-), radians. */
  pitch: number;
  /** Toes out, radians (+ = to the left). */
  yaw: number;
}

interface BodyPose {
  pelvis: V3;
  hips: M3;
  torso: M3;
  /** The head's turn (relative to the torso) and nudge (torso frame). */
  headTurn: M3;
  headAt: V3;
  footR: Foot;
  footL: Foot;
  /** Which way the knees bend. */
  kneeR: V3;
  kneeL: V3;
  /** The weapon in the hands (model space), or null when dropped. */
  gun: Frame | null;
  /** Where a hand that is not on the weapon goes (model space). */
  handR?: V3;
  handL?: V3;
  visor: number;
  glint: boolean;
  /** Distress beacon tone, or -1. */
  beacon: number;
  flash?: boolean;
  /** The duster's and scarf's swing, radians. */
  swing: number;
  tick: number;
}

/** Helmets are sculpted at the size of the skull they were drawn for and worn this much smaller. */
const HEAD = 0.92;
/** Standing pelvis height. */
const PELVIS = 28.8;
/** The waist (torso origin) above the pelvis. */
const WAIST = 3.6;

const waist = (p: Pick<BodyPose, 'pelvis' | 'hips' | 'torso'>): Frame => ({
  r: p.torso,
  o: add(p.pelvis, mv(p.hips, [0, 0, WAIST])),
});

const flat = (x: number, y: number, yaw = 0): Foot => ({ p: [x, y, 0], pitch: 0, yaw });

function poseOf(pose: MarinePose, fr: number, kit: MarineKit): BodyPose {
  const ws = WEAPONS[kit.weapon];
  const k = kit.bulk;
  const roll = rotX(ws.roll ?? 0);
  const held = (t: Frame, dir: V3, off: V3 = [0, 0, 0]): Frame => ({
    o: at(t, add(ws.idleAt, off)),
    r: mm(alongX(mv(t.r, norm(dir))), roll),
  });
  const base = {
    headTurn: I3,
    headAt: [0, 0, 0] as V3,
    kneeR: [1, -0.25, 0] as V3,
    kneeL: [1, 0.25, 0] as V3,
    visor: 3,
    glint: false,
    beacon: -1,
    swing: 0,
    tick: fr,
  };

  if (pose === 'aim' || pose === 'shoot') {
    // Braced: the left foot well forward, knees bent, the left shoulder turned to the target. Firing, the weapon
    // kicks back and up, and the shoulder, the torso and the head give in turn.
    const kick = pose === 'shoot' ? ([1.6, 3, 1.2][fr] as number) : 0;
    const rise = pose === 'shoot' ? ([0.02, 0.12, 0.05][fr] as number) : 0;
    const hip = kit.weapon === 'heavygun';
    const pelvis: V3 = [-kick * 0.25, 0, PELVIS - 2.6];
    const hips = rotZ(-0.3);
    const torso = mm(rotZ(-0.42 - kick * 0.03), rotY(0.1 - kick * 0.045));
    const o = add(ws.aimAt, [-kick, 0, rise * 6]);
    return {
      ...base,
      pelvis,
      hips,
      torso,
      headTurn: mm(rotZ(0.42 + kick * 0.03), hip ? I3 : rotX(0.12)),
      headAt: add(ws.aimHead, [-kick * 0.35, 0, 0]),
      footR: flat(-7.5, -7.4 * k, -0.5),
      footL: flat(7, 5.6 * k, 0),
      gun: { o, r: alongX(norm([1, hip ? 0.05 : 0.02, hip ? 0.02 + rise * 0.5 : rise])) },
      visor: pose === 'shoot' && fr === 0 ? 4 : 3,
      glint: true,
      flash: pose === 'shoot' && fr === 0,
      swing: kick * 0.04,
    };
  }

  if (pose === 'downed') {
    // Propped on the right elbow, the left knee drawn up, the left hand on the wound.
    const pelvis: V3 = [-3, 0, 5.4];
    const hips = rotY(-0.7);
    const torso = mm(rotZ(-0.12), rotY(-1.02));
    const t = waist({ pelvis, hips, torso });
    const sag = fr === 0 ? 0 : 0.1;
    return {
      ...base,
      pelvis,
      hips,
      torso,
      headTurn: mm(rotY(0.55 + sag), rotZ(0.1)),
      headAt: [0.8, 0, 0],
      footR: { p: [22.5, -6.5, 1.4], pitch: 1, yaw: -0.3 },
      footL: flat(10.5, 7, 0.15),
      kneeR: [0.2, -0.2, 1],
      kneeL: [0.35, 0.1, 1],
      gun: null,
      handR: [-9.5, -13.5, 2],
      handL: at(t, [6.8, 1, 3]),
      visor: fr === 0 ? 3 : 2,
      beacon: fr === 0 ? 2 : 1,
    };
  }

  if (pose === 'walk') {
    // Six frames, three to a step: contact (heel down, both feet on the ground), down (the weight taken), pass (the
    // body at its highest, the other foot coming through). The torso turns against the stride.
    const foot = (phase: number, y: number, yaw: number): Foot => {
      const x = [10.8, 4.8, -2.4, -9.6, -7.4, 4][phase] as number;
      const z = [0.8, 0, 0, 1.8, 6.6, 4.4][phase] as number;
      const pitch = [0.38, 0, 0, -0.55, -0.65, 0.08][phase] as number;
      return { p: [x, y, z], pitch, yaw };
    };
    const f = fr % 6;
    const dip = ([1, 2, 0, 1, 2, 0][f] as number) * PX_UP;
    const turn = [0.28, 0.17, -0.09, -0.28, -0.17, 0.09][f] as number;
    const pelvis: V3 = [0.8, ([-0.6, -1.2, -1, 0.6, 1.2, 1][f] as number) * 0.8, PELVIS - dip];
    const hips = rotZ(-turn * 0.8);
    const torso = mm(rotZ(turn), rotY(0.12));
    const t = waist({ pelvis, hips, torso });
    return {
      ...base,
      pelvis,
      hips,
      torso,
      headTurn: rotZ(-turn * 0.8),
      headAt: [0.4, 0, 0],
      footR: foot(f, -4.6 * k, -0.08),
      footL: foot((f + 3) % 6, 4.6 * k, 0.08),
      gun: held(t, ws.idleDir, [0, 0, 0.6]),
      swing: turn * 1.4,
    };
  }

  if (pose === 'hit') {
    // Staggered: thrown back and round by the blow, the right foot catching the weight behind, the weapon dropping.
    const pelvis: V3 = [-3, -0.6, PELVIS - 1.8];
    const hips = mm(rotZ(0.15), rotY(-0.12));
    const torso = mm(rotZ(0.38), mm(rotY(-0.32), rotX(-0.1)));
    const t = waist({ pelvis, hips, torso });
    return {
      ...base,
      pelvis,
      hips,
      torso,
      headTurn: mm(rotZ(0.15), rotY(-0.22)),
      headAt: [-0.8, 0, 0],
      footR: { p: [-9.5, -6.4 * k, 0.4], pitch: -0.25, yaw: -0.4 },
      footL: { p: [6, 6 * k, 0.6], pitch: 0.3, yaw: 0.1 },
      gun: held(t, [ws.idleDir[0], ws.idleDir[1], ws.idleDir[2] + 0.22], [0.6, 0, -1]),
      visor: 4,
      swing: -0.3,
    };
  }

  // Idle: the weight on the right leg, the left a little forward and out. Breath lowers the torso a pixel on frames 2
  // and 3; the weapon settles a touch later.
  const breath = fr === 2 || fr === 3 ? PX_UP : 0;
  const pelvis: V3 = [0, -0.5, PELVIS];
  const hips = rotZ(-0.08);
  const torso = mm(rotZ(0.04), rotY(0.04));
  const t = waist({ pelvis, hips, torso });
  t.o = add(t.o, [0, 0, -breath]);
  const settle = fr === 3 ? -0.05 : 0;
  return {
    ...base,
    pelvis,
    hips,
    torso,
    headAt: [0, 0, 0],
    footR: flat(-2.4, -7.2 * k, -0.3),
    footL: flat(2.6, 7.4 * k, 0.3),
    gun: held(t, [ws.idleDir[0], ws.idleDir[1], ws.idleDir[2] + settle]),
    glint: fr === 1 || fr === 2,
    swing: 0,
  };
}

// --- the body --------------------------------------------------------------------------------------------------------
/** The suit in the joints: near black, never lit past its middle tones. */
const JOINT = { hi: 2 } as const;

function leg(s: Sculpt, side: -1 | 1, p: BodyPose, kit: MarineKit, far: boolean): void {
  const first = s.prims.length;
  const n = side < 0 ? 'R' : 'L';
  const foot = side < 0 ? p.footR : p.footL;
  const hint = side < 0 ? p.kneeR : p.kneeL;
  const PL = kit.plate;
  const w = kit.limb;
  const F: Frame = { o: foot.p, r: mm(rotZ(foot.yaw), rotY(-foot.pitch)) };
  const hip = add(p.pelvis, mv(p.hips, [0, side * 4.5 * kit.bulk, -1.6]));
  const ankle = at(F, [-0.6, 0, 5.4]);
  const knee = ik(hip, ankle, 11.7, 11.5, hint);
  const thigh = norm(sub(knee, hip));
  const shin = norm(sub(ankle, knee));
  const fwd = mv(rotZ(foot.yaw), hint);

  // The suit: near black, bare at the hip, behind the knee and at the ankle.
  const M = frame([0, 0, 0]);
  s.cap(M, hip, knee, 2.6 * w, SUIT, `legsuit${n}`, { hi: 1 });
  s.cap(M, knee, ankle, 2.4 * w, SUIT, `legsuit${n}`, { hi: 1 });
  // The plates of the leg sit a tone under the rest of the armour, but for the lit front of the greave: the eye goes
  // to the head, the shoulders and the weapon first.
  const g = w * kit.greave;
  // Thigh: a flat-faced plate on the front of the leg, narrowing to the knee.
  const slim = kit.legs === 'slim';
  s.plate(
    add(add(hip, mul(thigh, slim ? 2.4 : 0.8)), mul(fwd, 0.7)),
    add(add(knee, mul(thigh, -3.6)), mul(fwd, 0.7)),
    3.4 * w,
    3.7 * w,
    PL,
    `thigh${n}`,
    fwd,
    { taper: [-0.12, -0.14], rim: true, round: 1, bias: -1 },
  );
  // Knee: a small angular cap standing off the joint.
  const pad = kit.legs === 'padded' ? 1.3 : 1;
  s.box(
    { o: knee, r: alongX(norm(add(fwd, mul(sub(thigh, shin), 0.5)))) },
    [2.6, 0, 0],
    [1.4 * w * pad, 2.3 * w * pad, 2.2 * w * pad],
    kit.knee,
    `knee${n}`,
    { rim: true, round: 0.7, taper: [0, -0.2] },
  );
  // Greave: a broad chamfered slab that flares to the boot, with a raised flat face that takes the light.
  const flare = kit.legs === 'wide' ? 0.26 : slim ? 0.1 : 0.2;
  s.plate(
    add(knee, mul(shin, 3)),
    add(ankle, mul(shin, 0.4)),
    3.6 * g,
    3.9 * g,
    PL,
    `shin${n}`,
    fwd,
    { taper: [flare, flare], rim: true, round: 0.9, bias: -1 },
  );
  s.plate(
    add(add(knee, mul(shin, 3.2)), mul(fwd, 2.9 * g)),
    add(add(ankle, mul(shin, -0.6)), mul(fwd, 3.7 * g)),
    0.7,
    2.2 * g,
    PL,
    `shinface${n}`,
    fwd,
    { taper: [0.16, 0], rim: true, hi: 4, round: 0.4 },
  );
  // What each class adds below the waist.
  const out: V3 = mv(rotZ(foot.yaw), [0, side, 0]);
  const mid = mul(add(knee, ankle), 0.5);
  const S: Frame = { o: mid, r: rotZ(foot.yaw) };
  if (kit.legs === 'wide') {
    // The Heavy: a second slab strapped to the outside, and a piston behind the knee.
    s.plate(
      add(add(knee, mul(shin, 1)), mul(out, 3.9 * g)),
      add(add(ankle, mul(shin, -1)), mul(out, 4.7 * g)),
      2.6 * g,
      1.1,
      PL,
      `side${n}`,
      fwd,
      { taper: [0, 0.2], rim: true, round: 0.6, bias: -1 },
    );
    s.cap(
      M,
      add(add(hip, mul(thigh, 4)), mul(fwd, -3.4)),
      add(mid, mul(fwd, -3.6)),
      0.9,
      STEEL,
      `piston${n}`,
    );
  } else if (kit.legs === 'cuffed') {
    // The Marksman: tall leather cuffs over the boots.
    s.box(S, [0.2, 0, -1.6], [4.1 * w, 4 * w, 2.2], LEATHER, `cuff${n}`, {
      round: 1,
      rim: true,
      hi: 3,
      taper: [0.12, 0.12],
    });
  } else if (kit.legs === 'banded') {
    // The Medic: a coloured band round the greave.
    s.box(S, [0.4, 0, 0.6], [4 * w, 4 * w, 0.8], kit.accent, `band${n}`, { round: 0.6, hi: 3 });
  } else if (kit.legs === 'padded' && side > 0) {
    // The Engineer: a tool roll strapped to the left thigh.
    const T: Frame = { o: add(mul(add(hip, knee), 0.5), mul(out, 3.8 * w)), r: rotZ(foot.yaw) };
    s.box(T, [0, 0, 0.6], [2.4, 1.3, 3], LEATHER, 'toolroll', { round: 0.7, rim: true });
    s.box(T, [0.6, side * 0.4, 4], [0.6, 0.6, 1.4], STEEL, 'tool', { round: 0.3, rim: true });
  } else if (slim) {
    // The Scout: straps round a bare calf.
    s.box(S, [0, 0, 2.4], [3 * w, 3 * w, 0.7], kit.accent, `strap${n}`, { round: 0.5, hi: 2 });
  }
  // Boot: heavy and square, a black sole, an ankle block, a separate toe cap.
  s.box(F, [1.2, 0, 0.8], [6 * g, 4 * g, 0.8], SUIT, `sole${n}`, { round: 0.7, hi: 1 });
  s.box(F, [-1, 0, 2.8], [3.9 * g, 3.8 * g, 2], PL, `boot${n}`, { round: 0.9, bias: -1 });
  s.box(F, [4.6, 0, 2.5], [2.8 * g, 4 * g, 1.8], PL, `toe${n}`, {
    round: 1,
    rim: true,
    taper: [-0.2, -0.1],
    hi: 4,
  });
  if (kit.cinder) {
    // Drop plates: a slab strapped over the greave, its foot scorched.
    s.plate(
      add(add(knee, mul(shin, 3.4)), mul(fwd, 2.6)),
      add(add(ankle, mul(shin, -0.6)), mul(fwd, 2.6)),
      1.4,
      3.2 * w,
      SCORCH,
      `cgreave${n}`,
      fwd,
      { taper: [0.1, 0], rim: true, round: 0.7 },
    );
  }
  // The leg behind falls a tone darker, so the two never merge.
  if (far)
    for (let i = first; i < s.prims.length; i++) {
      const q = s.prims[i] as Prim;
      s.prims[i] = { ...q, bias: (q.bias ?? 0) - 1, hi: Math.min(q.hi ?? 9, q.ramp.length - 3) };
    }
}

function hips(s: Sculpt, p: BodyPose, kit: MarineKit): void {
  const H: Frame = { o: p.pelvis, r: p.hips };
  const k = kit.bulk;
  const PL = kit.plate;
  s.box(H, [0, 0, -0.6], [4.2, 5.8 * k, 3.4], SUIT, 'hips', { round: 2.4, ...JOINT });
  s.box(H, [3.6, 0, -1.6], [1.7, 2.6, 3], PL, 'cod', { round: 1, taper: [0, 0.35], rim: true });
  for (const y of [-1, 1])
    s.box(H, [0, y * 6.6 * k, -1.4], [3, 1.4, 3], PL, `tasset${y}`, {
      round: 1,
      rot: rotX(y * 0.22),
      rim: true,
    });
  s.box(H, [0, 0, 2.3], [4.7, 6.5 * k, 1.2], LEATHER, 'belt', { round: 0.8, hi: 2 });
  s.box(H, [4.7, 0, 2.3], [0.7, 1.4, 1.2], kit.accent, 'buckle', { round: 0.4, rim: true });
  // Pouches ride on the belt, clear of the centre line.
  s.box(H, [3.6, 5 * k, 1], [1.8, 1.7, 2.2], LEATHER, 'pouchL', { round: 0.7, rim: true });
  s.box(H, [3.4, -5 * k, 1], [1.8, 1.7, 2.2], LEATHER, 'pouchR', { round: 0.7, rim: true });
  s.box(H, [-4.6, -3.4 * k, 0.8], [1.5, 2.2, 2], LEATHER, 'pouchB', { round: 0.7, rim: true });
}

function torso(s: Sculpt, T: Frame, kit: MarineKit): void {
  const k = kit.bulk;
  const PL = kit.plate;
  // The waist: bare suit, a dark gap between the chest and the belt.
  s.box(T, [0, 0, 1], [3.6, 4.8 * k, 4.4], SUIT, 'abs', { round: 2.2, hi: 1 });
  // The chest: a dark barrel under one big clean plate, wider at the shoulders, its top edge a lit bevel.
  s.box(T, [-0.8, 0, 9.6], [4.8, 9 * k, 5.6], PL, 'chest', {
    round: 2.2,
    taper: [0.1, 0.16],
    bias: -1,
  });
  s.box(T, [4, 0, 9.4], [2, 6.4 * k, 4], PL, 'breast', {
    round: 1,
    taper: [0, 0.2],
    rim: true,
    clean: true,
  });
  s.box(T, [3.4, 0, 14], [2, 6.8 * k, 1], PL, 'bevel', {
    round: 0.6,
    rot: rotY(0.5),
    bias: 1,
    hi: 4,
    clean: true,
  });
  if (kit.mark) s.box(T, [6, 0, 9], [0.5, 1.4, 1.5], kit.accent, 'mark', { round: 0.3 });
  // The neck: a dark collar in a raised gorget, so the chin always has shadow under it.
  s.box(T, [-0.2, 0, 15.6], [3.6, 4.6, 1.8], SUIT, 'collar', { round: 1.4, hi: 1 });
}

function pauldrons(s: Sculpt, T: Frame, kit: MarineKit): void {
  const q = kit.pauldron;
  const k = kit.bulk;
  const PL = kit.plate;
  const AC = kit.shoulderRamp;
  for (const side of [-1, 1] as const) {
    const n = side < 0 ? 'R' : 'L';
    const F = inside(T, [-0.6, side * (8 * k + 4.3 * q), 13], rotX(side * -0.3));
    let mark: V3 = [1, side * 4.5 * q, 1];
    switch (kit.shoulder) {
      case 'round':
        // Three layers: a domed shell, a flared lame under it in shadow, a bright rolled edge in the armour's colour.
        s.ell(F, [-0.2, side * 0.1, 0.9], [5.6 * q, 4.8 * q, 4.4 * q], AC, `pauldron${n}`, {
          rim: true,
        });
        s.box(F, [0, side * 0.9 * q, -1.9 * q], [5.7 * q, 4.7 * q, 2.3 * q], AC, `lame${n}`, {
          round: 2 * q,
          taper: [-0.08, -0.12],
          bias: -1,
        });
        s.box(F, [0, side * 1.3 * q, -4.4 * q], [6 * q, 5 * q, 0.8 * q], PL, `lip${n}`, {
          round: 0.7 * q,
          rim: true,
        });
        break;
      case 'slab':
        // Slab armour: a tall box standing higher than the chin, a second plate layered under it.
        s.box(F, [0, side * 0.6, 1.4], [5.2 * q, 3.9 * q, 4.2 * q], AC, `pauldron${n}`, {
          round: 1.5,
          rim: true,
          taper: [0, 0],
        });
        s.box(F, [0.2, side * 1.2, 4.2 * q], [5.3 * q, 3.4 * q, 0.9], PL, `band${n}`, {
          round: 0.6,
          rim: true,
        });
        s.box(F, [0, side * 1.4, -4.2 * q], [4.7 * q, 3.7 * q, 1.7 * q], PL, `lip${n}`, {
          round: 1,
          rim: true,
        });
        mark = [0, side * 5.4 * q, 0];
        break;
      case 'cap':
        s.box(F, [0, side * 0.2, 0.6], [5.2 * q, 4.6 * q, 3.4 * q], AC, `pauldron${n}`, {
          round: 2.4 * q,
          rim: true,
        });
        s.box(F, [0, side * 1.2 * q, -3.2 * q], [4.6 * q, 3.9 * q, 1.9 * q], PL, `lip${n}`, {
          round: 1.2 * q,
          rim: true,
        });
        break;
      case 'odd':
        // The Scout: one gold shell on the leading shoulder, a bare suit cap on the other.
        if (side > 0) {
          s.ell(F, [0, 0.6, 0.4], [6.4 * q, 5.6 * q, 5.8 * q], AC, 'pauldronL', { rim: true });
          s.box(F, [0, 1.4, -4 * q], [6 * q, 5 * q, 1.4 * q], PL, 'lipL', {
            round: 1 * q,
            rim: true,
          });
        } else {
          s.ell(F, [0.4, 0.6, -0.8], [4.6 * q, 4 * q, 4.4 * q], PL, 'pauldronR', { rim: true });
          continue;
        }
        break;
    }
    if (kit.shoulder !== 'slab')
      s.decal(
        F,
        mark,
        [0.1, side, 0.35],
        kit.helmet === 'dome' ? G_CROSS : side > 0 ? G_CHEVRON : G_TALLY,
        0.45,
      );
  }
}

function arm(s: Sculpt, side: -1 | 1, T: Frame, hand: V3, p: BodyPose, kit: MarineKit): void {
  const n = side < 0 ? 'R' : 'L';
  const w = kit.limb;
  const PL = kit.plate;
  const M = frame([0, 0, 0]);
  const sh = at(T, [-0.4, side * (8.6 * kit.bulk + 1.8), 11.6]);
  const hint = mv(T.r, side < 0 ? [-0.5, -0.8, -0.7] : [-0.4, 1.2, -0.3]);
  const el = ik(sh, hand, 9.6, 10.4, p.gun ? hint : [-0.6, side * 0.7, 0.2]);
  const fore = norm(sub(hand, el));
  s.cap(M, sh, el, 2.5 * w, SUIT, `upper${n}`, JOINT);
  s.ell({ o: el, r: I3 }, [0, 0, 0], [2.7 * w, 2.7 * w, 2.7 * w], PL, `elbow${n}`, {
    rim: true,
    bias: -1,
  });
  s.plate(
    add(el, mul(fore, 1.8)),
    add(hand, mul(fore, -2)),
    2.7 * w,
    2.7 * w,
    PL,
    `fore${n}`,
    [0, 0, 1],
    {
      taper: [-0.08, -0.08],
      rim: true,
    },
  );
  // A dark glove with a plate on its back, closed round whatever it holds.
  const H: Frame = { o: hand, r: alongX(fore) };
  s.box(H, [0.2, 0, 0], [2.3, 2.1, 2.1], SUIT, `hand${n}`, { round: 1, hi: 3 });
  s.box(H, [-0.2, 0, 1.4], [1.7, 1.8, 1], PL, `glove${n}`, { round: 0.7 });
}

/** The Marksman's duster: a back panel and two open front flaps to the shins, and a bandolier. */
function duster(s: Sculpt, H: Frame, T: Frame, kit: MarineKit, swing: number): void {
  const k = kit.bulk;
  const AC = kit.accent;
  // Everything hangs from the belt and flares; the flaps stand clear of the legs so the coat shows from the front.
  s.box(H, [-5.6, 0, -8.4], [1.1, 7.6 * k, 11.4], AC, 'coatback', {
    rot: rotY(0.2 + Math.abs(swing) * 0.4),
    round: 0.8,
    taper: [0, -0.26],
    rim: true,
  });
  for (const side of [-1, 1] as const) {
    s.box(H, [-1.8, side * 11.2 * k, -8.6], [4.8, 1, 11.4], AC, `coat${side}`, {
      rot: mm(rotX(side * 0.4), rotY(side * swing * 0.7)),
      round: 0.8,
      taper: [-0.34, 0],
      rim: true,
    });
    // The coat's front edges over the chest.
    s.box(T, [3.8, side * 6.4 * k, 5], [2.2, 2, 8], AC, `lapel${side}`, {
      rot: rotZ(side * 0.3),
      round: 0.8,
      rim: true,
    });
  }
  s.cap(T, [5.6, 5.4, 13], [5.8, -5, 3.4], 1, LEATHER, 'bandolier', { hi: 4 });
}

/** The Scout's scarf: a wrap at the throat and a tail that trails in the walk. */
function scarf(s: Sculpt, T: Frame, kit: MarineKit, swing: number): void {
  s.ell(T, [0.6, 0, 15.2], [5.4, 5.8, 2.1], kit.accent, 'scarf', { rim: true, hi: 3 });
  s.box(
    T,
    [-6.6 - Math.abs(swing) * 6, -4, 10 + Math.abs(swing) * 6],
    [0.9, 1.9, 5],
    kit.accent,
    'scarftail',
    {
      rot: rotY(0.5 + Math.abs(swing) * 2),
      round: 0.6,
      taper: [0, -0.2],
      rim: true,
      hi: 3,
    },
  );
}

/** The Medic's field case on its strap at the left hip. */
function medCase(s: Sculpt, H: Frame): void {
  const F = inside(H, [-1.6, 9.6, -4.4], rotX(0.1));
  const { plate, accent } = MARINE_KITS.medic;
  s.box(F, [0, -0.4, 4], [1.4, 0.8, 1.6], SUIT, 'casegrip', { round: 0.3 });
  s.box(F, [0, 0, -0.4], [4.8, 2, 3.5], plate, 'case', { round: 0.9, rim: true });
  s.box(F, [0, 0, 0.6], [5, 2.2, 0.7], accent, 'caseband', { round: 0.3 });
}

/**
 * M4e: the Cinder's drop armour over the class kit: charred ablative plates on the shoulders, chest and shins, a raised
 * collar, a heat shield on the back with fins swept past the shoulders and twin retro nozzles.
 */
function cinderArmour(s: Sculpt, T: Frame, kit: MarineKit, p: BodyPose): void {
  const k = kit.bulk;
  const q = kit.pauldron;
  const back = kit.pack === 'ammo' ? -15 : kit.pack === 'medic' ? -13.6 : -12.4;
  s.box(T, [back, 0, 8.6], [1.4, 7 * k, 7.8], SCORCH, 'cshield', {
    round: 1.1,
    rot: rotY(-0.1),
    taper: [0, 0.2],
    rim: true,
  });
  for (const side of [-1, 1] as const) {
    s.plate(
      at(T, [back + 0.6, side * 6.4 * k, 13]),
      at(T, [back - 4.4, side * 8.6 * k, 22]),
      0.8,
      2,
      SCORCH,
      `cfin${side}`,
      mv(T.r, [1, 0, 0]),
      { rim: true, taper: [-0.4, 0] },
    );
    s.cap(
      T,
      [back + 0.4, side * 3.4, 2],
      [back - 0.6, side * 3.6, -2],
      1.7,
      STEEL,
      `cnozzle${side}`,
      { rim: true },
    );
    s.ell(T, [back - 0.7, side * 3.6, -3], [1.2, 1.2, 0.8], FLASH, `cburn${side}`, {
      glow: p.flash ? 3 : 1,
    });
    // A second shell over each pauldron, burnt through to rust at the rim, an ember line under it.
    const F = inside(T, [-0.6, side * (8 * k + 4.7 * q), 14.6], rotX(side * -0.38));
    s.box(F, [0, side * 1.2, 1.8 * q], [6 * q, 4.6 * q, 1.9 * q], SCORCH, `cshell${side}`, {
      round: 1.4 * q,
      rim: true,
    });
    s.box(F, [0.2, side * 1.3, 0], [5.8 * q, 4.5 * q, 0.5], FLASH, `cember${side}`, {
      glow: 0,
      round: 0.3,
    });
  }
  s.box(T, [-1.4, 0, 16.4], [5, 6.4, 1.8], SCORCH, 'ccollar', { round: 1.2, rim: true });
  s.decal(T, [back - 1.5, 0, 10], [-1, 0, 0], G_CINDER);
}

function body(p: BodyPose, kit: MarineKit, view: V3, breath = 0): Model {
  const s = new Sculpt();
  // Which leg is behind: by the knees' and feet's depth along the view.
  const lag = dot(sub(add(p.footL.p, [0, 4, 0]), add(p.footR.p, [0, -4, 0])), view);
  leg(s, -1, p, kit, lag < -7);
  leg(s, 1, p, kit, lag > 7);
  hips(s, p, kit);
  const T = waist(p);
  T.o = add(T.o, [0, 0, -breath]);
  torso(s, T, kit);
  pack(s, T, kit, p.tick);
  pauldrons(s, T, kit);
  if (kit.cinder) cinderArmour(s, T, kit, p);
  const sunk = kit.helmet === 'bucket' ? -1.6 : 0;
  const Hd = inside(T, add([1, 0, 19.7 + sunk], p.headAt), p.headTurn);
  const bare = s.prims.length;
  helmet(s, Hd, kit, p);
  if (kit.cinder)
    s.box(Hd, [2.6, 0, 4.2], [3.4, 5.2, 1], SCORCH, 'cbrow', {
      round: 0.7,
      rim: true,
      rot: rotY(0.4),
    });
  s.shrink(bare, Hd.o, HEAD);
  // Lying down, the coat spreads along the ground under the legs instead of hanging through it.
  const coat = p.gun ? p.hips : mm(p.hips, rotY(-0.8));
  if (kit.duster) duster(s, { o: p.pelvis, r: coat }, T, kit, p.swing);
  if (kit.scarf) scarf(s, T, kit, p.swing);

  const ws = WEAPONS[kit.weapon];
  const g = p.gun;
  const handR = g ? at(g, [-0.2, 0, -2.2]) : (p.handR as V3);
  const handL = g ? at(g, ws.foregrip) : (p.handL as V3);
  arm(s, -1, T, handR, p, kit);
  arm(s, 1, T, handL, p, kit);
  if (kit.medCase) medCase(s, { o: p.pelvis, r: p.hips });

  let overlays: Model['overlays'];
  if (g) {
    ws.build(s, g, kit.visor);
    if (kit.weapon === 'heavygun') {
      // The feed: a steel chute from the drum on the shoulder down to the gun.
      const from = at(T, [-7, 6.6, 18]);
      const to = at(g, [1, 4.4, 0.6]);
      const mid = add(mul(add(from, to), 0.5), mv(T.r, [6, 6, 1]));
      const M = frame([0, 0, 0]);
      s.cap(M, from, mid, 1.2, kit.accent, 'feed', { hi: 3 });
      s.cap(M, mid, to, 1.2, kit.accent, 'feed', { hi: 3 });
    }
    if (p.flash)
      overlays = [
        { at: at(g, add(ws.muzzle, [2.6, 0, 0])), grid: ws.bigFlash ? G_FLASH_BIG : G_FLASH },
      ];
  }
  if (kit.brightEdge)
    s.prims.forEach((q, i) => {
      if (q.rim && q.ramp === kit.plate) s.prims[i] = { ...q, rim: kit.cinder ? 3 : 2 };
    });
  if (p.beacon >= 0) for (const y of [-6.4, 6.4]) beacon(s, T, [4, y, 17.4], p.beacon);
  return { prims: s.prims, decals: s.decals, ...(overlays ? { overlays } : {}) };
}

// --- frames -----------------------------------------------------------------------------------------------------------
/** World-space primitives and decals for one frame of a class (the rifleman by default). */
export function marineModel(
  cls: SoldierClass,
  f: Facing,
  pose: MarinePose,
  fr = 0,
  cinder = false,
): Model {
  const kit = cinder ? cinderKit(cls) : MARINE_KITS[cls];
  const yaw = facingFrame(f);
  const p = poseOf(pose, fr, kit);
  if (pose !== 'downed')
    return xformModel(
      body(p, kit, mtv(yaw, CAM_DIR), pose === 'idle' && fr >= 2 ? PX_UP : 0),
      yaw,
      [0, 0, 0],
    );

  // Slewed off the facing (22.5 or 67.5 degrees, whichever lies flattest across the screen) so a body never lies
  // foreshortened down the camera axis; the weapon on the ground on the side toward the viewer.
  const along = (a: number): V3 => mv(yaw, mv(rotZ(a), [1, 0, 0]));
  const across = (a: number): number => Math.abs(along(a)[0] - along(a)[1]);
  const slew = [Math.PI / 8, -Math.PI / 8, (3 * Math.PI) / 8, (-3 * Math.PI) / 8].reduce(
    (best, a) => (across(a) > across(best) + 1e-6 ? a : best),
  );
  const m = xformModel(
    body(p, kit, mtv(mm(yaw, rotZ(slew)), CAM_DIR)),
    mm(yaw, rotZ(slew)),
    [0, 0, 0],
  );
  const axis = along(slew);
  let side: V3 = [-axis[1], axis[0], 0];
  if (side[0] + side[1] < 0) side = mul(side, -1);
  const s = new Sculpt();
  const ws = WEAPONS[kit.weapon];
  const o = add(add(mul(side, 16), mul(axis, -ws.muzzle[0] / 2 + 3)), [0, 0, 2.2]);
  ws.build(s, { o, r: mm(alongX(axis), rotX(Math.PI / 2)) }, kit.visor);
  const out: Model = { prims: [...m.prims, ...s.prims], decals: m.decals };
  // The body lies centred on its tile, whichever way it fell.
  const mid = (i: 0 | 1): number => {
    const v = m.prims.map((q) => q.c[i]);
    return (Math.min(...v) + Math.max(...v)) / 2;
  };
  return xformModel(out, I3, [-mid(0), -mid(1), -Math.min(0, lowest(out.prims))]);
}

/** World-space primitives for one frame (decals excluded). */
export function soldierPrims(f: Facing, pose: SoldierPose, fr = 0): Prim[] {
  return marineModel('rifleman', f, pose, fr).prims;
}

/** One rendered frame of a class (MARINE_CELL, feet at UNIT_ANCHOR). */
export function marineFrame(
  cls: SoldierClass,
  f: Facing,
  pose: MarinePose,
  fr = 0,
  cinder = false,
): PixelBuffer {
  const m = marineModel(cls, f, pose, fr, cinder);
  return renderPrims(m.prims, {
    w: MARINE_CELL.w,
    h: MARINE_CELL.h,
    ox: UNIT_ANCHOR.x,
    oy: UNIT_ANCHOR.y - (pose === 'downed' ? DOWNED_LIFT : 0),
    scale: MARINE_SCALE,
    plate: MARINE_SHADING,
    decals: m.decals,
    ...(m.overlays ? { overlays: m.overlays } : {}),
  });
}

/** One rendered frame of the style test's rifleman. */
export function soldierFrame(f: Facing, pose: SoldierPose, fr = 0): PixelBuffer {
  return marineFrame('rifleman', f, pose, fr);
}

/** Rotate a direction with a facing's frame (exported for the lab's facing arrows). */
export function facingScreenDir(f: Facing): V3 {
  return mv(facingFrame(f), [1, 0, 0]);
}
