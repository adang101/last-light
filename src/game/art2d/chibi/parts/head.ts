/**
 * The head: silhouette, ears, and the face (eyes, brows, nose, mouth, facial hair). Everything is drawn in
 * head-local coordinates (origin = the head ellipsoid centre, already rotated by the caller).
 * Face features sit on the ellipsoid surface (`HeadFrame.surf`), so they squash and slide correctly in
 * every view and disappear when the head faces away.
 */
import type { Ctx, Pt, Shape } from '../geom';
import {
  INK,
  circleShape,
  clamp,
  css,
  ellipseShape,
  fillFlat,
  mix,
  paint,
  polyShape,
  shadeOf,
  strokeLine,
} from '../geom';
import { WHITE_TEETH } from '../palette';
import type { HeadFrame } from '../rig';
import type { ChibiSpec, JawShape, Mood } from '../types';

const sgnPow = (v: number, p: number): number => Math.sign(v) * Math.abs(v) ** p;

/** Screen half-width of the head at the current view. */
export function headHalfWidth(h: HeadFrame): number {
  return Math.hypot(h.Rf * h.v.ca, h.Rl * h.v.sa);
}

/** Head silhouette (optionally inflated or bumpy for hair volume). */
export function headShape(
  h: HeadFrame,
  jaw: JawShape,
  o: { infl?: number; inflY?: number; dy?: number; bumps?: number; bumpAmp?: number } = {},
): Shape {
  const infl = o.infl ?? 1;
  const inflY = o.inflY ?? infl;
  const W = headHalfWidth(h) * infl;
  const top = h.Ru * inflY;
  const low = (h.Ru + h.chin) * (jaw === 'pointed' ? 1.04 : 1) * inflY;
  const nUp = 2.35;
  const nLow = jaw === 'square' ? 2.7 : jaw === 'round' ? 2.2 : 2.3;
  const pts: Pt[] = [];
  const N = 56;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const cx = Math.cos(t);
    const sy = Math.sin(t);
    const n = sy < 0 ? nUp : nLow;
    let x = W * sgnPow(cx, 2 / n);
    const y = (sy < 0 ? top : low) * sgnPow(sy, 2 / n);
    if (sy > 0) {
      if (jaw === 'round') x *= 1 - 0.05 * sy * sy;
      else if (jaw === 'soft') x *= 1 - 0.12 * sy * sy;
      else if (jaw === 'pointed') x *= 1 - 0.3 * sy ** 1.8;
      else if (jaw === 'square') x *= 1 - 0.02 * sy;
    }
    let extra = 1;
    if (o.bumps) extra += (o.bumpAmp ?? 0.04) * Math.sin(t * o.bumps + 0.7);
    pts.push({ x: x * extra, y: y * extra + (o.dy ?? 0) });
  }
  return polyShape(pts, 0);
}

export function paintHeadBase(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): Shape {
  const shape = headShape(h, spec.jaw);
  paint(ctx, shape, spec.skin, { k: 2.4, h: 1.8, warm: true });
  return shape;
}

/** Ears: behind the head outline when seen from the front/back, on the face from the side. */
export function paintEars(
  ctx: Ctx,
  h: HeadFrame,
  spec: ChibiSpec,
  stage: 'behind' | 'front',
): void {
  for (const side of [1, -1]) {
    const p = h.surf(side * h.Rl * 0.99, -1.4);
    // z > 0: the ear is on the visible half
    const onFace = p.z > 3;
    if (p.z < -3) continue;
    if ((stage === 'front') !== onFace) continue;
    const rx = 2 + 1.4 * Math.abs(h.v.ca);
    const x = p.x + (onFace ? 0 : side * -h.v.sa * 1.2);
    paint(ctx, ellipseShape(x, p.y, rx, 3.3), spec.skin, { k: 0.9, h: 0.7, warm: true, lw: 1 });
    if (onFace)
      fillFlat(ctx, ellipseShape(x - 0.2, p.y + 0.3, rx * 0.45, 1.6), shadeOf(spec.skin, true));
  }
}

