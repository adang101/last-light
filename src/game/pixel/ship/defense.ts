/**
 * M4c: ship defense in the cutaway, in pixel art (bible: M4 plan, "M4c Ship defense in full", Art). Sizes and anchors
 * follow src/game/colony/art.ts (the "Ship defense (M4c)" block of the contract):
 *
 *   memorial(step)     the Memorial Wall's names, over the Chapel's texture: plates filled from the top left
 *   boarders(frame)    an Aegis boarding party of three constructs (a Sentinel, a Stalker and a Picket from the P1
 *                      roster, re-pixelled through the colonists' camera at their scale), one cell wide: idle 0-1,
 *                      attack 2-3, all facing right (flip toward the Bridge)
 *   skiff(frame)       the Skiff clamped to the outer hull, nose down through the plating, grapples out, a molten
 *                      breach ring where it cut in, three frames of the cutting glow
 *   flak(frame)        Point Defense firing: tracer streams rising from the hull and flak bursts in four stages
 *   skiffDown(frame)   an Aegis Skiff hit by flak and breaking up (play once)
 *
 * Everything is DOM-free and deterministic; the only translucent colour is the shared contact shadow.
 */
import { PixelBuffer, outline } from '../buffer';
import { skitter, stalker, warden, skiff as skiffModel, type Build } from '../constructs';
import { xformModel } from '../model';
import {
  AMBER,
  CHARCOAL,
  EMBER,
  FLASH,
  GOLD,
  HULL,
  IVORY,
  PEARL,
  RED,
  ROCK,
  SHADOW,
  TEAL,
  VIOLET,
} from '../palette';
import { I3, makeCam, mm, mv, norm, project, renderPrims, rotY, rotZ } from '../rig';
import { hash } from '../tiles';
import { CELL_W, ROOM_H, ROOM_PAD_TOP, CELL_H, tn } from './box';
import { MEMORIAL_PLATES } from './rooms';

// --- the Memorial Wall ------------------------------------------------------------------------------------------
/** Plates lit at each step of the wall (must match MEMORIAL_FILL in src/game/colony/art.ts). */
export const MEMORIAL_FILL: readonly number[] = [
  0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 21, 24, 27, 30,
];

/** The Memorial Wall's names over the one-cell Chapel texture: the first `MEMORIAL_FILL[step]` plates filled. */
export function memorial(step: number): PixelBuffer {
  const b = new PixelBuffer(CELL_W, ROOM_H);
  const M = MEMORIAL_PLATES;
  const n = MEMORIAL_FILL[Math.max(0, Math.min(MEMORIAL_FILL.length - 1, step))] as number;
  for (let k = 0; k < n; k++) {
    const r = Math.floor(k / M.cols);
    const c = k % M.cols;
    const x = M.x + c * M.dx;
    const y = M.y + r * M.dy;
    // an engraved brass plate: lit top edge, a name line and a short rank line, a dark foot
    b.rect(x, y, M.w, M.h, tn(GOLD, 2));
    b.hline(x, x + M.w - 1, y, tn(GOLD, 3));
    const len = 3 + Math.floor(hash(k, 3, 41) * (M.w - 3));
    b.hline(x + 1, x + len - 1, y + 1, tn(GOLD, 4));
    b.hline(x + 1, x + 2, y + 2, tn(GOLD, 1));
    b.set(x + M.w - 1, y + M.h - 1, tn(GOLD, 1));
  }
  // flowers and tokens on the votive shelf, one more every five names
  const shelf = M.y - 13 + M.rows * M.dy + 17 + 3;
  const left = M.x - 5;
  for (let k = 0; k < Math.min(4, Math.floor(n / 5)); k++) {
    const x = left + 11 + k * 11;
    const bloom = k % 2 ? RED : GOLD;
    b.set(x, shelf - 4, tn(bloom, 3));
    b.set(x - 1, shelf - 3, tn(bloom, 2));
    b.set(x + 1, shelf - 3, tn(bloom, 2));
    b.vline(x, shelf - 2, shelf - 1, tn(ROCK, 3));
    b.rect(x - 1, shelf - 1, 3, 1, tn(IVORY, 3));
  }
  return b;
}

