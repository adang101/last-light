/**
 * Vault incident art (M3e), painted in Canvas 2D: fire, hull breach venting, power surge arcs, the Vigil lance
 * hit, the Wrecked room overlay, the Shield Array's charge lights, the warning marker, the responders and
 * injured badges, the incident icons and the Vigil overhead. Both colony art sources use these painters (the
 * 3D bake renders only the repair scaffold in 3D; see art3d/colony/repair.ts), so the placeholder and the bake
 * show the same effects.
 *
 * Colour language (bible: colour hierarchy): saturated light is reserved for fire, warning lights and alien
 * tech, so the effects pop off the restrained decks. Fire is red-orange-yellow, a breach is cold white frost
 * against the red emergency light, a surge is electric blue-white, the Vigil and its lance are Aegis
 * pearl-violet and teal. Markers are UI: hazard red and amber for the warning, squad blue for responders,
 * medic green for the injured (never a red cross).
 *
 * Every painter draws into a context already scaled to nominal px (zoom 1), its frame's top-left at (0, 0).
 */
import { PALETTE } from '../ui/theme';
import { glowDot, hash2, lin, rad, rgb, rng, tracePath, type Pt } from '../art/draw';
import {
  BAY_INSET,
  CELL_H,
  CELL_W,
  FIRE_FRAMES,
  ICON_INC,
  INJ,
  LANCE_H,
  LANCE_W,
  RESP_H,
  RESP_PLATE,
  RESP_W,
  ROOM_H,
  ROOM_PAD_TOP,
  ROOM_PAD_X,
  SHIELD_CAPACITORS,
  SLAB_H,
  VIGIL_H,
  VIGIL_W,
  WARN_H,
  WARN_PLATE,
  WARN_W,
  type IncidentIcon,
  type ShieldCharge,
} from './art';

import { paintDefenseKey } from './defenseArt';
import { paintSignalKey } from './signalArt';
import { paintGroundKey } from './groundArt';
import { paintRegionKey } from './regionArt';

type Ctx = CanvasRenderingContext2D;

/** The incident palette. */
export const FX = {
  flameDeep: 0xb8261a,
  flame: 0xff6a1c,
  flameHot: 0xffb42a,
  flameCore: 0xfff0b0,
  smoke: 0x2a2624,
  soot: 0x141210,
  frost: 0xdcefff,
  emergency: 0xff3a2a,
  arc: 0x8fe4ff,
  arcCore: 0xf4fdff,
  aegisTeal: 0x2fe0cc,
  aegisViolet: 0xa86cff,
  pearl: 0xd8d0e6,
  pearlShade: 0x8a7aa6,
  shellDark: 0x3e3054,
  ink: 0x0d0f12,
  amber: 0xffb23e,
  hazard: 0xff4a3a,
} as const;

/** The floor line of a room in its texture (the front edge of the deck the colonists stand on). */
const FLOOR_Y = ROOM_PAD_TOP + CELL_H - 10;
/** The ceiling line under the top beam. */
const CEIL_Y = ROOM_PAD_TOP + 20;

// --- shapes -------------------------------------------------------------------------------------------------

/** One flame tongue: a teardrop from a base of width w at (x, base) up to a tip h above, leaning by `lean`. */
function tongue(g: Ctx, x: number, base: number, w: number, h: number, lean: number): void {
  g.beginPath();
  g.moveTo(x - w / 2, base);
  g.bezierCurveTo(
    x - w * 0.62,
    base - h * 0.45,
    x + lean * 0.4 - w * 0.2,
    base - h * 0.7,
    x + lean,
    base - h,
  );
  g.bezierCurveTo(
    x + lean * 0.3 + w * 0.32,
    base - h * 0.62,
    x + w * 0.66,
    base - h * 0.4,
    x + w / 2,
    base,
  );
  g.closePath();
}

/** A flame cluster: deep red outside, orange, yellow, a pale core; `t` animates (0..1 loops). */
function flame(
  g: Ctx,
  x: number,
  base: number,
  w: number,
  h: number,
  t: number,
  seed: number,
): void {
  const ph = t * Math.PI * 2;
  const flick = (k: number) => Math.sin(ph + seed * 1.7 + k) * 0.5 + 0.5;
  const layers: [number, number, number, number][] = [
    [FX.flameDeep, 1, 1, 0.92],
    [FX.flame, 0.78, 0.86, 0.96],
    [FX.flameHot, 0.52, 0.62, 1],
    [FX.flameCore, 0.26, 0.32, 0.95],
  ];
  layers.forEach(([col, ws, hs, a], i) => {
    const hh = h * hs * (0.82 + 0.28 * flick(i * 1.3));
    const lean = (flick(i + 2) - 0.5) * w * 0.7;
    g.fillStyle = rgb(col, a);
    tongue(g, x + (i ? (flick(i) - 0.5) * 2 : 0), base, w * ws, hh, lean);
    g.fill();
  });
  // Two side licks that come and go.
  for (const s of [-1, 1]) {
    const f = flick(s * 3 + 5);
    if (f < 0.3) continue;
    g.fillStyle = rgb(s < 0 ? FX.flame : FX.flameHot, 0.85);
    tongue(g, x + s * w * 0.42, base, w * 0.36, h * 0.45 * f, s * w * 0.2);
    g.fill();
  }
  // A dark cartoon rim along the base so the fire sits on the deck.
  g.strokeStyle = rgb(0x5a1408, 0.55);
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(x - w / 2, base);
  g.lineTo(x + w / 2, base);
  g.stroke();
}

