/**
 * The Colonial Defense Corps soldiers of the battle board: six classes on the shared stocky chibi body,
 * in powered combat armour. A full rounded helmet with a wide reflective visor tinted in the class accent
 * (eyes faintly visible through it), chunky layered plates over a dark under-suit, worn olive-drab paint
 * with scuffs and a squad number stencil on a pauldron, a bulky rifle.
 *
 *   paintSoldier(ctx, kind, 'idle' | 'aim' | 'downed', view, x, y, scale)
 *
 * Same conventions as `paintChibi` (floor point, pixels per rig unit, one of the five views; the board
 * mirrors three of them). The head turns towards the camera like the colonists' (`SOLDIER_HEAD_TURN`).
 * Poses are resolved once per class: the rifle is a rigid prop in a gun frame and both arms are solved to
 * hold it, so the aim pose looks right from every side.
 */
import { PALETTE } from '../../ui/theme';
import type { Ctx } from './geom';
import { capsuleShape, css, paint } from './geom';
import {
  hipPrims,
  packPrims,
  paintBracer,
  paintCape,
  paintChestArmour,
  paintLegArmour,
  paintPauldron,
  paintSoldierHead,
  paintSoldierHeadBack,
  type SoldierKind,
  type SoldierLook,
} from './parts/gear';
import { paintArm, paintHand, paintLeg } from './parts/limbs';
import { at, gunFrame, paintPrims, solveArm, type Frame } from './parts/prims';
import { paintTorso } from './parts/torso';
import { WEAPONS, weaponPrims, type WeaponKind } from './parts/weapons';
import { makePose, type Pose } from './pose';
import { BODY, HEAD, solveRig } from './rig';
import type { ChibiSpec, View } from './types';

export type { SoldierKind } from './parts/gear';
export const SOLDIER_KINDS: readonly SoldierKind[] = [
  'rifleman',
  'marksman',
  'heavy',
  'medic',
  'engineer',
  'scout',
];
export type SoldierState = 'idle' | 'aim' | 'downed';
export const SOLDIER_STATES: readonly SoldierState[] = ['idle', 'aim', 'downed'];

/** A visor may turn a little further from the camera than a colonist's head (rad, see HEAD_TURN_MAX). */
export const SOLDIER_HEAD_TURN = 0.7;

export function isSoldierKind(k: string): k is SoldierKind {
  return (SOLDIER_KINDS as readonly string[]).includes(k);
}

/** Visor colour of a class (the scout carries the rifleman's). */
export function soldierAccent(kind: SoldierKind): number {
  return kind === 'scout' ? PALETTE.classAccent.rifleman : PALETTE.classAccent[kind];
}

const MEDIC_GREEN = 0x2fae5a;
const SUIT = 0x24292b;

interface Def {
  spec: ChibiSpec;
  look: SoldierLook;
  weapon: WeaponKind;
  /** Aim pose: gun origin offset from the right shoulder. */
  aimAt: readonly [number, number, number];
}

function makeSpec(build: ChibiSpec['build'], accent: number): ChibiSpec {
  return {
    skin: 0x8a7a66,
    build,
    stature: 1,
    age: 'adult',
    jaw: 'round',
    eyes: 'round',
    eyeColor: 0x2a1c14,
    brows: 'thin',
    nose: 'button',
    facialHair: 'none',
    freckles: false,
    hair: 'bald',
    hairColor: 0x2e2623,
    outfit: {
      base: 'shirt',
      top: SUIT,
      bottom: SUIT,
      layer: 'none',
      outer: SUIT,
      sleeves: 'long',
      boots: 0x2a2e2b,
    },
    headgear: 'none',
    headgearColor: 0x555555,
    accessories: ['gloves'],
    tool: 'none',
    accent,
    mood: 'focused',
  };
}

type LookIn = Omit<SoldierLook, 'kind' | 'accent' | 'suit' | 'visorTop' | 'visorBot'> &
  Partial<Pick<SoldierLook, 'visorTop' | 'visorBot'>>;

function makeLook(kind: SoldierKind, o: LookIn): SoldierLook {
  return {
    kind,
    accent: soldierAccent(kind),
    suit: SUIT,
    visorTop: 0.3,
    visorBot: -0.36,
    ...o,
  };
}

