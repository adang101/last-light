/**
 * The head of a human figure: skin, ears and the face (eyes, brows, nose, mouth, cheeks, facial hair, age
 * lines). All drawing is in head-local space (origin at the skull centre, the head's tilt already applied).
 *
 * The face is laid out symmetrically on the head surface (`HeadFrame.surf`), so it turns as one: both eyes,
 * the nose and the mouth keep their spacing and foreshorten together. Colonists turn at most a little away
 * from the camera, so the face always reads, the way the dwellers of a cartoon shelter game look out at you.
 *
 * Fallout Shelter-style features on a tall oval head: small solid black dot eyes, short brows, a nose drawn
 * as one hooked line, and a simple mouth (a line, or an open grin with teeth).
 */
import type { Ctx, Pt, Shape } from './geom';
import {
  INK,
  circleShape,
  ellipseShape,
  fillFlat,
  lightOf,
  mix,
  paint,
  polyShape,
  shadeOf,
  strokeLine,
} from './geom';
import { WHITE_TEETH } from './palette';
import type { HeadFrame } from './rig';
import type { ChibiSpec, Mood } from './types';

const EYE_LAT = 5.4;
const EYE_UP = -1.4;
const BROW_UP = 3;
const NOSE_UP = -7.2;
const MOUTH_UP = -12.6;

export function headShape(h: HeadFrame, infl = 1): Shape {
  return polyShape(h.outline(infl), 0.5);
}

/** Skin of the head. Returns the head silhouette for clipping. */
export function paintHeadBase(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): Shape {
  const shape = headShape(h);
  paint(ctx, shape, spec.skin, { k: 2.2, h: 1.6, warm: true, lw: 1.35 });
  return shape;
}

/** Ears at the sides of the head: `behind` draws the ears that sit behind the head silhouette. */
export function paintEars(
  ctx: Ctx,
  h: HeadFrame,
  spec: ChibiSpec,
  layer: 'behind' | 'front',
): void {
  for (const side of [1, -1] as const) {
    const p = h.P({ f: -1.5, u: -3, l: side * (h.Rl - 0.5) });
    const toward = side * h.v.ca; // > 0: the ear's side faces the camera
    const front = toward > 0.5;
    if ((layer === 'front') !== front) continue;
    if (toward < -0.6) continue; // hidden behind the head
    const squash = front ? 0.65 : Math.max(0.55, 1 - Math.abs(h.v.sa) * 0.1);
    const rx = 3.9 * squash;
    const ear = polyShape(
      [
        { x: p.x - rx * 0.7, y: p.y - 5 },
        { x: p.x + rx * 0.8, y: p.y - 4.4 },
        { x: p.x + rx, y: p.y + 0.4 },
        { x: p.x + rx * 0.4, y: p.y + 4.8 },
        { x: p.x - rx * 0.8, y: p.y + 3.6 },
        { x: p.x - rx, y: p.y - 0.6 },
      ],
      0.8,
    );
    paint(ctx, ear, spec.skin, { k: 1, h: 0.8, warm: true });
    // inner fold
    const sx = front ? 0 : -Math.sign(p.x) * 0.6;
    strokeLine(
      ctx,
      [
        { x: p.x + sx - rx * 0.2, y: p.y - 2 },
        { x: p.x + sx + rx * 0.25, y: p.y },
        { x: p.x + sx - rx * 0.1, y: p.y + 2 },
      ],
      shadeOf(spec.skin, true),
      0.8,
      { smooth: true, clip: ear },
    );
  }
}

interface FaceOpts {
  blink?: boolean;
  gaze?: number;
}

/** Brow, lid and mouth shapes per mood. */
interface MoodLook {
  /** Brow raise at the inner and outer ends (rig units, up positive). */
  browIn: number;
  browOut: number;
  /** Upper lid drop over the eye, 0 open .. 1 closed. */
  lid: number;
  /** Lower lid raise (a smile pushes it up), 0 .. 1. */
  lower: number;
  /** Mouth corner lift (up positive) and opening. */
  curve: number;
  open: number;
  teeth: boolean;
}

