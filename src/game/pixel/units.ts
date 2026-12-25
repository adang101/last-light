/**
 * The P1 battle roster as pixel unit specs: one entry per look the battle can show (the art kinds of
 * src/game/art/unitArt.ts, plus Kel-Vas's own body and the Pale), each with its frame cell, feet anchor,
 * model scale and the builder that sculpts it. `unitFrame` renders any frame of any unit; the hit
 * pose and the downed / destroyed pose are generic for every non-Marine body (a knock-back from the
 * hips with a split in the shell, and the topple of the Marine's downed rule with the emissives dimmed, the
 * constructs' plates coming apart as they fall).
 *
 * Cells are whole multiples of 8 px and as small as the unit allows (80 x 80 for a Marine), so atlases
 * stay small; anything that would not fit (a Breaker on its three legs, a Skiff's wings) gets a bigger
 * cell. Facing names are the grid directions of soldier.ts (`FACINGS`); see atlas.ts for the screen
 * facing order the battle uses.
 */
import { PixelBuffer, type Grid } from './buffer';
import {
  colossus,
  colossusEnraged,
  hierarch,
  kelVas,
  mote,
  sentry,
  skiff,
  skitter,
  stalker,
  stalkerCloak,
  walker,
  walkerCrippled,
  warden,
  type Build,
} from './constructs';
import { comeApart, dimGlow, lowest, pivotModel, topple, xformModel, type Model } from './model';
import { gleaner, hush, thresher, thresherWreck, winnower, winnowerWreck } from './pale';
import {
  HULL_SCALE,
  ploughCore,
  ploughCoreOpen,
  ploughCoreWreck,
  ploughLeg,
  ploughLegDamaged,
  ploughLegWreck,
} from './plough';
import { bulldog, bulldogWreck, kitTurret, mule, muleWreck, reconDrone, turret } from './support';
import { EMBER, GHOST, OUTLINE, PEARL, SHADOW, SINEW, TEAL, VIOLET } from './palette';
import { I3, mm, renderPrims, rotX, rotY, type PlateShading } from './rig';
import { AEGIS_SHADE, BONE_BANDS, PALE_SHADE, SHELL_BANDS, shadeOf, type ShadeSpec } from './shade';
import {
  DOWNED_LIFT,
  MARINE_CELL,
  MARINE_SCALE,
  MARINE_SHADING,
  UNIT_ANCHOR,
  UNIT_SCALE,
  facingFrame,
  marineFrame,
  type Facing,
  type SoldierClass,
} from './soldier';

/** Every pose of the battle atlas, in sheet row order. */
export const UNIT_POSES = ['idle', 'walk', 'aim', 'shoot', 'hit', 'downed'] as const;
export type UnitPose = (typeof UNIT_POSES)[number];
/** Frames per facing of each pose (the same for every unit, so one frame table fits all). */
export const POSE_FRAMES: Readonly<Record<UnitPose, number>> = {
  idle: 4,
  walk: 6,
  aim: 1,
  shoot: 3,
  hit: 1,
  downed: 2,
};
/**
 * Suggested playback, in ms a frame (shoot plays once, downed loops its blink). A walk cycle is two steps in
 * POSE_FRAMES.walk * POSE_MS.walk = 360 ms: a quick step, since a move crosses a tile in 110 ms
 * and a short one must still show a whole step.
 */
export const POSE_MS: Readonly<Record<UnitPose, number>> = {
  idle: 260,
  walk: 60,
  aim: 1000,
  shoot: 60,
  hit: 180,
  downed: 600,
};

export const PIXEL_UNIT_KINDS = [
  'rifleman',
  'marksman',
  'heavy',
  'engineer',
  'medic',
  'scout',
  'turret',
  'mote',
  'skitter',
  'warden',
  'sentry',
  'stalker',
  'stalker_cloak',
  'colossus',
  'colossus_enraged',
  'walker',
  'walker_crippled',
  'skiff',
  'hierarch',
  'kel_vas',
  'hush',
  'gleaner',
  'winnower',
  'thresher',
  // M4e: the Cinders (each class in its drop armour) and the Hangar's support units.
  'cinder_rifleman',
  'cinder_marksman',
  'cinder_heavy',
  'cinder_engineer',
  'cinder_medic',
  'cinder_scout',
  'recon_drone',
  'kit_turret',
  'mule',
  'bulldog',
  // M4g: the Plough's parts and their state looks (plough.ts)
  'plough_core',
  'plough_core_open',
  'plough_leg',
  'plough_leg_damaged',
] as const;
export type PixelUnitKind = (typeof PIXEL_UNIT_KINDS)[number];