// --- constructs at the colonists' scale -------------------------------------------------------------------------
/** The colony view's camera (src/game/pixel/ship/colonist.ts): side on, a little above eye level. */
const CAM = makeCam([1, 0, 0], norm([0, -0.28, 1]));
/** Turned toward the viewer like the crew, facing right. */
const YAW = rotZ((50 * Math.PI) / 180);

function construct(
  build: Build,
  pose: 'idle' | 'shoot',
  frame: number,
  scale: number,
): PixelBuffer {
  const m = xformModel(build(pose, frame), YAW, [0, 0, 0]);
  return renderPrims(m.prims, {
    w: 72,
    h: 84,
    ox: 36,
    oy: 80,
    scale,
    cam: CAM,
    decals: m.decals,
    ...(m.overlays ? { overlays: m.overlays } : {}),
    steps: 140,
  });
}

function shadow(b: PixelBuffer, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++)
      if ((x / rx) ** 2 + (y / ry) ** 2 <= 1 && b.get(cx + x, cy + y) === 0)
        b.set(cx + x, cy + y, SHADOW);
}

/** Feet line of the crew in a room texture (src/game/colony/layout.ts `floorY`, front of the floor band). */
const FEET = ROOM_PAD_TOP + CELL_H - 9;

export const BOARDER_FRAMES = 4;

/**
 * The boarding party, one cell wide (CELL_W x ROOM_H, drawn like an incident effect): a Picket crawling ahead, the
 * Sentinel and a Stalker behind it, all facing right. Frames 0-1 idle (the seams breathe), 2-3 attacking (the
 * Sentinel's lance discharges, the Stalker's blades and the Picket's needle flash).
 */
export function boarders(frame: number): PixelBuffer {
  const b = new PixelBuffer(CELL_W, ROOM_H);
  const attack = frame >= 2;
  const f = frame % 2;
  const pose = attack ? 'shoot' : 'idle';
  const party: { build: Build; x: number; dy: number; scale: number; fr: number }[] = [
    { build: stalker, x: 46, dy: -6, scale: 0.86, fr: attack ? f : f * 2 },
    { build: warden, x: 96, dy: -3, scale: 0.86, fr: attack ? f : f * 2 + 1 },
    { build: skitter, x: 136, dy: 0, scale: 0.84, fr: attack ? 1 - f : f * 2 },
  ];
  for (const p of party) shadow(b, p.x, FEET + p.dy, 13, 3);
  for (const p of party) {
    const fig = construct(p.build, pose, p.fr, p.scale);
    b.blit(fig, p.x - 36, FEET + p.dy - 80);
  }
  if (attack) {
    // sparks where the party's blows land (teal arcs off the far side)
    for (let k = 0; k < 7; k++) {
      const x = 150 + Math.round(hash(k, frame, 51) * 22);
      const y = FEET - 30 + Math.round(hash(k, frame, 52) * 24);
      b.set(x, y, tn(TEAL, k % 3 ? 3 : 4));
    }
  }
  return b;
}

// --- the Skiff on the hull ---------------------------------------------------------------------------------------
export const SKIFF_W = 160;
export const SKIFF_H = 112;
/** The clamp point (where the Skiff's nose meets the hull surface), in the frame's px. */
export const SKIFF_ANCHOR = { x: 80, y: 100 } as const;
export const SKIFF_FRAMES = 3;