const MOODS: Readonly<Record<Mood, MoodLook>> = {
  neutral: { browIn: 0.5, browOut: 0.2, lid: 0.06, lower: 0.3, curve: 2.2, open: 1.3, teeth: true },
  happy: { browIn: 0.8, browOut: 0.5, lid: 0.05, lower: 0.45, curve: 2.6, open: 2.6, teeth: true },
  tired: { browIn: -0.2, browOut: -0.8, lid: 0.55, lower: 0.1, curve: -0.4, open: 0, teeth: false },
  angry: {
    browIn: -2.2,
    browOut: 0.6,
    lid: 0.25,
    lower: 0.15,
    curve: -1.2,
    open: 1.4,
    teeth: true,
  },
  focused: { browIn: -0.9, browOut: 0, lid: 0.3, lower: 0.1, curve: 0.4, open: 0, teeth: false },
  sad: { browIn: 1.6, browOut: -0.6, lid: 0.3, lower: 0, curve: -1.6, open: 0, teeth: false },
  hurt: { browIn: 1.2, browOut: -0.8, lid: 0.85, lower: 0.3, curve: -1.6, open: 1.2, teeth: true },
};

/** A face point with its foreshortening (cosine of the surface towards the camera, clamped). */
function fp(h: HeadFrame, lat: number, up: number): Pt & { k: number; z: number } {
  const s = h.surf(lat, up);
  return { x: s.x, y: s.y, z: s.z, k: Math.max(0.25, Math.min(1, s.nz * 1.15)) };
}

function paintEye(
  ctx: Ctx,
  h: HeadFrame,
  spec: ChibiSpec,
  side: 1 | -1,
  m: MoodLook,
  o: FaceOpts,
): void {
  const c = fp(h, side * EYE_LAT, EYE_UP);
  if (c.k <= 0.3) return;
  // Fallout Shelter eyes: small solid black ovals, set wide
  const style = spec.eyes;
  const rx = (style === 'wide' ? 1.7 : style === 'narrow' ? 1.3 : 1.5) * c.k;
  const ry = style === 'wide' ? 2.4 : style === 'narrow' ? 1.8 : 2.15;
  const gx = (o.gaze ?? 0.4) * 0.35 * Math.sign(h.v.ca || 1);
  const hurtShut = m === MOODS.hurt && side === -1;
  if (o.blink || hurtShut || m.lid >= 0.95) {
    strokeLine(
      ctx,
      [
        { x: c.x - 1.8 * c.k, y: c.y + 0.2 },
        { x: c.x, y: c.y + (hurtShut ? -0.6 : 0.7) },
        { x: c.x + 1.8 * c.k, y: c.y + 0.2 },
      ],
      INK,
      0.95,
      { smooth: true },
    );
    return;
  }
  const dot = ellipseShape(c.x + gx, c.y, rx, ry);
  fillFlat(ctx, dot, 0x14100f);
  if (m.lid > 0.4) {
    // heavy lids: skin over the top of the dot and a lid line
    const ly = c.y - ry + ry * 2 * (m.lid - 0.2);
    ctx.save();
    ctx.beginPath();
    dot(ctx, 0, 0);
    ctx.clip();
    fillFlat(ctx, ellipseShape(c.x, ly - ry * 2, rx * 3, ry * 2), spec.skin);
    ctx.restore();
    strokeLine(
      ctx,
      [
        { x: c.x - 2 * c.k, y: ly },
        { x: c.x + 2 * c.k, y: ly },
      ],
      INK,
      0.8,
    );
  }
}

function paintBrow(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, side: 1 | -1, m: MoodLook): void {
  const inner = fp(h, side * 3, BROW_UP + m.browIn);
  const mid = fp(h, side * 5.6, BROW_UP + 0.6 + (m.browIn + m.browOut) * 0.45);
  const outer = fp(h, side * 8, BROW_UP + 0.1 + m.browOut);
  if (mid.k <= 0.3) return;
  const w = spec.brows === 'bushy' ? 1.9 : spec.brows === 'thick' ? 1.5 : 1.05;
  const col =
    spec.age === 'old' ? mix(spec.hairColor, 0xd8d4cc, 0.5) : mix(spec.hairColor, INK, 0.35);
  strokeLine(ctx, [inner, mid, outer], col, w * Math.max(0.6, mid.k), { smooth: true });
}