export interface PixelUnitSpec {
  kind: PixelUnitKind;
  faction: 'squad' | 'aegis' | 'pale';
  /** Frame cell (px) and the feet anchor inside it. */
  cell: { w: number; h: number };
  anchor: { x: number; y: number };
  /** Model units to pixels. */
  scale: number;
  /** Expected standing height in px (idle, any facing), for tests and HUD placement. */
  height: readonly [number, number];
  /** Contact shadow ellipse radii, px (the battle draws it under the sprite). */
  shadow: { rx: number; ry: number };
  /** Model z the hit pose pitches back about (its hips). */
  hitPivot: number;
  /** Downed frames draw the lying body this many px above the anchor (it is centred on the feet). */
  downedLift: number;
  /** A Marine class (soldier.ts), or the builder of a construct, alien or turret. */
  marine?: SoldierClass;
  /** M4e: the Marine in Cinder drop armour (soldier.ts `cinderKit`). */
  cinder?: boolean;
  build?: Build;
  /** The light on armour (rig.ts PlateShading), and a walk posed from its six frames, not from the old four keys. */
  plate?: PlateShading;
  /** Drawn translucent (the cloaked Stalker): its outline uses the ghost ramp too. */
  ghost?: boolean;
  /**
   * How it goes down: `topple` (falls onto its side, the default) or `settle` (drops where it is,
   * tilted: hovering drones and ships crash, a Breaker slumps onto its buckled legs). `wreck` is the
   * body that settles (default: the unit's own idle body). `stand`: the wreck is drawn exactly as built (the Plough's
   * parts, whose wrecks stay on the board).
   */
  fall?: 'topple' | 'settle' | 'stand';
  /** The fallen body comes apart (model.ts `comeApart`): the constructs, whose plates nothing holds any more. */
  apart?: { spread: number; tip: number; sink: number };
  /** Where a hit shows on the body: model height of the split, and its picture. */
  crack?: { z: number; grid: Grid };
  wreck?: Build;
  /** Where the strip and the hits sit, px above the feet, when the figure's own top is the wrong place (the Plough). */
  marks?: { head: number; chest: number };
  /** Cast shadows and depth (shade.ts), and this unit's own light bands: absent for a unit drawn the plain way. */
  shade?: ShadeSpec;
  bands?: readonly number[];
}

/** The strip sits over the crown (a little higher over the Engineer's arm), whatever aerials, fins and guns stand up. */
const MARINE_HEAD: Readonly<Partial<Record<SoldierClass, number>>> = { engineer: 56, medic: 53 };

const marine = (cls: SoldierClass, cinder = false): PixelUnitSpec => ({
  kind: cinder ? (`cinder_${cls}` as PixelUnitKind) : cls,
  faction: 'squad',
  cell: { ...MARINE_CELL },
  anchor: { ...UNIT_ANCHOR },
  scale: MARINE_SCALE,
  height: [50, cls === 'engineer' ? 72 : 63],
  shadow: { rx: 13, ry: 6 },
  hitPivot: 24,
  downedLift: DOWNED_LIFT,
  marine: cls,
  marks: { head: MARINE_HEAD[cls] ?? 51, chest: 32 },
  ...(cinder ? { cinder: true, height: [50, cls === 'engineer' ? 72 : 68] as const } : {}),
});

function unit(
  kind: PixelUnitKind,
  faction: PixelUnitSpec['faction'],
  build: Build,
  o: Omit<PixelUnitSpec, 'kind' | 'faction' | 'build'>,
): PixelUnitSpec {
  return { kind, faction, build, ...o };
}

const SMALL = { cell: { w: 64, h: 64 }, anchor: { x: 32, y: 55 } };

