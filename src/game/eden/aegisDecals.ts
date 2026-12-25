/**
 * 2D painters for the Aegis's answer on the war table and around it (M3d; bible: "Footprint and the Aegis
 * Alert", "Garrisons and the edge", "The shuttle run"): the Contested overlay, the counterattack warning
 * beacon, the Foundry's launch flare, the interception card's backdrop, effects and flat stand-ins, and the
 * UI icons (run orders, shuttle upgrades, the lock badge, the Alert tiers). Shared by the 3D bake and the
 * placeholder, like ./decals and ./missionDecals: a context with an identity transform, `s` px per nominal
 * px, the whole frame drawn, seeded noise only.
 *
 * Colour language: hostile red and hot amber for the Aegis's strikes (red is never on the terrain), teal and
 * violet for its machines, off-white line work with a dark under-stroke for the icons (flat, no glow), the
 * Alert tiers ramping teal -> violet -> red with a pip count, so no tier is told by colour alone.
 */
import { rng } from '../art/draw';
import { PALETTE } from '../ui/theme';
import {
  AEGIS_INK,
  CARD,
  DECAL,
  HEX_R,
  ICON,
  MODEL,
  SQUASH,
  edenKeys,
  type AlertTierGlyph,
  type InterceptOutcome,
} from './art';
import { EDGE_R, corner, css, hexPath } from './decals';
import { paintRegionPiece } from './regionDecals';
import type { RunOrder, ShuttleUpgradeId } from '../../shared/colony/types';

type Ctx = CanvasRenderingContext2D;
type P = [number, number];

export const AEGIS_DECAL_INK = {
  red: 0xff4a3a,
  amber: PALETTE.amber,
  teal: PALETTE.vaelTeal,
  violet: 0xa86cff,
  /** Icon line work. */
  ink: 0xe6e8ea,
  /** Icon under-stroke and backing. */
  dark: 0x070b10,
} as const;

function circle(g: Ctx, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
}

/** Run `draw` in plan space on the hex top of frame `f`: origin on the anchor, z squashed like the ground. */
function onGround(g: Ctx, s: number, f: { anchor: { x: number; y: number } }, draw: () => void) {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.translate(f.anchor.x, f.anchor.y);
  g.scale(1, SQUASH);
  draw();
  g.restore();
}

// --- contested ----------------------------------------------------------------------------------------------
/** Plan position of the contested badge: front-left of the rim, clear of a mission target's badge. */
export const CONTESTED_BADGE: P = [-HEX_R * 0.42, HEX_R * 0.5];

/** DECAL. A Contested hex: red wash, marching red/amber hazard rim, a jagged tear and a broken-shield badge. */
export function paintContested(g: Ctx, s: number, frame: number): void {
  const { red, amber } = AEGIS_DECAL_INK;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  // The wash: red, deepening towards the rim so the terrain still reads in the middle.
  hexPath(g, DECAL, EDGE_R);
  const wash = g.createRadialGradient(
    DECAL.anchor.x,
    DECAL.anchor.y,
    6,
    DECAL.anchor.x,
    DECAL.anchor.y,
    EDGE_R,
  );
  wash.addColorStop(0, css(red, 0.08));
  wash.addColorStop(1, css(red, 0.3));
  g.fillStyle = wash;
  g.fill();
  // The hazard rim: a dark bed, then alternating red and amber dashes that march with the frame.
  const period = 14;
  const off = (frame % 2) * (period / 2);
  hexPath(g, DECAL, EDGE_R - 1.5);
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(12,6,6,0.75)';
  g.lineWidth = 6.5;
  g.stroke();
  g.lineWidth = 4;
  g.setLineDash([period / 2, period / 2]);
  g.lineDashOffset = off;
  g.strokeStyle = css(red, 1);
  g.stroke();
  g.lineDashOffset = off + period / 2;
  g.strokeStyle = css(amber, 1);
  g.stroke();
  g.setLineDash([]);
  g.restore();
  // The tear: a jagged split across the hex, dark with hot edges.
  onGround(g, s, DECAL, () => {
    const pts: P[] = [
      [-40, -26],
      [-24, -14],
      [-18, -22],
      [-4, -6],
      [4, -12],
      [14, 6],
      [24, 2],
      [40, 22],
    ];
    const path = () => {
      g.beginPath();
      pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    };
    g.lineJoin = 'miter';
    g.lineCap = 'round';
    path();
    g.strokeStyle = css(red, 0.35);
    g.lineWidth = 7;
    g.stroke();
    path();
    g.strokeStyle = css(amber, 0.9);
    g.lineWidth = 3.2;
    g.stroke();
    path();
    g.strokeStyle = 'rgba(14,6,4,0.95)';
    g.lineWidth = 1.4;
    g.stroke();
    // The badge: a dark disc with a red rim and a cracked shield.
    g.save();
    g.translate(CONTESTED_BADGE[0], CONTESTED_BADGE[1]);
    circle(g, 0, 0, 13);
    g.fillStyle = css(red, 0.22);
    g.fill();
    circle(g, 0, 0, 10.5);
    g.fillStyle = 'rgba(16,8,8,0.9)';
    g.fill();
    g.strokeStyle = css(red, 1);
    g.lineWidth = 1.8;
    g.stroke();
    g.scale(1, 1 / SQUASH);
    g.scale(1, 0.85);
    g.beginPath();
    g.moveTo(0, -7);
    g.lineTo(6, -4.5);
    g.quadraticCurveTo(6, 3, 0, 7.5);
    g.quadraticCurveTo(-6, 3, -6, -4.5);
    g.closePath();
    g.fillStyle = css(amber, 1);
    g.fill();
    g.beginPath();
    g.moveTo(0.5, -7.5);
    g.lineTo(-1.5, -2);
    g.lineTo(2, 0.5);
    g.lineTo(-0.5, 8);
    g.strokeStyle = 'rgba(16,8,8,1)';
    g.lineWidth = 1.8;
    g.stroke();
    g.restore();
  });
}

