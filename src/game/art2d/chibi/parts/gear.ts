/**
 * Soldier armour painters: the full rounded helmet with a wide reflective visor tinted in the class accent
 * (the eyes show faintly through it), chunky layered plates on the chest, shoulders, forearms, thighs and
 * shins over a dark under-suit, worn olive-drab paint with scuffs and chipped edges, a squad number stencil
 * on a pauldron, packs and capes. Everything hangs off the rig (rings, joints, head ellipsoid), so it holds
 * in every view and on every build.
 */
import type { Ctx, Pt, Shape } from '../geom';
import {
  capsuleShape,
  circleShape,
  css,
  ellipseShape,
  fillFlat,
  lerp,
  mix,
  paint,
  polyShape,
  strokeLine,
} from '../geom';
import type { HeadFrame, Rig, RigArm, RigLeg } from '../rig';
import { BODY } from '../rig';
import { bandShape, torsoPt } from '../rings';
import { elevBy, headPt, paintCap } from './cap';
import { headShape } from './head';
import type { Frame, Prim } from './prims';
import { box, frameAt, rod } from './prims';
import { torsoShape } from './torso';

const T = BODY.torso;

export type SoldierKind = 'rifleman' | 'marksman' | 'heavy' | 'medic' | 'engineer' | 'scout';
export type PackKind = 'field' | 'medic' | 'tool' | 'heavy' | 'light' | 'slim';

/** Everything that makes one class look like itself. Colours are muted paint; only the visor is bright. */
export interface SoldierLook {
  kind: SoldierKind;
  /** Visor tint (classAccent). */
  accent: number;
  /** Main armour paint and the dark trim under it. */
  paint: number;
  trim: number;
  /** Paint of the limb plates (forearms, thighs, shins). */
  limb: number;
  /** Dark under-suit. */
  suit: number;
  /** Helmet: shell paint, size factor, visor half-width (radians) and height (elevation top, bottom). */
  helmet: number;
  helmetScale: number;
  visorW: number;
  visorTop: number;
  visorBot: number;
  hood: number | null;
  lamp: boolean;
  chinHeavy: boolean;
  /** Pauldron radius and chest plate growth. */
  pauldron: number;
  chest: number;
  /** Cape cloth colour (marksman). */
  cape: number | null;
  pack: PackKind;
  packCol: number;
  cross: number | null;
  /** Squad number stencilled on the right pauldron. */
  number: string;
  /** Hazard-stripe colour on the pauldron edge (class marker, muted). */
  stripe: number;
}

const INK_D = 0x14181a;
const dk = (c: number, t: number): number => mix(c, 0x080808, t);
const lt = (c: number, t: number): number => mix(c, 0xfff1d6, t);

/** Deterministic pseudo-random in 0..1 from a seed. */
function rnd(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Scuffs and chipped edges along a part from `a` to `b` (radius r), clipped to its shape. */
function wear(ctx: Ctx, clip: Shape, a: Pt, b: Pt, r: number, seed: number, base: number): void {
  const R = rnd(seed);
  ctx.save();
  ctx.beginPath();
  clip(ctx, 0, 0);
  ctx.clip();
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t = R();
    const off = (R() * 2 - 1) * r * 0.85;
    const x = lerp(a.x, b.x, t) + off * 0.5;
    const y = lerp(a.y, b.y, t) + off * 0.8;
    const len = 1.1 + R() * 2.4;
    const ang = -0.6 + R() * 1.2;
    ctx.strokeStyle = css(dk(base, 0.55), 0.55);
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const t = R();
    const off = (R() < 0.5 ? -1 : 1) * r * (0.7 + R() * 0.3);
    const x = lerp(a.x, b.x, t) + off * 0.6;
    const y = lerp(a.y, b.y, t) + off * 0.8;
    ctx.fillStyle = css(0xb9b49a, 0.75);
    ctx.fillRect(x - 0.9, y - 0.5, 1.2 + R() * 1.4, 0.9);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- head

interface HeadSurf {
  x: number;
  y: number;
  z: number;
  nz: number;
}

/** A point on the (inflated) head ellipsoid at azimuth phi (0 = front) and elevation e, with its facing amount. */
function onHead(h: HeadFrame, phi: number, e: number, infl = 1): HeadSurf {
  const ce = Math.cos(e);
  const f = h.Rf * infl * ce * Math.cos(phi);
  const l = h.Rl * infl * ce * Math.sin(phi);
  const u = h.Ru * infl * Math.sin(e);
  const p = headPt(h, f, u, l);
  const nf = (ce * Math.cos(phi)) / h.Rf;
  const nu = Math.sin(e) / h.Ru;
  const nl = (ce * Math.sin(phi)) / h.Rl;
  const len = Math.hypot(nf, nu, nl) || 1;
  return { x: p.x, y: p.y, z: p.z, nz: (nf * h.v.sa + nl * h.v.ca) / len };
}

/** The visible points of a horizontal arc on the head at elevation e, between azimuths +-w. */
function arcAt(h: HeadFrame, e: number, w: number, infl: number, n = 14): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const s = onHead(h, -w + (2 * w * i) / n, e, infl);
    if (s.nz > 0.04) out.push({ x: s.x, y: s.y });
  }
  return out;
}