interface FaceLook {
  open: number;
  /** Lid slant: positive lowers the inner end (angry), negative raises it (sad). */
  slant: number;
  arc: boolean;
  closed: boolean;
  bags: number;
  browUp: number;
  browSlant: number;
  browArch: number;
  mouth: 'neutral' | 'happy' | 'tired' | 'angry' | 'focused' | 'sad' | 'hurt';
  blush: number;
}
const LOOKS: Readonly<Record<Mood, FaceLook>> = {
  neutral: {
    open: 0.86,
    slant: 0,
    arc: false,
    closed: false,
    bags: 0,
    browUp: 0,
    browSlant: 0.2,
    browArch: 0.6,
    mouth: 'neutral',
    blush: 0,
  },
  happy: {
    open: 1,
    slant: 0,
    arc: true,
    closed: false,
    bags: 0,
    browUp: 1.6,
    browSlant: 0,
    browArch: 1.2,
    mouth: 'happy',
    blush: 0.28,
  },
  tired: {
    open: 0.5,
    slant: -0.1,
    arc: false,
    closed: false,
    bags: 1,
    browUp: -0.4,
    browSlant: 1.5,
    browArch: 0.2,
    mouth: 'tired',
    blush: 0,
  },
  angry: {
    open: 0.7,
    slant: 0.5,
    arc: false,
    closed: false,
    bags: 0,
    browUp: -1.2,
    browSlant: -2.8,
    browArch: 0,
    mouth: 'angry',
    blush: 0,
  },
  focused: {
    open: 0.78,
    slant: 0.18,
    arc: false,
    closed: false,
    bags: 0,
    browUp: -0.6,
    browSlant: -1.1,
    browArch: 0.2,
    mouth: 'focused',
    blush: 0,
  },
  sad: {
    open: 0.8,
    slant: -0.4,
    arc: false,
    closed: false,
    bags: 0.5,
    browUp: 0.5,
    browSlant: 2.4,
    browArch: 0.4,
    mouth: 'sad',
    blush: 0,
  },
  hurt: {
    open: 0,
    slant: 0,
    arc: false,
    closed: true,
    bags: 0.4,
    browUp: 0,
    browSlant: 2.0,
    browArch: 0,
    mouth: 'hurt',
    blush: 0,
  },
};

const EYE_SIZE = {
  round: { rx: 4.8, ry: 5.6 },
  wide: { rx: 5.3, ry: 6.1 },
  narrow: { rx: 5, ry: 4.8 },
} as const;
const EYE_LAT = 6.9;
const EYE_UP = -1.6;

export function moodLook(m: Mood): FaceLook {
  return LOOKS[m];
}

function innerDir(h: HeadFrame, side: number): number {
  return Math.abs(h.v.sa) > 0.25 ? Math.sign(side * h.v.sa) : Math.sign(h.v.ca) || 1;
}