// --- counterattack warning ------------------------------------------------------------------------------------
/** MODEL. Counterattack inbound: a red ground ring, four chevrons closing in, a column and a warning triangle. */
export function paintAttackWarning(g: Ctx, s: number): void {
  const ink = AEGIS_DECAL_INK.red;
  const { x: ax, y: ay } = MODEL.anchor;
  onGround(g, s, MODEL, () => {
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 44);
    glow.addColorStop(0, css(ink, 0.32));
    glow.addColorStop(1, css(ink, 0));
    g.fillStyle = glow;
    circle(g, 0, 0, 44);
    g.fill();
    circle(g, 0, 0, 40);
    g.strokeStyle = css(ink, 0.25);
    g.lineWidth = 7;
    g.stroke();
    g.strokeStyle = css(ink, 1);
    g.lineWidth = 2.4;
    g.stroke();
    circle(g, 0, 0, 22);
    g.strokeStyle = css(ink, 0.75);
    g.lineWidth = 1.4;
    g.stroke();
    // Chevrons on the diagonals, pointing in at the centre.
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      g.save();
      g.rotate(a);
      for (const r of [31, 39]) {
        g.beginPath();
        g.moveTo(r + 4, -6);
        g.lineTo(r - 3, 0);
        g.lineTo(r + 4, 6);
        g.strokeStyle = 'rgba(14,6,6,0.6)';
        g.lineWidth = 4.4;
        g.lineJoin = 'round';
        g.stroke();
        g.strokeStyle = css(r === 31 ? 0xffd2c8 : ink, 1);
        g.lineWidth = 2.2;
        g.stroke();
      }
      g.restore();
    }
  });
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const top = 34;
  const col = g.createLinearGradient(0, ay, 0, top);
  col.addColorStop(0, css(ink, 0.55));
  col.addColorStop(1, css(ink, 0.04));
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(ax - 6, ay);
  g.lineTo(ax - 2.5, top);
  g.lineTo(ax + 2.5, top);
  g.lineTo(ax + 6, ay);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,220,210,0.55)';
  g.fillRect(ax - 0.8, top, 1.6, ay - top);
  // The warning triangle: dark core, red rim, an exclamation mark.
  const cy = 22;
  const tri = (r: number) => {
    g.beginPath();
    g.moveTo(ax, cy - r);
    g.lineTo(ax + r * 1.05, cy + r * 0.72);
    g.lineTo(ax - r * 1.05, cy + r * 0.72);
    g.closePath();
  };
  tri(17);
  g.fillStyle = css(ink, 0.22);
  g.fill();
  tri(14);
  g.lineJoin = 'round';
  g.fillStyle = 'rgba(24,6,6,0.9)';
  g.fill();
  g.lineWidth = 2.6;
  g.strokeStyle = css(ink, 1);
  g.stroke();
  g.fillStyle = 'rgba(255,236,230,1)';
  g.fillRect(ax - 1.6, cy - 7, 3.2, 8.5);
  g.fillRect(ax - 1.6, cy + 3.6, 3.2, 3.2);
  g.restore();
}

// --- launch flare -------------------------------------------------------------------------------------------
/** MODEL. The origin cue over a Foundry: a red-violet launch column with rising rings and an upward chevron. */
export function paintAegisLaunch(g: Ctx, s: number): void {
  const { red, violet } = AEGIS_DECAL_INK;
  const { x: ax, y: ay } = MODEL.anchor;
  const base = ay - 44; // the crucible's mouth on the Foundry model
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const col = g.createLinearGradient(0, base, 0, 2);
  col.addColorStop(0, css(red, 0.75));
  col.addColorStop(0.5, css(violet, 0.4));
  col.addColorStop(1, css(violet, 0));
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(ax - 9, base);
  g.lineTo(ax - 3, 2);
  g.lineTo(ax + 3, 2);
  g.lineTo(ax + 9, base);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,214,206,0.7)';
  g.fillRect(ax - 1, 8, 2, base - 8);
  // Rings rising up the column, smaller and fainter as they climb.
  for (let i = 0; i < 3; i++) {
    const y = base - 14 - i * 16;
    const r = 16 - i * 3.5;
    g.beginPath();
    g.ellipse(ax, y, r, r * SQUASH * 0.6, 0, 0, Math.PI * 2);
    g.strokeStyle = css(i ? violet : red, 0.85 - i * 0.2);
    g.lineWidth = 2 - i * 0.4;
    g.stroke();
  }
  // An upward chevron at the top: the force has left.
  g.beginPath();
  g.moveTo(ax - 8, 16);
  g.lineTo(ax, 8);
  g.lineTo(ax + 8, 16);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(14,6,10,0.6)';
  g.lineWidth = 5;
  g.stroke();
  g.strokeStyle = css(0xffd2c8, 1);
  g.lineWidth = 2.4;
  g.stroke();
  g.restore();
  // A glow pooled on the ground round the Foundry.
  onGround(g, s, MODEL, () => {
    const glow = g.createRadialGradient(0, 0, 4, 0, 0, 46);
    glow.addColorStop(0, css(red, 0.28));
    glow.addColorStop(1, css(red, 0));
    g.fillStyle = glow;
    circle(g, 0, 0, 46);
    g.fill();
  });
}