/** Soft glow as stacked translucent ellipses (no gradients: it records deterministically too). */
function glow(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  col: number,
  a: number,
): void {
  for (let i = 0; i < 4; i++) {
    const t = 1 - i / 4;
    ctx.fillStyle = css(col, a * (0.1 + 0.09 * i));
    ctx.beginPath();
    ctx.ellipse(x, y, rx * (1 + 0.5 * t), ry * (1 + 0.7 * t), 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function cross(ctx: Ctx, x: number, y: number, size: number, sx: number, col: number): void {
  const a = size;
  const b = size * 0.36;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, 1);
  ctx.fillStyle = css(0x0d1511);
  ctx.fillRect(-a - 0.9, -b - 0.9, a * 2 + 1.8, b * 2 + 1.8);
  ctx.fillRect(-b - 0.9, -a - 0.9, b * 2 + 1.8, a * 2 + 1.8);
  ctx.fillStyle = css(col);
  ctx.fillRect(-a, -b, a * 2, b * 2);
  ctx.fillRect(-b, -a, b * 2, a * 2);
  ctx.restore();
}

/** The cloth drape behind the head (marksman hood). */
export function paintSoldierHeadBack(ctx: Ctx, h: HeadFrame, look: SoldierLook): void {
  if (look.hood === null) return;
  const c = headPt(h, -h.Rf * 0.5, -h.Ru * 0.95, 0);
  paint(ctx, ellipseShape(c.x, c.y + 1, h.Rl * 0.9, 7), look.hood, { k: 1.8, h: 1.2 });
}

/** The helmet: shell, ridge, chin guard, visor (glowing, reflective, eyes faint behind it). `power` 0..1. */
export function paintSoldierHead(ctx: Ctx, rig: Rig, look: SoldierLook, power: number): void {
  const h = rig.head;
  const infl = look.helmetScale;
  const shape = headShape(h, 'round', { infl });
  paint(ctx, shape, look.helmet, { k: 2.8, h: 2 });
  wear(
    ctx,
    shape,
    { x: -h.Rl * 0.5, y: -h.Ru * 0.5 },
    { x: h.Rl * 0.4, y: -h.Ru * 0.6 },
    9,
    11 + look.number.length,
    look.helmet,
  );

  // top ridge, front to back over the dome
  const ridge: Pt[] = [];
  for (const [phi, e0, e1] of [
    [0, 0.5, 1.5],
    [Math.PI, 1.5, 0.55],
  ] as const)
    for (let i = 0; i <= 8; i++) {
      const s = onHead(h, phi, lerp(e0, e1, i / 8), infl + 0.012);
      if (s.nz > 0.02) ridge.push({ x: s.x, y: s.y });
    }
  if (ridge.length > 2) {
    strokeLine(ctx, ridge, dk(look.helmet, 0.45), 3.6, { smooth: true, clip: shape });
    strokeLine(ctx, ridge, lt(look.helmet, 0.12), 1.7, { smooth: true, clip: shape });
  }

  // ear pods
  for (const s of [-1, 1]) {
    const p = onHead(h, s * 1.38, -0.1, infl + 0.01);
    if (p.nz > 0.12)
      paint(ctx, ellipseShape(p.x, p.y, 3.6 * (0.4 + 0.6 * p.nz), 6), look.trim, {
        k: 0.9,
        h: 0.7,
        lw: 1,
      });
  }

  // hood or cowl over the back and top of the helmet
  if (look.hood !== null) {
    paintCap(ctx, h, {
      elev: elevBy(0.62, -0.05, -0.75),
      infl: infl + 0.1,
      color: look.hood,
      jaw: 'round',
      paint: { k: 2.6, h: 1.8 },
      hairline: true,
    });
  }
  if (look.lamp) {
    const p = onHead(h, -0.95, 0.78, infl + 0.03);
    if (p.nz > 0.1) {
      paint(ctx, ellipseShape(p.x, p.y, 3.4, 2.6), 0x3a3d3a, { k: 0.8, h: 0.6, lw: 0.9 });
      fillFlat(ctx, circleShape(p.x, p.y, 1.5), 0xf4efc8);
    }
  }
  if (look.cross !== null) {
    const p = onHead(h, 0, 1.0, infl + 0.012);
    if (p.nz > 0.2) cross(ctx, p.x, p.y, 3.2, 0.7, look.cross);
  }

  // chin guard under the visor
  const ca = arcAt(h, look.visorBot - 0.03, look.visorW * 0.82, infl + 0.006);
  const cb = arcAt(h, look.visorBot - 0.5, look.visorW * 0.55, infl + 0.006);
  if (ca.length > 2 && cb.length > 2) {
    const guard = polyShape([...ca, ...cb.slice().reverse()], 0.5);
    paint(ctx, guard, look.chinHeavy ? dk(look.trim, 0.1) : look.trim, { k: 1.2, h: 0.9, lw: 1.1 });
    const mid = cb[Math.floor(cb.length / 2)]!;
    for (const dx of [-3.4, 0, 3.4])
      strokeLine(
        ctx,
        [
          { x: mid.x + dx, y: mid.y - 3.4 },
          { x: mid.x + dx, y: mid.y - 0.4 },
        ],
        INK_D,
        0.9,
        { alpha: 0.85 },
      );
  }

  // the visor: wide, curved, tinted accent, a reflection streak, a bright lower rim
  const top = arcAt(h, look.visorTop, look.visorW, infl + 0.012);
  const bot = arcAt(h, look.visorBot, look.visorW * 0.94, infl + 0.012);
  if (top.length > 2 && bot.length > 2) {
    const vis = polyShape([...top, ...bot.slice().reverse()], 0.55);
    const cx = (top[0]!.x + top[top.length - 1]!.x) / 2;
    const cy = (top[0]!.y + bot[0]!.y) / 2;
    const wHalf = Math.abs(top[top.length - 1]!.x - top[0]!.x) / 2;
    glow(
      ctx,
      cx,
      cy,
      wHalf * 0.95,
      Math.abs(bot[0]!.y - top[0]!.y) * 0.5,
      look.accent,
      power * 0.9,
    );
    const tint = mix(mix(look.accent, 0x0c1114, 0.52), look.accent, power * 0.55);
    paint(ctx, vis, tint, {
      k: 1.4,
      h: 1.1,
      lw: 1.35,
      noHi: true,
      shade: mix(tint, 0x05080a, 0.5),
    });
    ctx.save();
    ctx.beginPath();
    vis(ctx, 0, 0);
    ctx.clip();
    // bright lower half of the glass
    fillFlat(
      ctx,
      polyShape([
        { x: cx - wHalf, y: cy + 0.5 },
        { x: cx + wHalf, y: cy + 0.5 },
        { x: cx + wHalf, y: cy + 20 },
        { x: cx - wHalf, y: cy + 20 },
      ]),
      look.accent,
      undefined,
      0.3 + 0.4 * power,
    );
    // eyes, faintly, through the glass
    for (const s of [-1, 1]) {
      const e = onHead(h, s * 0.36, (look.visorTop + look.visorBot) / 2 + 0.02, infl + 0.004);
      if (e.nz > 0.05) {
        const k = 0.45 + 0.55 * e.nz;
        ctx.fillStyle = css(0xfffbe8, 0.3 + 0.1 * power);
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, 3.6 * k, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = css(0x10161a, 0.5);
        ctx.beginPath();
        ctx.ellipse(e.x + 0.5 * k, e.y + 0.4, 1.8 * k, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // reflection streak, upper left
    ctx.fillStyle = css(0xffffff, 0.42);
    ctx.beginPath();
    ctx.moveTo(cx - wHalf * 0.78, cy - 6);
    ctx.lineTo(cx - wHalf * 0.5, cy - 6);
    ctx.lineTo(cx - wHalf * 0.78, cy + 6);
    ctx.lineTo(cx - wHalf * 0.98, cy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    strokeLine(ctx, bot, mix(look.accent, 0xffffff, 0.55), 1.0, {
      smooth: true,
      alpha: 0.55 + 0.4 * power,
    });
  }
}

// ---------------------------------------------------------------- body armour

function section(
  a: Pt,
  b: Pt,
  t0: number,
  t1: number,
  r0: number,
  r1: number,
  grow: number,
): Shape {
  const pa = { x: lerp(a.x, b.x, t0), y: lerp(a.y, b.y, t0) };
  const pb = { x: lerp(a.x, b.x, t1), y: lerp(a.y, b.y, t1) };
  return capsuleShape(pa, pb, lerp(r0, r1, t0) + grow, lerp(r0, r1, t1) + grow);
}

/** Chest, belly and hip plates over the under-suit. */
export function paintChestArmour(ctx: Ctx, rig: Rig, look: SoldierLook): void {
  const sa = rig.v.sa;
  const g = look.chest;
  const upper = bandShape(rig, 14.5, T - 1.4, { growBot: g + 0.4, growTop: g - 1.1 });
  const belly = bandShape(rig, 5.2, 15.4, { growBot: g * 0.5 + 0.2, growTop: g * 0.4 + 0.3 });
  const hips = bandShape(rig, 1.2, 6.4, { growBot: g * 0.3 + 0.2, growTop: g * 0.4 });
  const clip = torsoShape(rig, g + 0.4);
  if (hips) paint(ctx, hips, dk(look.paint, 0.18), { k: 1.4, h: 1, lw: 1.1 });
  if (belly) {
    paint(ctx, belly, look.trim, { k: 1.4, h: 1, lw: 1.1 });
    const front = sa > 0.15;
    if (front) {
      const a = torsoPt(rig, 10.4, -0.8);
      const b = torsoPt(rig, 10.4, 0.8);
      strokeLine(ctx, [a, torsoPt(rig, 10.4, 0), b], dk(look.trim, 0.5), 0.9, {
        smooth: true,
        clip,
      });
    }
  }
  if (upper) {
    paint(ctx, upper, look.paint, { k: 2.4, h: 1.7, lw: 1.3 });
    const wearA = torsoPt(rig, 20, -0.5);
    const wearB = torsoPt(rig, 17, 0.5);
    wear(ctx, upper, wearA, wearB, 7, 31 + look.number.length, look.paint);
    const front = sa > 0.18;
    const back = sa < -0.18;
    if (front) {
      // central ridge, split chest, collar notch and a stencilled bar
      strokeLine(
        ctx,
        [torsoPt(rig, T - 1.8, 0), torsoPt(rig, 15.4, 0)],
        dk(look.paint, 0.45),
        1.1,
        { clip: upper },
      );
      strokeLine(
        ctx,
        [torsoPt(rig, 21.2, -0.82), torsoPt(rig, 19.4, 0), torsoPt(rig, 21.2, 0.82)],
        dk(look.paint, 0.4),
        1.0,
        { smooth: true, clip: upper },
      );
      if (look.cross !== null) {
        const c = torsoPt(rig, 18.6, 0.46);
        cross(ctx, c.x, c.y, 3.6, 0.35 + 0.65 * Math.min(1, sa * 1.3), look.cross);
      } else {
        const c0 = torsoPt(rig, 18.3, -0.62);
        const c1 = torsoPt(rig, 18.3, -0.3);
        strokeLine(ctx, [c0, c1], look.stripe, 1.5, { alpha: 0.9 });
      }
      // belt buckle
      const bb = torsoPt(rig, 4, 0);
      ctx.fillStyle = css(0x9a9482);
      ctx.fillRect(bb.x - 1.6, bb.y - 1.2, 3.2, 2.4);
    } else if (back) {
      strokeLine(
        ctx,
        [torsoPt(rig, T - 1.8, 0, true), torsoPt(rig, 15.4, 0, true)],
        dk(look.paint, 0.45),
        1.1,
        { clip: upper },
      );
    }
  }
}

/** Shoulder armour: two layered plates, the squad number on the right one, a class stripe on the edge. */
export function paintPauldron(ctx: Ctx, rig: Rig, look: SoldierLook, arm: RigArm): void {
  const r = look.pauldron;
  const top = rig.P({
    ...arm.shoulder,
    u: arm.shoulder.u + 1.4,
    l: arm.shoulder.l + arm.side * 0.6,
  });
  const el = rig.P(arm.elbow);
  const sh = rig.P(arm.shoulder);
  const t = 0.42;
  const end = { x: top.x + (el.x - sh.x) * t, y: top.y + (el.y - sh.y) * t + 0.8 };
  const lowEnd = {
    x: top.x + (el.x - sh.x) * (t + 0.28),
    y: top.y + (el.y - sh.y) * (t + 0.28) + 2,
  };
  const under = capsuleShape(top, lowEnd, r * 0.86, r * 0.7);
  paint(ctx, under, look.trim, { k: 1.4, h: 1, lw: 1.1 });
  const main = capsuleShape(top, end, r, r * 0.9);
  paint(ctx, main, look.paint, { k: 2.2, h: 1.6, lw: 1.3 });
  wear(ctx, main, top, end, r, 53 + arm.side, look.paint);
  // class stripe along the lower edge
  const e0 = { x: top.x - r * 0.6, y: top.y + r * 0.55 };
  const e1 = { x: end.x + r * 0.55, y: end.y + r * 0.5 };
  strokeLine(ctx, [e0, e1], look.stripe, 1.5, { clip: main, alpha: 0.9 });
  if (arm.side === 1 && rig.P(arm.shoulder).z > -3) {
    const c = look.cross;
    if (c !== null) cross(ctx, (top.x + end.x) / 2, (top.y + end.y) / 2 - 0.6, 3.5, 0.85, c);
    else if (look.number) {
      ctx.save();
      ctx.font = 'bold 6px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = css(0xe9e4cb, 0.9);
      ctx.fillText(look.number, (top.x + end.x) / 2, (top.y + end.y) / 2 - 0.4);
      ctx.restore();
    }
  }
}

/** Forearm bracer over the sleeve. */
export function paintBracer(ctx: Ctx, rig: Rig, look: SoldierLook, arm: RigArm): void {
  const el = rig.P(arm.elbow);
  const hd = rig.P(arm.hand);
  const r = rig.dims.armR;
  const s = section(el, hd, 0.12, 0.8, r * 0.88, r * 0.78, 1.5);
  paint(ctx, s, look.limb, { k: 1.4, h: 1.1, lw: 1.15 });
  wear(ctx, s, el, hd, r, 71 + arm.side, look.limb);
  strokeLine(
    ctx,
    [
      { x: lerp(el.x, hd.x, 0.78), y: lerp(el.y, hd.y, 0.78) },
      { x: lerp(el.x, hd.x, 0.78) + 0.1, y: lerp(el.y, hd.y, 0.78) + 0.1 },
    ],
    dk(look.limb, 0.5),
    r * 2.4,
    { clip: s, alpha: 0.35 },
  );
}

/** Thigh plate, knee cap and shin guard over the under-suit leg. */
export function paintLegArmour(ctx: Ctx, rig: Rig, look: SoldierLook, leg: RigLeg): void {
  const hip = rig.P(leg.hip);
  const knee = rig.P(leg.knee);
  const ankle = rig.P(leg.ankle);
  const d = rig.dims;
  const thigh = section(hip, knee, 0.1, 0.78, d.thighR, d.thighR * 0.88, 1.5);
  paint(ctx, thigh, look.limb, { k: 1.6, h: 1.2, lw: 1.2 });
  wear(ctx, thigh, hip, knee, d.thighR, 91 + leg.side, look.limb);
  const shin = section(knee, ankle, 0.1, 0.84, d.shinR * 0.98, d.shinR * 0.82, 1.5);
  paint(ctx, shin, look.limb, { k: 1.4, h: 1.1, lw: 1.2 });
  wear(ctx, shin, knee, ankle, d.shinR, 97 + leg.side, look.limb);
  const kc = rig.P({ f: leg.knee.f + 2.4, u: leg.knee.u + 0.2, l: leg.knee.l });
  paint(ctx, ellipseShape(kc.x, kc.y, d.thighR * 0.98 + 0.6, d.thighR * 0.92 + 0.5), look.paint, {
    k: 1,
    h: 0.9,
    lw: 1.1,
  });
  fillFlat(
    ctx,
    circleShape(kc.x - 0.9, kc.y - 0.9, d.thighR * 0.3),
    lt(look.paint, 0.25),
    undefined,
    0.6,
  );
}

/** A cape of cloth hanging from the shoulders (marksman): behind the body, or over the back from behind. */
export function paintCape(ctx: Ctx, rig: Rig, look: SoldierLook): void {
  if (look.cape === null) return;
  const shape = torsoShape(rig, 3.2, true);
  paint(ctx, shape, look.cape, { k: 2.6, h: 1.8, lw: 1.2 });
  if (rig.v.sa < 0) {
    for (const l of [-0.5, 0, 0.5])
      strokeLine(
        ctx,
        [
          torsoPt(rig, T - 3, l, true),
          torsoPt(rig, 2, l * 1.15, true),
          torsoPt(rig, -9, l * 1.2, true),
        ],
        dk(look.cape, 0.4),
        0.9,
        { clip: shape, smooth: true, alpha: 0.7 },
      );
  }
}

// ---------------------------------------------------------------- packs

export function bodyFrame(rig: Rig): Frame {
  return frameAt(rig.spine(0), { f: 1, u: 0, l: 0 }, { f: 0, u: 1, l: 0 }, { f: 0, u: 0, l: 1 });
}

/** Pack and big gear on the back. All positions come from the rig's torso rings. */
export function packPrims(rig: Rig, look: SoldierLook): Prim[] {
  const fr = bodyFrame(rig);
  const P: Prim[] = [];
  const c = look.packCol;
  const dark = dk(c, 0.3);
  const D = rig.ring(T * 0.45).D;
  const W = rig.ring(T * 0.6).W;
  const fx = -(D + 1.4);
  const mid = T * 0.5;
  switch (look.pack) {
    case 'field':
      P.push(box(fr, fx - 3, mid + 1, 0, 4, 7, W * 0.62, c));
      P.push(box(fr, fx - 6.6, mid - 2, 0, 1.4, 4, W * 0.46, dark));
      P.push(
        rod(fr, [fx - 3, mid + 9.6, -W * 0.7], [fx - 3, mid + 9.6, W * 0.7], 2.6, 2.6, lt(c, 0.2)),
      );
      P.push({
        k: 'line',
        pts: [
          { f: fx - 5, u: mid + 8, l: -W * 0.5 },
          { f: fx - 6.4, u: mid + 30, l: -W * 0.62 },
          { f: fx - 5.6, u: mid + 38, l: -W * 0.66 },
        ],
        col: 0x15171a,
        w: 0.9,
        smooth: true,
        bias: 0.4,
      });
      break;
    case 'medic':
      P.push(box(fr, fx - 3.6, mid + 1, 0, 5, 8, W * 0.72, 0xcfcab9));
      P.push(box(fr, fx - 3.4, mid + 9.4, 0, 4.2, 1.2, W * 0.66, 0xb4af9e));
      if (look.cross !== null) {
        P.push({
          ...box(fr, fx - 8.8, mid + 1, 0, 0.3, 1.3, 4.6, look.cross, { flat: true, lw: 0.7 }, 0.1),
          bias: 0.5,
        });
        P.push({
          ...box(fr, fx - 8.8, mid + 1, 0, 0.3, 4.6, 1.3, look.cross, { flat: true, lw: 0.7 }, 0.1),
          bias: 0.5,
        });
      }
      break;
    case 'tool':
      P.push(box(fr, fx - 3, mid, 0, 4.4, 7, W * 0.6, c));
      P.push(rod(fr, [fx - 7, 4, -W * 0.7], [fx - 7, 20, -W * 0.7], 2.6, 2.6, 0xb0692e));
      P.push(rod(fr, [fx - 7, 4, W * 0.7], [fx - 7, 18, W * 0.7], 2.4, 2.4, 0x6a7078));
      P.push(rod(fr, [fx - 4, 9, 3], [fx - 1, 40, 5.4], 1.2, 1.2, 0x8c939b));
      P.push(box(fr, fx - 0.8, 42.4, 5.4, 1.4, 3.4, 1.0, 0x8c939b));
      break;
    case 'heavy':
      P.push(box(fr, fx - 3.4, mid, 0, 5, 8, W * 0.75, c));
      P.push(box(fr, fx - 4, 5, -W * 0.82, 3.2, 3.6, 3.4, dk(c, 0.15)));
      P.push(box(fr, fx - 4, 5, W * 0.82, 3.2, 3.6, 3.4, dk(c, 0.15)));
      P.push(
        rod(fr, [fx - 3, mid + 9.2, -W * 0.8], [fx - 3, mid + 9.2, W * 0.8], 2.7, 2.7, lt(c, 0.2)),
      );
      break;
    case 'light':
      P.push(box(fr, fx - 2.4, mid, 0, 3.2, 6, W * 0.5, c));
      P.push(
        rod(fr, [fx - 2.4, mid + 7, -W * 0.55], [fx - 2.4, mid + 7, W * 0.55], 2, 2, lt(c, 0.2)),
      );
      break;
    case 'slim':
      P.push(box(fr, fx - 2, mid - 1, 0, 2.6, 5.4, W * 0.42, c));
      break;
  }
  return P;
}

/** Hip gear: tool pouches (engineer), a med kit (medic), a canteen (others). */
export function hipPrims(rig: Rig, look: SoldierLook): Prim[] {
  const fr = bodyFrame(rig);
  const P: Prim[] = [];
  const W = rig.ring(5).W + 1.6;
  if (look.kind === 'engineer') {
    P.push(box(fr, 1, 5, -W, 3.2, 3.2, 1.8, 0x6a5232));
    P.push(box(fr, 1, 5, W, 3.2, 3.2, 1.8, 0x6a5232));
    P.push(rod(fr, [1, 7, W + 0.6], [2.6, -4, W + 1.4], 0.9, 0.9, 0x8c939b));
    P.push(box(fr, 3, -5, W + 1.4, 1.8, 1.0, 1.2, 0x8c939b));
  } else if (look.kind === 'medic') {
    P.push(box(fr, 0.6, 4.6, W, 3.4, 3, 1.9, 0xcfcab9));
    if (look.cross !== null)
      P.push({
        ...box(fr, 0.6, 4.6, W + 2, 1.5, 0.4, 0.2, look.cross, { flat: true, lw: 0.6 }, 0.1),
        bias: 0.5,
      });
  } else {
    P.push(box(fr, -2, 4, W, 2.8, 4, 1.8, mix(look.trim, 0x6a7440, 0.3)));
  }
  return P;
}
