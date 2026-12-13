/** Hair styles: a cap on the head plus optional extras (back panel, ponytail, bun, braid, puffs). */
import type { Ctx, Pt, Shape } from '../geom';
import { capsuleShape, circleShape, mix, paint, polyShape } from '../geom';
import type { HeadFrame } from '../rig';
import type { ChibiSpec, HairStyle } from '../types';
import { elevBy, headPt, paintCap } from './cap';

interface HairDef {
  infl: number;
  front: number;
  side: number;
  back: number;
  bumps?: number;
  bumpAmp?: number;
  extra?: 'highpony' | 'panel' | 'ponytail' | 'bun' | 'braid' | 'puffs' | 'bobpanel';
  strands?: number;
  tint?: number;
}

export const HAIR_DEFS: Readonly<Record<HairStyle, HairDef | null>> = {
  bald: null,
  buzz: { infl: 1.025, front: 0.62, side: 0.16, back: -0.4, tint: 0.35 },
  short: { infl: 1.085, front: 0.52, side: 0.12, back: -0.5, strands: 2 },
  sidepart: { infl: 1.11, front: 0.46, side: 0.1, back: -0.5, strands: 2 },
  receding: { infl: 1.07, front: 1.02, side: 0.0, back: -0.5, strands: 1 },
  curly: { infl: 1.17, front: 0.52, side: 0.04, back: -0.45, bumps: 11, bumpAmp: 0.035 },
  afro: { infl: 1.36, front: 0.7, side: 0.0, back: -0.62, bumps: 12, bumpAmp: 0.03 },
  puffs: { infl: 1.07, front: 0.52, side: 0.12, back: -0.3, extra: 'puffs' },
  highpony: { infl: 1.08, front: 0.54, side: 0.16, back: -0.1, extra: 'highpony', strands: 2 },
  bob: { infl: 1.15, front: 0.44, side: -0.3, back: -0.5, extra: 'bobpanel', strands: 2 },
  long: { infl: 1.12, front: 0.46, side: -0.2, back: -0.7, extra: 'panel', strands: 2 },
  ponytail: { infl: 1.09, front: 0.52, side: 0.1, back: -0.12, extra: 'ponytail', strands: 2 },
  bun: { infl: 1.09, front: 0.52, side: 0.1, back: -0.12, extra: 'bun', strands: 2 },
  braid: { infl: 1.1, front: 0.5, side: 0.0, back: -0.35, extra: 'braid', strands: 2 },
};

function hairColor(spec: ChibiSpec, def: HairDef): number {
  return def.tint ? mix(spec.hairColor, spec.skin, def.tint) : spec.hairColor;
}

/** The head-local points of a hanging tail (ponytail or braid), from the anchor outwards. */
function tailPts(
  h: HeadFrame,
  swing: number,
  braid: boolean,
  high = false,
): Array<{ p: Pt & { z: number }; r: number }> {
  const sw = swing * 3;
  if (high) {
    return (
      [
        [-h.Rf * 0.6, h.Ru * 0.95, 3.8],
        [-h.Rf * 1.0, h.Ru * 1.15, 4.2],
        [-h.Rf * 1.35 + sw * 0.4, h.Ru * 0.8, 3.6],
        [-h.Rf * 1.45 + sw * 1.2, h.Ru * 0.3, 2.4],
      ] as const
    ).map(([f, u, r]) => ({ p: headPt(h, f, u, 0), r }));
  }
  const spec: Array<[number, number, number, number]> = braid
    ? [
        [-h.Rf * 0.95, h.Ru * 0.15, 3.4, 0],
        [-h.Rf * 1.08, -h.Ru * 0.35, 3.3, 0.5],
        [-h.Rf * 1.04 + sw * 0.4, -h.Ru * 0.85, 3.1, 1],
        [-h.Rf * 0.96 + sw * 0.8, -h.Ru * 1.3, 2.8, 1.5],
        [-h.Rf * 0.9 + sw * 1.1, -h.Ru * 1.7, 2.3, 2],
      ]
    : [
        [-h.Rf * 0.92, h.Ru * 0.42, 3.8, 0],
        [-h.Rf * 1.25, h.Ru * 0.05, 4.1, 0.4],
        [-h.Rf * 1.28 + sw * 0.6, -h.Ru * 0.55, 3.6, 0.8],
        [-h.Rf * 1.12 + sw * 1.4, -h.Ru * 1.0, 2.3, 1.2],
      ];
  return spec.map(([f, u, r]) => ({ p: headPt(h, f, u, 0), r }));
}

function tailShape(pts: Array<{ p: Pt; r: number }>): Shape[] {
  const out: Shape[] = [];
  for (let i = 0; i < pts.length - 1; i++)
    out.push(capsuleShape(pts[i]!.p, pts[i + 1]!.p, pts[i]!.r, pts[i + 1]!.r));
  return out;
}