// --- interception card ----------------------------------------------------------------------------------------
/** One actor on the card, in card px; angles in radians on screen (0: nose to the right, positive: down). */
export interface CardShuttle {
  x: number;
  y: number;
  /** Heading on screen. */
  heading: number;
  /** Length of the hull on the card, px. */
  len: number;
  state: 'flying' | 'damaged' | 'broken';
}
export interface CardDrone {
  x: number;
  y: number;
  heading: number;
  size: number;
}
export interface CardLayout {
  shuttle: CardShuttle;
  drones: CardDrone[];
  /** Teal bolts: from, to; `hit` ends in a flash. */
  bolts: { from: P; to: P; hit: boolean }[];
}

/** The composition of each card, shared by the 3D bake and the flat placeholder. */
export function interceptLayout(outcome: InterceptOutcome): CardLayout {
  if (outcome === 'evaded') {
    return {
      shuttle: { x: 188, y: 66, heading: 0.32, len: 84, state: 'flying' },
      drones: [
        { x: 58, y: 34, heading: 0.35, size: 20 },
        { x: 84, y: 82, heading: 0.05, size: 18 },
        { x: 30, y: 70, heading: 0.15, size: 14 },
      ],
      bolts: [
        { from: [72, 38], to: [214, 34], hit: false },
        { from: [98, 82], to: [250, 104], hit: false },
        { from: [42, 68], to: [150, 98], hit: false },
      ],
    };
  }
  if (outcome === 'damaged') {
    return {
      shuttle: { x: 170, y: 72, heading: 0.42, len: 82, state: 'damaged' },
      drones: [
        { x: 98, y: 30, heading: 0.45, size: 20 },
        { x: 84, y: 98, heading: -0.1, size: 19 },
        { x: 246, y: 34, heading: 2.6, size: 16 },
      ],
      bolts: [
        { from: [112, 36], to: [164, 62], hit: true },
        { from: [98, 96], to: [150, 80], hit: true },
        { from: [234, 40], to: [282, 8], hit: false },
      ],
    };
  }
  return {
    shuttle: { x: 156, y: 98, heading: 0.95, len: 80, state: 'broken' },
    drones: [
      { x: 92, y: 28, heading: 0.8, size: 20 },
      { x: 208, y: 26, heading: 2.2, size: 18 },
      { x: 54, y: 62, heading: 0.5, size: 15 },
    ],
    bolts: [{ from: [104, 38], to: [146, 86], hit: true }],
  };
}

/** Eden's limb across the lower card: a circle centred far below. */
const LIMB = { x: 190, y: 560, r: 470 };

