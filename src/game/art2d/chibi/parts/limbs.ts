/** Legs, boots, arms, sleeves and hands. */
import type { Ctx, Pt, Shape } from '../geom';
import { SUIT } from '../palette';
import { capsuleShape, ellipseShape, fillFlat, hull, lerp, mix, paint, polyShape } from '../geom';
import type { Local3, Rig, RigArm, RigLeg } from '../rig';
import { BODY } from '../rig';

const P2 = (rig: Rig, p: Local3): Pt => rig.P(p);

/** A capsule covering part t0..t1 of the segment a-b, a little fatter than the limb underneath. */
function section(a: Pt, b: Pt, t0: number, t1: number, r0: number, r1: number, grow = 0.45): Shape {
  const pa = { x: lerp(a.x, b.x, t0), y: lerp(a.y, b.y, t0) };
  const pb = { x: lerp(a.x, b.x, t1), y: lerp(a.y, b.y, t1) };
  return capsuleShape(pa, pb, lerp(r0, r1, t0) + grow, lerp(r0, r1, t1) + grow);
}

export function pantsColor(rig: Rig): number {
  const o = rig.spec.outfit;
  return o.base === 'coveralls' ? o.top : o.bottom;
}

/** The boot: a hull of the foot box rotated by the foot pitch. */
export function bootShapes(rig: Rig, leg: RigLeg): { boot: Shape; sole: Shape } {
  const pc = Math.cos(leg.pitch);
  const ps = Math.sin(leg.pitch);
  const rot = (f: number, u: number): { f: number; u: number } => ({
    f: f * pc + u * ps,
    u: -f * ps + u * pc,
  });
  const corners: Array<[number, number]> = [
    [-BODY.footBack, -BODY.ankle],
    [BODY.footFront, -BODY.ankle],
    [BODY.footFront - 0.6, -BODY.ankle + 3.4],
    [BODY.footFront - 4.5, -BODY.ankle + 5.2],
    [-BODY.footBack + 0.8, 3.2],
  ];
  const all: Pt[] = [];
  const bottom: Pt[] = [];
  const top: Pt[] = [];
  for (const lat of [-BODY.footW * 0.9, BODY.footW * 0.9]) {
    for (let i = 0; i < corners.length; i++) {
      const [f, u] = corners[i]!;
      const r = rot(f, u);
      const p = rig.P({ f: leg.ankle.f + r.f, u: leg.ankle.u + r.u, l: leg.ankle.l + lat });
      all.push(p);
      if (i < 2) bottom.push(p);
      else top.push(p);
    }
  }
  const lift = 1.1;
  const soleBand = hull([...bottom, ...bottom.map((p) => ({ x: p.x, y: p.y - lift }))]);
  return { boot: polyShape(hull(all), 0.55), sole: polyShape(soleBand, 0) };
}

export function paintLeg(ctx: Ctx, rig: Rig, leg: RigLeg): void {
  const o = rig.spec.outfit;
  const hip = P2(rig, leg.hip);
  const knee = P2(rig, leg.knee);
  const ankle = P2(rig, leg.ankle);
  const d = rig.dims;
  const color = pantsColor(rig);
  const thigh = capsuleShape(hip, knee, d.thighR, d.thighR * 0.88);
  const shin = capsuleShape(knee, ankle, d.shinR * 0.98, d.shinR * 0.82);
  const { boot, sole } = bootShapes(rig, leg);
  // Boot first (the trouser leg overlaps its shaft), then the leg.
  paint(ctx, boot, o.boots, { k: 1.3, h: 1 });
  fillFlat(ctx, sole, mix(o.boots, 0xd8d0bc, 0.32), boot);
  paint(ctx, [thigh, shin], color, { k: 1.7, h: 1.2 });
  if (o.suit && o.base === 'coveralls') {
    fillFlat(
      ctx,
      section(knee, ankle, 0.8, 1.0, d.shinR * 0.98, d.shinR * 0.82, 0.6),
      SUIT.trim,
      shin,
    );
  }
  if (o.reflective && o.base === 'coveralls') {
    fillFlat(
      ctx,
      section(knee, ankle, 0.5, 0.62, d.shinR * 0.98, d.shinR * 0.82, 0.6),
      rig.spec.accent,
      shin,
    );
  }
}

function sleeveColor(rig: Rig): number {
  const o = rig.spec.outfit;
  return o.layer === 'jacket' || o.layer === 'labcoat' ? o.outer : o.top;
}

