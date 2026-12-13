/** Torso, outfit layers (coveralls, shirt, sweater, jacket, apron, lab coat, vest) and belt gear. */
import type { Ctx, Pt, Shape } from '../geom';
import { boxShape, fillFlat, mix, paint, polyShape, strokeLine } from '../geom';
import { LEATHER, SUIT } from '../palette';
import type { Rig } from '../rig';
import { BODY, ringPt } from '../rig';
import { bandShape, loftShape, nearThetas, torsoPt } from '../rings';

const T = BODY.torso;

const TORSO_HS = [T, T - 2.4, T - 6, 20, 14, 8, 3, 0];
const COAT_HS = [T, T - 2.4, T - 6, 20, 14, 8, 3, -3, -9, -14];

/** The torso silhouette (also used to clip decoration). */
export function torsoShape(rig: Rig, grow = 0, long = false): Shape {
  const hs = long ? COAT_HS : TORSO_HS;
  const rings = hs.map((h) => {
    const r = rig.ring(Math.max(h, 0), grow);
    if (h < 0) {
      const r0 = rig.ring(0, grow);
      const flare = 1 + (-h / 14) * 0.18;
      return {
        c: { ...r0.c, f: r0.c.f - h * 0.0, u: r0.c.u + h },
        D: r0.D * flare,
        W: r0.W * flare,
      };
    }
    return r;
  });
  return loftShape(rig, rings, 0.8);
}

function mainColor(rig: Rig): number {
  const o = rig.spec.outfit;
  if (o.layer === 'jacket' || o.layer === 'labcoat') return o.outer;
  return o.top;
}

const dark = (c: number, t: number): number => mix(c, 0x0c0a0c, t);

function line(
  ctx: Ctx,
  pts: readonly Pt[],
  color: number,
  w: number,
  clip: Shape,
  alpha = 1,
): void {
  strokeLine(ctx, pts, color, w, { clip, smooth: pts.length > 3, alpha });
}