const DEFS: Readonly<Record<SoldierKind, Def>> = {
  rifleman: {
    spec: makeSpec('average', 0),
    look: makeLook('rifleman', {
      paint: 0x687042,
      trim: 0x3e432f,
      limb: 0x5d643b,
      helmet: 0x646b40,
      helmetScale: 1.05,
      visorW: 1.05,
      hood: null,
      lamp: false,
      chinHeavy: false,
      pauldron: 9.4,
      chest: 2.0,
      cape: null,
      pack: 'field',
      packCol: 0x5a5d3c,
      cross: null,
      number: '07',
      stripe: 0xb89a2c,
    }),
    weapon: 'rifle',
    aimAt: [3, -4, -7],
  },
  marksman: {
    spec: makeSpec('slim', 0),
    look: makeLook('marksman', {
      paint: 0x777c58,
      trim: 0x41473a,
      limb: 0x666c4c,
      helmet: 0x6b7150,
      helmetScale: 1.0,
      visorW: 0.95,
      hood: 0x4d5a46,
      lamp: false,
      chinHeavy: false,
      pauldron: 6.6,
      chest: 0.9,
      cape: 0x4d5a46,
      pack: 'slim',
      packCol: 0x474e3b,
      cross: null,
      number: '12',
      stripe: 0x3a96aa,
    }),
    weapon: 'longrifle',
    aimAt: [3, -4, -6.4],
  },
  heavy: {
    spec: makeSpec('sturdy', 0),
    look: makeLook('heavy', {
      paint: 0x586040,
      trim: 0x32362c,
      limb: 0x4f5638,
      helmet: 0x535a3c,
      helmetScale: 1.1,
      visorW: 1.0,
      hood: null,
      lamp: false,
      chinHeavy: true,
      pauldron: 13.2,
      chest: 3.6,
      cape: null,
      pack: 'heavy',
      packCol: 0x4a4d3c,
      cross: null,
      number: '03',
      stripe: 0xb04030,
    }),
    weapon: 'mg',
    aimAt: [2.4, -4.6, -8],
  },
  medic: {
    spec: makeSpec('average', MEDIC_GREEN),
    look: makeLook('medic', {
      paint: 0xd4d1c2,
      trim: 0x8e9082,
      limb: 0x646b3f,
      helmet: 0xd0cdbd,
      helmetScale: 1.05,
      visorW: 1.05,
      hood: null,
      lamp: false,
      chinHeavy: false,
      pauldron: 9.6,
      chest: 2.0,
      cape: null,
      pack: 'medic',
      packCol: 0xcfcab9,
      cross: MEDIC_GREEN,
      number: '21',
      stripe: 0x2fae5a,
    }),
    weapon: 'compact',
    aimAt: [3, -4, -7],
  },
  engineer: {
    spec: makeSpec('average', 0),
    look: makeLook('engineer', {
      paint: 0x7b7044,
      trim: 0x4a432e,
      limb: 0x6a6038,
      helmet: 0x756a40,
      helmetScale: 1.06,
      visorW: 1.05,
      hood: null,
      lamp: true,
      chinHeavy: false,
      pauldron: 10,
      chest: 2.2,
      cape: null,
      pack: 'tool',
      packCol: 0x5a5238,
      cross: null,
      number: '15',
      stripe: 0xc8651c,
    }),
    weapon: 'breacher',
    aimAt: [3, -4, -7],
  },
  scout: {
    spec: makeSpec('slim', 0),
    look: makeLook('scout', {
      paint: 0x626a41,
      trim: 0x373c2d,
      limb: 0x555d38,
      helmet: 0x5e663f,
      helmetScale: 0.93,
      visorW: 0.86,
      visorTop: 0.24,
      visorBot: -0.3,
      hood: null,
      lamp: false,
      chinHeavy: false,
      pauldron: 6.2,
      chest: 0.6,
      cape: null,
      pack: 'light',
      packCol: 0x4d5440,
      cross: null,
      number: '09',
      stripe: 0xb89a2c,
    }),
    weapon: 'carbine',
    aimAt: [3, -4, -6.2],
  },
};

export function soldierSpec(kind: SoldierKind): ChibiSpec {
  return DEFS[kind].spec;
}
export function soldierLook(kind: SoldierKind): SoldierLook {
  return DEFS[kind].look;
}
export function soldierWeapon(kind: SoldierKind): WeaponKind {
  return DEFS[kind].weapon;
}

