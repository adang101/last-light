/**
 * The squad: chibi soldiers in heavy powered combat armour (Halo- and XCOM-inspired, our own designs) on the
 * same Fallout Shelter-proportioned rig as the colonists.
 *
 *   paintSoldier(ctx, kind, 'idle' | 'aim' | 'downed', view, x, y, scale, { lie, noShadow })
 *
 * The look: a full helmet with a wide wrap-around visor glowing in the class accent under a heavy brow
 * ridge (no eyes: a soldier reads as a threat, not a face), a breather on the chin guard, audio modules and a
 * crest; a raised gorget; an angular chest plate with a V hem, a centre ridge, bevelled edges and accent
 * trim stripes; segmented ab plates; big pauldrons with an accent rim and a stencilled squad number; armoured
 * forearms, knee pads, shin guards and heavy boots over a dark under-suit. Worn paint: chips and scratches.
 * Each class has its own silhouette, weapon, pack and accent (accents from the shared theme).
 */
import { PALETTE } from '../../ui/theme';
import { bandShape, facingTheta, limbShape, paintBoot, paintHand, torsoShape } from './body';
import type { Ctx, Pt, Shape } from './geom';
import {
  INK,
  ngonShape,
  css,
  fillFlat,
  hull,
  lightOf,
  mix,
  paint,
  polyShape,
  shadeOf,
  strokeLine,
} from './geom';
import { paintShadow, withHead } from './paint';
import type { Frame, Prim } from './parts/prims';
import { at, box, gunFrame, paintPrims, rod, solveArm } from './parts/prims';
import type { Pose } from './pose';
import { makePose } from './pose';
import type { HeadFrame, Rig, RigArm, RigLeg } from './rig';
import { HELMET_HEAD, SOLDIER_BODY, solveRig } from './rig';
import type { Local3 } from './space';
import type { ChibiSpec, View } from './types';
import type { WeaponKind } from './weapons';
import { WEAPONS, weaponPrims } from './weapons';

export type SoldierKind = 'rifleman' | 'marksman' | 'heavy' | 'medic' | 'engineer' | 'scout';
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

export function isSoldierKind(k: string): k is SoldierKind {
  return (SOLDIER_KINDS as readonly string[]).includes(k);
}

export function soldierAccent(kind: SoldierKind): number {
  return kind === 'scout' ? PALETTE.classAccent.rifleman : PALETTE.classAccent[kind];
}

export type PackKind = 'standard' | 'longrange' | 'ammo' | 'medic' | 'tools' | 'light';

export interface SoldierLook {
  accent: number;
  /** Armour plate colour, the darker secondary plate colour and the under-suit. */
  plate: number;
  trim: number;
  suit: number;
  /** Pauldron size (1 = standard). */
  pauldron: number;
  /** Chest plate thickness. */
  chest: number;
  helmetScale: number;
  /** Duster coat colour (marksman), or null. */
  cape: number | null;
  /** The medic's cross colour (always green), or null. */
  cross: number | null;
  pack: PackKind;
  /** Stencilled squad number on the near pauldron. */
  number: string;
  /** Antenna on the helmet's audio module. */
  antenna: boolean;
}

const SUIT = 0x24272a;

const LOOKS: Readonly<Record<SoldierKind, Omit<SoldierLook, 'accent'>>> = {
  rifleman: {
    plate: 0x52663a,
    trim: 0x2f3b24,
    suit: SUIT,
    pauldron: 1.12,
    chest: 1.2,
    helmetScale: 0.86,
    cape: null,
    cross: null,
    pack: 'standard',
    number: '01',
    antenna: true,
  },
  marksman: {
    plate: 0x45423c,
    trim: 0x2c2a27,
    suit: SUIT,
    pauldron: 0.85,
    chest: 0.95,
    helmetScale: 0.85,
    cape: 0x6a5236,
    cross: null,
    pack: 'longrange',
    number: '07',
    antenna: false,
  },
  heavy: {
    plate: 0x575c48,
    trim: 0x34372b,
    suit: SUIT,
    pauldron: 1.7,
    chest: 1.6,
    helmetScale: 0.88,
    cape: null,
    cross: null,
    pack: 'ammo',
    number: '04',
    antenna: false,
  },
  medic: {
    plate: 0xcfd0c4,
    trim: 0x8a8e82,
    suit: SUIT,
    pauldron: 1,
    chest: 1.1,
    helmetScale: 0.86,
    cape: null,
    cross: 0x2fbf5a,
    pack: 'medic',
    number: '05',
    antenna: false,
  },
  engineer: {
    plate: 0x6e6447,
    trim: 0x3f3928,
    suit: SUIT,
    pauldron: 1.15,
    chest: 1.25,
    helmetScale: 0.86,
    cape: null,
    cross: null,
    pack: 'tools',
    number: '12',
    antenna: true,
  },
  scout: {
    plate: 0x3c4249,
    trim: 0x23272c,
    suit: SUIT,
    pauldron: 0.85,
    chest: 0.95,
    helmetScale: 0.84,
    cape: null,
    cross: null,
    pack: 'light',
    number: '09',
    antenna: false,
  },
};

export function soldierLook(kind: SoldierKind): SoldierLook {
  return { ...LOOKS[kind], accent: soldierAccent(kind) };
}

const WEAPON_OF: Readonly<Record<SoldierKind, WeaponKind>> = {
  rifleman: 'rifle',
  marksman: 'longrifle',
  heavy: 'heavygun',
  medic: 'smg',
  engineer: 'shotgun',
  scout: 'carbine',
};

export function soldierWeapon(kind: SoldierKind): WeaponKind {
  return WEAPON_OF[kind];
}

/** The body spec of a class (only build, stature and jaw matter under the armour). */
export function soldierSpec(kind: SoldierKind): ChibiSpec {
  const build =
    kind === 'heavy' || kind === 'rifleman' || kind === 'engineer' ? 'sturdy' : 'average';
  return {
    skin: 0xbd8458,
    build,
    stature: 1,
    age: 'adult',
    jaw: 'square',
    eyes: 'narrow',
    eyeColor: 0x2a1c14,
    brows: 'thick',
    nose: 'round',
    facialHair: 'none',
    freckles: false,
    hair: 'bald',
    hairColor: 0x2e2623,
    outfit: {
      base: 'coveralls',
      top: SUIT,
      bottom: SUIT,
      layer: 'none',
      outer: SUIT,
      sleeves: 'long',
      boots: 0x2b2d2f,
    },
    headgear: 'none',
    headgearColor: 0,
    accessories: [],
    tool: 'rifle',
    accent: soldierAccent(kind),
    mood: 'focused',
  };
}