function paintNose(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, head: Shape): void {
  // a rounded cartoon nose: a soft shadow under it, the bulb of the tip outlined on the side turned away
  // from the camera and curling into the nostril, a highlight on the tip
  const top = h.surf(0, NOSE_UP + 4.2);
  const tipS = h.surf(0, NOSE_UP);
  if (tipS.nz < 0.1) return;
  const dir = h.v.ca >= 0 ? 1 : -1;
  const len = spec.nose === 'long' ? 3.2 : spec.nose === 'round' ? 2.6 : 2.1;
  const w = spec.nose === 'round' ? 2.4 : 1.9;
  const tip = { x: tipS.x + dir * len, y: tipS.y + 0.6 };
  const shade = shadeOf(spec.skin, true);
  fillFlat(ctx, ellipseShape(tip.x - dir * w * 0.7, tip.y + 2.1, w * 1.5, 1.1), shade, head, 0.55);
  fillFlat(ctx, ellipseShape(tip.x - dir * w * 1.3, tip.y - 0.4, w * 0.9, 1.9), shade, head, 0.3);
  strokeLine(
    ctx,
    [
      { x: top.x + dir * 0.7, y: top.y },
      { x: tip.x - dir * 0.1, y: tip.y - 2 },
      { x: tip.x + dir * 0.2, y: tip.y },
      { x: tip.x - dir * w * 0.6, y: tip.y + 1.3 },
      { x: tip.x - dir * w * 1.5, y: tip.y + 0.9 },
      { x: tip.x - dir * w * 1.9, y: tip.y + 0.1 },
    ],
    mix(INK, spec.skin, 0.2),
    0.85,
    { smooth: true },
  );
  fillFlat(
    ctx,
    ellipseShape(tip.x - dir * w * 0.7, tip.y - 0.8, 0.8, 0.55),
    lightOf(spec.skin),
    head,
    0.8,
  );
}

function paintMouth(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, m: MoodLook): void {
  const w = spec.jaw === 'square' ? 5.8 : 5.2;
  const l = fp(h, -w, MOUTH_UP + m.curve * 0.5);
  const r = fp(h, w, MOUTH_UP + m.curve * 0.5);
  const c = fp(h, 0, MOUTH_UP - m.curve * 0.45);
  if (c.k < 0.25) return;
  const lip = mix(INK, 0x8a2a2a, 0.35);
  if (m.open > 0.2) {
    // an open mouth: a dark D shape, teeth on top
    const bot = { x: c.x, y: c.y + m.open * (m.curve > 0 ? 1.3 : 0.8) };
    const pts = [l, { x: c.x, y: c.y - (m.curve > 0 ? 0.6 : 0.2) }, r, bot];
    const shape = polyShape(pts, 0.75);
    paint(ctx, shape, 0x5a1c24, { flat: true, lw: 0.75 });
    if (m.teeth) {
      ctx.save();
      ctx.beginPath();
      shape(ctx, 0, 0);
      ctx.clip();
      const ty = m.curve > 0 ? c.y - 1 : c.y - 0.2;
      fillFlat(ctx, ellipseShape(c.x, ty, Math.abs(r.x - l.x) * 0.55, 1.7), WHITE_TEETH);
      if (m.curve > 0 && m.open > 2)
        fillFlat(ctx, ellipseShape(c.x, bot.y + 0.6, Math.abs(r.x - l.x) * 0.22, 0.9), 0xd2575f);
      ctx.restore();
    }
  } else {
    // a closed mouth: one confident line
    strokeLine(ctx, [l, c, r], lip, 1.05, { smooth: true });
  }
  // tucked in at the corners when it smiles, a lower lip below it and a small crease above the chin
  const shade = shadeOf(spec.skin, true);
  if (m.curve > 0.8) {
    // the corners dimple in a little
    for (const [p, sgn] of [
      [l, -1],
      [r, 1],
    ] as const) {
      if (p.k < 0.45) continue;
      strokeLine(
        ctx,
        [
          { x: p.x - sgn * 0.5, y: p.y - 0.9 },
          { x: p.x + sgn * 0.35, y: p.y - 0.3 },
        ],
        lip,
        0.55,
      );
    }
  }
  const lo = fp(h, 0, MOUTH_UP - 2.6 - Math.max(0, m.curve) * 0.3 - m.open * 1.1);
  if (lo.k > 0.4)
    strokeLine(
      ctx,
      [
        { x: lo.x - 1.6, y: lo.y },
        { x: lo.x, y: lo.y + 0.5 },
        { x: lo.x + 1.6, y: lo.y },
      ],
      shade,
      0.7,
      { smooth: true },
    );
}

