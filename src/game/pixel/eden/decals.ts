/**
 * P4: the flat overlays on a hex top (DECAL frame, 64 x 56 art px, centred on (32, 28)): rivers and roads (arms
 * from the centre to an edge), borders and Aegis zones (edges and washes), the selection and hover rings, the
 * Signature pulse, mission targets, intel, routes, the Contested hazard and the salvage site. The white pieces
 * (pulse, target, route) are drawn in light greys over a dark rim so the scene's tint colours them and the rim
 * keeps them legible. Translucent washes are the palette's WASH entries. DOM-free.
 */
import type { MissionKind } from '../../../shared/colony/types';
import { PixelBuffer, outline } from '../buffer';
import { Sketch, ink, type Rows } from '../icons/ink';
import {
  ACCENT,
  ALERT,
  AMBER,
  ASPHALT,
  GHOST,
  IVORY,
  OUTLINE,
  PEARL,
  SOIL,
  TEAL,
  VIOLET,
  VISOR,
  WASH,
} from '../palette';
import { AF, R_TOP, SQ, WATER, corner, edgeDist, edgeNormal, hash, inHexPlan, tn } from './inks';

const D = AF.decal;
const AP = (R_TOP * Math.sqrt(3)) / 2;

/** Run `f` for every pixel of a decal frame with its plan offset from the hex centre. */
export function each(
  f: (x: number, y: number, px: number, py: number) => number | null,
): PixelBuffer {
  const b = new PixelBuffer(D.w, D.h);
  for (let y = 0; y < D.h; y++)
    for (let x = 0; x < D.w; x++) {
      const px = x + 0.5 - D.ax;
      const py = (y + 0.5 - D.ay) / SQ;
      const c = f(x, y, px, py);
      if (c !== null) b.set(x, y, c);
    }
  return b;
}

/** Plan distance from a point to the arm from the centre to the middle of edge `dir`, and how far along it is. */
function armDist(px: number, py: number, dir: number, reach = AP + 2): { d: number; s: number } {
  const n = edgeNormal(dir);
  const s = Math.max(0, Math.min(reach, px * n.x + py * n.y));
  return { d: Math.hypot(px - n.x * s, py - n.y * s), s };
}

/** A band along edge `dir`, `from` to `to` plan px inside the edge. */
export function edgeBand(px: number, py: number, dir: number, from: number, to: number): boolean {
  if (!inHexPlan(px, py, R_TOP + 0.5)) return false;
  const e = edgeDist(px, py, R_TOP);
  return e.dir === dir && e.d >= from && e.d < to;
}

// --- rivers and roads ------------------------------------------------------------------------------------------
export function riverArm(dir: number): PixelBuffer {
  return each((x, y, px, py) => {
    const pool = Math.hypot(px, py);
    const { d, s } = armDist(px, py, dir);
    if (!inHexPlan(px, py, R_TOP + 1)) return null;
    const w = 3 + Math.sin(s * 0.5 + dir) * 0.6;
    if (pool < 4.6 || d < w) {
      if (hash(x, y, dir) < 0.08 || (y + (x >> 2)) % 5 === 0) return tn(WATER, 4);
      return tn(WATER, d < w - 1.4 || pool < 3 ? 3 : 2);
    }
    if (d < w + 1.2 && s > 5) return tn(WATER, 1);
    return null;
  });
}

export function roadArm(dir: number): PixelBuffer {
  return each((_x, _y, px, py) => {
    if (!inHexPlan(px, py, R_TOP + 1)) return null;
    const { d, s } = armDist(px, py, dir);
    if (d < 1.6) return s > 3 && Math.floor(s / 3) % 2 === 0 ? tn(SOIL, 4) : tn(ASPHALT, 3);
    if (d < 3) return tn(ASPHALT, 2);
    if (d < 3.9 && s > 4) return tn(ASPHALT, 1);
    return null;
  });
}

export function roadHub(): PixelBuffer {
  return each((_x, _y, px, py) => {
    const r = Math.hypot(px, py);
    if (r < 3.4) return tn(ASPHALT, 3);
    if (r < 4.4) return tn(ASPHALT, 2);
    if (r < 5.2) return tn(ASPHALT, 1);
    return null;
  });
}

// --- borders, zones, rings -------------------------------------------------------------------------------------
export function borderEdge(dir: number): PixelBuffer {
  return each((_x, _y, px, py) => {
    if (edgeBand(px, py, dir, -0.5, 1.4)) return tn(ACCENT, 4);
    if (edgeBand(px, py, dir, 1.4, 2.6)) return tn(ACCENT, 2);
    return null;
  });
}

export const borderFill = (): PixelBuffer =>
  each((_x, _y, px, py) => (inHexPlan(px, py, R_TOP) ? (WASH[0] as number) : null));