/** CARD background: space, stars, Harrow's light from the upper left, Eden's limb with its atmosphere. */
export function paintCardBackground(g: Ctx, s: number, outcome: InterceptOutcome): void {
  const { w, h } = CARD;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#05080d');
  sky.addColorStop(1, '#0b1420');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  const r = rng(0x5ca7 + outcome.length * 31);
  for (let i = 0; i < 130; i++) {
    const x = r() * w;
    const y = r() * h * 0.8;
    const b = r();
    g.fillStyle = `rgba(${200 + b * 55},${210 + b * 45},255,${0.15 + b * 0.6})`;
    g.fillRect(x, y, b > 0.92 ? 1.6 : 1, b > 0.92 ? 1.6 : 1);
  }
  // Harrow's glare from the upper left.
  const sun = g.createRadialGradient(18, 10, 0, 18, 10, 120);
  sun.addColorStop(0, 'rgba(255,236,200,0.55)');
  sun.addColorStop(0.15, 'rgba(255,210,150,0.18)');
  sun.addColorStop(1, 'rgba(255,200,140,0)');
  g.fillStyle = sun;
  g.fillRect(0, 0, w, h);
  // Eden: olive land, slate sea and pale cloud bands, darker towards the night side on the right.
  g.save();
  circle(g, LIMB.x, LIMB.y, LIMB.r);
  g.clip();
  const land = g.createLinearGradient(0, 90, 0, h);
  land.addColorStop(0, '#5d6a58');
  land.addColorStop(1, '#2c3a3c');
  g.fillStyle = land;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = i % 3 ? 'rgba(52,72,76,0.55)' : 'rgba(92,100,70,0.5)';
    g.beginPath();
    g.ellipse(r() * w, 112 + r() * 50, 30 + r() * 40, 5 + r() * 6, -0.08, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 7; i++) {
    g.fillStyle = 'rgba(214,222,226,0.28)';
    g.beginPath();
    g.ellipse(r() * w, 104 + r() * 52, 26 + r() * 46, 2 + r() * 3, -0.1, 0, Math.PI * 2);
    g.fill();
  }
  const night = g.createLinearGradient(0, 0, w, 0);
  night.addColorStop(0, 'rgba(255,220,170,0.08)');
  night.addColorStop(0.6, 'rgba(0,0,0,0)');
  night.addColorStop(1, 'rgba(2,4,10,0.55)');
  g.fillStyle = night;
  g.fillRect(0, 0, w, h);
  g.restore();
  // The atmosphere: a thin bright rim and a soft haze above it.
  for (const [width, a] of [
    [14, 0.08],
    [6, 0.18],
    [2, 0.55],
  ] as const) {
    circle(g, LIMB.x, LIMB.y, LIMB.r + width / 2 - 1);
    g.strokeStyle = `rgba(150,206,236,${a})`;
    g.lineWidth = width;
    g.stroke();
  }
  // The mood: a cool wash when evaded, amber when damaged, red when shot down.
  const mood = outcome === 'evaded' ? 0x5cc8ff : outcome === 'damaged' ? 0xffb23e : 0xff4a3a;
  const wash = g.createLinearGradient(0, 0, w, h);
  wash.addColorStop(0, css(mood, 0));
  wash.addColorStop(1, css(mood, outcome === 'evaded' ? 0.06 : 0.12));
  g.fillStyle = wash;
  g.fillRect(0, 0, w, h);
  g.restore();
}

function puff(g: Ctx, x: number, y: number, r: number, color: string): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  circle(g, x, y, r);
  g.fill();
}

function flash(g: Ctx, x: number, y: number, r: number, hot: number): void {
  puff(g, x, y, r * 2.2, css(hot, 0.35));
  puff(g, x, y, r, 'rgba(255,246,226,0.95)');
  g.strokeStyle = 'rgba(255,240,220,0.9)';
  g.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
    g.lineTo(x + Math.cos(a) * r * 2.4, y + Math.sin(a) * r * 2.4);
    g.stroke();
  }
}

/** Point `d` px behind the shuttle's tail (towards its trail). */
function behind(sh: CardShuttle, d: number, side = 0): P {
  const c = Math.cos(sh.heading);
  const n = Math.sin(sh.heading);
  return [sh.x - c * d - n * side, sh.y - n * d + c * side];
}

/** Trails under the actors: the engine wake, smoke or the fire streak. */
export function paintCardUnder(g: Ctx, s: number, outcome: InterceptOutcome): void {
  const L = interceptLayout(outcome);
  const sh = L.shuttle;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.lineCap = 'round';
  if (sh.state !== 'broken') {
    // The engine wake: a long blue-white streak from the tail.
    for (const side of [-6, 6]) {
      const a = behind(sh, sh.len * 0.42, side);
      const b = behind(sh, sh.len * (outcome === 'evaded' ? 2.2 : 1.4), side * 1.6);
      const grad = g.createLinearGradient(a[0], a[1], b[0], b[1]);
      grad.addColorStop(0, 'rgba(210,236,255,0.9)');
      grad.addColorStop(1, 'rgba(120,190,255,0)');
      g.strokeStyle = grad;
      g.lineWidth = outcome === 'evaded' ? 4 : 3;
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.stroke();
    }
  }
  if (sh.state === 'damaged') {
    // Smoke from the hit engine, thickening behind.
    const r = rng(0xd4a);
    for (let i = 0; i < 12; i++) {
      const [x, y] = behind(sh, sh.len * (0.3 + i * 0.12), 8 + i * 1.5);
      puff(
        g,
        x + (r() - 0.5) * 4,
        y + (r() - 0.5) * 4,
        5 + i * 1.3,
        `rgba(70,66,64,${0.75 - i * 0.05})`,
      );
    }
  }
  if (sh.state === 'broken') {
    // The fire streak down from where it was hit, turning to smoke.
    const r = rng(0xf1e);
    for (let i = 0; i < 16; i++) {
      const [x, y] = behind(sh, 18 + i * 9, Math.sin(i * 0.7) * 3);
      const t = i / 16;
      puff(
        g,
        x + (r() - 0.5) * 5,
        y + (r() - 0.5) * 5,
        7 + i * 1.2,
        `rgba(60,52,50,${0.7 - t * 0.5})`,
      );
      if (i < 9) puff(g, x, y, 9 - i * 0.6, `rgba(255,${140 + i * 8},60,${0.85 - i * 0.08})`);
    }
  }
  g.restore();
}