function paintFacialHair(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, head: Shape): void {
  const fh = spec.facialHair;
  if (fh === 'none') return;
  const col = spec.age === 'old' ? mix(spec.hairColor, 0xd8d4cc, 0.55) : spec.hairColor;
  const ring = (ups: number[], lat: number): Pt[] => {
    const pts: Pt[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = -1 + (2 * i) / 10;
      const p = h.surf(t * lat, ups[0]! - Math.cos(t * Math.PI * 0.5) * (ups[0]! - ups[1]!));
      pts.push({ x: p.x, y: p.y });
    }
    return pts;
  };
  if (fh === 'stubble' || fh === 'beard') {
    // the jaw below a line from the ears round under the mouth
    const top = ring(fh === 'beard' ? [-3, -13.8] : [-5, -9], h.Rl * 0.98);
    const area = polyShape(
      [...top, { x: top[top.length - 1]!.x, y: 30 }, { x: top[0]!.x, y: 30 }],
      0.2,
    );
    ctx.save();
    ctx.beginPath();
    head(ctx, 0, 0);
    ctx.clip();
    if (fh === 'stubble') {
      fillFlat(ctx, area, mix(col, spec.skin, 0.25), undefined, 0.32);
    } else {
      paint(ctx, area, col, { k: 1.4, h: 1, outline: false });
    }
    ctx.restore();
    if (fh === 'beard') {
      // the beard sticks out a little below the chin
      const chin = h.surf(0, -h.chin + 2);
      // a squared-off beard ending in a point
      const x = chin.x;
      const y = chin.y;
      paint(
        ctx,
        polyShape(
          [
            { x: x - 8.6, y: y - 3 },
            { x: x - 7.8, y: y + 2 },
            { x: x - 4.6, y: y + 5 },
            { x: x - 1.6, y: y + 5.6 },
            { x, y: y + 7 },
            { x: x + 1.6, y: y + 5.6 },
            { x: x + 4.6, y: y + 5 },
            { x: x + 7.8, y: y + 2 },
            { x: x + 8.6, y: y - 3 },
          ],
          0.7,
        ),
        col,
        { k: 1.2, h: 0.8 },
      );
    }
  }
  if (fh === 'moustache' || fh === 'beard' || fh === 'goatee') {
    if (fh !== 'goatee') {
      const pts = [
        fp(h, -5.4, MOUTH_UP - 0.6),
        fp(h, -2.5, MOUTH_UP + 2.6),
        fp(h, 0, MOUTH_UP + 2.2),
        fp(h, 2.5, MOUTH_UP + 2.6),
        fp(h, 5.4, MOUTH_UP - 0.6),
        fp(h, 2, MOUTH_UP + 0.8),
        fp(h, -2, MOUTH_UP + 0.8),
      ];
      paint(ctx, polyShape(pts, 0.6), mix(col, INK, 0.08), { k: 0.7, h: 0.6, lw: 0.8 });
    }
    if (fh === 'goatee') {
      const pts = [
        fp(h, -2.6, MOUTH_UP - 1.8),
        fp(h, 2.6, MOUTH_UP - 1.8),
        fp(h, 1.6, -h.chin + 1),
        fp(h, -1.6, -h.chin + 1),
      ];
      paint(ctx, polyShape(pts, 0.6), col, { k: 0.7, h: 0.6, lw: 0.8, clip: head });
    }
  }
}