export function zoneEdge(dir: number): PixelBuffer {
  return each((x, y, px, py) => {
    if (!edgeBand(px, py, dir, -0.5, 2.6)) return null;
    const e = edgeDist(px, py, R_TOP).d;
    // a dashed violet fence: lit dashes along the edge over a darker under-line
    if (e < 1.4) return (x + y) % 4 < 3 ? tn(VIOLET, 4) : tn(VIOLET, 2);
    return tn(VIOLET, 2);
  });
}

export const zoneFill = (): PixelBuffer =>
  each((x, y, px, py) => {
    if (!inHexPlan(px, py, R_TOP)) return null;
    return (((x + y) % 6) + 6) % 6 === 0 ? (WASH[2] as number) : (WASH[1] as number);
  });

export function selectRing(): PixelBuffer {
  return each((_x, _y, px, py) => {
    if (!inHexPlan(px, py, R_TOP + 1.5)) return null;
    const e = edgeDist(px, py, R_TOP).d;
    // corner brackets: the outer ring is brightest near the six corners
    const nearCorner = [0, 1, 2, 3, 4, 5].some((k) => {
      const c = corner(k, R_TOP);
      return Math.hypot(px - c.x, py - c.y) < 8;
    });
    if (e < 1.2) return tn(VISOR, nearCorner ? 4 : 3);
    if (e >= 3 && e < 4.2) return tn(VISOR, 2);
    return null;
  });
}

export function hoverRing(): PixelBuffer {
  return each((_x, _y, px, py) => {
    if (!inHexPlan(px, py, R_TOP + 1)) return null;
    return edgeDist(px, py, R_TOP).d < 1 ? tn(IVORY, 4) : null;
  });
}

export function pulseRing(): PixelBuffer {
  return each((_x, _y, px, py) => {
    const r = Math.hypot(px, py) / R_TOP;
    if (r > 0.74 && r < 0.82) return tn(IVORY, 5);
    if (r >= 0.7 && r <= 0.74) return tn(IVORY, 2);
    return null;
  });
}

// --- missions -------------------------------------------------------------------------------------------------
const EMBLEMS: Readonly<Record<string, Rows>> = {
  scout: [
    '...www...', //
    '.ww...ww.',
    'w..www..w',
    'w..wWw..w',
    'w..www..w',
    '.ww...ww.',
    '...www...',
  ],
  gather: [
    '.wwwwwww.', //
    'wwwwwwwww',
    'w#######w',
    'wwwwwwwww',
    'ww.www.ww',
    'wwwwwwwww',
    '.wwwwwww.',
  ],
  capture: [
    'ww.....ww', //
    'w...w...w',
    '...www...',
    '..wwWww..',
    '...www...',
    'w...w...w',
    'ww.....ww',
  ],
  assault: [
    '....w....', //
    '..wwwww..',
    '.w..w..w.',
    'wwww.wwww',
    '.w..w..w.',
    '..wwwww..',
    '....w....',
  ],
};

/** A mission's target: corner ticks round the hex and the kind's emblem at the front rim (white, for tinting). */
export function targetDecal(kind: MissionKind): PixelBuffer {
  const b = each((_x, _y, px, py) => {
    if (!inHexPlan(px, py, R_TOP + 1)) return null;
    const e = edgeDist(px, py, R_TOP).d;
    if (e > 1.3) return null;
    const near = [0, 1, 2, 3, 4, 5].some((k) => {
      const c = corner(k, R_TOP);
      return Math.hypot(px - c.x, py - c.y) < 6;
    });
    return near ? tn(IVORY, 5) : null;
  });
  const rows = EMBLEMS[kind] ?? EMBLEMS.scout!;
  const em = ink(new Sketch(rows[0]!.length, rows.length).put(rows), {
    legend: { w: [IVORY[2], IVORY[3], IVORY[4], IVORY[5], IVORY[5]] },
  });
  // a dark disc behind the emblem so it reads over any terrain
  const ex = D.ax - Math.floor(em.w / 2);
  const ey = D.ay + 13 - Math.floor(em.h / 2);
  for (let y = -2; y < em.h + 2; y++)
    for (let x = -2; x < em.w + 2; x++) {
      const dx = (x + 0.5 - em.w / 2) / (em.w / 2 + 2);
      const dy = (y + 0.5 - em.h / 2) / (em.h / 2 + 2);
      if (dx * dx + dy * dy <= 1) b.set(ex + x, ey + y, OUTLINE);
    }
  b.blit(em, ex, ey);
  return b;
}