/** How the constructs are lit (shade.ts). */
const SHELL = { shade: AEGIS_SHADE, bands: SHELL_BANDS } as const;
const GROWN = { shade: PALE_SHADE, bands: BONE_BANDS } as const;
/** A hit splits a shell: a black crack with the light coming through it. */
const SPLIT: Grid = {
  rows: [
    '..k....k.',
    '..kk..kk.',
    '...ktkk..',
    'kkktTtk..',
    '..ktTTtkk',
    '...ktTk..',
    '..kkktk..',
    '.kk..kk..',
    '.k....k..',
  ],
  key: { k: VIOLET[0] as number, t: TEAL[3] as number, T: TEAL[4] as number },
};
const SPLIT_SMALL: Grid = {
  rows: ['k...k', '.ktk.', 'ktTtk', '.ktk.', 'k..k.'],
  key: SPLIT.key,
};
/** The enraged and the damaged run ember. */
const SPLIT_HOT: Grid = {
  ...SPLIT,
  key: { k: VIOLET[0] as number, t: EMBER[2] as number, T: EMBER[4] as number },
};
/** Bone breaks dull: a dark hole and the sinew under it, no light. */
const BREAK: Grid = {
  rows: ['.k...k.', '.kk.kk.', '..kskk.', 'kkssk..', '.ksskkk', '..kk...', '.kk....'],
  key: { k: SINEW[0] as number, s: SINEW[2] as number },
};
const APART = { spread: 3.4, tip: 0.32, sink: 0.8 };

const PLOUGH_CORE_SPEC = {
  ...SHELL,
  cell: { w: 160, h: 192 },
  anchor: { x: 80, y: 170 },
  scale: HULL_SCALE,
  shadow: { rx: 40, ry: 19 },
  hitPivot: 60,
  fall: 'stand' as const,
  wreck: ploughCoreWreck,
  downedLift: 0,
};
/** The strip and the hits of a leg sit on its shin, clear of the hull and of its neighbours. */
const PLOUGH_LEG_SPEC = {
  ...SHELL,
  cell: { w: 120, h: 152 },
  anchor: { x: 60, y: 134 },
  scale: 1,
  shadow: { rx: 17, ry: 8 },
  hitPivot: 20,
  fall: 'stand' as const,
  wreck: ploughLegWreck,
  marks: { head: 26, chest: 24 },
  downedLift: 0,
};