/** A soft smoke puff. */
function puff(g: Ctx, x: number, y: number, r: number, col: number, a: number): void {
  g.fillStyle = rad(g, x, y, 0, r, [
    [0, rgb(col, a)],
    [0.6, rgb(col, a * 0.7)],
    [1, rgb(col, 0)],
  ]);
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** A jagged electric arc from a to b with a blue glow and a white core. */
function arc(g: Ctx, a: Pt, b: Pt, rnd: () => number, amp: number, width = 1): void {
  const n = 9;
  const pts: Pt[] = [a];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const off = (rnd() * 2 - 1) * amp * Math.sin(t * Math.PI);
    pts.push([a[0] + dx * t + nx * off, a[1] + dy * t + ny * off]);
  }
  pts.push(b);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const [col, w, al] of [
    [FX.arc, 7 * width, 0.16],
    [FX.arc, 3.5 * width, 0.5],
    [FX.arcCore, 1.4 * width, 1],
  ] as const) {
    g.strokeStyle = rgb(col, al);
    g.lineWidth = w;
    tracePath(g, pts, false);
    g.stroke();
  }
}

/** A spray of sparks (short bright streaks falling from a point). */
function sparks(
  g: Ctx,
  x: number,
  y: number,
  n: number,
  rnd: () => number,
  col: number = FX.flameHot,
): void {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.15 + rnd() * 0.7);
    const r = 4 + rnd() * 16;
    const ex = x + Math.cos(a) * r * (rnd() < 0.5 ? -1 : 1);
    const ey = y + Math.sin(a) * r;
    g.strokeStyle = rgb(col, 0.9);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x + (ex - x) * 0.6, y + (ey - y) * 0.6);
    g.lineTo(ex, ey);
    g.stroke();
  }
  glowDot(g, x, y, 6, 0xfff4d0, 0.9);
}

// --- fire ---------------------------------------------------------------------------------------------------

/** FX frame of a fire: a hot glow, smoke banked under the ceiling, flames along the deck, embers. */
export function paintFire(g: Ctx, frame: number): void {
  const t = frame / FIRE_FRAMES;
  const w = CELL_W;
  // The room glows hot: a red-orange wash rising from the floor.
  g.fillStyle = lin(g, 0, CEIL_Y, 0, FLOOR_Y + 8, [
    [0, rgb(0x3a1208, 0.18)],
    [0.55, rgb(0xff5a1a, 0.16)],
    [1, rgb(0xff8a2a, 0.34)],
  ]);
  g.fillRect(0, ROOM_PAD_TOP, w, CELL_H);
  glowDot(g, w * 0.5, FLOOR_Y - 18, 92, 0xff7a2a, 0.42);
  // Smoke banked under the ceiling, rolling one way.
  const drift = t * 44;
  for (let i = 0; i < 7; i++) {
    const x = ((i * 34 + drift) % (w + 40)) - 20;
    const y = CEIL_Y + 6 + hash2(i, 3, 7) * 16;
    puff(g, x, y, 22 + hash2(i, 4, 7) * 12, FX.smoke, 0.62);
  }
  g.fillStyle = lin(g, 0, ROOM_PAD_TOP, 0, CEIL_Y + 26, [
    [0, rgb(FX.soot, 0.75)],
    [1, rgb(FX.soot, 0)],
  ]);
  g.fillRect(0, ROOM_PAD_TOP, w, 40);
  // Flames: three clusters on the deck, one climbing the back wall.
  flame(g, w * 0.2, FLOOR_Y, 34, 46, t, 1);
  flame(g, w * 0.52, FLOOR_Y + 2, 46, 64, t + 0.33, 2);
  flame(g, w * 0.83, FLOOR_Y, 30, 40, t + 0.61, 3);
  flame(g, w * 0.66, FLOOR_Y - 34, 18, 30, t + 0.2, 4);
  // Embers riding the heat up into the smoke.
  for (let i = 0; i < 12; i++) {
    const x = 14 + hash2(i, 1, 9) * (w - 28) + Math.sin((t + i * 0.3) * Math.PI * 2) * 4;
    const y = FLOOR_Y - 20 - ((hash2(i, 2, 9) * 90 + t * 90) % 90);
    g.fillStyle = rgb(i % 3 ? FX.flameHot : FX.flameCore, 0.9);
    g.fillRect(x, y, 2, 2);
  }
}

// --- hull breach --------------------------------------------------------------------------------------------

/** The hole's centre and radius in the cell. */
const HOLE = { x: CELL_W * 0.64, y: ROOM_PAD_TOP + 52, r: 20 };

function holeOutline(rnd: () => number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = HOLE.r * (i % 2 ? 0.62 + rnd() * 0.2 : 1 + rnd() * 0.25);
    pts.push([HOLE.x + Math.cos(a) * r, HOLE.y + Math.sin(a) * r * 0.86]);
  }
  return pts;
}