// ---------------------------------------------------------------- poses

export interface ResolvedSoldier {
  pose: Pose;
  gun: Frame;
  /** The weapon lies on the ground (downed). */
  dropped: boolean;
}

const leg = (hip: number, knee: number) => ({ hip, knee });
const cache = new Map<string, ResolvedSoldier>();

function bodyPose(state: SoldierState, kind: SoldierKind): Partial<Pose> {
  const heavy = kind === 'heavy';
  switch (state) {
    case 'idle':
      return {
        legs: [leg(0.05, 0.07), leg(-0.1, 0.22)],
        lean: 0.04,
        sway: -0.5,
        headTilt: 0.04,
        breath: 0.3,
        hold: 2,
        mood: 'focused',
      };
    case 'aim':
      return {
        legs: heavy ? [leg(-0.42, 0.14), leg(0.5, 0.42)] : [leg(-0.34, 0.1), leg(0.42, 0.36)],
        lean: 0.08,
        sway: 1.2,
        headTilt: -0.03,
        breath: 0.2,
        hold: 2,
        mood: 'focused',
      };
    case 'downed':
      return {
        legs: [leg(0.3, 0.1), leg(-0.2, 0.6)],
        lean: 0,
        roll: -Math.PI / 2,
        headTilt: -0.14,
        breath: 0,
        mood: 'hurt',
        blink: true,
      };
  }
}

/** Figure height in rig units (feet to the top of the helmet). */
export function soldierHeight(kind: SoldierKind): number {
  const rig = solveRig(DEFS[kind].spec, makePose({}), 'front');
  return -rig.head.c.y + HEAD.Ru * DEFS[kind].look.helmetScale;
}