function paintEye(
  ctx: Ctx,
  h: HeadFrame,
  spec: ChibiSpec,
  side: number,
  mood: Mood,
  o: { blink: boolean; gaze: number },
): void {
  const look = LOOKS[mood];
  const p = h.surf(side * EYE_LAT, EYE_UP);
  if (p.nz < 0.06) return;
  const sz = EYE_SIZE[spec.eyes];
  const sx = clamp(p.nz * 1.15, 0.36, 1);
  const inner = innerDir(h, side);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(sx, 1);
  const closed = look.closed || o.blink;
  if (look.arc && !closed) {
    // happy: a bold upward arc
    ctx.beginPath();
    ctx.arc(0, 2.1, sz.rx * 0.95, Math.PI * 1.1, Math.PI * 1.9);
    ctx.lineWidth = 2.1 / Math.max(sx, 0.5);
    ctx.strokeStyle = css(INK);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (closed) {
    ctx.beginPath();
    ctx.moveTo(-sz.rx, 0.4);
    ctx.quadraticCurveTo(0, 2.4, sz.rx, 0.4);
    ctx.lineWidth = 1.7 / Math.max(sx, 0.5);
    ctx.strokeStyle = css(INK);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
    return;
  }
  const ry = sz.ry;
  const rx = sz.rx;
  const eye = ellipseShape(0, 0, rx, ry);
  // sclera
  ctx.beginPath();
  eye(ctx, 0, 0);
  ctx.fillStyle = css(0xf6f1e4);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  eye(ctx, 0, 0);
  ctx.clip();
  // iris, pupil, glint
  const gx =
    (o.gaze * 0.42 * rx * (Math.sign(h.v.ca) || 1) * (0.4 + 0.6 * Math.abs(h.v.ca))) /
    Math.max(sx, 0.5);
  const ir = ry * 0.68;
  ctx.fillStyle = css(spec.eyeColor);
  ctx.beginPath();
  ctx.arc(gx, 0.5, ir, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(INK);
  ctx.beginPath();
  ctx.arc(gx, 0.6, ir * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(0xffffff);
  ctx.beginPath();
  ctx.arc(gx - ir * 0.32, -ir * 0.3, ir * 0.27, 0, Math.PI * 2);
  ctx.fill();
  // upper lid: skin shade down to the lid line
  const lidY = -ry + 2 * ry * (1 - look.open);
  const slantDy = look.slant * rx;
  ctx.fillStyle = css(shadeOf(spec.skin, true));
  ctx.beginPath();
  ctx.moveTo(-rx - 1, -ry - 2);
  ctx.lineTo(rx + 1, -ry - 2);
  ctx.lineTo(rx + 1, lidY + slantDy * inner);
  ctx.lineTo(-rx - 1, lidY - slantDy * inner);
  ctx.closePath();
  ctx.fill();
  if (look.open < 0.99) {
    ctx.beginPath();
    ctx.moveTo(-rx - 1, lidY - slantDy * inner);
    ctx.lineTo(rx + 1, lidY + slantDy * inner);
    ctx.strokeStyle = css(INK);
    ctx.lineWidth = 1.5 / Math.max(sx, 0.5);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  eye(ctx, 0, 0);
  ctx.lineWidth = 1.25 / Math.max(sx, 0.5);
  ctx.strokeStyle = css(INK);
  ctx.stroke();
  if (look.bags > 0) {
    ctx.beginPath();
    ctx.arc(0, ry * 0.3, rx * 1.02, Math.PI * 0.15, Math.PI * 0.85);
    ctx.lineWidth = (0.9 + look.bags * 0.5) / Math.max(sx, 0.5);
    ctx.strokeStyle = css(mix(shadeOf(spec.skin, true), 0x40204a, 0.25), 0.8);
    ctx.stroke();
  }
  ctx.restore();
}

function paintBrow(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, side: number, mood: Mood): void {
  const look = LOOKS[mood];
  const p0 = h.surf(side * EYE_LAT, EYE_UP);
  if (p0.nz < 0.06) return;
  const thick = spec.brows === 'thin' ? 2.1 : spec.brows === 'thick' ? 2.9 : 3.5;
  const color = mix(spec.hairColor, INK, 0.5);
  const half = 5.6;
  const pts: Pt[] = [];
  const sz = EYE_SIZE[spec.eyes];
  const baseUp = EYE_UP + sz.ry + 2.1 + look.browUp;
  for (let i = 0; i <= 4; i++) {
    const t = i / 2 - 1; // -1 outer .. 1 inner
    const lat = side * (EYE_LAT - t * half * 0.9);
    const up = baseUp + t * (look.browSlant * 0.5 + 0.2) + (1 - t * t) * look.browArch;
    const s = h.surf(lat, up, 1.01);
    pts.push({ x: s.x, y: s.y });
  }
  strokeLine(ctx, pts, color, thick * (0.7 + 0.3 * clamp(p0.nz * 1.4, 0.4, 1)), { smooth: true });
}

function paintNose(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): void {
  if (h.v.sa < -0.3) return;
  const style = spec.nose;
  const r = style === 'button' ? 1.8 : style === 'round' ? 2.3 : 2.0;
  const up = style === 'long' ? -5.4 : -5.8;
  const infl = style === 'long' ? 1.16 : 1.11;
  const p = h.surf(0, up, infl);
  const prof = Math.abs(h.v.ca);
  const col = mix(spec.skin, 0xa04a40, 0.16);
  if (prof > 0.75) {
    const dir = Math.sign(h.v.ca) || 1;
    const rx = style === 'long' ? r + 1.3 : r;
    paint(ctx, ellipseShape(p.x + dir * 0.4, p.y, rx, r * 0.95), spec.skin, {
      k: 0.9,
      h: 0.7,
      warm: true,
      lw: 1,
    });
  } else {
    const w = clamp(0.5 + h.v.sa * 0.5, 0.5, 1);
    fillFlat(ctx, ellipseShape(p.x, p.y + 0.4, r * 0.95 * w, r * 0.62), col);
    fillFlat(
      ctx,
      ellipseShape(p.x - 0.5, p.y - 0.4, r * 0.4 * w, r * 0.28),
      mix(spec.skin, 0xffffff, 0.35),
    );
  }
}

function mouthCurve(
  h: HeadFrame,
  w: number,
  baseUp: number,
  fn: (p: number) => number,
  n = 7,
): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const p = (i / n) * 2 - 1;
    const s = h.surf(p * w * 1.14, baseUp + fn(p), 1.02);
    pts.push({ x: s.x, y: s.y });
  }
  return pts;
}

function paintMouth(ctx: Ctx, h: HeadFrame, mood: Mood): void {
  if (h.surf(0, -10).nz < 0.05) return;
  const look = LOOKS[mood];
  const base = -10.6;
  const mouthInk = mix(INK, 0x5a2430, 0.2);
  switch (look.mouth) {
    case 'happy': {
      const w = 4.9;
      const top = mouthCurve(h, w, base + 0.3, (p) => -0.5 * (1 - p * p) * 0 + 0.0);
      const bot = mouthCurve(h, w * 0.92, base + 0.3, (p) => -3.6 * (1 - p * p) - 0.1).reverse();
      const shape = polyShape([...top, ...bot], 0.6);
      ctx.save();
      ctx.beginPath();
      shape(ctx, 0, 0);
      ctx.fillStyle = css(mix(INK, 0x7a2a30, 0.45));
      ctx.fill();
      ctx.clip();
      const teeth = mouthCurve(h, w, base + 0.3, (p) => -1.5 * (1 - p * p) * 0.0);
      const teethB = mouthCurve(h, w, base + 0.3, (p) => -1.3 * (1 - p * p) - 0.1).reverse();
      fillFlat(ctx, polyShape([...teeth, ...teethB]), WHITE_TEETH);
      ctx.restore();
      ctx.beginPath();
      shape(ctx, 0, 0);
      ctx.lineWidth = 1.3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = css(INK);
      ctx.stroke();
      break;
    }
    case 'angry': {
      const w = 4.3;
      const top = mouthCurve(h, w, base - 0.2, (p) => 0.4 * (1 - p * p));
      const bot = mouthCurve(h, w * 0.78, base - 0.2, (p) => -3.2 + 1.2 * p * p).reverse();
      const shape = polyShape([...top, ...bot], 0.3);
      ctx.save();
      ctx.beginPath();
      shape(ctx, 0, 0);
      ctx.fillStyle = css(mix(INK, 0x7a2a30, 0.4));
      ctx.fill();
      ctx.clip();
      const tb = mouthCurve(h, w, base - 0.2, (p) => 0.4 * (1 - p * p) - 1.6);
      const tt = mouthCurve(h, w, base - 0.2, (p) => 0.4 * (1 - p * p)).reverse();
      fillFlat(ctx, polyShape([...tt, ...tb]), WHITE_TEETH);
      ctx.restore();
      ctx.beginPath();
      shape(ctx, 0, 0);
      ctx.lineWidth = 1.3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = css(INK);
      ctx.stroke();
      break;
    }
    case 'hurt': {
      const pts = mouthCurve(h, 2.4, base - 0.3, (p) => 0.7 * Math.sin(p * Math.PI * 1.5));
      strokeLine(ctx, pts, mouthInk, 1.9, { smooth: true });
      break;
    }
    case 'tired': {
      const pts = mouthCurve(h, 2.9, base - 0.7, (p) => 0.55 * (1 - p * p) - 0.2);
      strokeLine(ctx, pts, mouthInk, 2, { smooth: true });
      break;
    }
    case 'sad': {
      const pts = mouthCurve(h, 3.2, base - 0.8, (p) => 1.5 * (1 - p * p) - 0.5);
      strokeLine(ctx, pts, mouthInk, 2, { smooth: true });
      break;
    }
    case 'focused': {
      const pts = mouthCurve(h, 2.5, base - 0.4, (p) => 0.3 * p * p - 0.2 * p);
      strokeLine(ctx, pts, mouthInk, 2.1, { smooth: true });
      break;
    }
    default: {
      const pts = mouthCurve(h, 3.1, base - 0.3, (p) => -0.45 * (1 - p * p));
      strokeLine(ctx, pts, mouthInk, 2, { smooth: true });
    }
  }
}

function polyOnSurface(
  h: HeadFrame,
  pts: ReadonlyArray<readonly [number, number]>,
  infl = 1.01,
): Pt[] {
  const out: Pt[] = [];
  for (const [lat, up] of pts) {
    const s = h.surf(lat * 1.14, up, infl);
    if (s.nz > -0.05) out.push({ x: s.x, y: s.y });
  }
  return out;
}

/** Beard, moustache and stubble, in the hair colour. */
export function paintFacialHair(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, headClip: Shape): void {
  const fh = spec.facialHair;
  if (fh === 'none' || (h.v.sa < -0.2 && Math.abs(h.v.ca) < 0.3)) return;
  const col = spec.hairColor;
  const jaw: ReadonlyArray<readonly [number, number]> = [
    [-14.5, -5],
    [-15, -9.5],
    [-12, -15],
    [-6, -18.5],
    [0, -19.2],
    [6, -18.5],
    [12, -15],
    [15, -9.5],
    [14.5, -5],
  ];
  if (fh === 'stubble') {
    const inner: ReadonlyArray<readonly [number, number]> = [
      [13, -5],
      [8, -7.5],
      [4, -8.4],
      [0, -8.2],
      [-4, -8.4],
      [-8, -7.5],
      [-13, -5],
    ];
    const pts = polyOnSurface(h, [...jaw, ...inner]);
    if (pts.length > 2)
      fillFlat(ctx, polyShape(pts, 0.3), mix(col, spec.skin, 0.25), headClip, 0.5);
    return;
  }
  if (fh === 'beard' || fh === 'goatee') {
    const lat = fh === 'goatee' ? 0.4 : 1;
    const outer: Array<readonly [number, number]> = jaw.map(([l, u]) => [l * lat, u] as const);
    const inner: Array<readonly [number, number]> =
      fh === 'goatee'
        ? [
            [4, -13],
            [0, -12.4],
            [-4, -13],
          ]
        : [
            [13.5, -5.5],
            [9, -8.2],
            [5.5, -8],
            [3, -9],
            [0, -9.2],
            [-3, -9],
            [-5.5, -8],
            [-9, -8.2],
            [-13.5, -5.5],
          ];
    const pts = polyOnSurface(h, [...outer, ...inner]);
    if (pts.length > 2)
      paint(ctx, polyShape(pts, 0.5), col, { clip: headClip, outline: false, k: 1.4, h: 1 });
  }
  if (fh === 'moustache' || fh === 'beard') {
    const mus: ReadonlyArray<readonly [number, number]> = [
      [-5.6, -7.4],
      [-3, -6.2],
      [0, -7],
      [3, -6.2],
      [5.6, -7.4],
      [4.6, -9.4],
      [0, -8.6],
      [-4.6, -9.4],
    ];
    const pts = polyOnSurface(h, mus, 1.05);
    if (pts.length > 2) paint(ctx, polyShape(pts, 0.5), col, { outline: false, k: 0.8, h: 0.6 });
  }
}

/** Eyes, brows, nose, mouth, freckles, blush and age lines. `mood` is the effective mood. */
export function paintFace(
  ctx: Ctx,
  h: HeadFrame,
  spec: ChibiSpec,
  mood: Mood,
  o: { blink: boolean; gaze: number },
  headClip: Shape,
): void {
  if (h.v.sa < -0.35 && Math.abs(h.v.ca) < 0.2) return;
  const look = LOOKS[mood];
  paintFacialHair(ctx, h, spec, headClip);
  if (look.blush > 0) {
    for (const side of [1, -1]) {
      const p = h.surf(side * 12, -6.2);
      if (p.nz > 0.1)
        fillFlat(
          ctx,
          ellipseShape(p.x, p.y, 3.4 * clamp(p.nz * 1.2, 0.3, 1), 2.1),
          0xe0705a,
          headClip,
          look.blush,
        );
    }
  }
  if (spec.freckles) {
    for (const side of [1, -1]) {
      for (const [lat, up] of [
        [8.4, -5.4],
        [10.6, -4.6],
        [7, -6.8],
        [11, -7],
      ] as const) {
        const p = h.surf(side * lat * 1.14, up);
        if (p.nz > 0.2) fillFlat(ctx, circleShape(p.x, p.y, 0.55), mix(spec.skin, 0x6a3a22, 0.5));
      }
    }
  }
  paintEye(ctx, h, spec, 1, mood, o);
  paintEye(ctx, h, spec, -1, mood, o);
  if (spec.age === 'old') {
    for (const side of [1, -1]) {
      const p = h.surf(side * (EYE_LAT + 5.6), EYE_UP - 1.6);
      if (p.nz > 0.25) {
        strokeLine(
          ctx,
          [
            { x: p.x, y: p.y },
            { x: p.x + side * -h.v.sa * -1.6 + 1.2, y: p.y + 1.5 },
          ],
          shadeOf(spec.skin, true),
          0.8,
          { alpha: 0.8 },
        );
      }
      const q = h.surf(side * 7, -6.8);
      if (q.nz > 0.25) {
        strokeLine(
          ctx,
          [
            { x: q.x, y: q.y - 1 },
            { x: q.x + 0.4, y: q.y + 2.6 },
          ],
          shadeOf(spec.skin, true),
          0.8,
          { alpha: 0.7 },
        );
      }
    }
  }
  paintBrow(ctx, h, spec, 1, mood);
  paintBrow(ctx, h, spec, -1, mood);
  paintNose(ctx, h, spec);
  paintMouth(ctx, h, mood);
}