/** Arm skin and sleeves; the hand is drawn by `paintHand`. */
export function paintArm(ctx: Ctx, rig: Rig, arm: RigArm): void {
  const o = rig.spec.outfit;
  const sh = P2(rig, arm.shoulder);
  const el = P2(rig, arm.elbow);
  const hd = P2(rig, arm.hand);
  const r = rig.dims.armR;
  const skin = rig.spec.skin;
  const upperSkin = capsuleShape(sh, el, r * 0.98, r * 0.88);
  const foreSkin = capsuleShape(el, hd, r * 0.88, r * 0.78);
  const cloth = sleeveColor(rig);
  const longSleeve = o.sleeves === 'long';
  const gloves = rig.spec.accessories.includes('gloves');
  if (longSleeve) {
    const upper = section(sh, el, 0, 1, r * 0.98, r * 0.88, 0.5);
    const fore = section(el, hd, 0, 0.9, r * 0.88, r * 0.78, 0.5);
    paint(ctx, [upper, fore], cloth, { k: 1.5, h: 1.1 });
    // cuff
    fillFlat(
      ctx,
      section(el, hd, 0.74, 0.96, r * 0.88, r * 0.78, 0.6),
      o.suit && cloth === o.top ? SUIT.trim : mix(cloth, 0x000000, 0.22),
      fore,
    );
  } else if (o.sleeves === 'rolled') {
    paint(ctx, [upperSkin, foreSkin], skin, { k: 1.5, h: 1.1, warm: true });
    paint(ctx, section(sh, el, 0, 1, r * 0.98, r * 0.88, 0.5), cloth, { k: 1.5, h: 1.1 });
    // the rolled cuff: a thick lighter band below the elbow
    paint(
      ctx,
      section(el, hd, 0.02, 0.34, r * 0.88, r * 0.78, 0.9),
      o.suit && cloth === o.top ? SUIT.trim : mix(cloth, 0xffffff, 0.12),
      {
        k: 1.2,
        h: 0.9,
      },
    );
  } else {
    paint(ctx, [upperSkin, foreSkin], skin, { k: 1.5, h: 1.1, warm: true });
    paint(ctx, section(sh, el, 0, 0.62, r * 0.98, r * 0.88, 0.6), cloth, { k: 1.4, h: 1 });
  }
  if (rig.spec.accessories.includes('armband') && arm.side === 1) {
    paint(ctx, section(sh, el, 0.46, 0.8, r * 0.98, r * 0.88, 0.85), rig.spec.accent, {
      k: 1.0,
      h: 0.8,
    });
  }
  if (gloves) {
    // glove cuff on the forearm
    paint(ctx, section(el, hd, 0.7, 0.96, r * 0.88, r * 0.78, 0.9), gloveColor(rig), {
      k: 1,
      h: 0.8,
    });
  }
}

export function gloveColor(rig: Rig): number {
  return mix(rig.spec.outfit.boots, 0x6a4a30, 0.5);
}

export function paintHand(ctx: Ctx, rig: Rig, arm: RigArm): void {
  const hd = P2(rig, arm.hand);
  const el = P2(rig, arm.elbow);
  const gloved = rig.spec.accessories.includes('gloves');
  const color = gloved ? gloveColor(rig) : rig.spec.skin;
  const r = BODY.handR;
  // A mitten: a palm blob along the forearm direction with a thumb out to the facing side.
  let ang = Math.atan2(hd.y - el.y, hd.x - el.x);
  if (Math.hypot(hd.x - el.x, hd.y - el.y) < 2.5) ang = Math.PI / 2;
  const dir = Math.sign(rig.v.ca) || 1;
  const px = hd.x + Math.cos(ang) * r * 0.25;
  const py = hd.y + Math.sin(ang) * r * 0.25;
  const palm = ellipseShape(px, py, r * 1.0, r * 0.88, ang);
  const tAng = ang + dir * 1.0;
  const tb = { x: hd.x + Math.cos(tAng) * r * 0.5, y: hd.y + Math.sin(tAng) * r * 0.5 };
  const tt = {
    x: hd.x + Math.cos(tAng - dir * 0.35) * r * 1.25,
    y: hd.y + Math.sin(tAng - dir * 0.35) * r * 1.25,
  };
  const thumb = capsuleShape(tb, tt, r * 0.38, r * 0.3);
  paint(ctx, [thumb, palm], color, { k: 1.3, h: 1, warm: !gloved });
}