/** Effects over the actors: drone bolts, hit flashes, chaff and sparks, the breaking fireball. */
export function paintCardOver(g: Ctx, s: number, outcome: InterceptOutcome): void {
  const L = interceptLayout(outcome);
  const sh = L.shuttle;
  const teal = AEGIS_DECAL_INK.teal;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.lineCap = 'round';
  for (const b of L.bolts) {
    // A bolt: a short bright head and a fading tail along its line.
    const [x0, y0] = b.from;
    const [x1, y1] = b.to;
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, css(teal, 0));
    grad.addColorStop(0.7, css(teal, 0.5));
    grad.addColorStop(1, css(0xd8fff8, 1));
    g.strokeStyle = css(teal, 0.25);
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x0 + (x1 - x0) * 0.4, y0 + (y1 - y0) * 0.4);
    g.lineTo(x1, y1);
    g.stroke();
    g.strokeStyle = grad;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    if (b.hit) flash(g, x1, y1, 3.5, outcome === 'shot_down' ? 0xff6a3a : 0xffb23e);
  }
  if (outcome === 'evaded') {
    // Chaff and flares shed behind the shuttle.
    const r = rng(0xc4a);
    for (let i = 0; i < 22; i++) {
      const [x, y] = behind(sh, 30 + r() * 60, (r() - 0.5) * 50);
      const big = r() > 0.75;
      g.fillStyle = big ? 'rgba(255,214,140,0.95)' : 'rgba(230,236,240,0.85)';
      g.save();
      g.translate(x, y);
      g.rotate(r() * 3);
      g.fillRect(-1.5, -0.6, big ? 3.4 : 2.4, big ? 1.6 : 1.1);
      g.restore();
      if (big) puff(g, x, y, 5, 'rgba(255,200,120,0.35)');
    }
  }
  if (sh.state === 'damaged') {
    const r = rng(0x5a2);
    for (let i = 0; i < 10; i++) {
      const [x, y] = behind(sh, 6 + r() * 20, 6 + r() * 8);
      g.strokeStyle = 'rgba(255,210,130,0.9)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - 3 - r() * 4, y + 2 + r() * 5);
      g.stroke();
    }
  }
  if (sh.state === 'broken') {
    // The fireball at the break, with debris thrown off.
    puff(g, sh.x - 6, sh.y - 4, 30, 'rgba(255,120,50,0.45)');
    puff(g, sh.x - 4, sh.y - 3, 15, 'rgba(255,190,90,0.85)');
    puff(g, sh.x - 3, sh.y - 2, 7, 'rgba(255,246,220,0.95)');
    const r = rng(0xdeb);
    for (let i = 0; i < 12; i++) {
      const a = r() * Math.PI * 2;
      const d = 16 + r() * 26;
      const x = sh.x + Math.cos(a) * d;
      const y = sh.y + Math.sin(a) * d * 0.8;
      g.fillStyle = r() > 0.5 ? 'rgba(60,64,70,1)' : 'rgba(255,160,80,0.95)';
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillRect(-1.5, -1, 3 + r() * 3, 2);
      g.restore();
    }
  }
  // A thin frame line, so the card's edge reads on any panel.
  g.strokeStyle = 'rgba(150,170,190,0.35)';
  g.lineWidth = 1;
  g.strokeRect(0.5, 0.5, CARD.w - 1, CARD.h - 1);
  g.restore();
}

/** Flat stand-ins for the shuttle and drones (the placeholder; the bake renders them in 3D). */
export function paintCardActorsFlat(g: Ctx, s: number, outcome: InterceptOutcome): void {
  const L = interceptLayout(outcome);
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  for (const d of L.drones) {
    g.save();
    g.translate(d.x, d.y);
    g.rotate(d.heading);
    const k = d.size / 20;
    g.fillStyle = '#9a84b4';
    g.beginPath();
    g.ellipse(0, 0, 10 * k, 4.5 * k, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c4b6d2';
    g.beginPath();
    g.moveTo(-4 * k, -3 * k);
    g.lineTo(-11 * k, -9 * k);
    g.lineTo(-7 * k, -2 * k);
    g.fill();
    g.fillStyle = css(AEGIS_DECAL_INK.teal, 1);
    circle(g, 7 * k, 0, 2 * k);
    g.fill();
    g.restore();
  }
  const sh = L.shuttle;
  const parts: [number, number][] =
    sh.state === 'broken'
      ? [
          [-1.2, -0.55],
          [1.2, 0.35],
        ]
      : [[0, 0]];
  for (const [side, twist] of parts) {
    g.save();
    g.translate(sh.x + side * 10, sh.y + side * 6);
    g.rotate(sh.heading + twist);
    const l = sh.len / 2;
    g.fillStyle = '#7a8694';
    g.beginPath();
    if (sh.state === 'broken' && side < 0) {
      g.moveTo(-l, -6);
      g.lineTo(0, -8);
      g.lineTo(-4, 0);
      g.lineTo(2, 6);
      g.lineTo(-l, 6);
    } else if (sh.state === 'broken') {
      g.moveTo(0, -8);
      g.lineTo(l * 0.6, -6);
      g.lineTo(l, 0);
      g.lineTo(l * 0.6, 6);
      g.lineTo(2, 6);
      g.lineTo(-3, 0);
    } else {
      g.moveTo(-l, -6);
      g.lineTo(l * 0.5, -8);
      g.lineTo(l, 0);
      g.lineTo(l * 0.5, 6);
      g.lineTo(-l, 6);
    }
    g.closePath();
    g.fill();
    g.fillStyle = '#c0622c';
    g.fillRect(-l * 0.6, -1, l, 2);
    g.restore();
  }
  g.restore();
}

// --- icons --------------------------------------------------------------------------------------------------
/** Stroke the current path as an icon line: a dark under-stroke, then the ink. */
function line(g: Ctx, width: number, color: number = AEGIS_DECAL_INK.ink): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = css(AEGIS_DECAL_INK.dark, 0.7);
  g.lineWidth = width + 2.2;
  g.stroke();
  g.strokeStyle = css(color, 1);
  g.lineWidth = width;
  g.stroke();
}