/** A soldier's helmet turns freely (to full profile); there is no face to keep towards the camera. */
export const SOLDIER_HEAD_TURN = Math.PI;
const HELMET = 1.08;
/** The helmet sits on the gorget, higher than a bare head. */
const HEAD_LIFT = 5;

export interface ResolvedSoldier {
  spec: ChibiSpec;
  look: SoldierLook;
  weapon: WeaponKind;
  pose: Pose;
  /** The gun's frame in body space. */
  gun: Frame;
  /** True when the gun lies on the ground (downed). */
  dropped: boolean;
}

function basePose(state: SoldierState, kind: SoldierKind): Pose {
  const wide = kind === 'heavy' ? 1.25 : 1;
  if (state === 'aim')
    return makePose({
      legs: [
        { hip: 0.34 * wide, knee: 0.36 },
        { hip: -0.32 * wide, knee: 0.22 },
      ],
      lean: 0.1,
      sway: 0.5,
      breath: 0.3,
      headTilt: 0.06,
      hold: 2,
      mood: 'focused',
    });
  if (state === 'downed')
    return makePose({
      legs: [
        { hip: 0.35, knee: 0.5 },
        { hip: -0.2, knee: 0.25 },
      ],
      arms: [
        { sh: 0.9, el: 0.6, abd: 0.7 },
        { sh: -0.4, el: 0.4, abd: 0.9 },
      ],
      headTilt: -0.2,
      headRoll: 0.2,
      mood: 'hurt',
    });
  return makePose({
    legs: [
      { hip: 0.12 * wide, knee: 0.14 },
      { hip: -0.14 * wide, knee: 0.18 },
    ],
    lean: 0.04,
    breath: 0.5,
    headTilt: 0.02,
    hold: 2,
  });
}

export function resolveSoldier(kind: SoldierKind, state: SoldierState): ResolvedSoldier {
  const spec = soldierSpec(kind);
  const look = soldierLook(kind);
  const weapon = WEAPON_OF[kind];
  const w = WEAPONS[weapon];
  let pose = basePose(state, kind);
  if (state === 'downed') {
    const gun = gunFrame({ f: 10, u: 3, l: -22 }, 0, 1.1);
    return { spec, look, weapon, pose, gun, dropped: true };
  }
  const rig0 = solveRig(spec, pose, 'side', {
    headTurnMax: SOLDIER_HEAD_TURN,
    headLift: HEAD_LIFT,
    head: HELMET_HEAD,
    body: SOLDIER_BODY,
  });
  const sh = rig0.arms[0].shoulder;
  const gun =
    state === 'aim'
      ? gunFrame({ f: sh.f + 6 - w.stock * 0.05, u: sh.u - 3, l: sh.l - 8 }, 0.03, -0.08)
      : gunFrame({ f: sh.f + 7.5, u: sh.u - 12, l: sh.l - 10 }, -0.42, -0.62);
  const grip = at(gun, 0, -1.8, 0);
  const fore = at(gun, w.fore[0], w.fore[1] - 1.6, -0.4);
  const a0 = solveArm(rig0.arms[0].shoulder, 1, grip, SOLDIER_BODY);
  const a1 = solveArm(rig0.arms[1].shoulder, -1, fore, SOLDIER_BODY);
  pose = { ...pose, arms: [a0, a1] };
  return { spec, look, weapon, pose, gun, dropped: false };
}

/** Standing height of a class, rig units, from the soles to the top of the helmet. */
export function soldierHeight(kind: SoldierKind): number {
  const r = resolveSoldier(kind, 'idle');
  const rig = solveRig(r.spec, r.pose, 'front', {
    headTurnMax: SOLDIER_HEAD_TURN,
    headLift: HEAD_LIFT,
    head: HELMET_HEAD,
    body: SOLDIER_BODY,
  });
  return -(rig.head.c.y - rig.head.Ru * HELMET * r.look.helmetScale);
}

// ------------------------------------------------------------------ worn paint

/** A few chips and scratches inside a shape, from a fixed list (deterministic). */
function wear(ctx: Ctx, shape: Shape, c: Pt, r: number, col: number, seed: number): void {
  const pts: ReadonlyArray<readonly [number, number, number]> = [
    [0.55, -0.4, 0.55],
    [-0.6, 0.35, 0.45],
    [0.15, 0.62, 0.5],
    [-0.3, -0.55, 0.4],
  ];
  ctx.save();
  ctx.beginPath();
  shape(ctx, 0, 0);
  ctx.clip();
  for (let i = 0; i < 2 + (seed % 2); i++) {
    const [dx, dy, s] = pts[(i + seed) % pts.length]!;
    fillFlat(
      ctx,
      polyShape(
        [
          { x: c.x + dx * r - s * 1.4, y: c.y + dy * r - s * 0.3 },
          { x: c.x + dx * r + s * 0.4, y: c.y + dy * r - s * 0.9 },
          { x: c.x + dx * r + s * 1.3, y: c.y + dy * r + s * 0.2 },
          { x: c.x + dx * r - s * 0.2, y: c.y + dy * r + s * 0.8 },
        ],
        0,
      ),
      lightOf(lightOf(col)),
      undefined,
      0.75,
    );
  }
  const [sx, sy] = pts[(seed + 2) % pts.length]!;
  strokeLine(
    ctx,
    [
      { x: c.x + sx * r * 0.8, y: c.y + sy * r * 0.8 },
      { x: c.x + sx * r * 0.8 + 2.4, y: c.y + sy * r * 0.8 + 1.2 },
    ],
    lightOf(col),
    0.45,
    { alpha: 0.8 },
  );
  ctx.restore();
}

// ------------------------------------------------------------------ limbs

