/** Headgear (hard hat, beanie, cap, headset, bandana) and head accessories (goggles, glasses, lamp). */
import type { Ctx, Pt } from '../geom';
import {
  circleShape,
  clamp,
  ellipseShape,
  fillFlat,
  lightOf,
  mix,
  paint,
  polyShape,
  strokeLine,
} from '../geom';
import { STEEL } from '../palette';
import type { HeadFrame } from '../rig';
import type { ChibiSpec } from '../types';
import { elevBy, headPt, headRing, paintCap, visibleArc } from './cap';

const EYE_LAT = 6.6;

/** Hat tails and brims that sit behind the head. */
export function paintHeadgearBack(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): void {
  if (spec.headgear === 'bandana' && h.v.sa >= -0.05) paintKnot(ctx, h, spec);
}

function paintKnot(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): void {
  const col = spec.headgearColor;
  const a = headPt(h, -h.Rf * 1.02, h.Ru * 0.16, 0);
  const tails: Pt[][] = [
    [
      { x: a.x, y: a.y },
      { x: a.x - 5.5, y: a.y + 3 },
      { x: a.x - 8.5, y: a.y + 9 },
      { x: a.x - 4, y: a.y + 7 },
    ],
    [
      { x: a.x, y: a.y },
      { x: a.x - 4, y: a.y + 6 },
      { x: a.x - 3, y: a.y + 12.5 },
      { x: a.x + 0.5, y: a.y + 8 },
    ],
  ];
  const dir = Math.sign(h.v.ca) || 1;
  const t = tails.map((pts) =>
    polyShape(
      pts.map((p) => ({ x: a.x + (p.x - a.x) * dir, y: p.y })),
      0.5,
    ),
  );
  paint(ctx, t, col, { k: 1, h: 0.8, lw: 1 });
}

export function paintHeadgearFront(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): void {
  const col = spec.headgearColor;
  const jaw = spec.jaw;
  switch (spec.headgear) {
    case 'none':
      return;
    case 'hardhat': {
      // peak first (the dome overlaps its top edge)
      paintPeak(ctx, h, col, 0.38);
      paintCap(ctx, h, {
        elev: elevBy(0.4, 0.26, 0.14),
        infl: 1.17,
        color: col,
        jaw,
        paint: { k: 2.4, h: 1.7 },
      });
      // ridge
      const meridian: Pt[] = [];
      for (let i = 0; i <= 14; i++) {
        const e = 0.3 + (i / 14) * (Math.PI - 0.3 - 0.14);
        const front = e < Math.PI / 2;
        const el = front ? e : Math.PI - e;
        const f = h.Rf * 1.2 * Math.cos(el) * (front ? 1 : -1);
        const u = h.Ru * 1.2 * Math.sin(el);
        const p = headPt(h, f, u, 0);
        meridian.push({ x: p.x, y: p.y });
      }
      const dome = paintDomeClip(h, elevBy(0.4, 0.26, 0.14), 1.17);
      if (dome)
        strokeLine(ctx, meridian, lightOf(col), 2.6, { smooth: true, clip: dome, alpha: 0.9 });
      return;
    }
    case 'cap': {
      paintCap(ctx, h, { elev: elevBy(0.4, 0.2, 0.04), infl: 1.13, color: col, jaw, strands: 0 });
      paintPeak(ctx, h, mix(col, 0x000000, 0.1), 0.55, true);
      return;
    }
    case 'beanie': {
      const e0 = elevBy(0.46, 0.2, 0.02);
      paintCap(ctx, h, { elev: e0, infl: 1.18, color: col, jaw });
      // folded cuff: the band just above the hairline
      const lo = visibleArc(headRing(h, e0, 1.185));
      const hi = visibleArc(headRing(h, (p) => e0(p) + 0.2, 1.185));
      if (lo.length > 2 && hi.length > 2) {
        paint(ctx, polyShape([...hi, ...lo.slice().reverse()], 0.3), mix(col, 0xffffff, 0.1), {
          k: 1.2,
          h: 0.9,
          lw: 1.1,
        });
      }
      return;
    }
    case 'bandana': {
      const e0 = elevBy(0.5, 0.2, -0.05);
      paintCap(ctx, h, { elev: e0, infl: 1.1, color: col, jaw });
      const lo = visibleArc(headRing(h, e0, 1.105));
      const hi = visibleArc(headRing(h, (p) => e0(p) + 0.16, 1.105));
      if (lo.length > 2 && hi.length > 2) {
        fillFlat(ctx, polyShape([...hi, ...lo.slice().reverse()], 0.3), mix(col, 0x000000, 0.2));
      }
      return;
    }
    case 'headset': {
      paintHeadset(ctx, h, spec);
      return;
    }
  }
}

function paintDomeClip(h: HeadFrame, elev: (p: number) => number, infl: number) {
  const arc = visibleArc(headRing(h, elev, infl));
  if (arc.length < 2) return undefined;
  const first = arc[0]!;
  const last = arc[arc.length - 1]!;
  return polyShape([...arc, { x: last.x, y: -160 }, { x: first.x, y: -160 }], 0);
}