/** Fill the current path with an outline (dark rim, then the fill). */
function solid(g: Ctx, color: number, rim = 1.6): void {
  g.lineJoin = 'round';
  g.strokeStyle = css(AEGIS_DECAL_INK.dark, 0.75);
  g.lineWidth = rim * 2;
  g.stroke();
  g.fillStyle = css(color, 1);
  g.fill();
}

/** A shuttle seen from above, nose up-right (origin: its centre). */
function shuttleTop(g: Ctx, x: number, y: number, k: number, a = -Math.PI / 4): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(k, k);
  g.beginPath();
  g.moveTo(11, 0);
  g.lineTo(3, -3.5);
  g.lineTo(-2, -10);
  g.lineTo(-6, -10);
  g.lineTo(-5, -3.5);
  g.lineTo(-9, -3);
  g.lineTo(-9, 3);
  g.lineTo(-5, 3.5);
  g.lineTo(-6, 10);
  g.lineTo(-2, 10);
  g.lineTo(3, 3.5);
  g.closePath();
  solid(g, 0xb8c2cc, 1.2);
  g.beginPath();
  g.moveTo(8, 0);
  g.lineTo(3, -1.8);
  g.lineTo(3, 1.8);
  g.closePath();
  g.fillStyle = css(0x2a3a48, 1);
  g.fill();
  g.fillStyle = css(0xc0622c, 1);
  g.fillRect(-7, -0.8, 9, 1.6);
  g.restore();
}

const ORDER_ICONS: Record<RunOrder, (g: Ctx) => void> = {
  standard: (g) => {
    // On course: a dashed straight line behind the shuttle.
    g.setLineDash([3, 3.5]);
    g.beginPath();
    g.moveTo(8, 40);
    g.lineTo(22, 26);
    line(g, 2);
    g.setLineDash([]);
    shuttleTop(g, 28, 20, 1);
  },
  burn: (g) => {
    // Afterburner: a long flame plume and speed lines.
    g.beginPath();
    g.moveTo(24, 24);
    g.quadraticCurveTo(10, 32, 4, 44);
    g.quadraticCurveTo(14, 36, 21, 32);
    g.quadraticCurveTo(14, 40, 12, 44);
    g.quadraticCurveTo(22, 36, 28, 28);
    g.closePath();
    solid(g, PALETTE.amber, 1);
    g.beginPath();
    g.moveTo(24, 26);
    g.quadraticCurveTo(16, 33, 13, 38);
    g.quadraticCurveTo(20, 33, 26, 28);
    g.closePath();
    g.fillStyle = 'rgba(255,244,214,1)';
    g.fill();
    for (const [x, y] of [
      [34, 36],
      [38, 30],
    ] as const) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - 6, y + 6);
      line(g, 1.6);
    }
    shuttleTop(g, 30, 18, 1);
  },
  chaff: (g) => {
    // Chaff: a scatter of foil and two flares behind the shuttle.
    const r = rng(0xc4aff);
    for (let i = 0; i < 14; i++) {
      const a = Math.PI * 0.75 + (r() - 0.5) * 1.3;
      const d = 9 + r() * 18;
      const x = 24 + Math.cos(a) * d;
      const y = 24 + Math.sin(a) * d;
      g.save();
      g.translate(x, y);
      g.rotate(r() * 3);
      g.beginPath();
      g.rect(-2, -1, 4, 2);
      solid(g, AEGIS_DECAL_INK.ink, 0.6);
      g.restore();
    }
    for (const [x, y] of [
      [10, 30],
      [18, 40],
    ] as const) {
      circle(g, x, y, 3.4);
      solid(g, PALETTE.amber, 1);
      circle(g, x, y, 1.4);
      g.fillStyle = 'rgba(255,244,214,1)';
      g.fill();
    }
    shuttleTop(g, 32, 16, 0.95);
  },
  // Covering fire (M4c): the screens slice draws its own; until then it borrows the Chaff icon.
  covering: (g) => ORDER_ICONS.chaff(g),
};

