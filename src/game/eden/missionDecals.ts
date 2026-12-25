/**
 * 2D painters for the missions on the war table (bible: "Squad deployment and mission resolution",
 * "Auto-resolve and manual play"): mission target decals, intel overlays, dashed route arms, the amber
 * battle beacon and the briefing mini-map's pod marks. Shared by the 3D bake and the placeholder, like the
 * painters in ./decals. Same conventions: a context with an identity transform, `s` px per nominal px, the
 * whole frame drawn. No randomness at all.
 *
 * Targets and routes are white (with a dark under-stroke for contrast on pale terrain) so the scene tints
 * them; intel is pale friendly blue, the beacon amber, pods hostile red.
 */
import type { MissionKind } from '../../shared/colony/types';
import { PALETTE } from '../ui/theme';
import { DECAL, GLYPH, HEX_R, MODEL, SQUASH, type IntelOverlay, type PodMark } from './art';
import { APOTHEM, EDGE_R, armPath, corner, css, edgeDir, hexPath, onFrame } from './decals';

type Ctx = CanvasRenderingContext2D;
type P = [number, number];

/** Overlay colours (see art.ts for the language). */
export const MISSION_INK = {
  /** Intel scanlines and brackets: the friendly side's pale blue. */
  intel: PALETTE.squadLight,
  /** Battle pending. */
  amber: PALETTE.amber,
  /** Hostile pods. */
  hostile: 0xff4a3a,
} as const;

/** Run `draw` in plan space on the hex top: origin on the decal anchor, z squashed like the ground. */
function onGround(g: Ctx, s: number, f: { anchor: { x: number; y: number } }, draw: () => void) {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.translate(f.anchor.x, f.anchor.y);
  g.scale(1, SQUASH);
  draw();
  g.restore();
}

/**
 * Stroke the current path three times: a dark contrast line, a soft white glow and the white core. Widths
 * are in plan px (the ground squash applies).
 */
function inked(g: Ctx, width: number, dash: number[] = [], dashOffset = 0): void {
  g.setLineDash(dash);
  g.lineDashOffset = dashOffset;
  g.lineCap = dash.length ? 'butt' : 'round';
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(6,10,14,0.55)';
  g.lineWidth = width + 2.6;
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.lineWidth = width + 4.5;
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.lineWidth = width;
  g.stroke();
  g.setLineDash([]);
}

function circle(g: Ctx, x: number, z: number, r: number): void {
  g.beginPath();
  g.arc(x, z, r, 0, Math.PI * 2);
}

// --- mission targets ----------------------------------------------------------------------------------------
/** Plan position of the emblem badge: the hex's front rim, clear of a model on the centre. */
const BADGE: P = [0, HEX_R * 0.6];
const BADGE_R = 11;

/** The dark badge disc with a white rim; `icon` draws inside it (origin on the badge centre). */
function badge(g: Ctx, icon: () => void): void {
  g.save();
  g.translate(BADGE[0], BADGE[1]);
  circle(g, 0, 0, BADGE_R + 3);
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.fill();
  circle(g, 0, 0, BADGE_R);
  g.fillStyle = 'rgba(8,13,18,0.82)';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.lineWidth = 1.8;
  g.stroke();
  // Icons stand up a little from the ground: undo part of the squash so they stay legible.
  g.scale(1, 1 / SQUASH);
  g.scale(1, 0.85);
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.fillStyle = 'rgba(255,255,255,1)';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  icon();
  g.restore();
}

function scoutTarget(g: Ctx): void {
  const R = EDGE_R * 0.8;
  // The sweep: a wedge fading behind its leading edge.
  for (let i = 0; i < 10; i++) {
    const a0 = -2.25 + i * 0.07;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, R, a0, a0 + 0.075);
    g.closePath();
    g.fillStyle = `rgba(255,255,255,${0.03 + i * 0.03})`;
    g.fill();
  }
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(Math.cos(-1.55) * R, Math.sin(-1.55) * R);
  inked(g, 1.6);
  // Range rings: a dotted outer ring and a faint inner one.
  circle(g, 0, 0, R);
  inked(g, 1.6, [2.5, 4.5]);
  circle(g, 0, 0, R * 0.5);
  g.strokeStyle = 'rgba(255,255,255,0.4)';
  g.lineWidth = 1;
  g.stroke();
  badge(g, () => {
    // An eye: two arcs and a pupil.
    g.beginPath();
    g.moveTo(-7, 0);
    g.quadraticCurveTo(0, -7, 7, 0);
    g.quadraticCurveTo(0, 7, -7, 0);
    g.closePath();
    g.stroke();
    circle(g, 0, 0, 2.6);
    g.fill();
  });
}