export const PIXEL_UNITS: Readonly<Record<PixelUnitKind, PixelUnitSpec>> = {
  rifleman: marine('rifleman'),
  marksman: marine('marksman'),
  heavy: marine('heavy'),
  engineer: marine('engineer'),
  medic: marine('medic'),
  scout: marine('scout'),
  turret: unit('turret', 'squad', turret, {
    plate: MARINE_SHADING,
    ...SMALL,
    scale: 1.25,
    height: [24, 38],
    shadow: { rx: 9, ry: 4 },
    hitPivot: 8,
    downedLift: 2,
  }),
  mote: unit('mote', 'aegis', mote, {
    ...SHELL,
    ...SMALL,
    scale: 0.9,
    height: [17, 24],
    shadow: { rx: 6, ry: 3 },
    hitPivot: 20,
    fall: 'settle',
    apart: { spread: 4, tip: 0.8, sink: 0.2 },
    crack: { z: 22, grid: SPLIT_SMALL },
    downedLift: 2,
  }),
  skitter: unit('skitter', 'aegis', skitter, {
    ...SHELL,
    cell: { w: 64, h: 64 },
    anchor: { x: 32, y: 52 },
    scale: 0.9,
    height: [22, 33],
    shadow: { rx: 12, ry: 5 },
    hitPivot: 10,
    apart: { spread: 2.4, tip: 0.5, sink: 0.7 },
    crack: { z: 13, grid: SPLIT_SMALL },
    fall: 'settle',
    downedLift: 2,
  }),
  warden: unit('warden', 'aegis', warden, {
    ...SHELL,
    cell: { w: 80, h: 88 },
    anchor: { x: 40, y: 76 },
    scale: UNIT_SCALE,
    height: [51, 64],
    shadow: { rx: 12, ry: 6 },
    hitPivot: 30,
    apart: APART,
    crack: { z: 40, grid: SPLIT },
    downedLift: 10,
  }),
  sentry: unit('sentry', 'aegis', sentry, {
    cell: { w: 80, h: 80 },
    anchor: { x: 40, y: 72 },
    ...SHELL,
    scale: UNIT_SCALE,
    height: [52, 66],
    shadow: { rx: 11, ry: 5 },
    hitPivot: 30,
    apart: APART,
    crack: { z: 41, grid: SPLIT },
    downedLift: 10,
  }),
  stalker: unit('stalker', 'aegis', stalker, {
    ...SHELL,
    cell: { w: 72, h: 72 },
    anchor: { x: 36, y: 62 },
    scale: 1,
    height: [36, 50],
    shadow: { rx: 12, ry: 5 },
    hitPivot: 24,
    apart: APART,
    crack: { z: 28, grid: SPLIT },
    downedLift: 6,
  }),
  stalker_cloak: unit('stalker_cloak', 'aegis', stalkerCloak, {
    cell: { w: 72, h: 72 },
    anchor: { x: 36, y: 62 },
    scale: 1,
    height: [36, 50],
    shadow: { rx: 12, ry: 5 },
    hitPivot: 24,
    downedLift: 6,
    ghost: true,
  }),
  colossus: unit('colossus', 'aegis', colossus, {
    ...SHELL,
    cell: { w: 96, h: 88 },
    anchor: { x: 48, y: 72 },
    scale: 1.15,
    height: [56, 74],
    shadow: { rx: 18, ry: 8 },
    hitPivot: 20,
    apart: { spread: 3.6, tip: 0.22, sink: 0.88 },
    crack: { z: 37, grid: SPLIT },
    downedLift: 10,
  }),
  colossus_enraged: unit('colossus_enraged', 'aegis', colossusEnraged, {
    ...SHELL,
    cell: { w: 96, h: 88 },
    anchor: { x: 48, y: 72 },
    scale: 1.15,
    height: [58, 80],
    shadow: { rx: 18, ry: 8 },
    hitPivot: 20,
    apart: { spread: 3.6, tip: 0.22, sink: 0.88 },
    crack: { z: 37, grid: SPLIT_HOT },
    downedLift: 10,
  }),
  walker: unit('walker', 'aegis', walker, {
    ...SHELL,
    cell: { w: 128, h: 112 },
    anchor: { x: 64, y: 90 },
    scale: 0.95,
    height: [78, 90],
    shadow: { rx: 28, ry: 13 },
    hitPivot: 40,
    fall: 'settle',
    wreck: walkerCrippled,
    apart: { spread: 7, tip: 0.5, sink: 0.55 },
    crack: { z: 48, grid: SPLIT },
    downedLift: 0,
  }),
  walker_crippled: unit('walker_crippled', 'aegis', walkerCrippled, {
    ...SHELL,
    cell: { w: 128, h: 120 },
    anchor: { x: 64, y: 90 },
    scale: 0.95,
    height: [50, 64],
    shadow: { rx: 28, ry: 13 },
    hitPivot: 12,
    fall: 'settle',
    apart: { spread: 7, tip: 0.5, sink: 0.55 },
    crack: { z: 18, grid: SPLIT },
    downedLift: 0,
  }),
  skiff: unit('skiff', 'aegis', skiff, {
    ...SHELL,
    cell: { w: 112, h: 112 },
    anchor: { x: 56, y: 88 },
    scale: 1.1,
    height: [26, 44],
    shadow: { rx: 22, ry: 10 },
    hitPivot: 34,
    fall: 'settle',
    apart: { spread: 4, tip: 0.2, sink: 0.7 },
    crack: { z: 36, grid: SPLIT },
    downedLift: 0,
  }),
  hierarch: unit('hierarch', 'aegis', hierarch, {
    ...SHELL,
    cell: { w: 96, h: 112 },
    anchor: { x: 48, y: 100 },
    scale: 1,
    height: [66, 78],
    shadow: { rx: 14, ry: 6 },
    hitPivot: 30,
    apart: { spread: 4, tip: 0.3, sink: 0.7 },
    crack: { z: 42, grid: SPLIT },
    downedLift: 12,
  }),
  kel_vas: unit('kel_vas', 'aegis', kelVas, {
    ...SHELL,
    cell: { w: 112, h: 112 },
    anchor: { x: 56, y: 98 },
    scale: 1.2,
    height: [74, 97],
    shadow: { rx: 16, ry: 7 },
    hitPivot: 30,
    apart: { spread: 3.6, tip: 0.24, sink: 0.8 },
    crack: { z: 40, grid: SPLIT },
    downedLift: 12,
  }),
  hush: unit('hush', 'pale', hush, {
    ...GROWN,
    ...SMALL,
    scale: 1.15,
    height: [28, 40],
    shadow: { rx: 7, ry: 3 },
    hitPivot: 22,
    crack: { z: 27, grid: BREAK },
    downedLift: 4,
  }),
  gleaner: unit('gleaner', 'pale', gleaner, {
    ...GROWN,
    cell: { w: 80, h: 88 },
    anchor: { x: 40, y: 76 },
    scale: 1,
    height: [48, 60],
    shadow: { rx: 11, ry: 5 },
    hitPivot: 29,
    crack: { z: 33, grid: BREAK },
    downedLift: 10,
  }),
  winnower: unit('winnower', 'pale', winnower, {
    ...GROWN,
    cell: { w: 64, h: 96 },
    anchor: { x: 32, y: 80 },
    scale: 1,
    height: [54, 70],
    shadow: { rx: 15, ry: 7 },
    hitPivot: 6,
    fall: 'settle',
    wreck: winnowerWreck,
    crack: { z: 32, grid: BREAK },
    downedLift: 2,
  }),
  thresher: unit('thresher', 'pale', thresher, {
    ...GROWN,
    cell: { w: 96, h: 88 },
    anchor: { x: 48, y: 72 },
    scale: 1.3,
    height: [56, 72],
    shadow: { rx: 20, ry: 9 },
    hitPivot: 20,
    fall: 'settle',
    wreck: thresherWreck,
    crack: { z: 30, grid: BREAK },
    downedLift: 2,
  }),
  cinder_rifleman: marine('rifleman', true),
  cinder_marksman: marine('marksman', true),
  cinder_heavy: marine('heavy', true),
  cinder_engineer: marine('engineer', true),
  cinder_medic: marine('medic', true),
  cinder_scout: marine('scout', true),
  recon_drone: unit('recon_drone', 'squad', reconDrone, {
    plate: MARINE_SHADING,
    ...SMALL,
    scale: 1.1,
    height: [12, 22],
    shadow: { rx: 8, ry: 4 },
    hitPivot: 22,
    fall: 'settle',
    downedLift: 2,
  }),
  kit_turret: unit('kit_turret', 'squad', kitTurret, {
    plate: MARINE_SHADING,
    ...SMALL,
    // the outrigger feet reach toward the viewer: the ground point a little higher in the cell
    anchor: { x: 32, y: 50 },
    scale: 1.25,
    height: [20, 32],
    shadow: { rx: 13, ry: 6 },
    hitPivot: 6,
    fall: 'settle',
    downedLift: 0,
  }),
  mule: unit('mule', 'squad', mule, {
    plate: MARINE_SHADING,
    cell: { w: 80, h: 72 },
    anchor: { x: 40, y: 58 },
    scale: 1.1,
    height: [26, 46],
    shadow: { rx: 16, ry: 8 },
    hitPivot: 14,
    fall: 'settle',
    wreck: muleWreck,
    downedLift: 0,
  }),
  bulldog: unit('bulldog', 'squad', bulldog, {
    plate: MARINE_SHADING,
    cell: { w: 96, h: 80 },
    anchor: { x: 48, y: 62 },
    scale: 1.05,
    height: [30, 42],
    shadow: { rx: 24, ry: 12 },
    hitPivot: 8,
    fall: 'settle',
    wreck: bulldogWreck,
    downedLift: 0,
  }),
  plough_core: unit('plough_core', 'aegis', ploughCore, {
    ...PLOUGH_CORE_SPEC,
    crack: { z: 86, grid: SPLIT },
    height: [114, 165],
  }),
  plough_core_open: unit('plough_core_open', 'aegis', ploughCoreOpen, {
    ...PLOUGH_CORE_SPEC,
    crack: { z: 72, grid: SPLIT_HOT },
    height: [105, 160],
  }),
  plough_leg: unit('plough_leg', 'aegis', ploughLeg, {
    ...PLOUGH_LEG_SPEC,
    crack: { z: 40, grid: SPLIT },
    height: [95, 135],
  }),
  plough_leg_damaged: unit('plough_leg_damaged', 'aegis', ploughLegDamaged, {
    ...PLOUGH_LEG_SPEC,
    crack: { z: 40, grid: SPLIT_HOT },
    height: [90, 130],
  }),
};

