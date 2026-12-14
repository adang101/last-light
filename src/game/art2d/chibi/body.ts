/**
 * The body painters of a human figure: legs and boots, arms and mitten hands, the torso and the colonist
 * outfits on it (jumpsuit, shirt, sweater; jacket, apron, lab coat, hi-vis vest; belt and tool belt).
 *
 * Everything is built from the rig's projected joints and torso rings, so it reads in every view. Parts use
 * the kit's `paint` look (outline, flat fill, soft shade and highlight ramps). Decals on the torso are clipped to
 * its silhouette and only drawn on the half that faces the camera.
 */
import type { Ctx, PaintOpts, Pt, Shape } from './geom';
import {
  ngonShape,
  tubeShape,
  slabShape,
  fillFlat,
  hull,
  mix,
  paint,
  polyShape,
  shadeOf,
  strokeLine,
} from './geom';
import { LEATHER, STEEL, SUIT } from './palette';
import type { Local3, Rig, RigArm, RigLeg } from './rig';

const TAU = Math.PI * 2;

// ------------------------------------------------------------------ torso geometry

/**
 * The unit cross-section of the torso. Soldiers: an octagon with a flat front, back and sides and chamfered
 * corners (armour plates). Colonists: a soft rounded rectangle (a body under cloth, not a barrel).
 */
function secOf(rig: Rig): (th: number) => { c: number; s: number } {
  if (!rig.soft)
    return (th) => {
      const c = Math.cos(th);
      const s = Math.sin(th);
      const q = Math.max(Math.abs(c), Math.abs(s), (Math.abs(c) + Math.abs(s)) / 1.3);
      return { c: c / q, s: s / q };
    };
  return (th) => {
    const c = Math.cos(th);
    const s = Math.sin(th);
    const q = (Math.abs(c) ** 3 + Math.abs(s) ** 3) ** (1 / 3);
    return { c: c / q, s: s / q };
  };
}

/** The two arcs of a closed outline between its leftmost and rightmost points: [upper, lower]. */
function splitArcs(pts: readonly Pt[]): [Pt[], Pt[]] {
  let li = 0;
  let ri = 0;
  pts.forEach((p, i) => {
    if (p.x < pts[li]!.x) li = i;
    if (p.x > pts[ri]!.x) ri = i;
  });
  const n = pts.length;
  const a: Pt[] = [];
  for (let i = li; ; i = (i + 1) % n) {
    a.push(pts[i]!);
    if (i === ri) break;
  }
  const b: Pt[] = [];
  for (let i = ri; ; i = (i + 1) % n) {
    b.push(pts[i]!);
    if (i === li) break;
  }
  const my = (q: Pt[]): number => q.reduce((t, p) => t + p.y, 0) / q.length;
  // both returned left to right
  b.reverse();
  return my(a) < my(b) ? [a, b] : [b, a];
}

/** Silhouette of the torso between spine heights h0 and h1 (grow widens it, flare widens the bottom). */
export function torsoShape(rig: Rig, h0 = 0, h1: number = rig.B.torso, grow = 0, flare = 0): Shape {
  const sec = secOf(rig);
  const steps = 7;
  const rings: Pt[][] = [];
  for (let i = 0; i <= steps; i++) {
    const h = h0 + ((h1 - h0) * i) / steps;
    const extra = flare * Math.max(0, 1 - (h - h0) / Math.max(1, (h1 - h0) * 0.6));
    const r = rig.ring(Math.max(0, Math.min(rig.B.torso, h)), grow + extra);
    const c = rig.spine(h);
    const ring: Pt[] = [];
    for (let j = 0; j < 32; j++) {
      const q = sec((j / 32) * TAU);
      ring.push(rig.P({ f: c.f + r.D * q.c, u: c.u, l: r.W * q.s }));
    }
    rings.push(ring);
  }
  if (!rig.soft) return polyShape(hull(rings.flat()), 0.08);
  // colonists: a waisted silhouette (a convex hull would fill the waist in) from each ring's side extremes
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (const ring of rings) {
    const h = hull(ring);
    const [up] = splitArcs(h);
    left.push(up[0]!);
    right.push(up[up.length - 1]!);
  }
  const [, bottom] = splitArcs(hull(rings[0]!));
  const [top] = splitArcs(hull(rings[steps]!));
  return polyShape(orderLoop(bottom, right, top, left), 0.5);
}

/** The torso outline as one loop: bottom (left to right), right side up, top (right to left), left side down. */
function orderLoop(bottom: Pt[], right: Pt[], top: Pt[], left: Pt[]): Pt[] {
  return [
    ...bottom,
    ...right.slice(1, -1),
    ...[...top].reverse(),
    ...[...left].reverse().slice(1, -1),
  ];
}

/** The angle of the torso surface that faces the camera most (0 = chest front). */
export function facingTheta(rig: Rig, h = rig.B.torso * 0.6): number {
  const r = rig.ring(h);
  return Math.atan2(r.W * rig.v.ca, r.D * rig.v.sa);
}

/** Is the surface at angle th (of a ring at height h) towards the camera? */
export function visibleTheta(rig: Rig, th: number, h = rig.B.torso * 0.6): boolean {
  return Math.cos(th - facingTheta(rig, h)) > 0.08;
}

/** A point on the torso surface at angle th and spine height h, pushed out by `out`. */
export function torsoPt(rig: Rig, th: number, h: number, out = 0): Pt {
  const r = rig.ring(Math.max(0, Math.min(rig.B.torso, h)), out);
  const c = rig.spine(h);
  const q = secOf(rig)(th);
  return rig.P({ f: c.f + r.D * q.c, u: c.u, l: r.W * q.s });
}