function gatherTarget(g: Ctx): void {
  const R = EDGE_R * 0.92;
  // Inward ticks at the six corners, like a loading zone, and a thin solid ring.
  for (let k = 0; k < 6; k++) {
    const [cx, cz] = corner(k, R);
    g.beginPath();
    g.moveTo(cx, cz);
    g.lineTo(cx * 0.78, cz * 0.78);
    inked(g, 2.4);
  }
  circle(g, 0, 0, R * 0.7);
  inked(g, 1.2, [9, 5]);
  badge(g, () => {
    // A crate: a box with a lid line and a cross strap.
    g.strokeRect(-6, -5, 12, 10);
    g.beginPath();
    g.moveTo(-6, -2);
    g.lineTo(6, -2);
    g.moveTo(-6, 5);
    g.lineTo(6, -2);
    g.moveTo(-6, -2);
    g.lineTo(6, 5);
    g.stroke();
  });
}

function captureTarget(g: Ctx): void {
  const R = HEX_R * 0.58;
  const L = R * 0.42;
  // Four node brackets boxing the site.
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    g.beginPath();
    g.moveTo(sx * R, sz * R - sz * L);
    g.lineTo(sx * R, sz * R);
    g.lineTo(sx * R - sx * L, sz * R);
    inked(g, 2.4);
  }
  // Link lines to small nodes at the left and right corners.
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.moveTo(sx * R, 0);
    g.lineTo(sx * EDGE_R * 0.9, 0);
    inked(g, 1.2);
    g.beginPath();
    const nx = sx * EDGE_R * 0.9;
    g.moveTo(nx, -4);
    g.lineTo(nx + 4, 0);
    g.lineTo(nx, 4);
    g.lineTo(nx - 4, 0);
    g.closePath();
    g.fillStyle = 'rgba(255,255,255,1)';
    g.fill();
  }
  badge(g, () => {
    // A node: a diamond with a hollow core and four spokes.
    g.beginPath();
    g.moveTo(0, -7);
    g.lineTo(7, 0);
    g.lineTo(0, 7);
    g.lineTo(-7, 0);
    g.closePath();
    g.stroke();
    circle(g, 0, 0, 2);
    g.fill();
  });
}

function assaultTarget(g: Ctx): void {
  const R = EDGE_R * 0.74;
  // A broken ring with four gaps and ticks that cross it.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.22;
    g.beginPath();
    g.arc(0, 0, R, a, a + Math.PI / 2 - 0.44);
    inked(g, 2.4);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const [ux, uz] = [Math.cos(a), Math.sin(a)];
    g.beginPath();
    g.moveTo(ux * R * 0.72, uz * R * 0.72);
    g.lineTo(ux * EDGE_R * 0.96, uz * EDGE_R * 0.96);
    inked(g, 2);
  }
  circle(g, 0, 0, R * 0.42);
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 1;
  g.stroke();
  badge(g, () => {
    // A crosshair.
    circle(g, 0, 0, 5.5);
    g.stroke();
    g.beginPath();
    for (const [x, y] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const) {
      g.moveTo(x * 3, y * 3);
      g.lineTo(x * 8.5, y * 8.5);
    }
    g.stroke();
  });
}

/** A Kindling recovery: a ring round the wreck with a plus in the badge (placeholder until the P7 wreck marker lands). */
function recoveryTarget(g: Ctx): void {
  g.beginPath();
  g.arc(0, 0, EDGE_R * 0.7, 0, Math.PI * 2);
  inked(g, 2.4);
  badge(g, () => {
    g.beginPath();
    g.moveTo(-6, 0);
    g.lineTo(6, 0);
    g.moveTo(0, -6);
    g.lineTo(0, 6);
    g.stroke();
  });
}

/** A pod pickup: a small ring (the pods are weaker than a wreck's beacon). */
function pickupTarget(g: Ctx): void {
  g.beginPath();
  g.arc(0, 0, EDGE_R * 0.45, 0, Math.PI * 2);
  inked(g, 1.8);
  badge(g, () => {
    circle(g, 0, 0, 3);
    g.fill();
  });
}