const UPGRADE_ICON: Record<ShuttleUpgradeId, (g: Ctx) => void> = {
  armor_plating: (g) => {
    // Two overlapping riveted plates.
    g.beginPath();
    g.moveTo(9, 12);
    g.lineTo(31, 8);
    g.lineTo(33, 30);
    g.lineTo(11, 34);
    g.closePath();
    solid(g, 0x7a8694);
    g.beginPath();
    g.moveTo(16, 17);
    g.lineTo(39, 15);
    g.lineTo(40, 39);
    g.lineTo(17, 41);
    g.closePath();
    solid(g, 0xb8c2cc);
    g.beginPath();
    g.moveTo(19, 22);
    g.lineTo(37, 20.5);
    line(g, 1, 0x7a8694);
    for (const [x, y] of [
      [20, 19],
      [36, 17.5],
      [37, 37],
      [20.5, 38.5],
      [12, 15],
      [29, 11],
    ] as const) {
      circle(g, x, y, 1.3);
      g.fillStyle = css(0x2a3038, 1);
      g.fill();
    }
  },
  countermeasure_pods: (g) => {
    // A pod with three launch tubes, flares arcing out of them.
    g.beginPath();
    g.roundRect(6, 26, 22, 12, 5);
    solid(g, 0x7a8694);
    for (const x of [11, 17, 23]) {
      circle(g, x, 32, 2);
      g.fillStyle = css(0x2a3038, 1);
      g.fill();
    }
    for (const [x, y, cx, cy] of [
      [30, 10, 16, 14],
      [38, 16, 24, 14],
      [42, 26, 30, 20],
    ] as const) {
      g.beginPath();
      g.moveTo(20, 27);
      g.quadraticCurveTo(cx, cy, x, y);
      g.setLineDash([2.5, 2.5]);
      line(g, 1.4);
      g.setLineDash([]);
      circle(g, x, y, 3);
      solid(g, PALETTE.amber, 1);
    }
  },
  tail_turret: (g) => {
    // A domed turret with twin barrels and a muzzle flash.
    g.beginPath();
    g.moveTo(6, 38);
    g.lineTo(26, 38);
    g.lineTo(24, 34);
    g.lineTo(8, 34);
    g.closePath();
    solid(g, 0x7a8694);
    g.beginPath();
    g.arc(16, 34, 9, Math.PI, 0);
    g.closePath();
    solid(g, 0xb8c2cc);
    for (const dy of [-2.5, 2.5]) {
      g.beginPath();
      g.moveTo(20, 27 + dy);
      g.lineTo(36, 15 + dy);
      line(g, 2.2, 0xb8c2cc);
    }
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 ? 3 : 7;
      const x = 39 + Math.cos(a) * r;
      const y = 13 + Math.sin(a) * r;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
    solid(g, PALETTE.amber, 1);
  },
  escort_drone: (g) => {
    // A turned Aegis drone flying wing: a lens hull with a friendly blue eye, linked to the shuttle.
    shuttleTop(g, 15, 33, 0.75);
    g.beginPath();
    g.moveTo(20, 28);
    g.lineTo(28, 20);
    g.setLineDash([2, 2.5]);
    line(g, 1.2, PALETTE.squad);
    g.setLineDash([]);
    g.save();
    g.translate(34, 15);
    g.rotate(-Math.PI / 4);
    g.beginPath();
    g.ellipse(0, 0, 11, 5, 0, 0, Math.PI * 2);
    solid(g, 0xc4b6d2);
    g.beginPath();
    g.moveTo(-3, -4);
    g.lineTo(-10, -10);
    g.lineTo(-7, -3);
    g.closePath();
    solid(g, 0x9a84b4, 1);
    circle(g, 6, 0, 2.6);
    g.fillStyle = css(PALETTE.squad, 1);
    g.fill();
    g.restore();
  },
  baffled_hull: (g) => {
    // A hull section wrapped in baffle ribs, with its emission wave cut short.
    g.beginPath();
    g.moveTo(6, 30);
    g.lineTo(30, 24);
    g.lineTo(36, 30);
    g.lineTo(30, 36);
    g.lineTo(6, 36);
    g.closePath();
    solid(g, 0x7a8694);
    for (const x of [11, 17, 23]) {
      g.beginPath();
      g.moveTo(x, 28.5);
      g.lineTo(x + 2, 32.5);
      g.lineTo(x, 36);
      line(g, 1.4, 0x2a3038);
    }
    // The wave: three arcs, the outer ones dashed and fading (the signal dies at the hull).
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(22, 22, 6 + i * 6, -Math.PI * 0.85, -Math.PI * 0.15);
      if (i) g.setLineDash([2, 3]);
      line(g, 1.6, i ? 0x93a0aa : AEGIS_DECAL_INK.ink);
      g.setLineDash([]);
    }
    g.beginPath();
    g.moveTo(12, 6);
    g.lineTo(34, 16);
    line(g, 2, PALETTE.amber);
  },
  // M4f: the second shuttle's icon is the pixel one in every source.
  second_shuttle: () => undefined,
};

function onIcon(g: Ctx, s: number, draw: () => void): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  draw();
  g.restore();
}

/** ICON. A run order. */
export function paintRunOrderIcon(g: Ctx, s: number, order: RunOrder): void {
  onIcon(g, s, () => ORDER_ICONS[order](g));
}