export function intelDecal(level: 'partial' | 'full'): PixelBuffer {
  const step = level === 'full' ? 2 : 4;
  const b = each((_x, y, px, py) => {
    if (!inHexPlan(px, py, R_TOP - 1)) return null;
    return y % step === 0 ? (WASH[0] as number) : null;
  });
  const marks = level === 'full' ? [0, 1, 2, 3, 4, 5] : [5, 2];
  for (const k of marks) {
    const c = corner(k, R_TOP - 3);
    const prev = corner(k + 5, R_TOP - 3);
    const next = corner(k + 1, R_TOP - 3);
    for (const o of [prev, next])
      for (let i = 0; i <= 5; i++) {
        const t = i / 16;
        const x = Math.floor(D.ax + c.x + (o.x - c.x) * t);
        const y = Math.floor(D.ay + (c.y + (o.y - c.y) * t) * SQ);
        b.set(x, y, tn(ACCENT, 4));
      }
  }
  return b;
}

/** A dashed leg of a route, centre to edge `dir`: dashes measured from the edge so neighbours' dashes meet. */
export function routeArm(dir: number): PixelBuffer {
  const core = each((_x, _y, px, py) => {
    const n = edgeNormal(dir);
    const along = px * n.x + py * n.y;
    if (along < -1 || along > AP + 1.5) return null;
    const { d } = armDist(px, py, dir);
    if (d > 1.1) return null;
    const fromEdge = AP + 1.5 - along;
    return Math.floor(fromEdge / 4) % 2 === 0 ? tn(IVORY, 5) : null;
  });
  outline(core, OUTLINE);
  return core;
}

/** A leg of an Aegis strike lane, centre to edge `dir`: a chain of small crosses (white, for tinting). */
export function strikeArm(dir: number): PixelBuffer {
  const n = edgeNormal(dir);
  const b = new PixelBuffer(D.w, D.h);
  // measured from the edge like the route's dashes, so neighbours keep one beat
  for (let s = AP - 2.5; s > 0; s -= 7) {
    const x = Math.floor(D.ax + n.x * s);
    const y = Math.floor(D.ay + n.y * s * SQ);
    for (let k = -1; k <= 1; k++) {
      b.set(x + k, y + k, tn(IVORY, 5));
      b.set(x + k, y - k, tn(IVORY, 5));
    }
  }
  outline(b, OUTLINE);
  return b;
}

// --- the Aegis answers and salvage -----------------------------------------------------------------------------
const BROKEN_SHIELD: Rows = [
  '.rrrrrrr.', //
  'rRRr#rRRr',
  'rRr#.#rRr',
  'rRRr#rRRr',
  '.rRr#rRr.',
  '..rr#rr..',
  '...rrr...',
];

export function contestedDecal(frame: number): PixelBuffer {
  const b = each((_x, _y, px, py) => {
    if (!inHexPlan(px, py, R_TOP + 0.5)) return null;
    const e = edgeDist(px, py, R_TOP).d;
    if (e < 2) {
      // marching hazard dashes round the rim
      const a = Math.atan2(py, px);
      const seg = Math.floor(((a + Math.PI) * R_TOP) / 4 + frame);
      return seg % 2 === 0 ? tn(ALERT, 2) : tn(AMBER, 1);
    }
    return WASH[3] as number;
  });
  // a jagged tear across the hex
  let ty = D.ay - 4;
  for (let x = D.ax - 20; x <= D.ax + 18; x++) {
    if (hash(x, 1, 77) < 0.45) ty += hash(x, 2, 77) < 0.5 ? -1 : 1;
    ty = Math.max(D.ay - 9, Math.min(D.ay + 2, ty));
    b.set(x, ty, tn(ALERT, 0));
    b.set(x, ty + 1, tn(ALERT, 2));
    if (hash(x, 3, 77) < 0.3) b.set(x, ty - 1, tn(ALERT, 0));
  }
  const badge = ink(new Sketch(9, 7).put(BROKEN_SHIELD), { legend: { r: ALERT } });
  b.blit(badge, D.ax - 5, D.ay + 9);
  return b;
}

export function salvageSiteDecal(): PixelBuffer {
  const b = each((_x, _y, px, py) => {
    if (!inHexPlan(px, py, R_TOP - 0.5)) return null;
    const e = edgeDist(px, py, R_TOP).d;
    if (e >= 2 && e < 3.1) {
      const a = Math.atan2(py, px);
      return Math.floor(((a + Math.PI) * R_TOP) / 3) % 2 === 0 ? tn(PEARL, 4) : null;
    }
    return GHOST[2] as number;
  });
  const glint: Rows = ['.P.', 'PpP', '.t.'];
  for (const k of [3, 4, 5]) {
    const c = corner(k, R_TOP - 7);
    const g = ink(new Sketch(3, 3).put(glint), { legend: { p: PEARL, t: TEAL } });
    b.blit(g, Math.floor(D.ax + c.x) - 1, Math.floor(D.ay + c.y * SQ) - 2);
  }
  return b;
}