/** The whole face, on top of the head base (front views only; the back of the head has none). */
export function paintFace(
  ctx: Ctx,
  h: HeadFrame,
  spec: ChibiSpec,
  mood: Mood,
  o: FaceOpts,
  head: Shape,
): void {
  if (!h.facing) return;
  const m = MOODS[mood];
  ctx.save();
  ctx.beginPath();
  head(ctx, 0, 0);
  ctx.clip();
  if (spec.freckles) {
    for (const side of [1, -1] as const) {
      for (const [dx, dy] of [
        [5.8, -5.6],
        [7.2, -6.4],
        [8.4, -5.4],
        [6.6, -7.8],
      ] as const) {
        const p = fp(h, side * dx, dy);
        if (p.k > 0.35) fillFlat(ctx, circleShape(p.x, p.y, 0.45), mix(spec.skin, 0x5a2a14, 0.5));
      }
    }
  }
  if (spec.age === 'old') {
    for (const side of [1, -1] as const) {
      const e = fp(h, side * 8.4, EYE_UP - 0.4);
      if (e.k < 0.35) continue;
      strokeLine(
        ctx,
        [
          { x: e.x, y: e.y - 1 },
          { x: e.x + side * 1.2, y: e.y },
        ],
        shadeOf(spec.skin, true),
        0.6,
      );
      strokeLine(
        ctx,
        [
          { x: e.x, y: e.y + 1 },
          { x: e.x + side * 1.2, y: e.y + 0.4 },
        ],
        shadeOf(spec.skin, true),
        0.6,
      );
    }
    const f = fp(h, 0, 9);
    strokeLine(
      ctx,
      [
        { x: f.x - 4, y: f.y },
        { x: f.x, y: f.y - 0.5 },
        { x: f.x + 4, y: f.y },
      ],
      shadeOf(spec.skin, true),
      0.6,
      { smooth: true },
    );
  }
  // (fainter on darker skin, where it would read as a bruise)
  const lum =
    (0.3 * ((spec.skin >> 16) & 255) + 0.59 * ((spec.skin >> 8) & 255) + 0.11 * (spec.skin & 255)) /
    255;
  const blush = 0.17 * Math.max(0.15, Math.min(1, (lum - 0.3) / 0.35));
  // a warm flush on the cheeks, and smile creases from the nose round the mouth when the face smiles
  for (const side of [1, -1] as const) {
    const p = fp(h, side * 7.4, -7.6);
    if (p.k > 0.4)
      fillFlat(ctx, ellipseShape(p.x, p.y, 2.6 * p.k, 1.5), 0xe06a5a, undefined, blush);
  }
  if (MOODS[mood].curve > 2) {
    for (const side of [1, -1] as const) {
      const a = fp(h, side * 4.6, NOSE_UP - 1);
      const b = fp(h, side * 6.4, MOUTH_UP + 0.6);
      if (b.k > 0.5)
        strokeLine(ctx, [a, b], shadeOf(spec.skin, true), 0.6, { smooth: true, alpha: 0.7 });
    }
  }
  if (mood === 'tired') {
    for (const side of [1, -1] as const) {
      const e = fp(h, side * EYE_LAT, EYE_UP - 3.6);
      if (e.k > 0.35)
        fillFlat(ctx, ellipseShape(e.x, e.y, 2.3 * e.k, 0.8), 0x5a3a5a, undefined, 0.25);
    }
  }
  ctx.restore();

  // the mouth goes under any moustache or beard; bearded and moustached faces keep a closed smile unless delighted (a grin would poke out under the hair)
  const hidden = spec.facialHair === 'beard' || spec.facialHair === 'moustache';
  paintMouth(ctx, h, spec, hidden && m.open > 0 && m !== MOODS.happy ? { ...m, open: 0 } : m);
  paintFacialHair(ctx, h, spec, head);
  for (const side of [1, -1] as const) paintEye(ctx, h, spec, side, m, o);
  for (const side of [1, -1] as const) paintBrow(ctx, h, spec, side, m);
  paintNose(ctx, h, spec, head);
  if (mood === 'hurt') {
    // a sticking plaster on the forehead
    const p = fp(h, -5, 7.5);
    const b = polyShape([
      { x: p.x - 3.4, y: p.y - 0.4 },
      { x: p.x + 2.8, y: p.y - 2.4 },
      { x: p.x + 3.4, y: p.y - 0.2 },
      { x: p.x - 2.8, y: p.y + 1.8 },
    ]);
    paint(ctx, b, 0xe8d2b0, { flat: true, lw: 0.6, clip: head });
  }
}