export function paintTorso(ctx: Ctx, rig: Rig): void {
  const spec = rig.spec;
  const o = spec.outfit;
  const long = o.layer === 'labcoat';
  const shape = torsoShape(rig, o.layer === 'jacket' ? 0.8 : 0, long);
  const base = mainColor(rig);
  paint(ctx, shape, base, { k: 2.2, h: 1.5 });

  const facing = rig.v.sa > 0.25;
  const front = (h: number, lamb: number): Pt => torsoPt(rig, h, lamb);

  // --- base garment details
  if (o.base === 'coveralls' && o.layer !== 'jacket' && o.layer !== 'labcoat') {
    if (facing) {
      line(ctx, [front(T - 3, 0), front(14, 0), front(8, 0)], dark(base, 0.35), 1.1, shape);
      // chest pocket
      const a = front(21, -0.62);
      const b = front(21, -0.12);
      const c = front(16.5, -0.12);
      const d = front(16.5, -0.62);
      if (facing && rig.v.sa > 0.5) line(ctx, [a, b, c, d], dark(base, 0.35), 1.0, shape);
    }
    if (o.suit && rig.v.sa > 0.3) {
      // the colony's chevron patch on the left breast
      const pts = [
        front(23.6, -0.6),
        front(20.2, -0.36),
        front(20.2, -0.5),
        front(21.8, -0.6),
        front(20.2, -0.7),
        front(20.2, -0.84),
      ];
      fillFlat(ctx, polyShape(pts, 0), SUIT.patch, shape);
    }
    if (o.reflective) {
      const b1 = bandShape(rig, 13.8, 16.2);
      const b2 = bandShape(rig, 18, 20.4);
      for (const b of [b1, b2]) if (b) fillFlat(ctx, b, spec.accent, shape);
    }
  }
  if (o.base === 'shirt') {
    if (facing) line(ctx, [front(T - 3, 0), front(5, 0)], dark(base, 0.3), 1.0, shape);
  }
  if (o.base === 'sweater') {
    const hem = bandShape(rig, 0, 3.4, { growBot: 0.5, growTop: 0.2 });
    if (hem) fillFlat(ctx, hem, mix(o.top, 0xffffff, 0.16), shape);
    const ribs: Pt[][] = [];
    for (let i = -3; i <= 3; i++) ribs.push([front(0.2, i * 0.26), front(3.2, i * 0.26)]);
    if (facing) for (const r of ribs) line(ctx, r, dark(o.top, 0.25), 0.7, shape, 0.7);
    if (o.stripe) {
      const s1 = bandShape(rig, 15.5, 18.2);
      if (s1) fillFlat(ctx, s1, spec.accent, shape);
    }
  }

  // --- belt and gear
  const belt = bandShape(rig, 8, 10.4, { growBot: 0.25, growTop: 0.25 });
  const hasBelt = spec.accessories.includes('toolbelt');
  if (hasBelt) {
    const wide = bandShape(rig, 6.4, 11, { growBot: 0.5, growTop: 0.5 });
    if (wide) fillFlat(ctx, wide, LEATHER, shape);
    paintPouches(ctx, rig);
  } else if (belt && o.layer !== 'labcoat') {
    fillFlat(
      ctx,
      belt,
      o.suit ? SUIT.trim : dark(o.base === 'coveralls' ? base : o.bottom, 0.45),
      shape,
    );
  }

  // --- outer layers
  if (o.layer === 'jacket') {
    if (facing) {
      // inner garment showing at the opening, zip, pockets
      const strip = polyShape([
        front(T - 1, -0.1),
        front(T - 1, 0.1),
        front(1, 0.1),
        front(1, -0.1),
      ]);
      fillFlat(ctx, strip, o.top, shape);
      line(ctx, [front(T - 1, -0.1), front(1, -0.1)], dark(o.outer, 0.45), 1.0, shape);
      line(ctx, [front(T - 1, 0.1), front(1, 0.1)], dark(o.outer, 0.45), 1.0, shape);
      if (rig.v.sa > 0.5) {
        line(ctx, [front(10.5, -0.62), front(10.5, -0.28)], dark(o.outer, 0.4), 1.1, shape);
        line(ctx, [front(10.5, 0.62), front(10.5, 0.28)], dark(o.outer, 0.4), 1.1, shape);
      }
    }
    const hem = bandShape(rig, 0, 2.6, { growBot: 0.4 });
    if (hem) fillFlat(ctx, hem, dark(o.outer, 0.28), shape);
  }
  if (o.layer === 'labcoat') {
    if (facing) {
      line(ctx, [front(T - 2, 0), front(-12, 0)], dark(o.outer, 0.3), 1.0, shape);
      // lapels
      line(
        ctx,
        [front(T - 1, -0.1), front(20, -0.42), front(16, -0.12)],
        dark(o.outer, 0.28),
        1.0,
        shape,
      );
      line(
        ctx,
        [front(T - 1, 0.1), front(20, 0.42), front(16, 0.12)],
        dark(o.outer, 0.28),
        1.0,
        shape,
      );
      if (rig.v.sa > 0.5) {
        line(ctx, [front(6, -0.7), front(6, -0.3), front(1, -0.3)], dark(o.outer, 0.3), 1.0, shape);
        line(ctx, [front(6, 0.7), front(6, 0.3), front(1, 0.3)], dark(o.outer, 0.3), 1.0, shape);
      }
    }
  }
  if (o.layer === 'apron') {
    const bib = bandShape(rig, 1, 22.5, {
      front: 1.05,
      frontBot: 1.35,
      growBot: 0.5,
      growTop: -2.8,
    });
    const skirt = bandShape(rig, -7, 8, {
      front: 1.35,
      frontBot: 1.35,
      growBot: 1.5,
      growTop: 0.5,
    });
    const parts = [bib, skirt].filter((s): s is Shape => !!s);
    if (parts.length) {
      paint(ctx, parts, o.outer, { k: 1.4, h: 1, lw: 1 });
      if (facing && rig.v.sa > 0.5) {
        line(ctx, [front(13, -0.5), front(13, 0.5)], dark(o.outer, 0.28), 1.0, shape);
      }
    }
    // neck strap
    if (rig.v.sa > 0.2) {
      line(
        ctx,
        [front(22, -0.52), front(T, -0.28)],
        dark(o.outer, 0.35),
        1.3,
        polyShape([
          { x: -80, y: -120 },
          { x: 80, y: -120 },
          { x: 80, y: 120 },
          { x: -80, y: 120 },
        ]),
      );
    }
  }
  if (o.layer === 'vest') {
    const vShape = torsoShape(rig, -1.9);
    paint(ctx, vShape, o.outer, { k: 1.8, h: 1.2, lw: 1 });
    const b1 = bandShape(rig, 7, 10.2, { growBot: -1.9, growTop: -1.9 });
    const b2 = bandShape(rig, 14.5, 17.6, { growBot: -1.9, growTop: -1.9 });
    for (const b of [b1, b2]) if (b) fillFlat(ctx, b, mix(0xe9e4d0, o.outer, 0.15), vShape);
    if (facing) {
      line(ctx, [front(T - 1, 0), front(2, 0)], dark(o.outer, 0.4), 1.0, vShape);
      // V neck showing the shirt underneath
      const v = polyShape([front(T, -0.38), front(T, 0.38), front(19, 0)]);
      fillFlat(ctx, v, o.top, vShape);
    }
  }

  // --- collar / neck line
  if (rig.v.sa > 0.15 && o.layer !== 'vest') {
    const nl =
      o.suit && !long && o.layer !== 'jacket'
        ? SUIT.trim
        : o.base === 'sweater'
          ? mix(o.top, 0xffffff, 0.14)
          : dark(base, 0.25);
    const neck = bandShape(rig, T - 3, T - 0.2, { front: 1.4, growTop: -2.6, growBot: -1.2 });
    if (neck) fillFlat(ctx, neck, nl, shape);
  }
}