function paintArmourLeg(ctx: Ctx, rig: Rig, leg: RigLeg, look: SoldierLook): void {
  const d = rig.dims;
  const ankle: Local3 = { ...leg.ankle, u: leg.ankle.u + 1 };
  paint(
    ctx,
    [
      limbShape(rig, leg.hip, leg.knee, d.thighR, d.shinR + 0.3),
      limbShape(rig, leg.knee, ankle, d.shinR + 0.3, d.shinR),
    ],
    look.suit,
    { k: 1.4, h: 1 },
  );
  // thigh plate over the front of the thigh
  const t0: Local3 = { f: leg.hip.f + 1.2, u: leg.hip.u - 2, l: leg.hip.l * 1.05 };
  const t1: Local3 = {
    f: (leg.hip.f + leg.knee.f) / 2 + 1.6,
    u: (leg.hip.u + leg.knee.u) / 2 - 1.5,
    l: leg.knee.l * 1.05,
  };
  const thigh = limbShape(rig, t0, t1, d.thighR + 1.3, d.thighR + 0.4);
  paint(ctx, thigh, look.plate, { k: 1.4, h: 1.1 });
  // shin guard with a front ridge
  const s0: Local3 = { f: leg.knee.f + 0.8, u: leg.knee.u - 1.5, l: leg.knee.l };
  const s1: Local3 = { f: leg.ankle.f + 0.8, u: leg.ankle.u + 3.5, l: leg.ankle.l };
  const shin = limbShape(rig, s0, s1, d.shinR + 1.3, d.shinR + 0.9);
  paint(ctx, shin, look.plate, { k: 1.4, h: 1.1 });
  const sh = Math.sin(leg.shinAng);
  const ridge0 = rig.P({
    f: s0.f + d.shinR * Math.cos(leg.shinAng),
    u: s0.u + d.shinR * sh,
    l: s0.l,
  });
  const ridge1 = rig.P({
    f: s1.f + d.shinR * Math.cos(leg.shinAng),
    u: s1.u + d.shinR * sh,
    l: s1.l,
  });
  strokeLine(ctx, [ridge0, ridge1], lightOf(look.plate), 0.9, { clip: shin });
  // heavy boots with a toe cap
  paintBoot(ctx, rig, leg, 0x2b2d2f, kindBoot(look));
  // knee pad: an angular shield on the knee
  const k = rig.P({ f: leg.knee.f + 2.4, u: leg.knee.u + 0.5, l: leg.knee.l });
  const r = d.shinR * 0.78 + 0.6;
  const pad = polyShape(
    [
      { x: k.x - r * 0.85, y: k.y - r * 0.75 },
      { x: k.x + r * 0.85, y: k.y - r * 0.75 },
      { x: k.x + r, y: k.y + r * 0.3 },
      { x: k.x, y: k.y + r * 0.95 },
      { x: k.x - r, y: k.y + r * 0.3 },
    ],
    0,
  );
  paint(ctx, pad, look.trim, { k: 1, h: 1 });
  strokeLine(
    ctx,
    [
      { x: k.x - r * 0.6, y: k.y - r * 0.3 },
      { x: k.x + r * 0.6, y: k.y - r * 0.3 },
    ],
    lightOf(look.trim),
    0.7,
    { clip: pad },
  );
}

function kindBoot(look: SoldierLook): number {
  return look.pauldron > 1.3 ? 1.02 : look.pauldron < 0.7 ? 0.88 : 0.95;
}

function paintArmourArm(ctx: Ctx, rig: Rig, arm: RigArm, look: SoldierLook): void {
  const d = rig.dims;
  paint(ctx, [limbShape(rig, arm.shoulder, arm.elbow, d.armR + 0.4, d.foreR)], look.suit, {
    k: 1.4,
    h: 1,
  });
  // forearm bracer from just below the elbow to the wrist
  const e = arm.elbow;
  const hnd = arm.hand;
  const b0: Local3 = {
    f: e.f + (hnd.f - e.f) * 0.12,
    u: e.u + (hnd.u - e.u) * 0.12,
    l: e.l + (hnd.l - e.l) * 0.12,
  };
  const b1: Local3 = {
    f: e.f + (hnd.f - e.f) * 0.82,
    u: e.u + (hnd.u - e.u) * 0.82,
    l: e.l + (hnd.l - e.l) * 0.82,
  };
  const brace = limbShape(rig, b0, b1, d.foreR + 1.6, d.foreR + 1.1);
  paint(ctx, brace, look.plate, { k: 1.3, h: 1 });
  const p0 = rig.P(b0);
  const p1 = rig.P(b1);
  strokeLine(
    ctx,
    [
      { x: p0.x + (p1.x - p0.x) * 0.55, y: p0.y + (p1.y - p0.y) * 0.55 - 0.1 },
      { x: p0.x + (p1.x - p0.x) * 0.55 + 0.01, y: p0.y + (p1.y - p0.y) * 0.55 + 0.1 },
    ],
    look.accent,
    d.foreR * 2 + 2,
    { clip: brace, alpha: 0.9 },
  );
  // elbow cop
  const ep = rig.P(e);
  paint(ctx, ngonShape(ep.x, ep.y, d.armR * 1.05, 6, Math.PI / 6, 0.9), look.trim, {
    k: 0.8,
    h: 0.8,
  });
}

function paintPauldron(ctx: Ctx, rig: Rig, arm: RigArm, look: SoldierLook): void {
  const s = arm.side;
  const R = (rig.dims.armR + 4.2) * look.pauldron;
  const c: Local3 = {
    f: arm.shoulder.f,
    u: arm.shoulder.u + 2.2,
    l: arm.shoulder.l + s * 1.4 * look.pauldron,
  };
  const pts: Local3[] = [];
  const rim: Local3[] = [];
  const N = 8;
  for (let i = 0; i < N; i++) {
    const ph = (i / N) * Math.PI * 2 + Math.PI / 8;
    const cf = Math.cos(ph);
    const cl = Math.sin(ph);
    const drop = R * 0.3 + R * 0.45 * Math.max(0, s * cl);
    const rp: Local3 = { f: c.f + R * 1.02 * cf, u: c.u - drop, l: c.l + R * 0.92 * cl };
    rim.push(rp);
    pts.push(rp);
    for (const el of [0.6, 1.25]) {
      const q = Math.cos(el);
      pts.push({
        f: c.f + R * 1.02 * q * cf,
        u: c.u + R * 0.62 * Math.sin(el),
        l: c.l + R * 0.92 * q * cl,
      });
    }
  }
  const shell = polyShape(hull(pts.map((p) => rig.P(p))), 0);
  paint(ctx, shell, look.plate, { k: 1.7, h: 1.3 });
  // the accent rim and a bevel above it, on the part of the rim facing the camera
  const vis: Pt[] = [];
  const v = rig.v;
  const start = rim.findIndex((_, i) => !rimVis(i, N, v));
  for (let j = 0; j <= N; j++) {
    const i = (Math.max(0, start) + j) % N;
    if (rimVis(i, N, v)) vis.push(rig.P(rim[i]!));
  }
  if (vis.length > 1) {
    strokeLine(ctx, vis, look.accent, 1.5, { clip: shell });
    strokeLine(
      ctx,
      vis.map((p) => ({ x: p.x, y: p.y - 2 })),
      lightOf(look.plate),
      0.6,
      { clip: shell },
    );
  }
  // a ridge line over the top
  const r0 = rig.P({ f: c.f + R * 0.8, u: c.u + R * 0.3, l: c.l });
  const r1 = rig.P({ f: c.f, u: c.u + R * 0.62, l: c.l });
  const r2 = rig.P({ f: c.f - R * 0.8, u: c.u + R * 0.3, l: c.l });
  strokeLine(ctx, [r0, r1, r2], mix(look.plate, 0x000000, 0.25), 0.6, { clip: shell });
  // the outer face: squad number or the medic's cross
  const outer = s * v.ca;
  const face = rig.P({ f: c.f + R * 0.15 * v.sa, u: c.u - R * 0.05, l: c.l + s * R * 0.75 });
  const fc = rig.P(c);
  wear(ctx, shell, fc, R * 0.7, look.plate, s === 1 ? 1 : 2);
  if (outer > 0.25 || (Math.abs(v.sa) > 0.6 && s === 1)) {
    const px = outer > 0.25 ? face : rig.P({ f: c.f + R * 0.75 * Math.sign(v.sa), u: c.u, l: c.l });
    const k = Math.max(0.55, Math.abs(outer > 0.25 ? outer : v.sa));
    if (look.cross !== null) {
      const w = 1.6 * k;
      const L = 3.6;
      const cross = [
        polyShape([
          { x: px.x - w, y: px.y - L },
          { x: px.x + w, y: px.y - L },
          { x: px.x + w, y: px.y + L },
          { x: px.x - w, y: px.y + L },
        ]),
        polyShape([
          { x: px.x - L * k, y: px.y - 1.6 },
          { x: px.x + L * k, y: px.y - 1.6 },
          { x: px.x + L * k, y: px.y + 1.6 },
          { x: px.x - L * k, y: px.y + 1.6 },
        ]),
      ];
      paint(ctx, cross, look.cross, { flat: true, lw: 0.6, clip: shell });
    } else if (s === 1) {
      ctx.save();
      ctx.beginPath();
      shell(ctx, 0, 0);
      ctx.clip();
      ctx.translate(px.x, px.y);
      // read the right way round even in a mirrored frame
      const m = (ctx as { getTransform?: () => DOMMatrix }).getTransform?.();
      const flip = m && m.a * m.d - m.b * m.c < 0 ? -1 : 1;
      ctx.scale(k * flip, 1);
      ctx.fillStyle = css(0xe6dcbc, 0.85);
      ctx.font = 'bold 6px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(look.number, 0, 0.4);
      ctx.restore();
    }
  }
}