/** The Skiff (P1 model) pitched nose down onto the hull, with grapples and the molten breach ring. */
export function skiff(frame: number): PixelBuffer {
  const b = new PixelBuffer(SKIFF_W, SKIFF_H);
  const pitch = rotY(0.95);
  const r = mm(rotZ(0.4), pitch);
  const moved = xformModel(xformModel(skiffModel('idle', 0), I3, [0, 0, -34]), r, [0, 0, 0]);
  const scale = 1.7;
  // put the nose tip on the anchor
  const tip = project(mv(r, [19, 0, 0]), CAM);
  const ox = SKIFF_ANCHOR.x - tip.x * scale;
  const oy = SKIFF_ANCHOR.y - 4 - tip.y * scale;
  // grapples first (behind the body): three claws from the wings down into the plating
  for (const [sx, ex] of [
    [-34, -46],
    [-8, -20],
    [26, 30],
  ] as const) {
    const x0 = SKIFF_ANCHOR.x + sx;
    const y0 = SKIFF_ANCHOR.y - 44;
    const x1 = SKIFF_ANCHOR.x + ex;
    const y1 = SKIFF_ANCHOR.y + 2;
    const t = new PixelBuffer(SKIFF_W, SKIFF_H);
    t.line(x0, y0, x1, y1, tn(PEARL, 3));
    t.line(x0 + 1, y0, x1 + 1, y1, tn(PEARL, 2));
    t.rect(x1 - 2, y1 - 1, 5, 2, tn(VIOLET, 3));
    t.set(x1, y1 - 2, tn(TEAL, 3));
    outline(t);
    b.blit(t, 0, 0);
  }
  const body = renderPrims(moved.prims, {
    w: SKIFF_W,
    h: SKIFF_H,
    ox,
    oy,
    scale,
    cam: CAM,
    decals: moved.decals,
    steps: 160,
  });
  b.blit(body, 0, 0);
  // the breach ring: molten plating round the cut, sparks thrown up, a teal cutting glow at the nose
  const ax = SKIFF_ANCHOR.x;
  const ay = SKIFF_ANCHOR.y;
  const hot = [tn(EMBER, 2), tn(EMBER, 3), tn(FLASH, 2)][frame % 3] as number;
  for (let i = -11; i <= 11; i++)
    for (let j = -3; j <= 3; j++) {
      const d = (i / 11) ** 2 + (j / 3.2) ** 2;
      if (d > 1 || d < 0.45) continue;
      const front = j > 0;
      b.set(ax + i, ay + j, front ? hot : d > 0.8 ? tn(EMBER, 1) : tn(EMBER, 2));
    }
  b.rect(ax - 2, ay - 1, 5, 2, frame === 1 ? tn(FLASH, 3) : tn(TEAL, 4));
  for (let k = 0; k < 10; k++) {
    const a = Math.PI * (1.05 + 0.9 * hash(k, frame, 61));
    const d = 6 + hash(k, frame, 62) * 16;
    const x = ax + Math.round(Math.cos(a) * d * 1.3);
    const y = ay - 1 + Math.round(Math.sin(a) * d * 0.7);
    b.set(x, y, k % 3 ? tn(FLASH, 2) : tn(FLASH, 3));
  }
  return b;
}

// --- flak ---------------------------------------------------------------------------------------------------------
export const FLAK_W = 192;
export const FLAK_H = 240;
export const FLAK_FRAMES = 4;

/** One flak burst at stage 0 (flash) .. 3 (thin smoke). */
function burst(b: PixelBuffer, cx: number, cy: number, stage: number, seed: number): void {
  if (stage === 0) {
    for (const [dx, dy] of [
      [0, -3],
      [0, 3],
      [-3, 0],
      [3, 0],
      [-2, -2],
      [2, 2],
      [2, -2],
      [-2, 2],
    ] as const)
      b.set(cx + dx, cy + dy, tn(FLASH, 2));
    b.rect(cx - 1, cy - 1, 3, 3, tn(FLASH, 3));
    return;
  }
  const r = stage === 1 ? 5 : stage === 2 ? 7 : 8;
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const n = hash(cx + x, cy + y, seed) * 0.5;
      const d = Math.hypot(x, y) / r + n * 0.4;
      if (d > 1) continue;
      let c: number;
      if (stage === 1) c = d < 0.45 ? tn(FLASH, 3) : d < 0.75 ? tn(FLASH, 1) : tn(EMBER, 2);
      else if (stage === 2)
        c = d < 0.3 ? tn(EMBER, 3) : d < 0.6 ? tn(CHARCOAL, 2) : tn(CHARCOAL, 1);
      else {
        if ((x + y + seed) % 2) continue;
        c = d < 0.6 ? tn(CHARCOAL, 2) : tn(CHARCOAL, 1);
      }
      b.set(cx + x, cy + y, c);
    }
  if (stage === 2)
    for (let k = 0; k < 4; k++)
      b.set(
        cx + Math.round((hash(k, seed, 3) - 0.5) * 2 * (r + 3)),
        cy + Math.round((hash(k, seed, 4) - 0.5) * 2 * (r + 3)),
        tn(EMBER, 3),
      );
}

/**
 * Point Defense firing, FLAK_W x FLAK_H: two tracer streams climbing from the turret at the bottom centre (the hull
 * top) and flak bursts going off above in staggered stages. Loop the four frames ~90 ms each.
 */