/** A band around the torso between heights h0 and h1 (the near half only), as a shape. */
export function bandShape(
  rig: Rig,
  h0: number,
  h1: number,
  out = 0.3,
  th0 = -Math.PI,
  th1 = Math.PI,
): Shape {
  const fc = facingTheta(rig, (h0 + h1) / 2);
  const a0 = Math.max(th0, fc - Math.PI / 2 - 0.15);
  const a1 = Math.min(th1, fc + Math.PI / 2 + 0.15);
  const n = 12;
  const top: Pt[] = [];
  const bot: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const th = a0 + ((a1 - a0) * i) / n;
    top.push(torsoPt(rig, th, h1, out));
    bot.push(torsoPt(rig, th, h0, out));
  }
  return polyShape([...top, ...bot.reverse()], 0);
}

/** A panel on the torso surface between angles th0..th1 and heights h0..h1. */
export function panelShape(
  rig: Rig,
  th0: number,
  th1: number,
  h0: number,
  h1: number,
  out = 0.3,
): Shape {
  const n = 8;
  const top: Pt[] = [];
  const bot: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const th = th0 + ((th1 - th0) * i) / n;
    top.push(torsoPt(rig, th, h1, out));
    bot.push(torsoPt(rig, th, h0, out));
  }
  return polyShape([...top, ...bot.reverse()], 0);
}

// ------------------------------------------------------------------ limbs

/** A limb segment or plate: a tapering slab with chamfered ends (no round caps). */
export function limbShape(rig: Rig, a: Local3, b: Local3, r0: number, r1: number): Shape {
  return slabShape(rig.P(a), rig.P(b), r0, r1);
}

/** Colonist limbs: a softer, narrower shade ramp (slim limbs would otherwise go dark all over). */
const SOFT_LIMB: PaintOpts = { k: 0.95, h: 0.8 };

/** Is this the colonists' dweller rig (smooth anatomy) rather than the armoured soldier's? */
export const isDweller = (rig: Rig): boolean => rig.soft;

const along = (a: Pt, b: Pt, t: number): Pt => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/**
 * A whole smooth limb through three joints (hip, knee, ankle or shoulder, elbow, wrist) as one tube, so the
 * shading runs down it without a seam at the joint. `r` gives the radius at: the root, mid upper segment, the
 * joint, mid lower segment and the end.
 */
export function limbTube(
  rig: Rig,
  a: Local3,
  j: Local3,
  b: Local3,
  r: readonly [number, number, number, number, number],
  tm: readonly [number, number] = [0.4, 0.45],
): Shape {
  const A = rig.P(a);
  const J = rig.P(j);
  const Bp = rig.P(b);
  return tubeShape([A, along(A, J, tm[0]), J, along(J, Bp, tm[1]), Bp], r);
}

/**
 * Cloth folds where a limb bends: a few short curved creases across the limb around joint J (between the
 * segment from A and the one to B), heavier on the inside of the bend.
 */
export function foldLines(
  ctx: Ctx,
  A: Pt,
  J: Pt,
  B: Pt,
  r: number,
  cloth: number,
  clip: Shape,
): void {
  const ux = B.x - A.x;
  const uy = B.y - A.y;
  const n = Math.hypot(ux, uy) || 1;
  const tx = ux / n;
  const ty = uy / n;
  // the inside of the bend: the side of A->B that J bulges away from
  const side = Math.sign((J.x - A.x) * -ty + (J.y - A.y) * tx) || 1;
  const nx = -ty * side;
  const ny = tx * side;
  const col = shadeOf(cloth);
  for (const [off, len, w] of [
    [-0.9, 0.7, 0.5],
    [1.2, 0.85, 0.55],
  ] as const) {
    const c = { x: J.x + tx * off, y: J.y + ty * off };
    strokeLine(
      ctx,
      [
        { x: c.x - nx * r * 1.1, y: c.y - ny * r * 1.1 },
        { x: c.x - nx * r * (1.1 - len) + tx * 0.45, y: c.y - ny * r * (1.1 - len) + ty * 0.45 },
        {
          x: c.x - nx * r * (1.1 - len * 1.5) + tx * 0.1,
          y: c.y - ny * r * (1.1 - len * 1.5) + ty * 0.1,
        },
      ],
      col,
      w,
      { smooth: true, clip },
    );
  }
}

/** A smooth limb segment from a to b, swelling to `rm` a fraction `tm` of the way along. */
export function muscleShape(
  rig: Rig,
  a: Local3,
  b: Local3,
  r0: number,
  rm: number,
  r1: number,
  tm = 0.4,
): Shape {
  const A = rig.P(a);
  const Bp = rig.P(b);
  return tubeShape([A, along(A, Bp, tm), Bp], [r0, rm, r1]);
}

/** Is this limb on the far side of the body (drawn before the torso)? */
export function isFar(rig: Rig, p: Local3): boolean {
  return rig.P(p).z < -2;
}