function rimVis(i: number, n: number, v: { sa: number; ca: number }): boolean {
  const ph = (i / n) * Math.PI * 2;
  return Math.cos(ph) * v.sa + Math.sin(ph) * v.ca > 0.05;
}

// ------------------------------------------------------------------ torso

/** A panel on the torso surface limited to the half that faces the camera. */
function visPanel(
  rig: Rig,
  th0: number,
  th1: number,
  h0: (th: number) => number,
  h1: (th: number) => number,
  out: number,
): Shape | null {
  const fc = facingTheta(rig);
  // bring the panel's centre to within PI of the facing angle
  let mid = (th0 + th1) / 2;
  let off = 0;
  while (mid - fc > Math.PI) {
    mid -= Math.PI * 2;
    off -= Math.PI * 2;
  }
  while (mid - fc < -Math.PI) {
    mid += Math.PI * 2;
    off += Math.PI * 2;
  }
  const a0 = Math.max(th0 + off, fc - Math.PI / 2);
  const a1 = Math.min(th1 + off, fc + Math.PI / 2);
  if (a1 - a0 < 0.08) return null;
  const n = 10;
  const top: Pt[] = [];
  const bot: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const th = a0 + ((a1 - a0) * i) / n;
    top.push(tp(rig, th, h1(th - off), out));
    bot.push(tp(rig, th, h0(th - off), out));
  }
  return polyShape([...top, ...bot.reverse()], 0.08);
}

function tp(rig: Rig, th: number, h: number, out: number): Pt {
  const hh = Math.max(0, Math.min(SOLDIER_BODY.torso, h));
  const r = rig.ring(hh, out);
  const c = rig.spine(h);
  return rig.P({ f: c.f + r.D * Math.cos(th), u: c.u, l: r.W * Math.sin(th) });
}