export function flak(frame: number): PixelBuffer {
  const b = new PixelBuffer(FLAK_W, FLAK_H);
  const gx = FLAK_W / 2;
  const gy = FLAK_H - 4;
  // tracer streams: dashed lines whose dashes march outward frame by frame
  for (const [tx, ty, ph] of [
    [gx + 70, 24, 0],
    [gx - 46, 40, 2],
  ] as const) {
    const len = Math.hypot(tx - gx, ty - gy);
    for (let s = 0; s < len; s++) {
      const k = (s + (frame + ph) * 6) % 24;
      if (k > 7) continue;
      const x = Math.round(gx + ((tx - gx) * s) / len);
      const y = Math.round(gy + ((ty - gy) * s) / len);
      b.set(x, y, k < 3 ? tn(FLASH, 3) : tn(AMBER, 2));
      if (k < 3) b.set(x + 1, y, tn(FLASH, 1));
    }
  }
  // bursts: five sites, each one stage further every frame
  const sites: [number, number][] = [
    [gx + 58, 36],
    [gx + 24, 18],
    [gx - 40, 52],
    [gx + 80, 70],
    [gx - 10, 34],
  ];
  sites.forEach(([x, y], i) => {
    const stage = (frame + i) % 4;
    burst(b, x, y, stage, i * 13 + 5);
  });
  // the muzzle flash at the turret on alternate frames
  if (frame % 2 === 0) {
    b.rect(gx - 2, gy - 3, 5, 3, tn(FLASH, 3));
    b.set(gx - 3, gy - 2, tn(FLASH, 2));
    b.set(gx + 3, gy - 2, tn(FLASH, 2));
    b.set(gx, gy - 5, tn(FLASH, 2));
  }
  return b;
}

export const KILL_W = 96;
export const KILL_H = 72;
export const KILL_FRAMES = 4;

/** An Aegis Skiff shot down by flak, KILL_W x KILL_H: hit, breaking, the fireball, falling wreckage. Play once. */
export function skiffDown(frame: number): PixelBuffer {
  const b = new PixelBuffer(KILL_W, KILL_H);
  const cx = KILL_W / 2;
  const cy = 30;
  if (frame <= 1) {
    const r = mm(rotZ(-0.5), rotY(frame === 0 ? 0.2 : 0.55));
    const m = xformModel(xformModel(skiffModel('walk', 0), I3, [0, 0, -34]), r, [0, 0, 0]);
    const body = renderPrims(m.prims, {
      w: KILL_W,
      h: KILL_H,
      ox: cx,
      oy: cy,
      scale: 1.1,
      cam: CAM,
      decals: m.decals,
      steps: 120,
    });
    b.blit(body, 0, 0);
    burst(b, cx + 8, cy - 4, frame === 0 ? 0 : 1, 7);
    if (frame === 1) {
      burst(b, cx - 12, cy + 2, 0, 9);
      for (let k = 0; k < 6; k++)
        b.set(cx + 20 + k * 2, cy - 8 + k, k % 2 ? tn(PEARL, 4) : tn(EMBER, 3));
    }
    return b;
  }
  if (frame === 2) {
    burst(b, cx, cy, 1, 3);
    burst(b, cx - 10, cy + 4, 1, 4);
    burst(b, cx + 11, cy - 3, 2, 5);
  } else {
    burst(b, cx, cy - 4, 3, 3);
    burst(b, cx + 10, cy - 8, 3, 6);
  }
  // pearl shards and burning debris thrown out (further and lower in the last frame)
  const spread = frame === 2 ? 18 : 30;
  for (let k = 0; k < 9; k++) {
    const a = hash(k, 1, 71) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * spread * (0.5 + hash(k, 2, 71) * 0.6));
    const y = Math.round(cy + Math.sin(a) * spread * 0.6 + (frame === 3 ? 12 : 0));
    const t = new PixelBuffer(4, 3);
    t.rect(0, 0, 2 + (k % 2), 2, k % 3 ? tn(PEARL, 3) : tn(VIOLET, 3));
    if (k % 3 === 0) t.set(2, 1, tn(EMBER, 3));
    outline(t);
    b.blit(t, x - 1, y - 1);
  }
  if (frame === 3)
    for (let y = cy + 6; y < KILL_H - 2; y += 3) b.set(cx - 2 + ((y >> 2) % 3), y, tn(HULL, 3));
  return b;
}