/** ICON. A transport upgrade. */
export function paintUpgradeIcon(g: Ctx, s: number, id: ShuttleUpgradeId): void {
  if (paintRegionPiece(g, s, edenKeys.upgrade(id))) return;
  onIcon(g, s, () => UPGRADE_ICON[id](g));
}

/** ICON. A padlock in a dark disc, in the lower-right quarter (overlay on a locked upgrade). */
export function paintLockIcon(g: Ctx, s: number): void {
  onIcon(g, s, () => {
    const x = ICON.w - 12;
    const y = ICON.h - 12;
    circle(g, x, y, 10);
    g.fillStyle = 'rgba(7,11,16,0.92)';
    g.fill();
    g.strokeStyle = css(0x93a0aa, 1);
    g.lineWidth = 1.2;
    g.stroke();
    g.beginPath();
    g.arc(x, y - 2, 3.4, Math.PI, 0);
    line(g, 1.8, 0xc8d0d6);
    g.beginPath();
    g.roundRect(x - 5, y - 2, 10, 8, 1.5);
    g.fillStyle = css(0xc8d0d6, 1);
    g.fill();
    g.fillStyle = 'rgba(7,11,16,1)';
    g.fillRect(x - 0.8, y + 0.5, 1.6, 3);
  });
}

/** ICON. The Alert tier glyph: a hex, an Aegis eye opening tier by tier, and `tier` pips below. */
export function paintAlertTier(g: Ctx, s: number, tier: AlertTierGlyph): void {
  const ink = AEGIS_INK.tiers[tier - 1]!;
  onIcon(g, s, () => {
    const cx = ICON.anchor.x;
    const cy = 20;
    const R = 17;
    // The hex: dark core, tier-coloured rim (thicker from tier 4).
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const [x, y] = corner(k, R);
      // Pointy-top hex on screen (no ground squash: this is UI).
      if (k) g.lineTo(cx + y, cy - x);
      else g.moveTo(cx + y, cy - x);
    }
    g.closePath();
    g.fillStyle = 'rgba(7,11,16,0.92)';
    g.fill();
    g.strokeStyle = css(ink, 1);
    g.lineWidth = tier >= 4 ? 2.6 : 1.8;
    g.lineJoin = 'round';
    g.stroke();
    // The eye: open height grows with the tier (closed slit at Dormant).
    const open = [0, 3, 5.5, 7, 8.5][tier - 1]!;
    const W = 11;
    if (tier === 1) {
      g.beginPath();
      g.moveTo(cx - W, cy);
      g.quadraticCurveTo(cx, cy + 5, cx + W, cy);
      g.strokeStyle = css(ink, 1);
      g.lineWidth = 2;
      g.lineCap = 'round';
      g.stroke();
      for (const dx of [-6, 0, 6]) {
        g.beginPath();
        g.moveTo(cx + dx, cy + 2.4 - Math.abs(dx) * 0.12);
        g.lineTo(cx + dx * 1.15, cy + 5.5);
        g.lineWidth = 1.4;
        g.stroke();
      }
    } else {
      g.beginPath();
      g.moveTo(cx - W, cy);
      g.quadraticCurveTo(cx, cy - open * 2, cx + W, cy);
      g.quadraticCurveTo(cx, cy + open * 2, cx - W, cy);
      g.closePath();
      g.fillStyle = css(ink, 0.18);
      g.fill();
      g.strokeStyle = css(ink, 1);
      g.lineWidth = 1.8;
      g.stroke();
      const ir = Math.min(open * 0.75, 5.5);
      circle(g, cx, cy, ir);
      g.fillStyle = css(ink, 1);
      g.fill();
      circle(g, cx, cy, ir * 0.38);
      g.fillStyle = 'rgba(7,11,16,1)';
      g.fill();
      if (tier >= 4) {
        // Rays: the Aegis is looking for you (three at Mobilized, a full crown at Purge).
        const rays = tier === 5 ? 8 : 3;
        g.strokeStyle = css(ink, 1);
        g.lineWidth = 1.6;
        g.lineCap = 'round';
        for (let i = 0; i < rays; i++) {
          const a = tier === 5 ? (i / rays) * Math.PI * 2 : -Math.PI / 2 + (i - 1) * 0.55;
          const r0 = tier === 5 ? 12.5 : 10;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * (tier === 5 ? 0.9 : 1));
          g.lineTo(
            cx + Math.cos(a) * (r0 + 3),
            cy + Math.sin(a) * (r0 + 3) * (tier === 5 ? 0.9 : 1),
          );
          g.stroke();
        }
      }
    }
    // Pips: one per tier, lit up to the tier, of five.
    for (let i = 0; i < 5; i++) {
      const x = cx + (i - 2) * 7;
      const y = 43;
      g.beginPath();
      g.rect(x - 2.4, y - 2.4, 4.8, 4.8);
      if (i < tier) {
        g.fillStyle = css(ink, 1);
        g.fill();
      } else {
        g.strokeStyle = 'rgba(147,160,170,0.6)';
        g.lineWidth = 1;
        g.stroke();
      }
    }
  });
}