function paintArmourTorso(ctx: Ctx, rig: Rig, look: SoldierLook): void {
  const T: number = SOLDIER_BODY.torso;
  const body = torsoShape(rig, -1.5, T, 1.2);
  paint(ctx, body, look.suit, { k: 2, h: 1.3 });
  const ch = look.chest;
  // segmented ab plates
  for (const [h0, h1] of [
    [T * 0.12, T * 0.27],
    [T * 0.29, T * 0.44],
  ] as const) {
    const ab = visPanel(
      rig,
      -0.95,
      0.95,
      () => h0,
      () => h1,
      0.9,
    );
    if (ab) paint(ctx, ab, look.trim, { k: 0.8, h: 0.7, lw: 1 });
  }
  // back plate
  const back = visPanel(
    rig,
    Math.PI - 1.35,
    Math.PI + 1.35,
    () => T * 0.3,
    () => T + 0.6,
    1.4 * ch,
  );
  if (back) {
    paint(ctx, back, look.plate, { k: 1.8, h: 1.2 });
    wear(ctx, back, tp(rig, Math.PI, T * 0.62, 1.4), 5, look.plate, 3);
  }
  // chest plate: an angular V hem, a raised centre ridge, bevels and accent stripes
  const hem = (th: number): number => T * 0.36 + Math.min(1.4, Math.abs(th)) * T * 0.14;
  const chest = visPanel(rig, -1.7, 1.7, hem, () => T + 1.4, 3.3 * ch + 0.9);
  if (chest) {
    paint(ctx, chest, look.plate, { k: 2, h: 1.4, lw: 1.35 });
    if (Math.cos(facingTheta(rig)) > -0.2) {
      const top = tp(rig, 0, T + 0.4, 3.5 * ch + 0.9);
      const bot = tp(rig, 0, hem(0) + 0.4, 3.5 * ch + 0.9);
      strokeLine(ctx, [top, bot], lightOf(look.plate), 1.2, { clip: chest });
      strokeLine(
        ctx,
        [
          { x: top.x + 0.9, y: top.y },
          { x: bot.x + 0.9, y: bot.y },
        ],
        shadeOf(look.plate),
        0.6,
        { clip: chest },
      );
      // pectoral seams
      for (const s of [-1, 1]) {
        const a = tp(rig, s * 0.2, T * 0.58, 3.5 * ch + 0.9);
        const b = tp(rig, s * 1.1, T * 0.72, 3.5 * ch + 0.9);
        strokeLine(ctx, [a, b], shadeOf(look.plate), 0.7, { clip: chest });
      }
      // accent trim: two stripes on the upper right of the chest
      for (const dh of [0, 1.9]) {
        const a = tp(rig, 0.35, T * 0.86 - dh, 3.5 * ch + 0.9);
        const b = tp(rig, 1.0, T * 0.78 - dh, 3.5 * ch + 0.9);
        strokeLine(ctx, [a, b], look.accent, 1.1, { clip: chest });
      }
      wear(ctx, chest, tp(rig, -0.5, T * 0.7, 3.4 * ch + 0.9), 5, look.plate, 0);
      if (look.cross !== null) {
        const c = tp(rig, -0.6, T * 0.76, 3.6 * ch + 0.9);
        paint(
          ctx,
          [
            polyShape([
              { x: c.x - 0.9, y: c.y - 2.6 },
              { x: c.x + 0.9, y: c.y - 2.6 },
              { x: c.x + 0.9, y: c.y + 2.6 },
              { x: c.x - 0.9, y: c.y + 2.6 },
            ]),
            polyShape([
              { x: c.x - 2.6, y: c.y - 0.9 },
              { x: c.x + 2.6, y: c.y - 0.9 },
              { x: c.x + 2.6, y: c.y + 0.9 },
              { x: c.x - 2.6, y: c.y + 0.9 },
            ]),
          ],
          look.cross,
          { flat: true, lw: 0.5, clip: chest },
        );
      }
    }
  }
  // heavy webbing belt with pouches
  const belt = bandShape(rig, -0.8, 2.6, 1.2);
  paint(ctx, belt, 0x3a3b30, { k: 0.7, h: 0.5, lw: 0.9 });
  for (const th of [-1.5, -0.75, 0.75, 1.5, Math.PI]) {
    const fc = facingTheta(rig, 1);
    if (Math.cos(th - fc) < 0.25) continue;
    const p = tp(rig, th, 0.4, 2.6);
    const k = Math.max(0.4, Math.cos(th - fc));
    const pouch = polyShape(
      [
        { x: p.x - 2.6 * k, y: p.y - 2 },
        { x: p.x + 2.6 * k, y: p.y - 2 },
        { x: p.x + 2.4 * k, y: p.y + 3.6 },
        { x: p.x - 2.4 * k, y: p.y + 3.6 },
      ],
      0.3,
    );
    paint(ctx, pouch, 0x4a4c3a, { k: 0.6, h: 0.5, lw: 0.8 });
    strokeLine(
      ctx,
      [
        { x: p.x - 2.4 * k, y: p.y - 0.4 },
        { x: p.x + 2.4 * k, y: p.y - 0.4 },
      ],
      0x2e3026,
      0.6,
    );
  }
  // raised gorget round the neck
  const gorget = bandShape(rig, T - 1, T + 3.4, 2.6);
  paint(ctx, gorget, look.trim, { k: 0.9, h: 0.9, lw: 1.1 });
  strokeLine(ctx, ringTop(rig, T + 3.2, 2.7), lightOf(look.trim), 0.6);
}

function ringTop(rig: Rig, h: number, out: number): Pt[] {
  const fc = facingTheta(rig, h);
  const pts: Pt[] = [];
  for (let i = 0; i <= 10; i++) pts.push(tp(rig, fc - Math.PI / 2 + (Math.PI * i) / 10, h, out));
  return pts;
}

// ------------------------------------------------------------------ packs and the cloak

function packPrims(rig: Rig, look: SoldierLook): Prim[] {
  const T: number = SOLDIER_BODY.torso;
  const c = rig.spine(T * 0.55);
  const d = rig.ring(T * 0.55).D;
  const fr = gunFrame({ f: c.f - d - 3.2, u: c.u, l: 0 }, 0, 0);
  const O = { k: 1, h: 0.8, lw: 1 };
  const p: Prim[] = [];
  const pk = look.pack;
  const col = look.pack === 'medic' ? 0xd8d8cc : 0x4a4c3a;
  const big = pk === 'ammo' ? 1.3 : pk === 'light' ? 0.75 : 1;
  p.push(box(fr, -1, 0, 0, 3.4 * big, 8.5 * big, 9 * big, col, O, 0.3));
  p.push(box(fr, -4.2 * big, -3, 0, 1.4, 4.5 * big, 7 * big, mix(col, 0x000000, 0.12), O, 0.3));
  if (pk === 'standard' || pk === 'longrange')
    p.push(rod(fr, [-1.5, 9.5 * big, -8], [-1.5, 9.5 * big, 8], 2.6, 2.6, 0x5c5a46, O));
  if (pk === 'longrange' || pk === 'tools' || pk === 'standard') {
    const a = at(fr, -2, 7 * big, -6);
    p.push({
      k: 'line',
      pts: [a, { ...a, u: a.u + (pk === 'longrange' ? 22 : 15), f: a.f - 4 }],
      col: 0x1c1e20,
      w: 0.9,
      outline: false,
    });
    p.push({
      k: 'dot',
      c: { ...a, u: a.u + (pk === 'longrange' ? 22 : 15), f: a.f - 4 },
      r: 1,
      col: look.accent,
      o: { flat: true, lw: 0.4 },
    });
  }
  if (pk === 'tools') {
    p.push(rod(fr, [-2, 4, 9.5], [-2, -6, 9.5], 1.1, 1.1, 0x7e868e, O));
    p.push(box(fr, -2, 5.5, 9.5, 1, 2.2, 1.6, 0x7e868e, O));
    p.push(box(fr, -2.5, -4, -9.5, 2, 3, 1.4, look.accent, O));
  }
  if (pk === 'ammo') {
    p.push(box(fr, -2, -10, 6, 3.6, 3, 4, 0x3a3e30, O));
  }
  if (pk === 'medic' && look.cross !== null) {
    const cr = look.cross;
    p.push(box(fr, -4.5, 1, 0, 0.4, 4, 1.3, cr, { flat: true, lw: 0.5 }));
    p.push(box(fr, -4.5, 1, 0, 0.4, 1.3, 4, cr, { flat: true, lw: 0.5 }));
  }
  return p;
}

function packBehind(rig: Rig): boolean {
  // the pack is on the back: behind the body when the figure faces the camera at all
  return rig.v.sa > -0.15;
}