/** World-space model of a non-Marine frame (the generic hit and destroyed poses included). */
export function unitModel(spec: PixelUnitSpec, f: Facing, pose: UnitPose, frame = 0): Model {
  const build = spec.build as Build;
  const yaw = facingFrame(f);
  if (pose === 'downed') {
    const m = (spec.wreck ?? build)('idle', 0);
    if (spec.fall === 'stand')
      return xformModel(frame === 0 ? m : { ...m, prims: dimGlow(m.prims, 1) }, yaw, [0, 0, 0]);
    // an own `wreck` is lit as its builder says; a body that merely fell keeps one ember of light, then none
    const dim: Model = { prims: dimGlow(m.prims, frame === 0 ? 2 : 3), decals: [] };
    const loose = (x: Model): Model => (spec.apart ? comeApart(x, PEARL, spec.apart) : x);
    if (spec.fall !== 'settle') return loose(topple(dim, yaw));
    const tilted = xformModel(dim, mm(yaw, mm(rotX(0.28), rotY(0.12))), [0, 0, 0]);
    return loose(xformModel(tilted, I3, [0, 0, -lowest(tilted.prims) - 0.4]));
  }
  if (pose === 'hit') {
    const m = build('idle', 0, 0);
    const knocked = pivotModel(m, rotY(-0.24), [0, 0, spec.hitPivot]);
    const out = xformModel(knocked, yaw, [0, 0, 0]);
    // the split is drawn on the side we see, whichever way the body faces
    return spec.crack
      ? { ...out, overlays: [{ at: [4, 4, spec.crack.z], grid: spec.crack.grid }] }
      : out;
  }
  return xformModel(build(pose, frame, frame / POSE_FRAMES[pose]), yaw, [0, 0, 0]);
}