/** A boot: a hard-edged block from the heel to a square toe, on a flat, thick sole. */
export function bootShape(rig: Rig, leg: RigLeg, size = 1): { boot: Shape; sole: Shape } {
  const a = leg.ankle;
  const pc = Math.cos(leg.pitch);
  const ps = Math.sin(leg.pitch);
  const w = rig.B.footW * size;
  const fwd = (d: number, down: number, lat: number): Local3 => ({
    f: a.f + d * pc + down * ps,
    u: a.u - down * pc + d * ps,
    l: a.l + lat,
  });
  const top: Local3[] = [];
  const toe = rig.B.footFront * size;
  const heel = rig.B.footBack * size;
  for (const s of [-1, 1]) {
    top.push(fwd(-heel * 0.8, -3.5, s * w * 0.8));
    top.push(fwd(2, -3, s * w * 0.85));
    top.push(fwd(toe * 0.75, rig.B.ankle - 3.2, s * w * 0.8));
    top.push(fwd(-heel, rig.B.ankle - 1.5, s * w * 0.9));
    top.push(fwd(toe, rig.B.ankle - 1.4, s * w * 0.85));
  }
  const sole: Local3[] = [];
  for (const s of [-1, 1]) {
    sole.push(fwd(-heel - 0.4, rig.B.ankle - 1.8, s * w * 0.95));
    sole.push(fwd(toe + 0.4, rig.B.ankle - 1.8, s * w * 0.85));
    sole.push(fwd(-heel - 0.4, rig.B.ankle + 0.3, s * w * 0.95));
    sole.push(fwd(toe + 0.4, rig.B.ankle + 0.3, s * w * 0.85));
  }
  const soft = isDweller(rig);
  return {
    boot: polyShape(hull(top.map((p) => rig.P(p))), soft ? 0.6 : 0.12),
    sole: polyShape(hull(sole.map((p) => rig.P(p))), soft ? 0.35 : 0),
  };
}

export function paintBoot(ctx: Ctx, rig: Rig, leg: RigLeg, col: number, size = 1): void {
  const { boot, sole } = bootShape(rig, leg, size);
  paint(ctx, sole, mix(col, 0x141014, 0.55), { k: 0.8, h: 0.4 });
  paint(ctx, boot, col, { k: 1.4, h: 1 });
  // a toe cap seam, a heel seam and the laces
  const pc = Math.cos(leg.pitch);
  const ps = Math.sin(leg.pitch);
  const A = leg.ankle;
  const at = (d: number, down: number, lat: number): Pt =>
    rig.P({ f: A.f + d * pc + down * ps, u: A.u - down * pc + d * ps, l: A.l + lat });
  const w = rig.B.footW * size;
  const toe = rig.B.footFront * size;
  const heel = rig.B.footBack * size;
  const seam = shadeOf(col);
  strokeLine(
    ctx,
    [at(toe * 0.55, rig.B.ankle - 3.4, 0), at(toe * 0.62, rig.B.ankle - 1.6, w)],
    seam,
    0.6,
    {
      clip: boot,
    },
  );
  strokeLine(
    ctx,
    [at(toe * 0.55, rig.B.ankle - 3.4, 0), at(toe * 0.62, rig.B.ankle - 1.6, -w)],
    seam,
    0.6,
    {
      clip: boot,
    },
  );
  strokeLine(ctx, [at(-heel * 0.45, -1, w), at(-heel * 0.45, rig.B.ankle - 1.6, w)], seam, 0.6, {
    clip: boot,
  });
  const lace = mix(col, 0xffffff, 0.3);
  for (const d of [1.2, 3]) {
    const a = at(d, -2.6 + d * 0.25, -w * 0.4);
    const b = at(d + 1.2, -2.2 + d * 0.25, w * 0.4);
    strokeLine(ctx, [a, b], lace, 0.55, { clip: boot });
  }
}

/** A colonist leg: trousers (or the jumpsuit) and a boot. */
export function paintLeg(ctx: Ctx, rig: Rig, leg: RigLeg): void {
  const s = rig.spec;
  const d = rig.dims;
  const o = s.outfit;
  const cloth = o.base === 'coveralls' ? o.top : o.layer === 'overalls' ? o.outer : o.bottom;
  // trousers: full at the seat, narrowing to the knee, falling straight to a slightly wider hem
  const hem = { ...leg.ankle, u: leg.ankle.u + 1.2 };
  const thigh = limbTube(
    rig,
    leg.hip,
    leg.knee,
    hem,
    [d.thighR * 1.08, d.thighR, d.shinR * 1.05, d.shinR * 1.06, d.shinR * 1.18],
    [0.35, 0.5],
  );
  const shin = thigh;
  paint(ctx, thigh, cloth, SOFT_LIMB);
  foldLines(ctx, rig.P(leg.hip), rig.P(leg.knee), rig.P(hem), d.shinR, cloth, thigh);
  // knee crease and a cuff over the boot
  if (s.outfit.base === 'coveralls' && s.outfit.reflective) {
    const k0 = rig.P({ ...leg.knee, u: leg.knee.u - 3 });
    const k1 = rig.P({ ...leg.knee, u: leg.knee.u - 5 });
    strokeLine(ctx, [k0, k1], s.accent, d.shinR * 2, { clip: shin });
  }
  if (o.suit) {
    // a trim cuff band above the boot
    const a = rig.P({ ...leg.ankle, u: leg.ankle.u + 1.2 });
    const b = rig.P({ ...leg.ankle, u: leg.ankle.u + 4.2 });
    paint(ctx, limbBand(a, b, 0, 1, d.shinR + 1.4), SUIT.trim, { flat: true, lw: 0.6, clip: shin });
  } else {
    // a turned-up hem over the boot, and a crease behind the knee
    const a = rig.P({ ...leg.ankle, u: leg.ankle.u + 1.2 });
    const b = rig.P({ ...leg.ankle, u: leg.ankle.u + 3.6 });
    strokeLine(
      ctx,
      [a, b],
      o.layer === 'overalls' ? mix(cloth, 0xffffff, 0.12) : shadeOf(cloth),
      d.shinR * 2.6,
      {
        clip: shin,
      },
    );
    const k = rig.P(leg.knee);
    strokeLine(
      ctx,
      [
        { x: k.x - d.shinR * 0.5, y: k.y - 1 },
        { x: k.x + d.shinR * 0.3, y: k.y + 0.6 },
      ],
      shadeOf(cloth),
      0.7,
      { clip: thigh },
    );
  }
  paintBoot(ctx, rig, leg, o.boots);
}