function cloakShape(rig: Rig, look: SoldierLook): Shape | null {
  if (look.cape === null) return null;
  const T: number = SOLDIER_BODY.torso;
  const top = rig.spine(T + 1);
  const bot = rig.spine(-8);
  const W = rig.dims.Ws + 2;
  const sw = rig.pose.swing * 2;
  const pts: Local3[] = [
    { f: top.f - 4, u: top.u + 2, l: -W + 1.5 },
    { f: top.f - 4, u: top.u + 2, l: W - 1.5 },
    { f: top.f - rig.dims.Ws * 0.6, u: top.u + 3, l: 0 },
    // a duster: the back hangs to the knees
    { f: bot.f - rig.dims.Ws - 1 + sw, u: bot.u - 12, l: -W - 5 },
    { f: bot.f - rig.dims.Ws - 1 + sw, u: bot.u - 12, l: W + 5 },
    { f: bot.f - rig.dims.Ws - 3 + sw, u: bot.u - 14.5, l: -W * 0.5 },
    { f: bot.f - rig.dims.Ws - 3 + sw, u: bot.u - 14.5, l: W * 0.5 },
    { f: top.f + 2, u: top.u, l: -W },
    { f: top.f + 2, u: top.u, l: W },
  ];
  return polyShape(hull(pts.map((p) => rig.P(p))), 0.1);
}

function paintCloak(ctx: Ctx, rig: Rig, look: SoldierLook): void {
  const s = cloakShape(rig, look);
  if (!s || look.cape === null) return;
  paint(ctx, s, look.cape, { k: 2, h: 1.2 });
  // the back vent and a couple of long drape folds
  const b = rig.P({ f: rig.spine(-8).f - rig.dims.Ws - 3, u: -16, l: 0 });
  for (const dx of [-6, 0, 6])
    strokeLine(
      ctx,
      [
        { x: b.x + dx * 0.8, y: b.y - (dx === 0 ? 10 : 22) },
        { x: b.x + dx * 1.1, y: b.y + 4 },
      ],
      mix(look.cape, 0x000000, 0.35),
      dx === 0 ? 1.1 : 0.8,
      { clip: s },
    );
  // a half belt across the small of the back, seen from behind
  if (rig.v.sa < 0.2) {
    const w = rig.spine(4);
    const W = rig.dims.Ws;
    const belt = [-1, -0.5, 0, 0.5, 1].map((t) =>
      rig.P({ f: w.f - rig.dims.Ws * 0.75 - 1.5 * (1 - t * t), u: w.u, l: t * W * 0.8 }),
    );
    strokeLine(ctx, belt, mix(look.cape, 0x000000, 0.3), 1.7, { clip: s, outline: true });
  }
}

/** The duster's front skirts, hanging open from the belt down past the knees either side of the legs. */
function paintCoatSkirts(ctx: Ctx, rig: Rig, look: SoldierLook): void {
  if (look.cape === null) return;
  const r = rig.ring(1);
  const c = rig.spine(1);
  const sw = rig.pose.swing * 2;
  const panels = ([-1, 1] as const)
    .map((s) => {
      const L = r.W + 0.8;
      const pts: Local3[] = [
        { f: c.f + r.D * 0.75, u: c.u + 2, l: s * L * 0.7 },
        { f: c.f - r.D * 0.6, u: c.u + 2, l: s * L },
        { f: c.f + r.D * 0.85 + 1 + sw, u: c.u - 23, l: s * (L + 1.5) * 0.75 },
        { f: c.f - r.D * 0.4 + sw, u: c.u - 24, l: s * (L + 3.5) },
      ];
      return { s, z: rig.P({ ...c, l: s * L }).z, pts };
    })
    .sort((a, b) => a.z - b.z);
  for (const p of panels) {
    const shape = polyShape(hull(p.pts.map((q) => rig.P(q))), 0.15);
    paint(ctx, shape, look.cape, { k: 1.6, h: 1.1 });
    // the front edge's lighter lapel facing
    const e0 = rig.P(p.pts[0]!);
    const e1 = rig.P(p.pts[2]!);
    strokeLine(ctx, [e0, e1], lightOf(look.cape), 1, { clip: shape });
    const m = rig.P({ ...p.pts[1]!, u: c.u - 4 });
    const n = rig.P({ ...p.pts[3]!, u: c.u - 22 });
    strokeLine(ctx, [m, n], shadeOf(look.cape), 0.7, { clip: shape });
  }
}

/** The cloak's hood bunched round the back of the neck (marksman). */
function paintHood(ctx: Ctx, rig: Rig, look: SoldierLook): void {
  if (look.cape === null) return;
  const T: number = SOLDIER_BODY.torso;
  const n = rig.spine(T + 2);
  const pts: Pt[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    pts.push(
      rig.P({
        f: n.f - 3 + 8 * Math.cos(a),
        u: n.u + 4 + 4 * Math.sin(a) * 0.6,
        l: (rig.dims.Ws + 1) * Math.sin(a),
      }),
    );
  }
  paint(ctx, polyShape(hull(pts), 0.1), mix(look.cape, 0x000000, 0.06), { k: 1.2, h: 0.9 });
}

// ------------------------------------------------------------------ the helmet

/** Signed power: keeps the sign, bends the curve (an exponent below 1 squares a circle off). */
const spow = (v: number, e: number): number => Math.sign(v) * Math.abs(v) ** e;

/**
 * The helmet shell: a rounded box (a superellipsoid) for the dome and a squarer jaw guard below it, so the
 * silhouette has flat faces and edges instead of a ball.
 */
function blockyShell(h: HeadFrame, infl: number): Shape {
  const pts: Pt[] = [];
  const block = (
    cf: number,
    cu: number,
    a: number,
    b: number,
    w: number,
    e: number,
    uMax = 99,
  ): void => {
    // low-poly on purpose: the hull keeps flat faces and hard corners (a machined shell, not a ball)
    for (let i = 0; i <= 6; i++) {
      const th = (i / 6) * Math.PI - Math.PI / 2;
      for (let j = 0; j < 8; j++) {
        const ph = (j / 8) * Math.PI * 2 + Math.PI / 8;
        const c = spow(Math.cos(th), e);
        const u = cu + b * spow(Math.sin(th), e);
        pts.push(
          h.P({
            f: cf + a * c * spow(Math.cos(ph), e),
            u: Math.min(u, uMax),
            l: w * c * spow(Math.sin(ph), e),
          }),
        );
      }
    }
  };
  // the crown is cut flat (a squared-off lid, not an egg)
  block(0, 0, h.Rf * infl, h.Ru * infl, h.Rl * infl, 0.68, h.Ru * infl * 0.9);
  block(1.6, -8.5, h.Rf * infl * 0.86, h.Ru * 0.64 * infl, h.Rl * infl * 0.8, 0.62, 0);
  return polyShape(hull(pts), 0);
}

/** The flared lip round the back and sides of the helmet's base. */
function neckGuard(h: HeadFrame): Shape {
  const pts: Pt[] = [];
  for (let j = 0; j <= 14; j++) {
    const ph = Math.PI * 0.55 + (j / 14) * Math.PI * 0.9;
    for (const [u, r] of [
      [-2, 1.0],
      [-9, 1.1],
      [-11, 1.12],
    ] as const) {
      pts.push(
        h.P({
          f: h.Rf * HELMET * r * Math.cos(ph) - 1,
          u,
          l: h.Rl * HELMET * r * Math.sin(ph),
        }),
      );
    }
  }
  return polyShape(hull(pts), 0.1);
}

