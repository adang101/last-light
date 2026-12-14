/**
 * Canvas 2D drawing primitives of the chibi kit: colour maths, path "shapes" and `paint`, which fills a
 * shape (or a union of shapes) with the kit's look: a dark outline, a flat fill, a soft stepped shade ramp
 * towards the lower right edge and a lighter highlight ramp towards the upper left (light from the upper left).
 * Pure Canvas 2D: works with HTMLCanvasElement and OffscreenCanvas contexts.
 */
export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface Pt {
  x: number;
  y: number;
}
export interface Pt3 extends Pt {
  z: number;
}
/** Adds sub-paths (no beginPath) to the context, offset by (dx, dy). */
export type Shape = (c: Ctx, dx: number, dy: number) => void;

/** The outline colour of every part. */
export const INK = 0x211a1e;
/** Outline half-width in rig units is `LW` (the stroke is drawn outside the fill). */
export const LW = 1.25;

export const css = (hex: number, a = 1): string => {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
};

export function mix(a: number, b: number, t: number): number {
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return (r << 16) | (g << 8) | bl;
}

/** The one shade of a colour: darker, nudged towards a cool violet (warm red for skin). */
export function shadeOf(c: number, warm = false): number {
  return mix(mix(0x000000, c, 0.7), warm ? 0x7a2e2e : 0x2c2646, warm ? 0.16 : 0.14);
}
/** The one highlight of a colour: lighter, nudged towards warm cream. */
export function lightOf(c: number): number {
  const lum = (0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;
  return mix(c, 0xfff1d6, 0.22 + (0.5 - Math.min(0.5, lum)) * 0.34);
}

const TAU = Math.PI * 2;
const BIG = 500;

export function circleShape(x: number, y: number, r: number): Shape {
  return (c, dx, dy) => {
    c.moveTo(x + dx + r, y + dy);
    c.arc(x + dx, y + dy, r, 0, TAU);
    c.closePath();
  };
}

export function ellipseShape(x: number, y: number, rx: number, ry: number, rot = 0): Shape {
  return (c, dx, dy) => {
    c.moveTo(x + dx + rx * Math.cos(rot), y + dy + rx * Math.sin(rot));
    c.ellipse(x + dx, y + dy, rx, ry, rot, 0, TAU);
    c.closePath();
  };
}

/** A closed polygon; `round` > 0 smooths it with a Catmull-Rom spline (about 1 = fully round corners). */
export function polyShape(pts: readonly Pt[], round = 0): Shape {
  return (c, dx, dy) => {
    const n = pts.length;
    if (n < 2) return;
    c.moveTo(pts[0]!.x + dx, pts[0]!.y + dy);
    if (round <= 0 || n < 3) {
      for (let i = 1; i < n; i++) c.lineTo(pts[i]!.x + dx, pts[i]!.y + dy);
    } else {
      const k = round / 6;
      for (let i = 0; i < n; i++) {
        const p0 = pts[(i + n - 1) % n]!;
        const p1 = pts[i]!;
        const p2 = pts[(i + 1) % n]!;
        const p3 = pts[(i + 2) % n]!;
        c.bezierCurveTo(
          p1.x + (p2.x - p0.x) * k + dx,
          p1.y + (p2.y - p0.y) * k + dy,
          p2.x - (p3.x - p1.x) * k + dx,
          p2.y - (p3.y - p1.y) * k + dy,
          p2.x + dx,
          p2.y + dy,
        );
      }
    }
    c.closePath();
  };
}

/** Round capsule between two circles (radii may differ). */
export function capsuleShape(a: Pt, b: Pt, r0: number, r1: number): Shape {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d < 1e-3 || d <= Math.abs(r0 - r1)) {
    const big = r0 >= r1 ? a : b;
    return circleShape(big.x, big.y, Math.max(r0, r1));
  }
  const phi = Math.atan2(b.y - a.y, b.x - a.x);
  const al = Math.acos((r0 - r1) / d);
  return (c, dx, dy) => {
    c.moveTo(a.x + dx + r0 * Math.cos(phi + al), a.y + dy + r0 * Math.sin(phi + al));
    c.arc(a.x + dx, a.y + dy, r0, phi + al, phi + TAU - al);
    c.lineTo(b.x + dx + r1 * Math.cos(phi - al), b.y + dy + r1 * Math.sin(phi - al));
    c.arc(b.x + dx, b.y + dy, r1, phi - al, phi + al);
    c.closePath();
  };
}