/** What covers the arm: the sleeve colour, whether the forearm is covered, the cuff and short sleeves. */
function sleeveOf(rig: Rig): {
  upper: number;
  fore: number | null;
  cuff: number | null;
  short: boolean;
} {
  const o = rig.spec.outfit;
  const coat = o.layer === 'jacket' || o.layer === 'labcoat' || o.layer === 'bomber';
  const col = coat ? o.outer : o.top;
  if (coat)
    return {
      upper: col,
      fore: col,
      cuff: o.layer === 'bomber' ? mix(col, 0x000000, 0.25) : mix(col, 0x000000, 0.1),
      short: false,
    };
  if (o.base === 'tee' || o.sleeves === 'short')
    return { upper: col, fore: null, cuff: null, short: true };
  if (o.sleeves === 'rolled') return { upper: col, fore: null, cuff: col, short: false };
  return { upper: col, fore: col, cuff: o.suit ? SUIT.trim : null, short: false };
}

/** A band across a limb between fractions t0 and t1 of a to b (flat ends, so it reads as a band). */
function limbBand(a: Pt, b: Pt, t0: number, t1: number, w: number): Shape {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const n = Math.hypot(dx, dy) || 1;
  const nx = (-dy / n) * w;
  const ny = (dx / n) * w;
  const p0 = { x: a.x + dx * t0, y: a.y + dy * t0 };
  const p1 = { x: a.x + dx * t1, y: a.y + dy * t1 };
  return polyShape(
    [
      { x: p0.x + nx, y: p0.y + ny },
      { x: p1.x + nx, y: p1.y + ny },
      { x: p1.x - nx, y: p1.y - ny },
      { x: p0.x - nx, y: p0.y - ny },
    ],
    0,
  );
}

export function handPt(rig: Rig, arm: RigArm): Pt {
  return rig.P(arm.hand);
}

/** Upper arm, forearm and the sleeve; the hand is painted separately (after any held tool). */
export function paintArm(ctx: Ctx, rig: Rig, arm: RigArm): void {
  const d = rig.dims;
  const sl = sleeveOf(rig);
  const ar = d.armR;
  const fr = d.foreR;
  const S = rig.P(arm.shoulder);
  const E = rig.P(arm.elbow);
  const H = rig.P(arm.hand);
  // bare arms: a rounded shoulder, a slim upper arm, a narrow elbow, the forearm swelling then narrowing to
  // the wrist; sleeves sit a little fuller over them
  const cloth = sl.fore !== null ? 0.5 : 0;
  const upper = muscleShape(
    rig,
    arm.shoulder,
    arm.elbow,
    ar * 1.2 + 0.4,
    ar + 0.3,
    fr * 0.9 + cloth,
    0.3,
  );
  const fore = muscleShape(
    rig,
    arm.elbow,
    arm.hand,
    fr * 0.9 + cloth,
    fr * 1.02 + cloth,
    fr * 0.72 + cloth,
    0.35,
  );
  const whole = limbTube(
    rig,
    arm.shoulder,
    arm.elbow,
    arm.hand,
    [ar * 1.2 + 0.4, ar + 0.3, fr * 0.9 + cloth, fr * 1.02 + cloth, fr * 0.72 + cloth],
    [0.3, 0.35],
  );
  const skinOpts: PaintOpts = { ...SOFT_LIMB, warm: true };
  if (sl.short) {
    // a short sleeve over the top half of the upper arm, open and a little flared at the hem
    paint(ctx, whole, rig.spec.skin, skinOpts);
    const sleeve = tubeShape(
      [S, along(S, E, 0.3), along(S, E, 0.58)],
      [ar * 1.15 + 0.6, ar + 0.8, ar + 1.1],
      0.3,
    );
    paint(ctx, sleeve, sl.upper, SOFT_LIMB);
  } else if (sl.fore !== null) {
    paint(ctx, whole, sl.upper, SOFT_LIMB);
    foldLines(ctx, S, E, H, fr + cloth, sl.upper, whole);
    if (sl.cuff !== null)
      paint(ctx, limbBand(E, H, 0.72, 0.94, fr + 1.4), sl.cuff, {
        flat: true,
        lw: 0.6,
        clip: fore,
      });
  } else {
    paint(ctx, fore, rig.spec.skin, skinOpts);
    paint(
      ctx,
      muscleShape(rig, arm.shoulder, arm.elbow, ar * 1.15 + 0.4, ar + 0.35, ar + 0.3, 0.3),
      sl.upper,
      SOFT_LIMB,
    );
    if (sl.cuff !== null) {
      // a rolled cuff just above the elbow
      const band = tubeShape([along(S, E, 0.8), along(S, E, 1.02)], [ar + 0.7, ar + 0.6], 0.2);
      paint(ctx, band, mix(sl.cuff, 0xffffff, 0.12), { k: 0.8, h: 0.6, lw: 0.9 });
    }
  }
  if (rig.spec.accessories.includes('armband') && arm.side === 1) {
    paint(ctx, limbBand(S, E, 0.4, 0.62, ar + 2), rig.spec.accent, {
      flat: true,
      lw: 0.6,
      clip: upper,
    });
  }
}

/**
 * A hand (gloves recolour it). Colonists: a relaxed cartoon hand with the fingers together and the thumb
 * apart. Soldiers: a squared armoured mitten.
 */
