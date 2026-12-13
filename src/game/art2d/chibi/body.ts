/**
 * The body painters of a human figure: legs and boots, arms and mitten hands, the torso and the colonist
 * outfits on it (jumpsuit, shirt, sweater; jacket, apron, lab coat, hi-vis vest; belt and tool belt).
 *
 * Everything is built from the rig's projected joints and torso rings, so it reads in every view. Parts use
 * the kit's `paint` look (outline, flat fill, one shade, one highlight). Decals on the torso are clipped to
 * its silhouette and only drawn on the half that faces the camera.
 */
import type { Ctx, PaintOpts, Pt, Shape } from './geom';
import {
  INK,
  capsuleShape,
  circleShape,
  css,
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
import { BODY } from './rig';

const TAU = Math.PI * 2;

// ------------------------------------------------------------------ torso geometry

/** Silhouette of the torso between spine heights h0 and h1 (grow widens it, flare widens the bottom). */
export function torsoShape(rig: Rig, h0 = 0, h1: number = BODY.torso, grow = 0, flare = 0): Shape {
  const pts: Pt[] = [];
  const steps = 7;
  for (let i = 0; i <= steps; i++) {
    const h = h0 + ((h1 - h0) * i) / steps;
    const extra = flare * Math.max(0, 1 - (h - h0) / Math.max(1, (h1 - h0) * 0.6));
    const r = rig.ring(Math.max(0, Math.min(BODY.torso, h)), grow + extra);
    const c = rig.spine(h);
    for (let j = 0; j < 18; j++) {
      const th = (j / 18) * TAU;
      pts.push(rig.P({ f: c.f + r.D * Math.cos(th), u: c.u, l: r.W * Math.sin(th) }));
    }
  }
  return polyShape(hull(pts), 0.6);
}

/** The angle of the torso surface that faces the camera most (0 = chest front). */
export function facingTheta(rig: Rig, h = BODY.torso * 0.6): number {
  const r = rig.ring(h);
  return Math.atan2(r.W * rig.v.ca, r.D * rig.v.sa);
}

/** Is the surface at angle th (of a ring at height h) towards the camera? */
export function visibleTheta(rig: Rig, th: number, h = BODY.torso * 0.6): boolean {
  return Math.cos(th - facingTheta(rig, h)) > 0.08;
}

/** A point on the torso surface at angle th and spine height h, pushed out by `out`. */
export function torsoPt(rig: Rig, th: number, h: number, out = 0): Pt {
  const r = rig.ring(Math.max(0, Math.min(BODY.torso, h)), out);
  const c = rig.spine(h);
  return rig.P({ f: c.f + r.D * Math.cos(th), u: c.u, l: r.W * Math.sin(th) });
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
  return polyShape([...top, ...bot.reverse()], 0.2);
}

// ------------------------------------------------------------------ limbs

export function limbShape(rig: Rig, a: Local3, b: Local3, r0: number, r1: number): Shape {
  return capsuleShape(rig.P(a), rig.P(b), r0, r1);
}

const LIMB: PaintOpts = { k: 1.6, h: 1.1 };

/** Is this limb on the far side of the body (drawn before the torso)? */
export function isFar(rig: Rig, p: Local3): boolean {
  return rig.P(p).z < -2;
}

/** A boot: a rounded block from the heel to the toe with a thick sole. */
export function bootShape(rig: Rig, leg: RigLeg, size = 1): { boot: Shape; sole: Shape } {
  const a = leg.ankle;
  const pc = Math.cos(leg.pitch);
  const ps = Math.sin(leg.pitch);
  const w = BODY.footW * size;
  const fwd = (d: number, down: number, lat: number): Local3 => ({
    f: a.f + d * pc + down * ps,
    u: a.u - down * pc + d * ps,
    l: a.l + lat,
  });
  const top: Local3[] = [];
  const toe = BODY.footFront * size;
  const heel = BODY.footBack * size;
  for (const s of [-1, 1]) {
    top.push(fwd(-heel * 0.8, -3.5, s * w * 0.8));
    top.push(fwd(2, -3, s * w * 0.85));
    top.push(fwd(toe * 0.75, BODY.ankle - 3.2, s * w * 0.8));
    top.push(fwd(-heel, BODY.ankle - 1.5, s * w * 0.9));
    top.push(fwd(toe, BODY.ankle - 1.4, s * w * 0.75));
  }
  const sole: Local3[] = [];
  for (const s of [-1, 1]) {
    sole.push(fwd(-heel - 0.4, BODY.ankle - 1.8, s * w * 0.95));
    sole.push(fwd(toe + 0.4, BODY.ankle - 1.8, s * w * 0.85));
    sole.push(fwd(-heel - 0.4, BODY.ankle + 0.3, s * w * 0.95));
    sole.push(fwd(toe + 0.4, BODY.ankle + 0.3, s * w * 0.85));
  }
  return {
    boot: polyShape(hull(top.map((p) => rig.P(p))), 0.7),
    sole: polyShape(hull(sole.map((p) => rig.P(p))), 0.4),
  };
}

export function paintBoot(ctx: Ctx, rig: Rig, leg: RigLeg, col: number, size = 1): void {
  const { boot, sole } = bootShape(rig, leg, size);
  paint(ctx, sole, mix(col, 0x141014, 0.55), { k: 0.8, h: 0.4 });
  paint(ctx, boot, col, { k: 1.4, h: 1 });
  // laces / strap
  const a = rig.P({ f: leg.ankle.f + 2.5, u: leg.ankle.u - 0.5, l: leg.ankle.l });
  fillFlat(ctx, circleShape(a.x, a.y, 1.1), mix(col, 0xffffff, 0.25), boot, 0.7);
}

/** A colonist leg: trousers (or the jumpsuit) and a boot. */
export function paintLeg(ctx: Ctx, rig: Rig, leg: RigLeg): void {
  const s = rig.spec;
  const d = rig.dims;
  const cloth = s.outfit.base === 'coveralls' ? s.outfit.top : s.outfit.bottom;
  const thigh = limbShape(rig, leg.hip, leg.knee, d.thighR, d.shinR + 0.4);
  const shin = limbShape(
    rig,
    leg.knee,
    { ...leg.ankle, u: leg.ankle.u + 1 },
    d.shinR + 0.3,
    d.shinR + 0.8,
  );
  paint(ctx, [thigh, shin], cloth, LIMB);
  // knee crease and a cuff over the boot
  if (s.outfit.base === 'coveralls' && s.outfit.reflective) {
    const k0 = rig.P({ ...leg.knee, u: leg.knee.u - 3 });
    const k1 = rig.P({ ...leg.knee, u: leg.knee.u - 5 });
    strokeLine(ctx, [k0, k1], s.accent, d.shinR * 2, { clip: shin });
  }
  if (s.outfit.suit) {
    const c = rig.P({ ...leg.ankle, u: leg.ankle.u + 3 });
    fillFlat(ctx, circleShape(c.x, c.y, d.shinR + 1.2), SUIT.trim, shin);
  }
  paintBoot(ctx, rig, leg, s.outfit.boots);
}

/** Sleeve colour of the arm, or null for bare skin on the forearm. */
function sleeveOf(rig: Rig): { upper: number; fore: number | null; cuff: number | null } {
  const o = rig.spec.outfit;
  let col = o.base === 'coveralls' ? o.top : o.top;
  if (o.layer === 'jacket' || o.layer === 'labcoat') col = o.outer;
  const cuff = o.suit && o.layer === 'none' ? SUIT.trim : null;
  if (o.sleeves === 'short' && o.layer !== 'jacket' && o.layer !== 'labcoat')
    return { upper: col, fore: null, cuff: null };
  if (o.sleeves === 'rolled' && o.layer !== 'jacket' && o.layer !== 'labcoat')
    return { upper: col, fore: null, cuff: col };
  return { upper: col, fore: col, cuff };
}

export function handPt(rig: Rig, arm: RigArm): Pt {
  return rig.P(arm.hand);
}

/** Upper arm, forearm and the sleeve; the hand is painted separately (after any held tool). */
export function paintArm(ctx: Ctx, rig: Rig, arm: RigArm): void {
  const d = rig.dims;
  const sl = sleeveOf(rig);
  const upper = limbShape(rig, arm.shoulder, arm.elbow, d.armR + 0.6, d.foreR + 0.2);
  const fore = limbShape(rig, arm.elbow, arm.hand, d.foreR + 0.2, d.foreR - 0.4);
  if (sl.fore !== null) {
    paint(ctx, [upper, fore], sl.upper, LIMB);
    if (sl.cuff !== null) {
      const e = rig.P(arm.elbow);
      const h = rig.P(arm.hand);
      const c = { x: e.x + (h.x - e.x) * 0.78, y: e.y + (h.y - e.y) * 0.78 };
      fillFlat(ctx, circleShape(c.x, c.y, d.foreR + 1.2), sl.cuff, fore);
    }
  } else {
    paint(ctx, fore, rig.spec.skin, { ...LIMB, warm: true });
    paint(ctx, upper, sl.upper, LIMB);
    if (sl.cuff !== null) {
      // a rolled cuff at the elbow
      const e = rig.P(arm.elbow);
      paint(ctx, circleShape(e.x, e.y, d.foreR + 1.3), mix(sl.cuff, 0xffffff, 0.12), {
        k: 0.8,
        h: 0.6,
      });
    }
  }
  if (rig.spec.accessories.includes('armband') && arm.side === 1) {
    const a = rig.P(arm.shoulder);
    const b = rig.P(arm.elbow);
    const m0 = { x: a.x + (b.x - a.x) * 0.45, y: a.y + (b.y - a.y) * 0.45 };
    const m1 = { x: a.x + (b.x - a.x) * 0.65, y: a.y + (b.y - a.y) * 0.65 };
    strokeLine(ctx, [m0, m1], rig.spec.accent, d.armR * 2.2, { clip: upper });
  }
}

/** A big mitten hand with a thumb (gloves recolour it). */
export function paintHand(ctx: Ctx, rig: Rig, arm: RigArm, col?: number, size = 1): void {
  const d = rig.dims;
  const h = rig.P(arm.hand);
  const e = rig.P(arm.elbow);
  const dir = Math.atan2(h.y - e.y, h.x - e.x);
  const gloved = rig.spec.accessories.includes('gloves');
  const c = col ?? (gloved ? LEATHER : rig.spec.skin);
  const r = d.handR * size;
  const cx = h.x + Math.cos(dir) * r * 0.35;
  const cy = h.y + Math.sin(dir) * r * 0.35;
  // the thumb sits on the side facing the camera
  const tside = rig.v.sa >= 0 ? -1 : 1;
  const ta = dir + tside * 1.3 * (arm.side === 1 ? 1 : -1) * (rig.v.ca >= 0 ? 1 : -1);
  const thumb = circleShape(cx + Math.cos(ta) * r * 0.75, cy + Math.sin(ta) * r * 0.75, r * 0.42);
  const palm = circleShape(cx, cy, r);
  paint(ctx, [palm, thumb], c, { k: 1.1, h: 0.9, warm: !gloved && col === undefined });
}

// ------------------------------------------------------------------ the torso and outfits

/** The torso with the colonist's garments and layers. Call after the far limbs and legs. */
export function paintTorso(ctx: Ctx, rig: Rig): void {
  const s = rig.spec;
  const o = s.outfit;
  const T: number = BODY.torso;
  const body = torsoShape(rig, -1.5, T);
  const front = visibleTheta(rig, 0);
  const fc = facingTheta(rig);

  // long coats hang behind and around the legs
  if (o.layer === 'labcoat') {
    const coat = torsoShape(rig, -15, T - 1, 1.6, 3.2);
    paint(ctx, coat, o.outer, { k: 1.8, h: 1.2 });
  }
  if (o.layer === 'apron') {
    // apron strings go round the back: a hint at the waist in back views
  }

  paint(ctx, body, o.top, { k: 2.1, h: 1.4 });

  // jumpsuit seams: a zip down the chest, a chest pocket, collar
  if (o.base === 'coveralls') {
    if (front) {
      const zip = [torsoPt(rig, 0, T - 2, 0.2), torsoPt(rig, 0, 1, 0.2)];
      strokeLine(ctx, zip, shadeOf(o.top), 0.9, { clip: body });
      const pk = panelShape(rig, -0.75, -0.25, T * 0.55, T * 0.72);
      if (visibleTheta(rig, -0.5))
        paint(ctx, pk, mix(o.top, 0x000000, 0.08), { k: 0.6, h: 0.5, lw: 0.6, clip: body });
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
    if (o.suit) {
      // the chevron patch on the chest (the colony's own mark)
      if (visibleTheta(rig, 0.5)) {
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
    }
  } else if (o.base === 'shirt') {
    if (front) {
      const placket = [torsoPt(rig, 0, T - 1, 0.2), torsoPt(rig, 0, 2, 0.2)];
      strokeLine(ctx, placket, shadeOf(o.top), 0.8, { clip: body });
      for (let i = 0; i < 3; i++) {
        const b = torsoPt(rig, 0, T * (0.3 + i * 0.2), 0.3);
        fillFlat(ctx, circleShape(b.x + 0.9, b.y, 0.55), mix(o.top, 0xffffff, 0.5), body);
      }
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

  // belt (every garment but the lab coat closes over it)
  const beltCol = o.suit ? SUIT.trim : LEATHER;
  const belt = bandShape(rig, 0.6, 3.4, 0.6);
  paint(ctx, belt, beltCol, { k: 0.7, h: 0.5, lw: 0.8, clip: torsoShape(rig, -2, T, 0.8) });
  if (front) {
    const bk = torsoPt(rig, 0, 2, 0.9);
    paint(
      ctx,
      polyShape(
        [
          { x: bk.x - 1.8, y: bk.y - 1.6 },
          { x: bk.x + 1.8, y: bk.y - 1.6 },
          { x: bk.x + 1.8, y: bk.y + 1.6 },
          { x: bk.x - 1.8, y: bk.y + 1.6 },
        ],
        0.3,
      ),
      STEEL,
      { k: 0.4, h: 0.4, lw: 0.6 },
    );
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
    }
  }

  // outer layers
  if (o.layer === 'jacket' || o.layer === 'labcoat') {
    // two open fronts: everything but a strip down the chest
    const gap = o.layer === 'labcoat' ? 0.36 : 0.26;
    const lowH = o.layer === 'labcoat' ? -1 : -0.5;
    const sides: Array<[number, number]> = [
      [gap, Math.PI],
      [-Math.PI, -gap],
    ];
    const coatClip = torsoShape(rig, lowH - 1, T + 0.5, 1.2);
    for (const [a, b] of sides) {
      paint(ctx, panelShape(rig, a, b, lowH, T + 0.3, 1.1), o.outer, {
        k: 1.8,
        h: 1.2,
        clip: coatClip,
      });
    }
    // lapels / collar
    if (front) {
      for (const sgn of [-1, 1]) {
        const p0 = torsoPt(rig, sgn * gap, T, 1.3);
        const p1 = torsoPt(rig, sgn * (gap + 0.5), T * 0.62, 1.3);
        const p2 = torsoPt(rig, sgn * (gap + 0.75), T + 0.5, 1.3);
        paint(ctx, polyShape([p0, p1, p2], 0.2), mix(o.outer, 0xffffff, 0.1), {
          k: 0.6,
          h: 0.5,
          lw: 0.7,
        });
      }
      if (o.layer === 'jacket' && visibleTheta(rig, 0.8)) {
        const pk = panelShape(rig, 0.6, 1.1, T * 0.12, T * 0.32, 1.4);
        paint(ctx, pk, mix(o.outer, 0x000000, 0.1), { k: 0.5, h: 0.4, lw: 0.6, clip: coatClip });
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
    paint(ctx, bandShape(rig, T * 0.28, T * 0.38, 1.2), 0xe8e8e0, {
      flat: true,
      lw: 0.5,
      clip: vest,
    });
    paint(ctx, bandShape(rig, T * 0.58, T * 0.68, 1.2), 0xe8e8e0, {
      flat: true,
      lw: 0.5,
      clip: vest,
    });
    ctx.restore();
  } else if (o.layer === 'apron') {
    if (front || Math.abs(Math.cos(fc)) > 0.2) {
      const ap = panelShape(rig, -0.85, 0.85, -12, T * 0.74, 1.2);
      paint(ctx, ap, o.outer, { k: 1.4, h: 1 });
      if (visibleTheta(rig, 0)) {
        const pk = panelShape(rig, -0.35, 0.35, -6, -1.5, 1.6);
        paint(ctx, pk, mix(o.outer, 0x000000, 0.1), { k: 0.5, h: 0.4, lw: 0.6, clip: ap });
      }
    }
    // neck strap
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
  }

  // collar
  if (o.base === 'coveralls' && o.suit && o.layer !== 'labcoat' && o.layer !== 'jacket') {
    paint(ctx, bandShape(rig, T - 2.2, T + 0.6, 0.6), SUIT.trim, { k: 0.6, h: 0.5, lw: 0.8 });
  } else if (o.base === 'sweater' && o.layer === 'none') {
    paint(ctx, bandShape(rig, T - 1.8, T + 0.6, 0.6), mix(o.top, 0x000000, 0.12), {
      k: 0.6,
      h: 0.5,
      lw: 0.8,
    });
  } else if (o.base === 'shirt' && o.layer === 'none' && front) {
    for (const sgn of [-1, 1]) {
      const p0 = torsoPt(rig, 0, T - 3.5, 0.8);
      const p1 = torsoPt(rig, sgn * 0.7, T + 0.4, 0.8);
      const p2 = torsoPt(rig, sgn * 0.15, T + 0.8, 0.8);
      paint(ctx, polyShape([p0, p1, p2], 0.1), mix(o.top, 0xffffff, 0.15), {
        k: 0.4,
        h: 0.3,
        lw: 0.6,
      });
    }
  }
  void INK;
  void css;
}

/** A soft scarf wrapped round the neck, the tail hanging on the near side. */
export function paintScarf(ctx: Ctx, rig: Rig): void {
  const T: number = BODY.torso;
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