const TARGETS: Record<MissionKind, (g: Ctx) => void> = {
  scout: scoutTarget,
  gather: gatherTarget,
  capture: captureTarget,
  assault: assaultTarget,
  // M4e: a Sabotage's target reads like an Assault's until its own art lands.
  sabotage: assaultTarget,
  recovery: recoveryTarget,
  pickup: pickupTarget,
};

/** DECAL. A mission target, white for tinting. */
export function paintTarget(g: Ctx, s: number, kind: MissionKind): void {
  onGround(g, s, DECAL, () => TARGETS[kind](g));
}

// --- intel --------------------------------------------------------------------------------------------------
/** DECAL. Intel scanlines and corner marks in pale friendly blue. */
export function paintIntel(g: Ctx, s: number, level: IntelOverlay): void {
  const full = level === 'full';
  const ink = MISSION_INK.intel;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  hexPath(g, DECAL, EDGE_R - 1);
  g.fillStyle = css(ink, full ? 0.08 : 0.04);
  g.fill();
  g.save();
  g.clip();
  // Scanlines across the hex (screen rows), denser for full intel.
  const step = full ? 3 : 6;
  const top = DECAL.anchor.y - EDGE_R * SQUASH;
  for (let y = top; y < DECAL.anchor.y + EDGE_R * SQUASH; y += step) {
    const fade = 0.55 + 0.45 * Math.sin(((y - top) / (2 * EDGE_R * SQUASH)) * Math.PI);
    g.fillStyle = css(ink, (full ? 0.2 : 0.16) * fade);
    g.fillRect(0, y, DECAL.w, 1);
  }
  g.restore();
  // Corner brackets: two for partial (back-left, front-right), all six for full.
  const R = EDGE_R - 1;
  const ks = full ? [0, 1, 2, 3, 4, 5] : [0, 3];
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const k of ks) {
    const c = corner(k, R);
    const pts: P[] = [corner(k - 1, R), c, corner(k + 1, R)].map(([x, z], i) =>
      i === 1
        ? onFrame(DECAL, x, z)
        : onFrame(DECAL, c[0] + (x - c[0]) * 0.22, c[1] + (z - c[1]) * 0.22),
    );
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = 'rgba(6,10,14,0.5)';
    g.lineWidth = 3.6;
    g.stroke();
    g.strokeStyle = css(ink, 0.95);
    g.lineWidth = 1.8;
    g.stroke();
  }
  if (full) {
    // Data pips at the edge midpoints.
    for (let d = 0; d < 6; d++) {
      const [ux, uz] = edgeDir(d);
      const [x, y] = onFrame(DECAL, ux * (APOTHEM - 5), uz * (APOTHEM - 5));
      g.fillStyle = css(ink, 0.9);
      g.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
    }
  }
  g.restore();
}

// --- routes -------------------------------------------------------------------------------------------------
/** Dash period along an arm: four cells from the centre to the edge, a dash centred in each. */
const ROUTE_CELL = APOTHEM / 4;
const ROUTE_DASH = 7;

/** DECAL. A dashed route leg from the centre to edge `d`, white for tinting; dashes meet across edges. A strike lane's (M4h) are barbed. */
export function paintRouteArm(g: Ctx, s: number, d: number, strike = false): void {
  onGround(g, s, DECAL, () => {
    const pts = armPath(d, APOTHEM, 0);
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    const gap = ROUTE_CELL - ROUTE_DASH;
    // Start mid-gap, so every cell (and the edge between two hexes) has a dash centred in it.
    inked(g, 3.2, [ROUTE_DASH, gap], ROUTE_DASH + gap / 2);
    if (strike) {
      const [x1, z1] = pts[pts.length - 1]!;
      for (let i = 0; i < 4; i++) {
        const k = (i + 0.5) / 4;
        const n = 4.5 / APOTHEM;
        g.beginPath();
        g.moveTo(x1 * k - z1 * n, z1 * k + x1 * n);
        g.lineTo(x1 * k + z1 * n, z1 * k - x1 * n);
        inked(g, 2.6, [], 0);
      }
    }
    // The waypoint at the hex centre (identical in every arm, so overlaps are invisible).
    circle(g, 0, 0, 3.6);
    g.fillStyle = 'rgba(6,10,14,0.7)';
    g.fill();
    circle(g, 0, 0, 2.4);
    g.fillStyle = 'rgba(255,255,255,1)';
    g.fill();
  });
}