function panel(h: HeadFrame, bottom: number): Shape {
  const hw = Math.hypot(h.Rf * 0.92 * h.v.ca, h.Rl * 1.04 * h.v.sa);
  const bx = -0.22 * h.Rf * h.v.ca * (Math.abs(h.v.sa) > 0.9 ? 0 : 1);
  const top = -h.Ru * 0.35;
  const pts: Pt[] = [
    { x: bx - hw, y: top },
    { x: bx - hw - 1.4, y: (top + bottom) / 2 },
    { x: bx - hw * 0.9, y: bottom - 2 },
    { x: bx - hw * 0.5, y: bottom },
    { x: bx + hw * 0.5, y: bottom },
    { x: bx + hw * 0.9, y: bottom - 2 },
    { x: bx + hw + 1.4, y: (top + bottom) / 2 },
    { x: bx + hw, y: top },
  ];
  return polyShape(pts, 0.8);
}

/** Layers behind the head (and the torso): long hair panels, tails and buns that sit behind. */
export function paintHairBack(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, swing: number): void {
  const def = HAIR_DEFS[spec.hair];
  if (!def) return;
  const col = hairColor(spec, def);
  const backView = h.v.sa < -0.2;
  if (def.extra === 'panel' && !backView) paint(ctx, panel(h, h.Ru + 15), col, { k: 2, h: 1.4 });
  if (def.extra === 'bobpanel' && !backView)
    paint(ctx, panel(h, h.Ru * 0.45), col, { k: 2, h: 1.4 });
  if (
    (def.extra === 'ponytail' || def.extra === 'braid' || def.extra === 'highpony') &&
    tailBehind(h)
  ) {
    paintTail(ctx, h, col, swing, def.extra === 'braid', def.extra === 'highpony');
  }
  if (def.extra === 'bun' && bunZ(h) <= 0) paintBun(ctx, h, col);
  if (def.extra === 'puffs') paintPuffs(ctx, h, col, false);
}

function tailBehind(h: HeadFrame): boolean {
  return h.v.sa >= -0.05;
}
function bunZ(h: HeadFrame): number {
  return headPt(h, -h.Rf * 0.72, h.Ru * 1.0, 0).z;
}

function paintTail(
  ctx: Ctx,
  h: HeadFrame,
  col: number,
  swing: number,
  braid: boolean,
  high = false,
): void {
  const pts = tailPts(h, swing, braid, high);
  if (braid) {
    paint(
      ctx,
      pts.map((q) => circleShape(q.p.x, q.p.y, q.r)),
      col,
      { k: 1.2, h: 0.9, lw: 1 },
    );
    const mid = pts[pts.length - 1]!;
    paint(ctx, circleShape(mid.p.x, mid.p.y + 0.5, 1.6), mix(col, 0x000000, 0.3), {
      flat: true,
      lw: 0.8,
    });
  } else {
    paint(ctx, tailShape(pts), col, { k: 1.6, h: 1.1 });
  }
}

function paintBun(ctx: Ctx, h: HeadFrame, col: number): void {
  const p = headPt(h, -h.Rf * 0.72, h.Ru * 1.02, 0);
  paint(ctx, circleShape(p.x, p.y - 1, 6.6), col, { k: 1.6, h: 1.1 });
  paint(ctx, circleShape(p.x - 1.2, p.y - 2.4, 2.4), mix(col, 0xffffff, 0.16), {
    flat: true,
    outline: false,
  });
}

function paintPuffs(ctx: Ctx, h: HeadFrame, col: number, front: boolean): void {
  for (const side of [1, -1]) {
    const p = headPt(h, -h.Rf * 0.42, h.Ru * 0.98, side * h.Rl * 0.5);
    if (p.z > 0 !== front) continue;
    paint(ctx, circleShape(p.x, p.y, 6.8), col, { k: 1.8, h: 1.3 });
  }
}

/** The cap and the extras that sit in front of the head. */
export function paintHairFront(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, swing: number): void {
  const def = HAIR_DEFS[spec.hair];
  if (!def) return;
  const col = hairColor(spec, def);
  const backView = h.v.sa < -0.2;
  if (backView) {
    if (def.extra === 'panel') paint(ctx, panel(h, h.Ru + 15), col, { k: 2, h: 1.4 });
    if (def.extra === 'bobpanel') paint(ctx, panel(h, h.Ru * 0.45), col, { k: 2, h: 1.4 });
  }
  paintCap(ctx, h, {
    elev: elevBy(def.front, def.side, def.back),
    infl: def.infl,
    color: col,
    jaw: spec.jaw,
    bumps: def.bumps,
    bumpAmp: def.bumpAmp,
    strands: def.strands,
  });
  if (
    (def.extra === 'ponytail' || def.extra === 'braid' || def.extra === 'highpony') &&
    !tailBehind(h)
  ) {
    paintTail(ctx, h, col, swing, def.extra === 'braid', def.extra === 'highpony');
  }
  if (def.extra === 'bun' && bunZ(h) > 0) paintBun(ctx, h, col);
  if (def.extra === 'puffs') paintPuffs(ctx, h, col, true);
  if (spec.hair === 'sidepart') {
    // the parting: a curved line sweeping from the crown to the brow
    const a = headPt(h, h.Rf * 0.62, h.Ru * 0.9, -h.Rl * 0.18);
    const b = headPt(h, h.Rf * 0.92, h.Ru * 0.4, -h.Rl * 0.3);
    if (a.z > -2 && b.z > -2) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo((a.x + b.x) / 2 + 1.5, (a.y + b.y) / 2 - 1, b.x, b.y);
      ctx.strokeStyle = 'rgba(33,26,30,0.7)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    }
  }
}