function paintHelmet(ctx: Ctx, h: HeadFrame, look: SoldierLook, downed: boolean): void {
  const plate = look.plate;
  // audio modules that sit behind the shell
  const module = (layer: 'behind' | 'front'): void => {
    for (const s of [1, -1] as const) {
      const toward = s * h.v.ca;
      if (toward > 0.35 !== (layer === 'front')) continue;
      if (toward < -0.7) continue;
      const p = h.P({ f: -1, u: -2, l: s * h.Rl * (HELMET + 0.04) });
      const sq = toward > 0.35 ? Math.min(1, 0.5 + toward * 0.6) : 0.55;
      paint(ctx, ngonShape(p.x, p.y, 5.6, 6, 0, (4.4 * sq) / 5.6), look.trim, { k: 1, h: 0.9 });
      paint(ctx, ngonShape(p.x, p.y, 3.4, 6, 0, (2.6 * sq) / 3.4), plate, {
        k: 0.7,
        h: 0.7,
        lw: 0.8,
      });
      fillFlat(
        ctx,
        ngonShape(p.x + s * 0.3, p.y + 1.6, 0.9 * 1.1, 4, Math.PI / 4),
        downed ? mix(look.accent, 0x000000, 0.6) : look.accent,
      );
      if (look.antenna && s === 1) {
        const a = h.P({ f: -4, u: 2, l: s * h.Rl * (HELMET + 0.06) });
        const t = h.P({ f: -9, u: 20, l: s * h.Rl * (HELMET + 0.06) });
        strokeLine(ctx, [a, t], 0x1c1e20, 0.9);
        fillFlat(ctx, ngonShape(t.x, t.y, 0.9 * 1.1, 4, Math.PI / 4), look.accent);
      }
    }
  };
  module('behind');
  // a flared neck guard that juts out past the back of the shell
  const guard = neckGuard(h);
  const facingAway = h.v.sa < -0.25;
  if (!facingAway) paint(ctx, guard, mix(plate, 0x000000, 0.12), { k: 1.2, h: 0.8, lw: 1.2 });
  const shell = blockyShell(h, HELMET);
  paint(ctx, shell, plate, { k: 2.4, h: 1.8, lw: 1.4 });
  if (facingAway) paint(ctx, guard, mix(plate, 0x000000, 0.12), { k: 1.2, h: 0.8, lw: 1.2 });

  // a low raised strip along the top centre, following the flat crown
  const N = 10;
  const ridge: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const a = 1.0 + (i / N) * 1.3;
    const lift = 0.3 + 0.9 * Math.sin((Math.PI * i) / N);
    ridge.push(
      h.P({
        f: (h.Rf * HELMET + lift) * Math.cos(a),
        u: Math.min((h.Ru * HELMET + lift) * Math.sin(a), h.Ru * HELMET * 0.9 - 0.4),
        l: 0,
      }),
    );
  }
  strokeLine(ctx, ridge, mix(plate, 0x000000, 0.06), 3, { outline: true, clip: shell });
  strokeLine(ctx, ridge, shadeOf(plate), 0.7, { clip: shell });
  wear(ctx, shell, h.P({ f: 0, u: 9, l: -5 }), 6, plate, 1);

  if (h.v.sa > -0.25) {
    const LAT = 13.4;
    const pts = (fn: (t: number) => number, infl: number): Array<Pt & { nz: number }> => {
      const out: Array<Pt & { nz: number }> = [];
      for (let i = 0; i <= 16; i++) {
        const t = -1 + (2 * i) / 16;
        const s = h.surf(t * LAT, fn(t), infl);
        if (s.nz > 0.02) out.push({ x: s.x, y: s.y, nz: s.nz });
      }
      return out;
    };
    // brow ridge: thick in the middle, a hard scowl over the visor
    const visTop = (t: number): number => 3.6 - (1 - Math.abs(t)) * 1.8;
    const browTop = (t: number): number => visTop(t) + 2.8 - Math.abs(t) * 1.4;
    const bt = pts(browTop, HELMET + 0.13);
    const bb = pts(visTop, HELMET + 0.04);
    if (bt.length > 1 && bb.length > 1) {
      const brow = polyShape([...bt, ...[...bb].reverse()], 0.1);
      paint(ctx, brow, mix(plate, 0x000000, 0.2), { k: 0.8, h: 0.6, lw: 0.9 });
      strokeLine(ctx, bt, lightOf(plate), 0.9);
    }
    // the visor: wide, wrapping round, with a hard reflection
    const visBot = (t: number): number => -8.2 + Math.abs(t) ** 1.6 * 4.2;
    const vt = pts(visTop, HELMET + 0.02);
    const vb = pts(visBot, HELMET + 0.02);
    if (vt.length > 1 && vb.length > 1) {
      const visor = polyShape([...vt, ...[...vb].reverse()], 0.15);
      const glass = downed ? mix(look.accent, 0x101010, 0.65) : look.accent;
      // glow round the visor
      if (!downed) {
        ctx.save();
        ctx.beginPath();
        shell(ctx, 0, 0);
        ctx.clip();
        ctx.fillStyle = css(look.accent, 0.22);
        ctx.beginPath();
        visor(ctx, 0, 0);
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = css(look.accent, 0.22);
        ctx.stroke();
        ctx.restore();
      }
      paint(ctx, visor, mix(glass, 0x0a0a10, 0.5), { flat: true, lw: 1.2 });
      ctx.save();
      ctx.beginPath();
      visor(ctx, 0, 0);
      ctx.clip();
      // bright upper band and darker lower glass
      const mid = vt.map((p, i) => {
        const q =
          vb[
            Math.min(vb.length - 1, Math.round((i * (vb.length - 1)) / Math.max(1, vt.length - 1)))
          ]!;
        return { x: p.x + (q.x - p.x) * 0.55, y: p.y + (q.y - p.y) * 0.55 };
      });
      fillFlat(ctx, polyShape([...vt, ...[...mid].reverse()], 0.2), glass);
      fillFlat(
        ctx,
        polyShape([...vt, ...[...mid].reverse()], 0.2),
        lightOf(glass),
        undefined,
        0.35,
      );
      // the reflection streak
      const a = vt[Math.floor(vt.length * 0.2)]!;
      const b = vt[Math.floor(vt.length * 0.45)]!;
      fillFlat(
        ctx,
        polyShape([
          { x: a.x, y: a.y - 1 },
          { x: b.x, y: b.y - 1 },
          { x: b.x - 3, y: b.y + 6 },
          { x: a.x - 3, y: a.y + 6 },
        ]),
        0xffffff,
        undefined,
        downed ? 0.15 : 0.5,
      );
      ctx.restore();
    }
    // chin guard and breather with vents
    const cb = h.surf(0, -13.5, HELMET);
    if (cb.nz > 0.1) {
      const L = h.surf(-5.4, -9.4, HELMET + 0.02);
      const R = h.surf(5.4, -9.4, HELMET + 0.02);
      const BL = h.surf(-3.6, -16.5, HELMET + 0.02);
      const BR = h.surf(3.6, -16.5, HELMET + 0.02);
      const pts2 = [L, R, BR, BL].filter((p) => p.nz > -0.1);
      if (pts2.length === 4) {
        const br = polyShape(pts2, 0.15);
        paint(ctx, br, look.trim, { k: 1, h: 0.9, lw: 1, clip: shell });
        for (let i = 0; i < 3; i++) {
          const y = -11.4 - i * 1.7;
          const a = h.surf(-3.2 + i * 0.4, y, HELMET + 0.03);
          const b = h.surf(3.2 - i * 0.4, y, HELMET + 0.03);
          strokeLine(ctx, [a, b], INK, 0.7, { clip: br });
        }
      }
      // cheek seams from the visor corners to the jaw
      for (const s of [-1, 1] as const) {
        const a = h.surf(s * 11, visBot(s * 0.92), HELMET + 0.01);
        const b = h.surf(s * 9, -15, HELMET + 0.01);
        if (a.nz > 0.05) strokeLine(ctx, [a, b], shadeOf(plate), 0.8, { clip: shell });
      }
    }
  } else {
    // rear vents on the back of the helmet
    for (let i = 0; i < 3; i++) {
      const a = h.P({ f: -h.Rf * HELMET, u: -5 - i * 1.8, l: -5 + i * 0.6 });
      const b = h.P({ f: -h.Rf * HELMET, u: -5 - i * 1.8, l: 5 - i * 0.6 });
      strokeLine(ctx, [a, b], INK, 0.8, { clip: shell });
    }
  }
  if (look.cross !== null) {
    // a small cross on the near side of the helmet
    const s = h.v.ca >= 0 ? 1 : -1;
    const p = h.surf(s * 13, 8, HELMET + 0.02);
    if (p.nz > 0.15) {
      const k = Math.max(0.6, p.nz);
      paint(
        ctx,
        [
          polyShape([
            { x: p.x - 0.9 * k, y: p.y - 2.4 },
            { x: p.x + 0.9 * k, y: p.y - 2.4 },
            { x: p.x + 0.9 * k, y: p.y + 2.4 },
            { x: p.x - 0.9 * k, y: p.y + 2.4 },
          ]),
          polyShape([
            { x: p.x - 2.4 * k, y: p.y - 0.9 },
            { x: p.x + 2.4 * k, y: p.y - 0.9 },
            { x: p.x + 2.4 * k, y: p.y + 0.9 },
            { x: p.x - 2.4 * k, y: p.y + 0.9 },
          ]),
        ],
        look.cross,
        { flat: true, lw: 0.5, clip: shell },
      );
    }
  }
  module('front');
}