/** One frame of a unit, `spec.cell` sized with the feet on `spec.anchor`. */
export function unitFrame(spec: PixelUnitSpec, f: Facing, pose: UnitPose, frame = 0): PixelBuffer {
  if (spec.marine) return marineFrame(spec.marine, f, pose, frame, spec.cinder === true);
  const m = unitModel(spec, f, pose, frame);
  const b = renderPrims(m.prims, {
    w: spec.cell.w,
    h: spec.cell.h,
    ox: spec.anchor.x,
    oy: spec.anchor.y - (pose === 'downed' ? spec.downedLift : 0),
    scale: spec.scale,
    ...(spec.plate ? { plate: spec.plate } : {}),
    decals: m.decals,
    ...(spec.bands ? { bands: spec.bands } : {}),
    ...(spec.shade ? { shade: shadeOf(m.prims, spec.shade) } : {}),
    ...(m.overlays ? { overlays: m.overlays } : {}),
  });
  if (spec.ghost)
    for (let i = 0; i < b.px.length; i++) if (b.px[i] === OUTLINE) b.px[i] = GHOST[1] as number;
  return b;
}

/** A contact-shadow sprite for a unit (translucent ellipse; its centre is the feet anchor). */
export function unitShadow(spec: PixelUnitSpec): { buf: PixelBuffer; ax: number; ay: number } {
  const { rx, ry } = spec.shadow;
  const w = rx * 2 + 2;
  const h = ry * 2 + 2;
  const buf = new PixelBuffer(w, h);
  const cx = w / 2;
  const cy = h / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) buf.set(x, y, SHADOW);
    }
  return { buf, ax: Math.floor(cx), ay: Math.floor(cy) };
}