// --- battle beacon ------------------------------------------------------------------------------------------
/** MODEL. Battle pending: an amber ground ring, a light column and a warning diamond above the hex. */
export function paintBattleBeacon(g: Ctx, s: number): void {
  const ink = MISSION_INK.amber;
  const { x: ax, y: ay } = MODEL.anchor;
  onGround(g, s, MODEL, () => {
    circle(g, 0, 0, 38);
    g.strokeStyle = css(ink, 0.25);
    g.lineWidth = 7;
    g.stroke();
    g.strokeStyle = css(ink, 1);
    g.lineWidth = 2.4;
    g.stroke();
    circle(g, 0, 0, 27);
    g.setLineDash([5, 4]);
    g.strokeStyle = css(ink, 0.7);
    g.lineWidth = 1.4;
    g.stroke();
    g.setLineDash([]);
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 30);
    glow.addColorStop(0, css(ink, 0.35));
    glow.addColorStop(1, css(ink, 0));
    g.fillStyle = glow;
    circle(g, 0, 0, 30);
    g.fill();
  });
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  // The light column from the ring up to the diamond.
  const top = 30;
  const col = g.createLinearGradient(0, ay, 0, top);
  col.addColorStop(0, css(ink, 0.55));
  col.addColorStop(1, css(ink, 0.05));
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(ax - 7, ay);
  g.lineTo(ax - 3, top);
  g.lineTo(ax + 3, top);
  g.lineTo(ax + 7, ay);
  g.closePath();
  g.fill();
  g.fillStyle = css(0xffffff, 0.55);
  g.fillRect(ax - 0.8, top, 1.6, ay - top);
  // The warning diamond: dark core, amber rim, a bar and a dot.
  const dy = 20;
  const D = 13;
  g.beginPath();
  g.moveTo(ax, dy - D);
  g.lineTo(ax + D, dy);
  g.lineTo(ax, dy + D);
  g.lineTo(ax - D, dy);
  g.closePath();
  g.fillStyle = css(ink, 0.25);
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = css(ink, 0.25);
  g.stroke();
  g.fillStyle = 'rgba(22,14,4,0.88)';
  g.fill();
  g.lineWidth = 2.4;
  g.strokeStyle = css(ink, 1);
  g.stroke();
  g.fillStyle = css(ink, 1);
  g.fillRect(ax - 1.6, dy - 7, 3.2, 8.5);
  g.fillRect(ax - 1.6, dy + 3.5, 3.2, 3.2);
  g.restore();
}

// --- briefing pods ------------------------------------------------------------------------------------------
/** GLYPH. A pod on the briefing mini-map: hostile red, dashed and queried when only its count is known. */
export function paintPod(g: Ctx, s: number, mark: PodMark): void {
  const ink = MISSION_INK.hostile;
  const { x: cx, y: cy } = GLYPH.anchor;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (mark === 'known') {
    g.beginPath();
    g.moveTo(cx, cy - 12);
    g.lineTo(cx + 12, cy);
    g.lineTo(cx, cy + 12);
    g.lineTo(cx - 12, cy);
    g.closePath();
    g.fillStyle = 'rgba(8,10,14,0.85)';
    g.fill();
    g.beginPath();
    g.moveTo(cx, cy - 10);
    g.lineTo(cx + 10, cy);
    g.lineTo(cx, cy + 10);
    g.lineTo(cx - 10, cy);
    g.closePath();
    g.fillStyle = css(ink, 1);
    g.fill();
    g.fillStyle = 'rgba(255,236,230,0.95)';
    g.fillRect(cx - 2, cy - 2, 4, 4);
  } else {
    circle(g, cx, cy, 11);
    g.fillStyle = 'rgba(8,10,14,0.7)';
    g.fill();
    g.setLineDash([4, 3]);
    g.strokeStyle = css(ink, 0.95);
    g.lineWidth = 2;
    g.stroke();
    g.setLineDash([]);
    // A query mark: a hook and a dot.
    g.beginPath();
    g.arc(cx, cy - 2.5, 3.6, Math.PI * 1.05, Math.PI * 0.45);
    g.lineTo(cx, cy + 2.6);
    g.strokeStyle = css(ink, 1);
    g.lineWidth = 2;
    g.stroke();
    circle(g, cx, cy + 6, 1.3);
    g.fillStyle = css(ink, 1);
    g.fill();
  }
  g.restore();
}