/** A peak or bill at the front: from the hairline outwards. */
function paintPeak(ctx: Ctx, h: HeadFrame, col: number, reach: number, curved = false): void {
  const inner: Pt[] = [];
  const outer: Pt[] = [];
  for (let i = 0; i <= 8; i++) {
    const phi = -1.15 + (i / 8) * 2.3;
    const e = 0.2;
    const f1 = h.Rf * 1.12 * Math.cos(e) * Math.cos(phi);
    const l1 = h.Rl * 1.12 * Math.cos(e) * Math.sin(phi);
    const u1 = h.Ru * 1.12 * Math.sin(e);
    const reachK = 1 + reach * 0.85 * Math.cos(phi * 0.9);
    const p0 = headPt(h, f1, u1, l1);
    const p1 = headPt(
      h,
      f1 * reachK,
      u1 - (curved ? 1.6 : 0.9) - Math.abs(phi) * 0.8,
      l1 * (1 + reach * 0.1),
    );
    inner.push(p0);
    outer.push(p1);
  }
  const mid = headPt(h, h.Rf, 0, 0);
  if (mid.z < -2 && Math.abs(h.v.ca) < 0.3) return;
  paint(ctx, polyShape([...inner, ...outer.slice().reverse()], 0.45), col, {
    k: 1.3,
    h: 1,
    lw: 1.1,
  });
}

function paintHeadset(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): void {
  const col = spec.headgearColor;
  const band: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = (i / 12) * Math.PI - Math.PI / 2;
    const l = h.Rl * 1.07 * Math.sin(t);
    const u = h.Ru * 1.07 * Math.cos(t) * 0.98;
    const p = headPt(h, 0, u, l);
    band.push({ x: p.x, y: p.y });
  }
  strokeLine(ctx, band, 0x2d3036, 3.4, { smooth: true, outline: true });
  strokeLine(ctx, band, 0x4a4f58, 1.2, { smooth: true });
  for (const side of [1, -1]) {
    const p = headPt(h, 0, -1.4, side * h.Rl * 1.08);
    if (p.z < -4) continue;
    const rx = 2.4 + 2.6 * Math.abs(h.v.ca);
    paint(ctx, ellipseShape(p.x, p.y, rx, 5.4), col, { k: 1.3, h: 1 });
  }
  // microphone boom from the near cup to the mouth
  const cup = headPt(h, 0, -1.4, h.Rl * 1.08);
  const mouth = h.surf(h.Rl * 0.0 + 3.8, -9.5, 1.04);
  if (cup.z > 0 && mouth.nz > -0.1) {
    strokeLine(
      ctx,
      [
        { x: cup.x, y: cup.y + 2 },
        { x: (cup.x + mouth.x) / 2, y: cup.y + 8 },
        { x: mouth.x, y: mouth.y - 0.5 },
      ],
      0x2d3036,
      1.4,
      { smooth: true, outline: true },
    );
    paint(ctx, circleShape(mouth.x, mouth.y, 1.7), 0x2d3036, { flat: true, lw: 0.8 });
  }
}

/** Head accessories drawn over hair and hats: goggles on the forehead, glasses, a hat lamp. */
export function paintHeadAccessories(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): void {
  const acc = spec.accessories;
  if (acc.includes('goggles')) {
    const hatLifts =
      spec.headgear === 'hardhat' || spec.headgear === 'cap' || spec.headgear === 'beanie';
    const e = hatLifts ? 0.5 : 0.5;
    const lo = visibleArc(headRing(h, () => e - 0.08, 1.07));
    const hi = visibleArc(headRing(h, () => e + 0.08, 1.07));
    if (lo.length > 2 && hi.length > 2) {
      paint(ctx, polyShape([...hi, ...lo.slice().reverse()], 0.3), 0x3a2e28, {
        k: 1,
        h: 0.8,
        lw: 1,
      });
    }
    for (const side of [1, -1]) {
      const p = h.surf(side * 6.9, h.Ru * Math.sin(e), 1.1);
      if (p.nz < 0.05) continue;
      const sx = clamp(p.nz * 1.2, 0.4, 1);
      paint(ctx, ellipseShape(p.x, p.y, 4.6 * sx, 4.3), 0x86c6cc, {
        k: 1.2,
        h: 1,
        lw: 1.5,
        ink: 0x4a3a28,
      });
      fillFlat(
        ctx,
        ellipseShape(p.x - 1.2 * sx, p.y - 1.2, 1.3 * sx, 0.9),
        0xffffff,
        undefined,
        0.8,
      );
    }
  }
  if (acc.includes('glasses')) {
    for (const side of [1, -1]) {
      const p = h.surf(side * EYE_LAT, -1.4, 1.04);
      if (p.nz < 0.06) continue;
      const sx = clamp(p.nz * 1.15, 0.4, 1);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 5.4 * sx, 5.6, 0, 0, Math.PI * 2);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgb(43,38,46)';
      ctx.stroke();
      ctx.restore();
    }
    const a = h.surf(EYE_LAT - 2.2, -1.4, 1.04);
    const b = h.surf(-(EYE_LAT - 2.2), -1.4, 1.04);
    if (a.nz > 0.3 && b.nz > 0.3)
      strokeLine(
        ctx,
        [
          { x: a.x, y: a.y },
          { x: b.x, y: b.y },
        ],
        0x2b262e,
        1.1,
      );
  }
  if (acc.includes('lamp') && spec.headgear === 'hardhat') {
    const p = h.surf(0, h.Ru * Math.sin(0.66), 1.2);
    if (p.nz > -0.1 || Math.abs(h.v.ca) > 0.5) {
      const q = headPt(h, h.Rf * 1.2 * Math.cos(0.66), h.Ru * 1.2 * Math.sin(0.66), 0);
      paint(ctx, circleShape(q.x, q.y, 3.6), STEEL, { k: 1, h: 0.8, lw: 1.1 });
      fillFlat(ctx, circleShape(q.x + 0.4, q.y, 2.1), 0xfff2a0);
    }
  }
}