/**
 * An angular slab from a to b: straight tapering sides and chamfered ends (an elongated octagon), the
 * kit's limb and plate shape. `cut` is how much of each end corner is cut off (0 = square ends).
 */
export function slabShape(a: Pt, b: Pt, r0: number, r1: number, cut = 0.45): Shape {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let d = Math.hypot(dx, dy);
  if (d < 1e-3) {
    dx = 0;
    dy = 1;
    d = 1;
  }
  const ux = dx / d;
  const uy = dy / d;
  const nx = -uy;
  const ny = ux;
  const e0 = r0 * 0.38;
  const e1 = r1 * 0.38;
  const k0 = 1 - cut;
  const k1 = 1 - cut;
  return polyShape(
    [
      { x: a.x - ux * e0 + nx * r0 * k0, y: a.y - uy * e0 + ny * r0 * k0 },
      { x: a.x + nx * r0, y: a.y + ny * r0 },
      { x: b.x + nx * r1, y: b.y + ny * r1 },
      { x: b.x + ux * e1 + nx * r1 * k1, y: b.y + uy * e1 + ny * r1 * k1 },
      { x: b.x + ux * e1 - nx * r1 * k1, y: b.y + uy * e1 - ny * r1 * k1 },
      { x: b.x - nx * r1, y: b.y - ny * r1 },
      { x: a.x - nx * r0, y: a.y - ny * r0 },
      { x: a.x - ux * e0 - nx * r0 * k0, y: a.y - uy * e0 - ny * r0 * k0 },
    ],
    0,
  );
}

/**
 * A smooth tapering tube through `pts` with a radius per point (an anatomical limb: muscle swells, narrow
 * joints), with rounded ends. Smoothed with Catmull-Rom, so it reads as a drawn limb, not a capsule.
 */
export function tubeShape(pts: readonly Pt[], radii: readonly number[], capK = 0.75): Shape {
  const n = pts.length;
  if (n < 2) return circleShape(pts[0]?.x ?? 0, pts[0]?.y ?? 0, radii[0] ?? 1);
  const tan: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(n - 1, i + 1)]!;
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-4) {
      dx = 0;
      dy = 1;
    } else {
      dx /= d;
      dy /= d;
    }
    tan.push({ x: dx, y: dy });
  }
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const t = tan[i]!;
    const r = radii[i]!;
    left.push({ x: p.x - t.y * r, y: p.y + t.x * r });
    right.push({ x: p.x + t.y * r, y: p.y - t.x * r });
  }
  const cap = (p: Pt, t: Pt, r: number, sgn: number): Pt[] => {
    // three points round the end, bulging along the tangent
    const out: Pt[] = [];
    for (const a of [-0.55, 0, 0.55]) {
      const c = Math.cos(a * Math.PI * 0.5);
      const s = Math.sin(a * Math.PI * 0.5);
      // direction = tangent * sgn rotated by a
      const dx = (t.x * c - t.y * s) * sgn;
      const dy = (t.y * c + t.x * s) * sgn;
      out.push({ x: p.x + dx * r * capK, y: p.y + dy * r * capK });
    }
    return out;
  };
  const start = cap(pts[0]!, tan[0]!, radii[0]!, -1);
  const end = cap(pts[n - 1]!, tan[n - 1]!, radii[n - 1]!, 1);
  return polyShape([...left, ...end.reverse(), ...right.reverse(), ...start.reverse()], 1);
}

/** A regular polygon (n sides) centred at (x, y): the kit's angular stand-in for a small circle. */
export function ngonShape(x: number, y: number, r: number, n = 6, rot = 0, sy = 1): Shape {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    pts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * sy });
  }
  return polyShape(pts, 0);
}