function paintPouches(ctx: Ctx, rig: Rig): void {
  const r = rig.ring(8.2, 0.3);
  const near = nearThetas(rig, r, 8);
  // two pouches at +-70 degrees from the front, kept only where they face the camera
  for (const th of [Math.PI * 0.36, -Math.PI * 0.36]) {
    let ok = false;
    for (const t of near)
      if (
        Math.abs(t - th) < 0.45 ||
        Math.abs(t - th - Math.PI * 2) < 0.45 ||
        Math.abs(t - th + Math.PI * 2) < 0.45
      )
        ok = true;
    if (!ok) continue;
    const p = ringPt(rig, r, th);
    paint(ctx, boxShape(p.x, p.y + 1.6, 5.2, 6.4, 1.2), mix(LEATHER, 0x2a1a10, 0.12), {
      k: 1,
      h: 0.8,
      lw: 1,
    });
  }
}

/** A scarf: a thick ring at the neck with a tail down the chest. */
export function paintScarf(ctx: Ctx, rig: Rig): void {
  const spec = rig.spec;
  const col = spec.accent;
  const hTop = T + 1.6;
  const hBot = T - 3.4;
  const ring = (h: number): ReturnType<Rig['ring']> => {
    const r = rig.ring(h, 0);
    const w = 8.6;
    return { c: { ...r.c, u: r.c.u + 0 }, D: w * 0.95, W: w };
  };
  const top = ring(hTop);
  const bot = ring(hBot);
  const th = nearThetas(rig, ring(T - 1), 10);
  const topPts = th.map((t) => ringPt(rig, top, t));
  const botPts = th.map((t) => ringPt(rig, bot, t)).reverse();
  // the whole collar is the near arc plus a back edge: use the loft for a closed look
  const collar = polyShape([...topPts, ...botPts], 0.5);
  paint(ctx, collar, col, { k: 1.6, h: 1.1 });
  const sw = rig.pose.swing;
  const a = torsoPt(rig, T - 3.5, 0.42);
  if (rig.v.sa > 0.1) {
    const tail = polyShape(
      [
        { x: a.x - 2.4, y: a.y - 1 },
        { x: a.x + 2.4, y: a.y - 1 },
        { x: a.x + 3 + sw * 1.4, y: a.y + 12 },
        { x: a.x - 1.8 + sw * 1.4, y: a.y + 13.5 },
      ],
      0.4,
    );
    paint(ctx, tail, mix(col, 0x000000, 0.1), { k: 1.2, h: 0.9, lw: 1 });
  }
}