export function resolveSoldier(kind: SoldierKind, state: SoldierState): ResolvedSoldier {
  const key = `${kind}:${state}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const d = DEFS[kind];
  const body = makePose(bodyPose(state, kind));
  const rig0 = solveRig(d.spec, body, 'side');
  const shA = rig0.arms[0].shoulder;
  const shB = rig0.arms[1].shoulder;
  let pose: Pose;
  let gun: Frame;
  if (state === 'downed') {
    pose = makePose({
      ...bodyPose('downed', kind),
      arms: [
        { sh: -0.5, el: 0.5, abd: 0.95 },
        { sh: 0.3, el: 1.3, abd: -0.45 },
      ],
    });
    // the rifle lies beside the body, along it
    gun = {
      o: { f: -1, u: soldierHeight(kind) * 0.42, l: shA.l + 14 },
      ex: { f: 0, u: 1, l: 0 },
      ey: { f: 1, u: 0, l: 0 },
      ez: { f: 0, u: 0, l: 1 },
    };
  } else {
    const aim = state === 'aim';
    const [ox, oy, oz] = aim ? d.aimAt : [3, -9, d.aimAt[2]];
    gun = gunFrame(
      { f: shA.f + ox, u: shA.u + oy, l: shA.l + oz },
      aim ? 0.02 : -0.5,
      aim ? 0.02 : 0.05,
    );
    const w = WEAPONS[d.weapon];
    const foreX = Math.min(w.fore[0], aim ? 15 : 9);
    const armA = solveArm(shA, 1, at(gun, ...w.grip));
    const armB = solveArm(shB, -1, at(gun, foreX, w.fore[1], w.fore[2]));
    pose = makePose({ ...bodyPose(state, kind), arms: [armA, armB] });
  }
  const r: ResolvedSoldier = { pose, gun, dropped: state === 'downed' };
  cache.set(key, r);
  return r;
}

// ---------------------------------------------------------------- painting

function paintContactShadow(ctx: Ctx, lying: boolean, w: number): void {
  const rx = lying ? w * 1.1 : w * 0.5;
  const ry = lying ? 7 : 5;
  const cx = lying ? 0 : -1;
  ctx.save();
  ctx.fillStyle = css(0x0c0810, 0.16);
  ctx.beginPath();
  ctx.ellipse(cx, 0.4, rx * 1.12, ry * 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(0x0c0810, 0.26);
  ctx.beginPath();
  ctx.ellipse(cx, 0.4, rx * 0.82, ry * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface SoldierOpts {
  /** Lying direction for the downed pose: canvas rotation of the figure (radians; -PI/2 = head left). */
  lie?: number;
  /** Skip the contact shadow (the 2D fallback has its own). */
  noShadow?: boolean;
}

/** Draws one soldier. `(x, y)` is the floor point between the feet; `scale` is pixels per rig unit. */
export function paintSoldier(
  ctx: Ctx,
  kind: SoldierKind,
  state: SoldierState,
  view: View | number,
  x: number,
  y: number,
  scale: number,
  opts: SoldierOpts = {},
): void {
  const d = DEFS[kind];
  const lk = d.look;
  const res = resolveSoldier(kind, state);
  const rig = solveRig(d.spec, res.pose, view, { headTurnMax: SOLDIER_HEAD_TURN });
  const k = scale * d.spec.stature;
  const power = state === 'aim' ? 1 : state === 'idle' ? 0.72 : 0.12;
  const lying = state === 'downed';
  const figH = soldierHeight(kind);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (lying) {
    // The body lies on the ground plane: foreshortened, centred on the floor point.
    ctx.scale(1, 0.8);
    if (!opts.noShadow) paintContactShadow(ctx, true, figH);
    const th = opts.lie ?? -1.2;
    const half = figH / 2;
    ctx.translate(-half * Math.sin(th), -9 + half * Math.cos(th));
    ctx.rotate(th);
  } else if (!opts.noShadow) paintContactShadow(ctx, false, 40);

  const proj = (p: { f: number; u: number; l: number }) => rig.P(p);
  const sa = rig.v.sa;
  const gunPrims = weaponPrims(d.weapon, res.gun, lk.accent);
  const gunZ = proj(at(res.gun, 0, 0, 0)).z;

  // behind everything: the hood drape and the cape
  ctx.save();
  ctx.translate(rig.head.c.x, rig.head.c.y);
  ctx.rotate(rig.head.rot);
  paintSoldierHeadBack(ctx, rig.head, lk);
  ctx.restore();
  if (sa >= -0.05) paintCape(ctx, rig, lk);

  const packs = packPrims(rig, lk);
  if (sa >= -0.05) paintPrims(ctx, proj, packs);

  const arms = rig.arms;
  const behind = (a: (typeof arms)[number]): boolean => rig.P(a.shoulder).z < -2;
  const drawArm = (a: (typeof arms)[number]): void => {
    paintArm(ctx, rig, a);
    paintBracer(ctx, rig, lk, a);
    paintPauldron(ctx, rig, lk, a);
  };
  for (const a of arms)
    if (behind(a)) {
      drawArm(a);
      paintHand(ctx, rig, a);
    }

  const legs = [...rig.legs].sort((a, b) => rig.P(a.hip).z - rig.P(b.hip).z);
  for (const lg of legs) {
    paintLeg(ctx, rig, lg);
    paintLegArmour(ctx, rig, lk, lg);
  }

  // neck seal
  const nb = rig.P(rig.spine(BODY.torso - 3));
  paint(ctx, capsuleShape(nb, { x: rig.head.c.x, y: rig.head.c.y + 5 }, 5.6, 5.4), 0x24272a, {
    k: 1.2,
    h: 0.8,
  });

  paintTorso(ctx, rig);
  paintChestArmour(ctx, rig, lk);
  if (sa < -0.05) {
    paintCape(ctx, rig, lk);
    paintPrims(ctx, proj, packs);
  }
  paintPrims(ctx, proj, hipPrims(rig, lk));

  // a rifle pointing away is hidden by the body: draw it before the near arm
  const away = !res.dropped && proj(at(res.gun, 22, 0, 0)).z < gunZ - 6;
  const gunBefore = away && sa < -0.4;
  if (gunBefore) paintPrims(ctx, proj, gunPrims);

  const late: (typeof arms)[number][] = [];
  for (const a of arms)
    if (!behind(a)) {
      drawArm(a);
      if (rig.P(a.hand).z >= gunZ - 1.5 || res.dropped) late.push(a);
      else paintHand(ctx, rig, a);
    }
  if (!gunBefore) paintPrims(ctx, proj, gunPrims);
  for (const a of late) paintHand(ctx, rig, a);

  // head
  ctx.save();
  ctx.translate(rig.head.c.x, rig.head.c.y);
  ctx.rotate(rig.head.rot);
  paintSoldierHead(ctx, rig, lk, power);
  ctx.restore();
  ctx.restore();
}