/** Rounded rectangle centred at (x, y), rotated by `rot`. */
export function boxShape(x: number, y: number, w: number, h: number, r = 1, rot = 0): Shape {
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const rr = Math.min(r, w / 2, h / 2);
  const pts: Pt[] = [];
  const corner = (cx: number, cy: number, a0: number): void => {
    for (let i = 0; i <= 3; i++) {
      const a = a0 + (i / 3) * (Math.PI / 2);
      pts.push({ x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a) });
    }
  };
  const hw = w / 2;
  const hh = h / 2;
  corner(hw - rr, hh - rr, 0);
  corner(-hw + rr, hh - rr, Math.PI / 2);
  corner(-hw + rr, -hh + rr, Math.PI);
  corner(hw - rr, -hh + rr, Math.PI * 1.5);
  const rot2 = pts.map((p) => ({ x: x + p.x * cs - p.y * sn, y: y + p.x * sn + p.y * cs }));
  return polyShape(rot2, 0);
}

/** Open polyline path helper (not a closed Shape): moves to the first point and lines through the rest. */
export function tracePolyline(c: Ctx, pts: readonly Pt[]): void {
  if (pts.length === 0) return;
  c.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i]!.x, pts[i]!.y);
}

/** Smooth open curve through the points (Catmull-Rom). */
export function traceCurve(c: Ctx, pts: readonly Pt[]): void {
  const n = pts.length;
  if (n < 3) return tracePolyline(c, pts);
  c.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(n - 1, i + 2)]!;
    c.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6,
      p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6,
      p2.y - (p3.y - p1.y) / 6,
      p2.x,
      p2.y,
    );
  }
}

export interface PaintOpts {
  /** Dark outline (default true). */
  outline?: boolean;
  /** Outline half-width in rig units (default LW). */
  lw?: number;
  /** No shade or highlight. */
  flat?: boolean;
  /** Skin-like shade (warm). */
  warm?: boolean;
  /** Shade offset and highlight offset in rig units. */
  k?: number;
  h?: number;
  /** Everything (outline too) is clipped to this shape. */
  clip?: Shape;
  /** Outline colour (default INK). */
  ink?: number;
  /** Explicit shade / highlight colours. */
  shade?: number;
  hi?: number;
  /** Skip the highlight crescent. */
  noHi?: boolean;
}

/** Offsets (as multiples of the shade / highlight offset) and opacity of the soft shading steps. */
const SHADE_STEPS = [0.45, 0.9, 1.5, 2.3] as const;
const SHADE_ALPHA = 0.3;
const HI_STEPS = [0.5, 1.1] as const;
const HI_ALPHA = 0.45;

/**
 * Coloured scene lighting for `paint`: shadows lean towards a cool ambient tint, highlights towards a warm
 * key light, and a thin rim of sky light picks out the shadow-side edges. Off (null) by default.
 */
export interface SceneLight {
  /** Ambient (shadow) tint and how far shadows lean to it. */
  ambient: number;
  ambientK: number;
  /** Key light tint and how far highlights lean to it. */
  key: number;
  keyK: number;
  /** Rim light colour and opacity. */
  rim: number;
  rimAlpha: number;
}

let LIGHT: SceneLight | null = null;

/** Paints with a coloured scene light for the duration of `fn`. */
export function withLight(light: SceneLight, fn: () => void): void {
  const prev = LIGHT;
  LIGHT = light;
  try {
    fn();
  } finally {
    LIGHT = prev;
  }
}

function begin(c: Ctx, shapes: readonly Shape[], dx = 0, dy = 0): void {
  c.beginPath();
  for (const s of shapes) s(c, dx, dy);
}