export function paintHand(ctx: Ctx, rig: Rig, arm: RigArm, col?: number, size = 1): void {
  const d = rig.dims;
  const h = rig.P(arm.hand);
  const e = rig.P(arm.elbow);
  let dx = h.x - e.x;
  let dy = h.y - e.y;
  const n = Math.hypot(dx, dy);
  if (n < 1e-3) {
    dx = 0;
    dy = 1;
  } else {
    dx /= n;
    dy /= n;
  }
  const gloved = rig.spec.accessories.includes('gloves');
  const c = col ?? (gloved ? LEATHER : rig.spec.skin);
  const r = d.handR * size;
  // the thumb sits on the side facing the camera
  const tside = (rig.v.sa >= 0 ? -1 : 1) * (arm.side === 1 ? 1 : -1) * (rig.v.ca >= 0 ? 1 : -1);
  const P = (u: number, v: number): Pt => ({
    x: h.x + (dx * u - dy * v * tside) * r,
    y: h.y + (dy * u + dx * v * tside) * r,
  });
  const warm = !gloved && col === undefined;
  const line = shadeOf(c, warm);
  if (!isDweller(rig)) {
    // the soldier's armoured glove: a squared mitten with a wedge thumb
    const palm = polyShape(
      [
        P(-0.55, -0.8),
        P(0.5, -0.92),
        P(1.05, -0.72),
        P(1.28, -0.22),
        P(1.25, 0.32),
        P(0.98, 0.72),
        P(0.35, 0.84),
        P(-0.55, 0.78),
      ],
      0,
    );
    const thumb = polyShape([P(-0.2, 0.55), P(0.3, 1.28), P(0.72, 1.18), P(0.62, 0.55)], 0);
    paint(ctx, [palm, thumb], c, { k: 1.1, h: 0.9, warm });
    strokeLine(ctx, [P(0.78, -0.34), P(1.22, -0.36)], line, 0.6, { clip: palm });
    strokeLine(ctx, [P(0.78, 0.12), P(1.22, 0.1)], line, 0.6, { clip: palm });
    return;
  }
  // a relaxed cartoon hand: the palm widening from the wrist, fingers held together and curled a little,
  // the thumb apart on the near side; two finger lines
  const hand = polyShape(
    [
      P(-0.35, -0.62),
      P(0.45, -0.82),
      P(1.25, -0.84),
      P(1.95, -0.62),
      P(2.3, -0.2),
      P(2.25, 0.28),
      P(1.85, 0.6),
      P(1.1, 0.68),
      P(0.35, 0.66),
      P(-0.35, 0.55),
    ],
    0.9,
  );
  const thumb = tubeShape(
    [P(0.25, 0.45), P(0.85, 0.95), P(1.35, 1.05)],
    [0.42 * r, 0.36 * r, 0.3 * r],
    0.8,
  );
  paint(ctx, [hand, thumb], c, { k: 0.75, h: 0.6, warm, lw: 1.05 });
  strokeLine(ctx, [P(1.3, -0.3), P(1.75, -0.26), P(2.15, -0.12)], line, 0.5, {
    clip: hand,
    smooth: true,
  });
  strokeLine(ctx, [P(1.3, 0.14), P(1.7, 0.18), P(2.05, 0.3)], line, 0.5, {
    clip: hand,
    smooth: true,
  });
}

// ------------------------------------------------------------------ the torso and outfits

/** A little square button or rivet. */
function stud(ctx: Ctx, p: Pt, col: number, r = 0.9): void {
  paint(ctx, ngonShape(p.x, p.y, r * 1.15, 4, Math.PI / 4), col, { flat: true, lw: 0.5 });
}

/** A pocket panel with a flap line. */
function pocket(
  ctx: Ctx,
  rig: Rig,
  th0: number,
  th1: number,
  h0: number,
  h1: number,
  out: number,
  col: number,
  clip?: Shape,
): void {
  if (!visibleTheta(rig, (th0 + th1) / 2, (h0 + h1) / 2)) return;
  const pk = panelShape(rig, th0, th1, h0, h1, out);
  paint(ctx, pk, mix(col, 0x000000, 0.06), { k: 0.5, h: 0.4, lw: 0.6, clip });
  const fl = [torsoPt(rig, th0, h1 - 1.4, out + 0.1), torsoPt(rig, th1, h1 - 1.4, out + 0.1)];
  strokeLine(ctx, fl, shadeOf(col), 0.6, { clip: pk });
}

/** Pointed shirt collar points either side of the neck. */
function shirtCollar(ctx: Ctx, rig: Rig, col: number, out = 0.8): void {
  const T: number = rig.B.torso;
  for (const sgn of [-1, 1]) {
    const p0 = torsoPt(rig, 0, T - 3.5, out);
    const p1 = torsoPt(rig, sgn * 0.7, T + 0.4, out);
    const p2 = torsoPt(rig, sgn * 0.15, T + 0.8, out);
    paint(ctx, polyShape([p0, p1, p2], 0.1), mix(col, 0xffffff, 0.15), { k: 0.4, h: 0.3, lw: 0.6 });
  }
}

