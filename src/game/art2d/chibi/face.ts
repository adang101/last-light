/**
 * The head of a human figure: skin, ears and the face (eyes, brows, nose, mouth, cheeks, facial hair, age
 * lines). All drawing is in head-local space (origin at the skull centre, the head's tilt already applied).
 *
 * The face is laid out symmetrically on the head surface (`HeadFrame.surf`), so it turns as one: both eyes,
 * the nose and the mouth keep their spacing and foreshorten together. Colonists turn at most a little away
 * from the camera, so the face always reads, the way the dwellers of a cartoon shelter game look out at you.
 *
 * Fallout Shelter-style features: tall oval eyes with a big iris and a catch light under a heavy upper lid,
 * chunky brows, a round nose with one nostril, a wide simple mouth.
 */
import type { Ctx, Pt, Shape } from './geom';
import {
  INK,
  circleShape,
  css,
  ellipseShape,
  fillFlat,
  mix,
  paint,
  polyShape,
  shadeOf,
  strokeLine,
} from './geom';
import { WHITE_TEETH } from './palette';
import type { HeadFrame } from './rig';
import type { ChibiSpec, Mood } from './types';

const EYE_LAT = 6.6;
const EYE_UP = -2.2;
const BROW_UP = 2.4;
const NOSE_UP = -6.6;
const MOUTH_UP = -11.6;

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
    const rx = 3.1 * squash;
    const ear = ellipseShape(p.x, p.y, rx, 4.2);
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
  neutral: { browIn: 0, browOut: 0, lid: 0.12, lower: 0, curve: 0.6, open: 0, teeth: false },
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
  focused: { browIn: -0.9, browOut: 0, lid: 0.3, lower: 0.1, curve: 0, open: 0, teeth: false },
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
  head: Shape,
): void {
  const c = fp(h, side * EYE_LAT, EYE_UP);
  if (c.k <= 0.3) return;
  const style = spec.eyes;
  const rx = (style === 'wide' ? 3.3 : 3.0) * c.k;
  const ry = style === 'narrow' ? 3.0 : style === 'wide' ? 3.9 : 3.6;
  const hurtShut = m === MOODS.hurt && side === -1;
  const closed = o.blink || hurtShut || m.lid >= 0.95;
  if (closed) {
    // a closed eye: a soft downward arc (or a squeezed chevron when hurt)
    const pts = hurtShut
      ? [
          { x: c.x - rx * 1.1, y: c.y - 1.2 },
          { x: c.x + rx * 0.4 * side, y: c.y + 0.2 },
          { x: c.x + rx * 1.1, y: c.y - 1.2 },
        ]
      : [
          { x: c.x - rx * 1.1, y: c.y },
          { x: c.x, y: c.y + 1.3 },
          { x: c.x + rx * 1.1, y: c.y },
        ];
    strokeLine(ctx, pts, INK, 1.1, { smooth: !hurtShut });
    return;
  }
  if (m === MOODS.happy) {
    // smiling eyes: an upward arc with the lower lid pushed up
    strokeLine(
      ctx,
      [
        { x: c.x - rx * 1.15, y: c.y + 0.9 },
        { x: c.x, y: c.y - 1.6 },
        { x: c.x + rx * 1.15, y: c.y + 0.9 },
      ],
      INK,
      1.3,
      { smooth: true },
    );
    return;
  }
  const eye = ellipseShape(c.x, c.y, rx, ry);
  fillFlat(ctx, eye, 0xfbf6ee, head);
  // iris and pupil, looking along the gaze (towards the facing direction)
  const gx = (o.gaze ?? 0.4) * 0.9 * Math.sign(h.v.ca || 1) * (1 - c.k * 0.3);
  const ir = Math.min(rx * 0.86, 2.45);
  const ix = c.x + gx + side * -0.15;
  const iy = c.y + 0.3;
  ctx.save();
  ctx.beginPath();
  eye(ctx, 0, 0);
  ctx.clip();
  fillFlat(ctx, ellipseShape(ix, iy, ir, ir * 1.12), spec.eyeColor);
  fillFlat(ctx, ellipseShape(ix, iy + 0.1, ir * 0.55, ir * 0.62), 0x120c0c);
  fillFlat(ctx, circleShape(ix - ir * 0.38, iy - ir * 0.42, ir * 0.36), 0xffffff);
  // upper lid (skin) over the eye
  if (m.lid > 0) {
    const ly = c.y - ry + ry * 2 * m.lid;
    fillFlat(ctx, ellipseShape(c.x, ly - ry * 1.4, rx * 1.6, ry * 1.4), spec.skin);
  }
  if (m.lower > 0) {
    const ly = c.y + ry - ry * 2 * m.lower * 0.6;
    fillFlat(ctx, ellipseShape(c.x, ly + ry * 1.3, rx * 1.6, ry * 1.3), spec.skin);
  }
  ctx.restore();
  // outline: a light rim all round, a heavy upper lid line with a flick at the outer corner
  ctx.save();
  ctx.strokeStyle = css(mix(INK, spec.skin, 0.35));
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  eye(ctx, 0, 0);
  ctx.stroke();
  ctx.restore();
  const lidY = c.y - ry + ry * 2 * m.lid;
  const outer = side * Math.sign(h.v.sa || 1);
  strokeLine(
    ctx,
    [
      { x: c.x - rx * 1.05, y: lidY + ry * 0.55 * (1 - m.lid) + 0.2 },
      { x: c.x, y: lidY - 0.15 },
      { x: c.x + rx * 1.05, y: lidY + ry * 0.55 * (1 - m.lid) + 0.2 },
      { x: c.x + (rx * 1.05 + 0.9) * outer, y: lidY + ry * 0.2 * (1 - m.lid) - 0.6 },
    ].slice(0, 3),
    INK,
    1.15,
    { smooth: true },
  );
}