/** Fill, shade, highlight and outline one shape or a union of shapes with the kit's look. */
export function paint(
  c: Ctx,
  shapes: Shape | readonly Shape[],
  base: number,
  o: PaintOpts = {},
): void {
  const list: readonly Shape[] = Array.isArray(shapes) ? shapes : [shapes as Shape];
  const lw = o.lw ?? LW;
  const k = o.k ?? 1.9;
  const lum = (0.3 * ((base >> 16) & 255) + 0.59 * ((base >> 8) & 255) + 0.11 * (base & 255)) / 255;
  const h = (o.h ?? 1.3) * (lum < 0.3 ? 1.9 : 1);
  c.save();
  if (o.clip) {
    begin(c, [o.clip]);
    c.clip();
  }
  c.lineJoin = 'miter';
  c.miterLimit = 2.2;
  c.lineCap = 'round';
  if (o.outline !== false) {
    c.strokeStyle = css(o.ink ?? INK);
    c.lineWidth = lw * 2;
    for (const s of list) {
      begin(c, [s]);
      c.stroke();
    }
  }
  c.fillStyle = css(base);
  for (const s of list) {
    begin(c, [s]);
    c.fill();
  }
  if (!o.flat) {
    const L = LIGHT;
    let shade = o.shade ?? shadeOf(base, o.warm);
    let hi = o.hi ?? lightOf(base);
    if (L) {
      shade = mix(shade, L.ambient, L.ambientK);
      hi = mix(hi, L.key, L.keyK);
    }
    // a soft, toon-shaded ramp: the shade builds up in steps towards the lower right edge (the form turning
    // away from the light), the highlight in fewer, lighter steps towards the upper left
    const band = (s: Shape, ox: number, oy: number, col: number, alpha: number): void => {
      c.save();
      begin(c, [s]);
      c.clip();
      c.beginPath();
      c.rect(-BIG, -BIG, BIG * 2, BIG * 2);
      s(c, ox, oy);
      c.clip('evenodd');
      c.globalAlpha = alpha;
      c.fillStyle = css(col);
      c.fillRect(-BIG, -BIG, BIG * 2, BIG * 2);
      c.restore();
    };
    for (const s of list) {
      for (const t of SHADE_STEPS) band(s, -k * t, -k * t * 0.85, shade, SHADE_ALPHA);
      if (!o.noHi) for (const t of HI_STEPS) band(s, h * t, h * t * 0.85, hi, HI_ALPHA);
      // the rim light: a thin edge on the shadow side, lit by the sky behind (big forms only: on every
      // pouch and buckle it reads as a coloured outline)
      if (L && L.rimAlpha > 0 && k >= 1.3) band(s, -1.3, -0.7, L.rim, L.rimAlpha);
    }
  }
  c.restore();
}

/** Flat fill (no outline, no shading) of shapes, optionally clipped. */
export function fillFlat(
  c: Ctx,
  shapes: Shape | readonly Shape[],
  color: number,
  clip?: Shape,
  alpha = 1,
): void {
  const list: readonly Shape[] = Array.isArray(shapes) ? shapes : [shapes as Shape];
  c.save();
  if (clip) {
    begin(c, [clip]);
    c.clip();
  }
  c.fillStyle = css(color, alpha);
  for (const s of list) {
    begin(c, [s]);
    c.fill();
  }
  c.restore();
}

/** Stroke an open polyline or curve: a thin dark outline under a coloured line. */
export function strokeLine(
  c: Ctx,
  pts: readonly Pt[],
  color: number,
  width: number,
  o: { outline?: boolean; smooth?: boolean; clip?: Shape; ink?: number; alpha?: number } = {},
): void {
  c.save();
  if (o.clip) {
    begin(c, [o.clip]);
    c.clip();
  }
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const trace = (): void => {
    c.beginPath();
    if (o.smooth) traceCurve(c, pts);
    else tracePolyline(c, pts);
  };
  if (o.outline) {
    trace();
    c.strokeStyle = css(o.ink ?? INK);
    c.lineWidth = width + LW * 2;
    c.stroke();
  }
  trace();
  c.strokeStyle = css(color, o.alpha ?? 1);
  c.lineWidth = width;
  c.stroke();
  c.restore();
}

export function hull(points: readonly Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt): number =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Pt[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0)
      lower.pop();
    lower.push(q);
  }
  const upper: Pt[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0)
      upper.pop();
    upper.push(q);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