/** The torso with the colonist's garments and layers. Call after the far limbs and legs. */
export function paintTorso(ctx: Ctx, rig: Rig): void {
  const s = rig.spec;
  const o = s.outfit;
  const T: number = rig.B.torso;
  const body = torsoShape(rig, -1.5, T);
  const front = visibleTheta(rig, 0);
  const back = visibleTheta(rig, Math.PI);
  const fc = facingTheta(rig);
  const BRASS = 0xc9a24a;

  // long coats hang behind and around the legs
  if (o.layer === 'labcoat') {
    const coat = torsoShape(rig, -15, T - 1, 1.6, 3.2);
    paint(ctx, coat, o.outer, { k: 1.8, h: 1.2 });
  }

  paint(ctx, body, o.top, { k: 2.1, h: 1.4 });

  // ---- the base garment
  if (o.base === 'coveralls') {
    if (front) {
      const zip = [torsoPt(rig, 0, T - 2, 0.2), torsoPt(rig, 0, 1, 0.2)];
      strokeLine(ctx, zip, shadeOf(o.top), 0.9, { clip: body });
      pocket(ctx, rig, -0.8, -0.25, T * 0.52, T * 0.72, 0.3, o.top, body);
    }
    if (o.reflective) {
      paint(ctx, bandShape(rig, T * 0.5, T * 0.6, 0.4), s.accent, {
        flat: true,
        lw: 0.5,
        clip: body,
      });
      paint(ctx, bandShape(rig, T * 0.5 - 0.6, T * 0.5, 0.4), 0xdedede, {
        flat: true,
        outline: false,
        clip: body,
      });
    }
    if (o.suit && visibleTheta(rig, 0.5)) {
      // the chevron patch on the chest (the colony's own mark)
      const c = torsoPt(rig, 0.55, T * 0.66, 0.4);
      const p = polyShape(
        [
          { x: c.x - 3, y: c.y - 2.4 },
          { x: c.x + 3, y: c.y - 2.4 },
          { x: c.x + 3, y: c.y + 1.4 },
          { x: c.x, y: c.y + 3.2 },
          { x: c.x - 3, y: c.y + 1.4 },
        ],
        0.2,
      );
      paint(ctx, p, SUIT.patch, { flat: true, lw: 0.6, clip: body });
      strokeLine(
        ctx,
        [
          { x: c.x - 1.8, y: c.y - 0.6 },
          { x: c.x, y: c.y + 1 },
          { x: c.x + 1.8, y: c.y - 0.6 },
        ],
        SUIT.trim,
        1,
        { clip: p },
      );
    }
  } else if (o.base === 'shirt') {
    if (front) {
      const placket = [torsoPt(rig, 0, T - 1, 0.2), torsoPt(rig, 0, 2, 0.2)];
      strokeLine(ctx, placket, shadeOf(o.top), 0.8, { clip: body });
      for (let i = 0; i < 3; i++) {
        const b = torsoPt(rig, 0, T * (0.3 + i * 0.2), 0.3);
        fillFlat(
          ctx,
          ngonShape(b.x + 0.9, b.y, 0.6, 4, Math.PI / 4),
          mix(o.top, 0xffffff, 0.5),
          body,
        );
      }
      pocket(ctx, rig, 0.3, 0.8, T * 0.55, T * 0.73, 0.3, o.top, body);
    }
  } else if (o.base === 'sweater') {
    paint(ctx, bandShape(rig, -1.5, 1.6, 0.5), mix(o.top, 0x000000, 0.12), {
      k: 0.6,
      h: 0.4,
      lw: 0.6,
      clip: body,
    });
    if (o.stripe)
      paint(ctx, bandShape(rig, T * 0.55, T * 0.66, 0.4), s.accent, {
        flat: true,
        lw: 0.5,
        clip: body,
      });
  }

  // ---- overalls: the trouser part comes up to the waist
  if (o.layer === 'overalls') {
    paint(ctx, torsoShape(rig, -1.5, 4.5, 0.6), o.outer, { k: 1.6, h: 1 });
  } else {
    // belt with a buckle (the lab coat and bomber close over it)
    const beltCol = o.suit ? SUIT.trim : LEATHER;
    const belt = bandShape(rig, 0.6, 3.4, 0.6);
    paint(ctx, belt, beltCol, { k: 0.7, h: 0.5, lw: 0.8, clip: torsoShape(rig, -2, T, 0.8) });
    if (front) {
      const bk = torsoPt(rig, 0, 2, 0.9);
      paint(
        ctx,
        polyShape(
          [
            { x: bk.x - 2, y: bk.y - 1.7 },
            { x: bk.x + 2, y: bk.y - 1.7 },
            { x: bk.x + 2, y: bk.y + 1.7 },
            { x: bk.x - 2, y: bk.y + 1.7 },
          ],
          0.3,
        ),
        o.suit ? STEEL : BRASS,
        { k: 0.4, h: 0.4, lw: 0.6 },
      );
    }
  }
  if (s.accessories.includes('toolbelt')) {
    for (const th of [-1.1, 0.9, 1.6]) {
      if (!visibleTheta(rig, th, 2)) continue;
      const p = torsoPt(rig, th, 0.5, 1.6);
      paint(
        ctx,
        polyShape(
          [
            { x: p.x - 2.6, y: p.y - 1.5 },
            { x: p.x + 2.6, y: p.y - 1.5 },
            { x: p.x + 2.2, y: p.y + 4.5 },
            { x: p.x - 2.2, y: p.y + 4.5 },
          ],
          0.4,
        ),
        LEATHER,
        { k: 0.7, h: 0.5, lw: 0.8 },
      );
      fillFlat(ctx, ngonShape(p.x, p.y + 0.4, 0.75, 4, Math.PI / 4), BRASS);
    }
  }

  // ---- outer layers
  if (o.layer === 'jacket' || o.layer === 'labcoat' || o.layer === 'bomber') {
    // two open fronts (the bomber's are zipped nearly shut)
    const bomber = o.layer === 'bomber';
    const gap = o.layer === 'labcoat' ? 0.36 : bomber ? 0.1 : 0.26;
    const lowH = o.layer === 'labcoat' ? -1 : bomber ? 0.4 : -0.5;
    const coatClip = torsoShape(rig, lowH - 1, T + 0.5, 1.2);
    // each front is limited to the half of the body facing the camera: a panel wrapping further would
    // fold over itself in projection and leave a hole
    const strips: Shape[] = [];
    const fv = facingTheta(rig);
    for (const [a, b] of [
      [gap, Math.PI + 0.3],
      [-Math.PI - 0.3, -gap],
    ] as const) {
      let best: [number, number] | null = null;
      for (const k of [-1, 0, 1]) {
        const lo = Math.max(a, fv + k * TAU - Math.PI / 2 - 0.2);
        const hi = Math.min(b, fv + k * TAU + Math.PI / 2 + 0.2);
        if (hi > lo && (!best || hi - lo > best[1] - best[0])) best = [lo, hi];
      }
      if (best) strips.push(panelShape(rig, best[0], best[1], lowH, T + 0.3, 1.1));
    }
    paint(ctx, strips, o.outer, { k: 1.8, h: 1.2, clip: coatClip });
    if (bomber) {
      // ribbed waistband, zip and a sleeve-pocket look on the chest
      paint(ctx, bandShape(rig, lowH, lowH + 2.6, 1.5), mix(o.outer, 0x000000, 0.25), {
        k: 0.5,
        h: 0.4,
        lw: 0.7,
      });
      if (front) {
        strokeLine(
          ctx,
          [torsoPt(rig, 0, T - 1, 1.4), torsoPt(rig, 0, lowH + 2.6, 1.4)],
          STEEL,
          0.8,
        );
        pocket(ctx, rig, -0.95, -0.45, T * 0.5, T * 0.7, 1.4, o.outer, coatClip);
      }
      if (back) {
        // a yoke seam across the shoulders
        const y = [];
        for (let i = 0; i <= 8; i++)
          y.push(torsoPt(rig, Math.PI - 1.2 + (i / 8) * 2.4, T * 0.72, 1.2));
        strokeLine(ctx, y, shadeOf(o.outer), 0.7, { clip: coatClip });
      }
    } else if (front) {
      // lapels
      for (const sgn of [-1, 1]) {
        const p0 = torsoPt(rig, sgn * gap, T, 1.3);
        const p1 = torsoPt(rig, sgn * (gap + 0.5), T * 0.6, 1.3);
        const p2 = torsoPt(rig, sgn * (gap + 0.8), T + 0.5, 1.3);
        paint(ctx, polyShape([p0, p1, p2], 0.2), mix(o.outer, 0xffffff, 0.1), {
          k: 0.6,
          h: 0.5,
          lw: 0.7,
        });
      }
      // buttons down one edge, pockets
      for (let i = 0; i < 3; i++) {
        const b = torsoPt(rig, -gap - 0.12, T * (0.12 + i * 0.18), 1.4);
        stud(ctx, b, o.layer === 'labcoat' ? mix(o.outer, 0x000000, 0.25) : BRASS, 0.75);
      }
      if (o.layer === 'labcoat') {
        pocket(ctx, rig, 0.55, 1.05, -8, -2.5, 1.5, o.outer, coatClip);
        pocket(ctx, rig, -1.05, -0.55, -8, -2.5, 1.5, o.outer, coatClip);
        if (visibleTheta(rig, 0.8)) {
          // a breast pocket with a pen
          const pp = torsoPt(rig, 0.8, T * 0.7, 1.5);
          strokeLine(
            ctx,
            [
              { x: pp.x, y: pp.y - 1.5 },
              { x: pp.x, y: pp.y + 1.5 },
            ],
            s.accent,
            1,
          );
          pocket(ctx, rig, 0.55, 1.05, T * 0.5, T * 0.68, 1.5, o.outer, coatClip);
        }
      } else {
        pocket(ctx, rig, 0.55, 1.1, T * 0.1, T * 0.3, 1.4, o.outer, coatClip);
      }
    }
  } else if (o.layer === 'vest') {
    // hi-vis vest: accent colour with two reflective bands
    const vest = torsoShape(rig, 1, T - 0.5, 0.9);
    const open = front ? panelShape(rig, -0.2, 0.2, 0, T + 1, 2) : null;
    ctx.save();
    if (open) {
      ctx.beginPath();
      ctx.rect(-500, -500, 1000, 1000);
      open(ctx, 0, 0);
      ctx.clip('evenodd');
    }
    paint(ctx, vest, o.outer, { k: 1.6, h: 1.1 });
    for (const [a, b] of [
      [0.28, 0.38],
      [0.58, 0.68],
    ] as const)
      paint(ctx, bandShape(rig, T * a, T * b, 1.2), 0xe8e8e0, { flat: true, lw: 0.5, clip: vest });
    ctx.restore();
  } else if (o.layer === 'sweatervest') {
    // a knitted V-neck vest over the shirt: ribbed hem, the shirt collar out over the V
    const vest = torsoShape(rig, 0.6, T - 0.9, 0.7);
    const vee = front
      ? polyShape(
          [
            torsoPt(rig, -0.55, T + 2, 1),
            torsoPt(rig, 0, T * 0.5, 1),
            torsoPt(rig, 0.55, T + 2, 1),
          ],
          0,
        )
      : null;
    ctx.save();
    if (vee) {
      ctx.beginPath();
      ctx.rect(-500, -500, 1000, 1000);
      vee(ctx, 0, 0);
      ctx.clip('evenodd');
    }
    paint(ctx, vest, o.outer, { k: 1.7, h: 1.1 });
    paint(ctx, bandShape(rig, 0.6, 3, 0.9), mix(o.outer, 0x000000, 0.14), {
      k: 0.5,
      h: 0.4,
      lw: 0.7,
      clip: vest,
    });
    // a stripe of the accent knitted in
    paint(ctx, bandShape(rig, T * 0.36, T * 0.42, 0.9), s.accent, {
      flat: true,
      lw: 0.4,
      clip: vest,
    });
    ctx.restore();
    if (vee) {
      const v = [torsoPt(rig, -0.55, T, 1), torsoPt(rig, 0, T * 0.5, 1), torsoPt(rig, 0.55, T, 1)];
      strokeLine(ctx, v, mix(o.outer, 0x000000, 0.14), 1.6, { outline: true, clip: vest });
    }
  } else if (o.layer === 'overalls') {
    const OV = o.outer;
    if (front || Math.abs(Math.cos(fc)) > 0.2) {
      const bib = panelShape(rig, -0.72, 0.72, 2, T * 0.7, 0.9);
      paint(ctx, bib, OV, { k: 1.4, h: 1 });
      pocket(ctx, rig, -0.35, 0.35, T * 0.38, T * 0.58, 1.1, OV, bib);
      // stitching round the bib
      const st = [
        torsoPt(rig, -0.62, 3, 1),
        torsoPt(rig, -0.62, T * 0.66, 1),
        torsoPt(rig, 0.62, T * 0.66, 1),
        torsoPt(rig, 0.62, 3, 1),
      ];
      strokeLine(ctx, st, mix(OV, 0xffffff, 0.25), 0.4, { clip: bib });
    }
    // straps over the shoulders (crossed at the back)
    const straps: Array<[Pt, Pt, Pt]> = [];
    for (const sgn of [-1, 1]) {
      if (visibleTheta(rig, sgn * 0.6, T * 0.8))
        straps.push([
          torsoPt(rig, sgn * 0.6, T * 0.68, 1),
          torsoPt(rig, sgn * 0.7, T + 0.2, 1.1),
          torsoPt(rig, sgn * 0.95, T + 0.9, 1),
        ]);
      if (back)
        straps.push([
          torsoPt(rig, Math.PI - sgn * 0.7, 4, 1),
          torsoPt(rig, Math.PI + sgn * 0.3, T * 0.6, 1.1),
          torsoPt(rig, Math.PI + sgn * 0.8, T + 0.9, 1),
        ]);
    }
    for (const [a, b, c] of straps)
      strokeLine(ctx, [a, b, c], OV, 2.4, { outline: true, smooth: true });
    for (const sgn of [-1, 1])
      if (front && visibleTheta(rig, sgn * 0.6, T * 0.68))
        stud(ctx, torsoPt(rig, sgn * 0.6, T * 0.66, 1.4), BRASS, 1);
  } else if (o.layer === 'apron') {
    if (front || Math.abs(Math.cos(fc)) > 0.2) {
      const ap = panelShape(rig, -0.85, 0.85, -12, T * 0.74, 1.2);
      paint(ctx, ap, o.outer, { k: 1.4, h: 1 });
      if (visibleTheta(rig, 0)) {
        const pk = panelShape(rig, -0.35, 0.35, -6, -1.5, 1.6);
        paint(ctx, pk, mix(o.outer, 0x000000, 0.1), { k: 0.5, h: 0.4, lw: 0.6, clip: ap });
      }
    }
    if (front) {
      strokeLine(
        ctx,
        [
          torsoPt(rig, -0.7, T * 0.74, 1.2),
          torsoPt(rig, -0.5, T, 1),
          torsoPt(rig, 0.5, T, 1),
          torsoPt(rig, 0.7, T * 0.74, 1.2),
        ],
        o.outer,
        1.6,
        { outline: true },
      );
    }
    if (back) {
      // the ties knotted at the back of the waist
      const k = torsoPt(rig, Math.PI, 3, 1.4);
      strokeLine(
        ctx,
        [torsoPt(rig, Math.PI - 1.2, 3, 1.2), k, torsoPt(rig, Math.PI + 1.2, 3, 1.2)],
        o.outer,
        1.4,
        {
          outline: true,
        },
      );
      paint(
        ctx,
        polyShape([k, { x: k.x - 2.5, y: k.y + 6 }, { x: k.x + 0.5, y: k.y + 6.5 }], 0.3),
        o.outer,
        {
          k: 0.5,
          h: 0.4,
          lw: 0.7,
        },
      );
    }
  }

  // ---- collars
  const coated = o.layer === 'labcoat' || o.layer === 'jacket';
  if (o.layer === 'bomber') {
    paint(ctx, bandShape(rig, T - 1.8, T + 1, 1.6), mix(o.outer, 0x000000, 0.25), {
      k: 0.5,
      h: 0.4,
      lw: 0.8,
    });
  } else if (o.base === 'coveralls' && o.suit && !coated) {
    paint(ctx, bandShape(rig, T - 2.2, T + 0.6, 0.6), SUIT.trim, { k: 0.6, h: 0.5, lw: 0.8 });
  } else if (o.base === 'sweater' && o.layer === 'none') {
    paint(ctx, bandShape(rig, T - 1.8, T + 0.6, 0.6), mix(o.top, 0x000000, 0.12), {
      k: 0.6,
      h: 0.5,
      lw: 0.8,
    });
  } else if (o.base === 'tee' && !coated) {
    paint(ctx, bandShape(rig, T - 1.4, T + 0.5, 0.6), shadeOf(o.top), { k: 0.4, h: 0.3, lw: 0.7 });
  } else if (o.base === 'shirt' && front) {
    shirtCollar(ctx, rig, o.top, coated ? 1.6 : 1.1);
  }
}

/** A soft scarf wrapped round the neck, the tail hanging on the near side. */
export function paintScarf(ctx: Ctx, rig: Rig): void {
  const T: number = rig.B.torso;
  const col = rig.spec.accent;
  paint(ctx, bandShape(rig, T - 3, T + 1.5, 2.4), col, { k: 0.8, h: 0.6 });
  if (visibleTheta(rig, 0.6)) {
    const a = torsoPt(rig, 0.6, T - 2, 2.4);
    const sw = rig.pose.swing * 2;
    paint(
      ctx,
      polyShape(
        [
          { x: a.x - 2, y: a.y },
          { x: a.x + 2, y: a.y },
          { x: a.x + 2.6 + sw, y: a.y + 10 },
          { x: a.x - 1.2 + sw, y: a.y + 10.5 },
        ],
        0.3,
      ),
      col,
      { k: 0.8, h: 0.6 },
    );
  }
}