function paintBrow(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, side: 1 | -1, m: MoodLook): void {
  const inner = fp(h, side * 2.4, BROW_UP + m.browIn);
  const mid = fp(h, side * 6.4, BROW_UP + 1.1 + (m.browIn + m.browOut) * 0.45);
  const outer = fp(h, side * 9.6, BROW_UP + 0.2 + m.browOut);
  if (mid.k <= 0.3) return;
  const w = spec.brows === 'bushy' ? 2.6 : spec.brows === 'thick' ? 2.1 : 1.35;
  const col =
    spec.age === 'old' ? mix(spec.hairColor, 0xd8d4cc, 0.5) : mix(spec.hairColor, INK, 0.25);
  strokeLine(ctx, [inner, mid, outer], col, w * Math.max(0.6, mid.k), { smooth: true });
}

function paintNose(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): void {
  const s = h.surf(0, NOSE_UP);
  if (s.nz < 0.1) return;
  const big = spec.nose === 'round' ? 1.25 : spec.nose === 'long' ? 1.05 : 0.9;
  const len = spec.nose === 'long' ? 3.4 : 2.4;
  // the tip sticks out of the face towards the head's facing direction
  const tip = { x: s.x + len * h.v.ca, y: s.y + 0.4 };
  const rx = 2.8 * big;
  const ry = (spec.nose === 'long' ? 2.8 : 2.3) * big;
  const nose = ellipseShape(tip.x, tip.y, rx, ry);
  // body of the nose: skin with a soft shade below; outline only on the lower and far side
  fillFlat(
    ctx,
    ellipseShape(tip.x + 0.3, tip.y + 0.9, rx, ry * 0.8),
    shadeOf(spec.skin, true),
    undefined,
    0.55,
  );
  fillFlat(ctx, nose, mix(spec.skin, 0xffe8d8, 0.08));
  const far = h.v.ca >= 0 ? 1 : -1;
  ctx.save();
  ctx.strokeStyle = css(mix(INK, spec.skin, 0.2));
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  // only the under-curve of the nose, a little longer on the far side
  const a0 = far > 0 ? Math.PI * 0.05 : Math.PI * 0.3;
  const a1 = far > 0 ? Math.PI * 0.7 : Math.PI * 0.95;
  ctx.ellipse(tip.x, tip.y, rx, ry, 0, a0, a1);
  ctx.stroke();
  ctx.restore();
  // nostril
  fillFlat(
    ctx,
    ellipseShape(tip.x - far * 0.6, tip.y + ry * 0.45, 0.75, 0.5),
    mix(INK, spec.skin, 0.3),
  );
  // a highlight on the tip
  fillFlat(ctx, circleShape(tip.x - 0.7, tip.y - 0.7, 0.7 * big), 0xfff4e6, undefined, 0.6);
}