// ------------------------------------------------------------------ the whole soldier

export interface SoldierOpts {
  /** Lying angle for the downed frames (canvas rotation). */
  lie?: number;
  noShadow?: boolean;
}

/** Draws a soldier with the feet at (x, y); `scale` is px per rig unit. */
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
  const r = resolveSoldier(kind, state);
  const look = r.look;
  const rig = solveRig(r.spec, r.pose, view, {
    headTurnMax: SOLDIER_HEAD_TURN,
    headLift: HEAD_LIFT,
    head: HELMET_HEAD,
    body: SOLDIER_BODY,
  });
  const downed = state === 'downed';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (downed) {
    if (!opts.noShadow) paintShadow(ctx, { ...r.pose, roll: 0 }, 2.1);
    ctx.translate(0, -9);
    ctx.rotate(opts.lie ?? -Math.PI / 2);
    ctx.translate(0, 46);
  } else if (!opts.noShadow) {
    paintShadow(ctx, r.pose, look.pauldron > 1.3 ? 1.2 : 1);
  }

  const gunPrims = weaponPrims(r.weapon, r.gun, look.accent);
  const gunZ = rig.P(r.gun.o).z;
  const bodyZ = rig.P(rig.spine(SOLDIER_BODY.torso * 0.5)).z;
  const gunBehind = r.dropped ? gunZ < bodyZ - 4 : gunZ < bodyZ - 1;
  const paintGun = (): void => paintPrims(ctx, (p) => rig.P(p), gunPrims);

  if (packBehind(rig)) paintPrims(ctx, (p) => rig.P(p), packPrims(rig, look));
  const cloakFirst = rig.v.sa > -0.3;
  if (cloakFirst) paintCloak(ctx, rig, look);
  if (gunBehind) paintGun();

  const arms = rig.arms;
  // an arm is behind the body when its shoulder is, or when its hand (on the gun) is behind the torso
  const far = (a: RigArm): boolean =>
    rig.P(a.shoulder).z < -2 || (rig.v.sa < -0.2 && rig.P(a.hand).z < bodyZ - 1);
  for (const a of arms) {
    if (!far(a)) continue;
    paintArmourArm(ctx, rig, a, look);
    paintHand(ctx, rig, a, 0x303234, 0.85);
    paintPauldron(ctx, rig, a, look);
  }
  const legs = [...rig.legs].sort((a, b) => rig.P(a.hip).z - rig.P(b.hip).z);
  for (const leg of legs) paintArmourLeg(ctx, rig, leg, look);
  paintCoatSkirts(ctx, rig, look);
  paintArmourTorso(ctx, rig, look);
  if (!packBehind(rig)) paintPrims(ctx, (p) => rig.P(p), packPrims(rig, look));
  if (!cloakFirst) paintCloak(ctx, rig, look);
  paintHood(ctx, rig, look);
  if (!gunBehind) paintGun();
  for (const a of arms) {
    if (far(a)) continue;
    paintArmourArm(ctx, rig, a, look);
    paintHand(ctx, rig, a, 0x303234, 0.85);
  }
  for (const a of arms) if (!far(a)) paintPauldron(ctx, rig, a, look);

  withHead(ctx, rig, () => {
    ctx.scale(look.helmetScale, look.helmetScale);
    paintHelmet(ctx, rig.head, look, downed);
  });
  ctx.restore();
}