/** FX frame of a hull breach: a torn plate open to space, everything loose streaming into it, frost, red light. */
export function paintBreach(g: Ctx, frame: number): void {
  const w = CELL_W;
  const rnd = rng(71);
  // The emergency beacon sweeps: a red wash brightest on one side, moving by frame.
  const sweep = [0.2, 0.55, 0.9][frame % 3] as number;
  g.fillStyle = rad(g, w * sweep, CEIL_Y, 0, 120, [
    [0, rgb(FX.emergency, 0.34)],
    [1, rgb(FX.emergency, 0.05)],
  ]);
  g.fillRect(0, ROOM_PAD_TOP, w, CELL_H);
  // Cold air: a pale wash pulled toward the hole.
  g.fillStyle = rad(g, HOLE.x, HOLE.y, 6, 110, [
    [0, rgb(FX.frost, 0.3)],
    [1, rgb(FX.frost, 0)],
  ]);
  g.fillRect(0, ROOM_PAD_TOP, w, CELL_H);
  // The hole: space through the torn plate, a few stars, petals of bent plate glowing at the edges.
  const outline = holeOutline(rnd);
  tracePath(g, outline);
  g.fillStyle = rgb(0x05070c);
  g.fill();
  for (let i = 0; i < 5; i++) {
    g.fillStyle = rgb(0xe8f0ff, 0.8);
    g.fillRect(HOLE.x - 10 + hash2(i, 1, 4) * 20, HOLE.y - 8 + hash2(i, 2, 4) * 14, 1.2, 1.2);
  }
  g.lineJoin = 'miter';
  g.strokeStyle = rgb(0xffa04a, 0.9);
  g.lineWidth = 1.6;
  tracePath(g, outline);
  g.stroke();
  // Petals: torn plate peeled inward, steel with a lit edge.
  for (let i = 0; i < outline.length; i += 2) {
    const p = outline[i] as Pt;
    const dx = p[0] - HOLE.x;
    const dy = p[1] - HOLE.y;
    const q: Pt = [p[0] + dx * 0.55, p[1] + dy * 0.55];
    const s1: Pt = [p[0] - dy * 0.22, p[1] + dx * 0.22];
    g.fillStyle = rgb(i % 4 ? 0x5a636c : 0x7a858f);
    tracePath(g, [p, q, s1]);
    g.fill();
    g.strokeStyle = rgb(FX.ink, 0.8);
    g.lineWidth = 1;
    g.stroke();
  }
  // Streams of venting air and debris spiralling in (the phase moves along each stream by frame).
  const streams: [Pt, Pt][] = [
    [
      [8, FLOOR_Y - 10],
      [40, FLOOR_Y - 70],
    ],
    [
      [30, CEIL_Y + 4],
      [70, CEIL_Y + 10],
    ],
    [
      [w - 6, FLOOR_Y - 20],
      [w - 10, HOLE.y + 40],
    ],
    [
      [w * 0.3, FLOOR_Y],
      [w * 0.5, HOLE.y + 50],
    ],
    [
      [w - 20, CEIL_Y],
      [w - 18, HOLE.y - 10],
    ],
  ];
  streams.forEach(([a, c], si) => {
    g.strokeStyle = rgb(FX.frost, 0.42);
    g.lineWidth = 2.2;
    g.setLineDash([10, 8]);
    g.lineDashOffset = -frame * 6 - si * 4;
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.quadraticCurveTo(c[0], c[1], HOLE.x, HOLE.y);
    g.stroke();
    g.setLineDash([]);
    // Two bits of debris on each stream.
    for (let k = 0; k < 2; k++) {
      const u = (k * 0.45 + frame / 3 + si * 0.13) % 1;
      const x = (1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * c[0] + u * u * HOLE.x;
      const y = (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * c[1] + u * u * HOLE.y;
      const s = 3.5 * (1 - u * 0.6);
      g.save();
      g.translate(x, y);
      g.rotate(u * 6 + si);
      g.fillStyle = rgb(k ? 0xe8e2cc : 0x8a929a);
      g.fillRect(-s, -s * 0.6, s * 2, s * 1.2);
      g.strokeStyle = rgb(FX.ink, 0.6);
      g.lineWidth = 0.8;
      g.strokeRect(-s, -s * 0.6, s * 2, s * 1.2);
      g.restore();
    }
  });
  // Frost creeping out from the hole across the back wall.
  for (let i = 0; i < 26; i++) {
    const a = hash2(i, 5, 2) * Math.PI * 2;
    const r = HOLE.r + 4 + hash2(i, 6, 2) * 26;
    g.fillStyle = rgb(FX.frost, 0.55);
    g.fillRect(HOLE.x + Math.cos(a) * r, HOLE.y + Math.sin(a) * r * 0.8, 2, 2);
  }
}

// --- power surge --------------------------------------------------------------------------------------------

/** FX frame of a power surge: arcs between the conduits, a blown lamp raining sparks, a flicker. */
export function paintSurge(g: Ctx, frame: number): void {
  const w = CELL_W;
  const rnd = rng(311 + frame * 17);
  // The lights flicker: frame 1 is dark, the others take an electric blue cast.
  g.fillStyle = frame === 1 ? rgb(0x02040a, 0.38) : rgb(0x5ab4ff, 0.1);
  g.fillRect(0, ROOM_PAD_TOP, w, CELL_H);
  // Conduit junction boxes on the back wall that the arcs jump between.
  const boxes: Pt[] = [
    [22, CEIL_Y + 8],
    [w * 0.48, CEIL_Y + 2],
    [w - 24, CEIL_Y + 12],
    [w * 0.28, FLOOR_Y - 46],
  ];
  for (const [x, y] of boxes) {
    g.fillStyle = rgb(0x2e343b);
    g.fillRect(x - 6, y - 5, 12, 10);
    g.strokeStyle = rgb(FX.ink, 0.8);
    g.lineWidth = 1;
    g.strokeRect(x - 6, y - 5, 12, 10);
    glowDot(g, x, y, 14, FX.arc, 0.55);
  }
  const pairs: [number, number][] =
    frame === 0
      ? [
          [0, 1],
          [1, 2],
        ]
      : frame === 1
        ? [[0, 3]]
        : [
            [1, 2],
            [2, 3],
            [0, 1],
          ];
  for (const [a, b] of pairs) arc(g, boxes[a] as Pt, boxes[b] as Pt, rnd, 9, 1);
  // A ground strike from the middle box to the deck.
  if (frame !== 1) arc(g, boxes[1] as Pt, [w * 0.56 + (rnd() - 0.5) * 20, FLOOR_Y], rnd, 12, 0.8);
  // The blown lamp under the ceiling and its sparks.
  const lx = w * 0.72;
  g.fillStyle = rgb(0x2e343b);
  g.fillRect(lx - 10, CEIL_Y - 4, 20, 5);
  g.fillStyle = rgb(frame === 1 ? 0x4a4f55 : 0xdff6ff);
  g.fillRect(lx - 7, CEIL_Y + 1, 14, 2);
  sparks(g, lx, CEIL_Y + 3, 8, rnd, frame === 2 ? FX.arcCore : FX.flameHot);
  // Smoke from the scorched junction.
  puff(g, 22 + frame * 3, CEIL_Y - 2 - frame * 3, 12, FX.smoke, 0.45);
}

// --- the Vigil lance ----------------------------------------------------------------------------------------

/** LANCE frame: beam (0), flash (1), bloom (2), scorch (3). Bottom of the frame is the struck room's floor. */
export function paintLance(g: Ctx, frame: number): void {
  const w = LANCE_W;
  const h = LANCE_H;
  const cx = w * 0.5;
  const deck = h - CELL_H - SLAB_H; // the deck floor above it
  const floor = h - 12;
  const beamW = [5, 22, 12, 0][frame] as number;
  // The punched hole through the deck: always there from the flash on.
  if (frame >= 1) {
    g.fillStyle = rgb(FX.ink, 0.92);
    g.beginPath();
    g.ellipse(cx, deck + SLAB_H * 0.5, 18, SLAB_H * 0.3, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = rgb(frame === 3 ? 0xff8a3a : 0xfff0c0, 0.9);
    g.lineWidth = 2;
    g.stroke();
  }
  if (beamW > 0) {
    // Teal halo, violet fringe, white core.
    const beam = (bw: number, col: number, a: number) => {
      g.fillStyle = lin(g, cx - bw, 0, cx + bw, 0, [
        [0, rgb(col, 0)],
        [0.5, rgb(col, a)],
        [1, rgb(col, 0)],
      ]);
      g.fillRect(cx - bw, 0, bw * 2, floor);
    };
    beam(beamW * 3.2, FX.aegisViolet, 0.35);
    beam(beamW * 1.6, FX.aegisTeal, 0.75);
    beam(beamW * 0.55, 0xf2fffd, 1);
  }
  if (frame === 0) {
    // Targeting: a thin beam and a ring of light on the deck where it will land.
    g.strokeStyle = rgb(FX.aegisTeal, 0.85);
    g.lineWidth = 1.5;
    g.beginPath();
    g.ellipse(cx, floor, 20, 5, 0, 0, Math.PI * 2);
    g.stroke();
    glowDot(g, cx, floor, 16, FX.aegisTeal, 0.6);
    return;
  }
  if (frame === 1) {
    // The flash: the whole room blown white-teal, a burst at the impact.
    g.save();
    g.translate(cx, floor - 30);
    g.scale(1, 1.25);
    g.fillStyle = rad(g, 0, 0, 0, w / 2, [
      [0, rgb(0xf4fffd, 0.75)],
      [0.6, rgb(0xd8fff8, 0.35)],
      [1, rgb(0xd8fff8, 0)],
    ]);
    g.fillRect(-w / 2, -w / 2, w, w);
    g.restore();
    glowDot(g, cx, floor - 6, w / 2, 0xffffff, 1);
    glowDot(g, cx, floor - 6, 60, FX.aegisTeal, 0.8);
    const rnd = rng(5);
    g.strokeStyle = rgb(0xffffff, 0.9);
    g.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = Math.PI + (i / 11) * Math.PI;
      const r0 = 14 + rnd() * 6;
      const r1 = 40 + rnd() * 34;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, floor - 4 + Math.sin(a) * r0 * 0.7);
      g.lineTo(cx + Math.cos(a) * r1, floor - 4 + Math.sin(a) * r1 * 0.7);
      g.stroke();
    }
    return;
  }
  if (frame === 2) {
    // The bloom: a shock ring sweeping out across the deck, molten drops thrown up, the beam thinning.
    g.strokeStyle = rgb(FX.aegisTeal, 0.85);
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(cx, floor - 2, 70, 12, 0, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = rgb(0xffffff, 0.7);
    g.lineWidth = 1.5;
    g.stroke();
    glowDot(g, cx, floor - 8, 54, 0xff9a4a, 0.75);
    const rnd = rng(9);
    for (let i = 0; i < 14; i++) {
      const x = cx + (rnd() - 0.5) * 110;
      const y = floor - 12 - rnd() * 70;
      g.fillStyle = rgb(i % 2 ? FX.flameHot : FX.flameCore, 0.95);
      g.beginPath();
      g.arc(x, y, 1.6 + rnd() * 1.4, 0, Math.PI * 2);
      g.fill();
    }
    return;
  }
  // Scorch: the beam is gone; a molten ring round the hole above, a scorched crater, smoke, last sparks.
  glowDot(g, cx, deck + SLAB_H * 0.5, 26, 0xff7a2a, 0.7);
  g.fillStyle = rad(g, cx, floor - 2, 4, 60, [
    [0, rgb(0x0a0806, 0.85)],
    [0.5, rgb(0x2a1a10, 0.5)],
    [1, rgb(0x2a1a10, 0)],
  ]);
  g.beginPath();
  g.ellipse(cx, floor - 2, 60, 12, 0, 0, Math.PI * 2);
  g.fill();
  glowDot(g, cx, floor - 3, 18, 0xff6a1c, 0.8);
  for (let i = 0; i < 5; i++)
    puff(g, cx - 20 + i * 10, floor - 30 - i * 14, 16 + i * 3, FX.smoke, 0.5 - i * 0.06);
  sparks(g, cx + 6, deck + SLAB_H, 6, rng(13));
}

// --- the Wrecked room ---------------------------------------------------------------------------------------

/** A Wrecked room overlay, `cells` wide: dark wash, soot, a fallen beam, buckled plate, debris, a live cable. */
export function paintWrecked(g: Ctx, cells: number): void {
  const w = cells * CELL_W + 2 * ROOM_PAD_X;
  const x0 = ROOM_PAD_X + BAY_INSET;
  const x1 = w - ROOM_PAD_X - BAY_INSET;
  const rnd = rng(97 + cells);
  // Dead power: the module goes dark, and soot climbs the walls from the floor and blackens the ceiling.
  g.fillStyle = rgb(0x06070a, 0.58);
  g.fillRect(x0, ROOM_PAD_TOP, x1 - x0, CELL_H);
  g.fillStyle = lin(g, 0, ROOM_PAD_TOP, 0, ROOM_PAD_TOP + 60, [
    [0, rgb(FX.soot, 0.85)],
    [1, rgb(FX.soot, 0)],
  ]);
  g.fillRect(x0, ROOM_PAD_TOP, x1 - x0, 60);
  for (let i = 0; i < cells * 3; i++) {
    const x = x0 + 20 + rnd() * (x1 - x0 - 40);
    g.fillStyle = rad(g, x, FLOOR_Y, 4, 60, [
      [0, rgb(FX.soot, 0.75)],
      [1, rgb(FX.soot, 0)],
    ]);
    g.beginPath();
    g.ellipse(x, FLOOR_Y - 26, 34, 60, 0, 0, Math.PI * 2);
    g.fill();
  }
  // A red emergency strip, the only light left.
  g.fillStyle = rgb(FX.emergency, 0.85);
  g.fillRect(x0 + 8, ROOM_PAD_TOP + 22, 18, 3);
  glowDot(g, x0 + 17, ROOM_PAD_TOP + 23, 26, FX.emergency, 0.4);
  // Buckled ceiling plates hanging down.
  for (let c = 0; c < cells; c++) {
    const px = x0 + c * CELL_W + 30 + rnd() * 60;
    tracePath(g, [
      [px, CEIL_Y - 6],
      [px + 36, CEIL_Y - 6],
      [px + 30 + rnd() * 6, CEIL_Y + 18 + rnd() * 10],
      [px + 6, CEIL_Y + 8],
    ]);
    g.fillStyle = rgb(0x3e454d);
    g.fill();
    g.strokeStyle = rgb(FX.ink, 0.9);
    g.lineWidth = 1.2;
    g.stroke();
  }
  // The fallen beam: one end still on its bracket, the other on the deck.
  const bx0 = x0 + 18;
  const bx1 = Math.min(x1 - 20, x0 + 150);
  const beam: Pt[] = [
    [bx0, CEIL_Y + 2],
    [bx0 + 12, CEIL_Y - 4],
    [bx1, FLOOR_Y - 12],
    [bx1 - 10, FLOOR_Y - 2],
  ];
  tracePath(g, beam);
  g.fillStyle = lin(g, bx0, CEIL_Y, bx1, FLOOR_Y, [
    [0, rgb(0x5a6068)],
    [1, rgb(0x3a3e44)],
  ]);
  g.fill();
  g.strokeStyle = rgb(FX.ink);
  g.lineWidth = 1.6;
  g.stroke();
  g.strokeStyle = rgb(0xb98f2c, 0.7);
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(bx0 + 8, CEIL_Y + 1);
  g.lineTo(bx1 - 4, FLOOR_Y - 8);
  g.stroke();
  // Debris piles on the deck: broken plate, crates, a toppled locker.
  for (let i = 0; i < cells * 4; i++) {
    const x = x0 + 14 + rnd() * (x1 - x0 - 28);
    const s = 5 + rnd() * 9;
    const y = FLOOR_Y + 2 - rnd() * 4;
    const col = [0x4a5058, 0x6a5a44, 0x5a3a28, 0x2e343b][i % 4] as number;
    tracePath(g, [
      [x - s, y],
      [x - s * 0.6, y - s * (0.5 + rnd() * 0.6)],
      [x + s * 0.4, y - s * (0.6 + rnd() * 0.7)],
      [x + s, y],
    ]);
    g.fillStyle = rgb(col);
    g.fill();
    g.strokeStyle = rgb(FX.ink, 0.85);
    g.lineWidth = 1;
    g.stroke();
  }
  // A torn cable hanging from the ceiling, sparking at its end.
  const cx = x1 - 34;
  g.strokeStyle = rgb(0x20262c);
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(cx, CEIL_Y - 4);
  g.bezierCurveTo(cx + 10, CEIL_Y + 30, cx - 12, CEIL_Y + 44, cx + 2, CEIL_Y + 62);
  g.stroke();
  sparks(g, cx + 2, CEIL_Y + 63, 6, rnd);
  // Hazard tape across the module: nobody works here until it is repaired.
  g.save();
  g.beginPath();
  g.rect(x0, ROOM_PAD_TOP, x1 - x0, CELL_H);
  g.clip();
  const ty = ROOM_PAD_TOP + CELL_H * 0.56;
  g.translate((x0 + x1) / 2, ty);
  g.rotate(-0.06);
  const tw = x1 - x0 + 20;
  g.fillStyle = rgb(0xe0b030);
  g.fillRect(-tw / 2, -4, tw, 8);
  g.fillStyle = rgb(0x1a1a1a);
  for (let x = -tw / 2; x < tw / 2; x += 14) {
    tracePath(g, [
      [x, -4],
      [x + 6, -4],
      [x + 2, 4],
      [x - 4, 4],
    ]);
    g.fill();
  }
  g.restore();
}

/** Placeholder repair scaffold (the 3D bake renders its own): braces, patch plates and a welding glow. */
export function paintRepairFlat(g: Ctx, cells: number): void {
  const w = cells * CELL_W + 2 * ROOM_PAD_X;
  const x0 = ROOM_PAD_X + BAY_INSET;
  const x1 = w - ROOM_PAD_X - BAY_INSET;
  // Fresh patch plates bolted over the damage.
  for (let c = 0; c < cells; c++) {
    const px = x0 + c * CELL_W + 40;
    g.fillStyle = rgb(0x8d99a6);
    g.fillRect(px, CEIL_Y + 6, 44, 30);
    g.strokeStyle = rgb(FX.ink, 0.8);
    g.lineWidth = 1;
    g.strokeRect(px, CEIL_Y + 6, 44, 30);
    for (const [bx, by] of [
      [3, 3],
      [41, 3],
      [3, 27],
      [41, 27],
    ])
      g.fillRect(px + (bx as number) - 1, CEIL_Y + 6 + (by as number) - 1, 2, 2);
  }
  // Uprights, two plank decks and X braces in the hazard yellow.
  g.strokeStyle = rgb(0xe0a820);
  g.lineWidth = 3;
  const posts = Math.max(2, Math.round((x1 - x0) / 58));
  for (let i = 0; i <= posts; i++) {
    const px = x0 + ((x1 - x0) * i) / posts;
    g.beginPath();
    g.moveTo(px, ROOM_PAD_TOP + 8);
    g.lineTo(px, ROOM_H);
    g.stroke();
  }
  for (const y of [ROOM_PAD_TOP + 50, ROOM_PAD_TOP + 92]) {
    g.fillStyle = rgb(0x9a7b4f);
    g.fillRect(x0, y, x1 - x0, 5);
  }
  g.lineWidth = 1.6;
  for (let i = 0; i < posts; i++) {
    const a = x0 + ((x1 - x0) * i) / posts;
    const b = x0 + ((x1 - x0) * (i + 1)) / posts;
    g.beginPath();
    g.moveTo(a, ROOM_PAD_TOP + 92);
    g.lineTo(b, ROOM_PAD_TOP + 50);
    g.stroke();
  }
  // A welder's arc on the upper deck.
  sparks(g, x0 + (x1 - x0) * 0.62, ROOM_PAD_TOP + 40, 10, rng(3), 0xbfe8ff);
}

// --- the Shield Array's charge ------------------------------------------------------------------------------

/**
 * The capacitors' light over the Shield Array room: lit (teal-cyan glow column) or dead (red lamp). States 0..2 paint
 * the two capacitors every tier has; state 3 lights tier 3's reserve capacitor too (below 3 it stays baked dark).
 */
export function paintShieldCharge(g: Ctx, charge: ShieldCharge): void {
  SHIELD_CAPACITORS.slice(0, charge >= 3 ? 3 : 2).forEach((p, i) => {
    const lit = i < charge;
    if (lit) {
      g.fillStyle = lin(g, 0, p.y - 46, 0, p.y + 30, [
        [0, rgb(0x5cc8e8, 0)],
        [0.25, rgb(0x5cc8e8, 0.55)],
        [0.75, rgb(0xbff0ff, 0.75)],
        [1, rgb(0x5cc8e8, 0)],
      ]);
      g.fillRect(p.x - 9, p.y - 46, 18, 76);
      glowDot(g, p.x, p.y - 8, 34, 0x5cc8e8, 0.55);
      for (const dy of [-30, -12, 6]) {
        g.strokeStyle = rgb(0xe8fbff, 0.85);
        g.lineWidth = 1.4;
        g.beginPath();
        g.ellipse(p.x, p.y + dy, 13, 3.5, 0, 0, Math.PI * 2);
        g.stroke();
      }
    } else {
      g.fillStyle = rgb(0x05070a, 0.45);
      g.fillRect(p.x - 10, p.y - 44, 20, 72);
    }
    // The status lamp on its plinth: green when charged, red when spent.
    const col = lit ? 0x6fe08a : FX.hazard;
    g.fillStyle = rgb(col);
    g.beginPath();
    g.arc(p.x, p.y + 34, 3, 0, Math.PI * 2);
    g.fill();
    glowDot(g, p.x, p.y + 34, 9, col, 0.7);
  });
  // The emitter dish in the middle hums with the stored charge.
  if (charge > 0)
    glowDot(g, CELL_W, ROOM_PAD_TOP + 48, 30 + charge * 10, 0x5cc8e8, 0.25 + charge * 0.12);
}

// --- markers ------------------------------------------------------------------------------------------------

function roundRect(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** The warning marker: a hazard beacon (lit or dim) over an empty countdown plate and a pointer. */
export function paintWarning(g: Ctx, frame: number): void {
  const lit = frame === 0;
  const cx = WARN_W / 2;
  const cy = 30;
  if (lit) glowDot(g, cx, cy, 34, FX.hazard, 0.55);
  // The beacon: a rounded triangle, hazard red with an amber rim, an exclamation glyph.
  const tri: Pt[] = [
    [cx, cy - 24],
    [cx + 24, cy + 18],
    [cx - 24, cy + 18],
  ];
  g.lineJoin = 'round';
  tracePath(g, tri);
  g.fillStyle = rgb(FX.ink);
  g.strokeStyle = rgb(FX.ink);
  g.lineWidth = 8;
  g.stroke();
  g.fill();
  tracePath(g, tri);
  g.fillStyle = rgb(lit ? FX.hazard : 0x8a2a22);
  g.fill();
  g.strokeStyle = rgb(lit ? FX.amber : 0x9a6a2a);
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = rgb(lit ? 0xfff6e8 : 0xc8b8a8);
  roundRect(g, cx - 2.6, cy - 12, 5.2, 17, 2.4);
  g.fill();
  g.beginPath();
  g.arc(cx, cy + 10.5, 3, 0, Math.PI * 2);
  g.fill();
  // The countdown plate (left empty for the UI's text) and the pointer under it.
  const p = WARN_PLATE;
  roundRect(g, p.x, p.y, p.w, p.h, 4);
  g.fillStyle = rgb(0x0b0e12, 0.94);
  g.fill();
  g.strokeStyle = rgb(lit ? FX.amber : 0x9a6a2a);
  g.lineWidth = 1.6;
  g.stroke();
  tracePath(g, [
    [cx - 7, p.y + p.h],
    [cx + 7, p.y + p.h],
    [cx, WARN_H - 1],
  ]);
  g.fillStyle = rgb(lit ? FX.amber : 0x9a6a2a);
  g.fill();
}

/** The responders badge: a squad-blue pill, crew-and-wrench glyph on the left, an empty count plate. */
export function paintResponders(g: Ctx): void {
  const h = RESP_H;
  roundRect(g, 1, 1, RESP_W - 2, h - 2, (h - 2) / 2);
  g.fillStyle = rgb(0x0b1420, 0.94);
  g.fill();
  g.strokeStyle = rgb(PALETTE.squad);
  g.lineWidth = 2;
  g.stroke();
  const cx = 16;
  const cy = h / 2;
  g.fillStyle = rgb(PALETTE.squad);
  g.beginPath();
  g.arc(cx, cy, 11, 0, Math.PI * 2);
  g.fill();
  // Two crew heads and shoulders.
  g.fillStyle = rgb(0x0b1420);
  for (const [dx, s] of [
    [-3.5, 0.85],
    [3.5, 1],
  ] as const) {
    g.beginPath();
    g.arc(cx + dx, cy - 3, 2.8 * s, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(cx + dx, cy + 4.5, 4.6 * s, 3.2 * s, 0, Math.PI, 0);
    g.fill();
  }
  // The count plate.
  const p = RESP_PLATE;
  roundRect(g, p.x, p.y, p.w, p.h, p.h / 2);
  g.fillStyle = rgb(0x142436);
  g.fill();
  // A small chevron pointing into the room.
  g.strokeStyle = rgb(PALETTE.squadLight);
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(p.x - 4, cy - 4);
  g.lineTo(p.x - 1, cy);
  g.lineTo(p.x - 4, cy + 4);
  g.stroke();
}

/** The injured badge: a medic-green cross on a white disc with a dark rim. */
export function paintInjured(g: Ctx): void {
  const c = INJ / 2;
  g.fillStyle = rgb(FX.ink);
  g.beginPath();
  g.arc(c, c, c - 0.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgb(0xf2f4ee);
  g.beginPath();
  g.arc(c, c, c - 2.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgb(PALETTE.classAccent.medic);
  const a = c * 0.26;
  const b = c * 0.62;
  g.fillRect(c - a, c - b, a * 2, b * 2);
  g.fillRect(c - b, c - a, b * 2, a * 2);
}

// --- icons --------------------------------------------------------------------------------------------------

/** An incident icon on a dark disc. */
export function paintIncidentIcon(g: Ctx, kind: IncidentIcon): void {
  const s = ICON_INC;
  const c = s / 2;
  g.fillStyle = rgb(0x0b0e12, 0.94);
  g.beginPath();
  g.arc(c, c, c - 1, 0, Math.PI * 2);
  g.fill();
  const rim: Record<IncidentIcon, number> = {
    fire: FX.flame,
    breach: FX.frost,
    surge: FX.arc,
    lance: FX.aegisTeal,
    boarding: FX.aegisViolet,
    lamprey: 0xd8d4cc,
    probe: 0xd8d4cc,
  };
  g.strokeStyle = rgb(rim[kind]);
  g.lineWidth = 1.6;
  g.stroke();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  switch (kind) {
    case 'fire':
      g.fillStyle = rgb(FX.flame);
      tongue(g, c, c + 9, 16, 21, 1);
      g.fill();
      g.fillStyle = rgb(FX.flameHot);
      tongue(g, c, c + 9, 9, 12, -1);
      g.fill();
      break;
    case 'breach': {
      // A cracked hull plate with air arrows going out.
      g.fillStyle = rgb(0x8a929a);
      g.fillRect(c - 9, c - 9, 18, 18);
      g.strokeStyle = rgb(FX.ink);
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(c - 4, c - 9);
      g.lineTo(c + 1, c - 2);
      g.lineTo(c - 3, c + 2);
      g.lineTo(c + 3, c + 9);
      g.stroke();
      g.strokeStyle = rgb(FX.frost);
      g.lineWidth = 1.8;
      for (const s2 of [-1, 1]) {
        g.beginPath();
        g.moveTo(c + s2 * 6, c - 11);
        g.lineTo(c + s2 * 11, c - 13);
        g.stroke();
      }
      break;
    }
    case 'surge':
      tracePath(g, [
        [c + 3, c - 12],
        [c - 6, c + 1],
        [c - 0.5, c + 1],
        [c - 3, c + 12],
        [c + 7, c - 2],
        [c + 1, c - 2],
      ]);
      g.fillStyle = rgb(0xffe25a);
      g.fill();
      g.strokeStyle = rgb(FX.arc);
      g.lineWidth = 1;
      g.stroke();
      break;
    case 'lance':
      g.fillStyle = lin(g, c - 3, 0, c + 3, 0, [
        [0, rgb(FX.aegisTeal, 0.2)],
        [0.5, rgb(0xf2fffd)],
        [1, rgb(FX.aegisTeal, 0.2)],
      ]);
      g.fillRect(c - 3, 4, 6, c + 4);
      g.strokeStyle = rgb(FX.aegisTeal);
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(c, c + 8, 10, 3.4, 0, 0, Math.PI * 2);
      g.stroke();
      glowDot(g, c, c + 7, 7, 0xffffff, 0.9);
      break;
    case 'boarding':
      // An Aegis skiff's pod clamped on: a pearl teardrop with a teal ring and hostile red claws.
      g.fillStyle = rgb(FX.pearl);
      g.beginPath();
      g.ellipse(c, c - 1, 7, 10, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = rgb(FX.aegisTeal);
      g.lineWidth = 1.8;
      g.beginPath();
      g.ellipse(c, c - 1, 7, 3, 0, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = rgb(PALETTE.vael);
      g.lineWidth = 2;
      for (const s2 of [-1, 1]) {
        g.beginPath();
        g.moveTo(c + s2 * 5, c + 7);
        g.quadraticCurveTo(c + s2 * 11, c + 9, c + s2 * 9, c + 13);
        g.stroke();
      }
      break;
    case 'lamprey':
      // The Pale: a bone-white ring of hooks, colourless.
      g.strokeStyle = rgb(0xe8e4dc);
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(c, c, 7, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.beginPath();
        g.moveTo(c + Math.cos(a) * 7, c + Math.sin(a) * 7);
        g.quadraticCurveTo(
          c + Math.cos(a + 0.4) * 12,
          c + Math.sin(a + 0.4) * 12,
          c + Math.cos(a + 0.7) * 10,
          c + Math.sin(a + 0.7) * 10,
        );
        g.stroke();
      }
      break;
    case 'probe':
      g.fillStyle = rgb(0xe8e4dc);
      g.beginPath();
      g.ellipse(c, c, 5, 7, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = rgb(0xe8e4dc);
      g.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * (0.15 + i * 0.23);
        g.beginPath();
        g.moveTo(c + Math.cos(a) * 5, c + Math.sin(a) * 6);
        g.lineTo(c + Math.cos(a) * 13, c + Math.sin(a) * 13);
        g.stroke();
      }
      g.fillStyle = rgb(0x6a6a70);
      g.beginPath();
      g.arc(c, c - 1, 1.8, 0, Math.PI * 2);
      g.fill();
      break;
  }
}

// --- the Vigil overhead -------------------------------------------------------------------------------------

/**
 * The Vigil: an Aegis orbital platform seen from below the hull against space. A long pearl lens of a hull,
 * two crescent blades sweeping back from it, a teal halo ring, three hanging pylons and the lance focus (a
 * violet prism) under the centre. Frame 0 watching, 1 charging, 2 firing.
 */
export function paintVigil(g: Ctx, frame: number): void {
  const w = VIGIL_W;
  const cx = w / 2;
  const cy = 46;
  g.lineJoin = 'round';
  const edge = (col: number, a = 1, lw = 1.4) => {
    g.strokeStyle = rgb(col, a);
    g.lineWidth = lw;
    g.stroke();
  };
  // Faint teal haze so the silhouette reads against the stars.
  glowDot(g, cx, cy, 120, FX.aegisTeal, 0.12);
  // Crescent blades, far one darker.
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + s * 30, cy - 4);
    g.bezierCurveTo(cx + s * 80, cy - 26, cx + s * 112, cy - 18, cx + s * 126, cy + 6);
    g.bezierCurveTo(cx + s * 104, cy - 4, cx + s * 74, cy - 2, cx + s * 34, cy + 10);
    g.closePath();
    g.fillStyle = lin(g, cx, cy - 26, cx, cy + 10, [
      [0, rgb(FX.pearl)],
      [1, rgb(FX.pearlShade)],
    ]);
    g.fill();
    edge(FX.shellDark, 0.9);
    // A seam along each blade.
    g.beginPath();
    g.moveTo(cx + s * 40, cy + 2);
    g.bezierCurveTo(cx + s * 80, cy - 14, cx + s * 104, cy - 10, cx + s * 120, cy + 3);
    edge(FX.aegisTeal, frame ? 1 : 0.75, 1.3);
  }
  // The halo ring behind the hull.
  g.beginPath();
  g.ellipse(cx, cy + 2, 46, 12, 0, Math.PI, 0);
  edge(FX.aegisTeal, 0.6, 2);
  // The hull: a long lens with a darker belly.
  g.beginPath();
  g.ellipse(cx, cy, 44, 15, 0, 0, Math.PI * 2);
  g.fillStyle = lin(g, cx, cy - 15, cx, cy + 15, [
    [0, rgb(0xeee8f4)],
    [0.55, rgb(FX.pearl)],
    [1, rgb(FX.shellDark)],
  ]);
  g.fill();
  edge(FX.shellDark, 1, 1.6);
  g.beginPath();
  g.ellipse(cx, cy + 3, 34, 6, 0, 0, Math.PI);
  edge(FX.aegisTeal, frame ? 1 : 0.8, 1.4);
  // The ring's near half in front of the hull.
  g.beginPath();
  g.ellipse(cx, cy + 2, 46, 12, 0, 0, Math.PI);
  edge(FX.aegisTeal, 0.95, 2);
  // Three hanging pylons.
  for (const dx of [-26, 26]) {
    const len = 18;
    tracePath(g, [
      [cx + dx - 4, cy + 10],
      [cx + dx + 4, cy + 10],
      [cx + dx + 1, cy + 10 + len],
      [cx + dx - 1, cy + 10 + len],
    ]);
    g.fillStyle = rgb(FX.pearlShade);
    g.fill();
    edge(FX.shellDark, 0.9, 1);
    glowDot(g, cx + dx, cy + 10 + len, 4, FX.aegisTeal, 0.9);
  }
  // The lance focus: a violet prism under the centre.
  const fy = cy + 14;
  tracePath(g, [
    [cx - 8, fy],
    [cx + 8, fy],
    [cx, fy + 20],
  ]);
  g.fillStyle = rgb(frame ? 0xc49aff : 0x6a4c9a);
  g.fill();
  edge(FX.shellDark, 1, 1.2);
  if (frame >= 1) {
    glowDot(g, cx, fy + 12, frame === 2 ? 30 : 20, FX.aegisViolet, 0.9);
    glowDot(g, cx, fy + 14, 10, 0xffffff, frame === 2 ? 1 : 0.6);
  }
  if (frame === 2) {
    // The beam stub, pointing down at the Ember.
    g.fillStyle = lin(g, cx - 10, 0, cx + 10, 0, [
      [0, rgb(FX.aegisTeal, 0)],
      [0.5, rgb(0xf2fffd, 1)],
      [1, rgb(FX.aegisTeal, 0)],
    ]);
    g.fillRect(cx - 10, fy + 16, 20, VIGIL_H - fy - 16);
  }
  // The eye: a small teal light at the hull's front.
  glowDot(g, cx, cy - 2, 7, FX.aegisTeal, 1);
}

// --- dispatch -----------------------------------------------------------------------------------------------

/** Draws an incident texture by key; returns false for a key that is not an incident texture. */
export function paintIncidentKey(g: Ctx, key: string): boolean {
  const parts = key.split('.');
  const last = parts[parts.length - 1] as string;
  const n = Number(last);
  if (key.startsWith('colony.fx.fire.')) paintFire(g, n);
  else if (key.startsWith('colony.fx.breach.')) paintBreach(g, n);
  else if (key.startsWith('colony.fx.surge.')) paintSurge(g, n);
  else if (key.startsWith('colony.fx.lance.')) paintLance(g, n);
  else if (key.startsWith('colony.wrecked.')) paintWrecked(g, n);
  else if (key.startsWith('colony.repair.')) paintRepairFlat(g, n);
  else if (key.startsWith('colony.shield.charge.')) paintShieldCharge(g, n as ShieldCharge);
  else if (key.startsWith('colony.marker.warning.')) paintWarning(g, n);
  else if (key === 'colony.marker.responders') paintResponders(g);
  else if (key === 'colony.marker.injured') paintInjured(g);
  else if (key.startsWith('colony.icon.incident.')) paintIncidentIcon(g, last as IncidentIcon);
  else if (key.startsWith('colony.vigil.')) paintVigil(g, n);
  else
    return (
      paintDefenseKey(g, key) ||
      paintSignalKey(g, key) ||
      paintGroundKey(g, key) ||
      paintRegionKey(g, key)
    );
  return true;
}

/** Draw a LANCE frame this far above the struck cell's top (its bottom sits on the room's floor). */
export const LANCE_OFFSET_Y = LANCE_H - CELL_H;