function paintMouth(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, m: MoodLook): void {
  const w = spec.jaw === 'square' ? 5 : 4.4;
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
      fillFlat(ctx, ellipseShape(c.x, ty, Math.abs(r.x - l.x) * 0.5, 1.2), WHITE_TEETH);
      if (m.curve > 0)
        fillFlat(ctx, ellipseShape(c.x, bot.y + 0.4, Math.abs(r.x - l.x) * 0.3, 1.2), 0xd2575f);
      ctx.restore();
    }
    return;
  }
  // a closed mouth: one confident line, a short lower-lip shade
  strokeLine(ctx, [l, c, r], lip, 1.05, { smooth: true });
  const under = fp(h, 0, MOUTH_UP - 2.1);
  strokeLine(
    ctx,
    [
      { x: under.x - 1.4 * under.k, y: under.y },
      { x: under.x + 1.4 * under.k, y: under.y },
    ],
    shadeOf(spec.skin, true),
    0.8,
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
      paint(ctx, ellipseShape(chin.x, chin.y + 1.6, 7.5, 4.5), col, { k: 1.2, h: 0.8 });
      paint(ctx, ellipseShape(chin.x, chin.y - 0.4, 8.5, 3.5), col, {
        outline: false,
        k: 1,
        h: 0.7,
      });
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
  // cheeks
  for (const side of [1, -1] as const) {
    const ch = fp(h, side * 9.6, -7.6);
    if (ch.k < 0.35) continue;
    const a = mood === 'happy' ? 0.42 : spec.age === 'young' ? 0.26 : 0.16;
    fillFlat(ctx, ellipseShape(ch.x, ch.y, 2.6 * ch.k, 1.7), 0xe0706a, undefined, a);
  }
  if (spec.freckles) {
    for (const side of [1, -1] as const) {
      for (const [dx, dy] of [
        [7.2, -6],
        [8.8, -6.9],
        [10.2, -5.8],
        [8, -8.4],
      ] as const) {
        const p = fp(h, side * dx, dy);
        if (p.k > 0.35) fillFlat(ctx, circleShape(p.x, p.y, 0.45), mix(spec.skin, 0x5a2a14, 0.5));
      }
    }
  }
  if (spec.age === 'old') {
    for (const side of [1, -1] as const) {
      const e = fp(h, side * 10.2, EYE_UP - 0.4);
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
  if (mood === 'tired') {
    for (const side of [1, -1] as const) {
      const e = fp(h, side * EYE_LAT, EYE_UP - 3.6);
      if (e.k > 0.35)
        fillFlat(ctx, ellipseShape(e.x, e.y, 2.3 * e.k, 0.8), 0x5a3a5a, undefined, 0.25);
    }
  }
  ctx.restore();

  paintFacialHair(ctx, h, spec, head);
  for (const side of [1, -1] as const) paintEye(ctx, h, spec, side, m, o, head);
  for (const side of [1, -1] as const) paintBrow(ctx, h, spec, side, m);
  paintNose(ctx, h, spec);
  paintMouth(ctx, h, spec, m);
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
