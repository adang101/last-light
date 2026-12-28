/**
 * Flat, hand-drawn placeholder for every Eden texture (see art.ts): the same keys, frames and anchors as the
 * 3D bake, so the Eden scene runs without WebGL, before the bake lands, and in tests. Terrain is a coloured
 * plinth top with a few glyphs (trees, peaks, mesas, shards); models are simple silhouettes in the same
 * colour language (blue-grey UTSC with warm lights, violet and teal Precursor, near-black and red hostile).
 * The flat pieces (fog, arms, edges, rings, backdrop) use the shared painters in ./decals.
 */
import { coveringFire } from '../pixel/eden/markers';
import { paintSignalPiece } from './signalDecals';
import { paintGroundPiece } from './groundDecals';
import { LOOK_TERRAIN, paintRegionPiece } from './regionDecals';
import { PALETTE as PIXEL_PALETTE, TRANSPARENT } from '../pixel/palette';
import { PALETTE } from '../ui/theme';
import { hash2, makeCanvas, rgb } from '../art/draw';
import {
  FRAMES,
  HEX_R,
  SQUASH,
  TERRAIN_VARIANTS,
  edenTextures,
  type EdenArtSource,
  type EdenFrameName,
  type Frame,
  type AlertTierGlyph,
  type InterceptOutcome,
  type IntelOverlay,
  type PodMark,
  type StorySite,
  type TerrainLook,
} from './art';
import {
  paintAegisLaunch,
  paintAlertTier,
  paintAttackWarning,
  paintCardActorsFlat,
  paintCardBackground,
  paintCardOver,
  paintCardUnder,
  paintContested,
  paintLockIcon,
  paintRunOrderIcon,
  paintUpgradeIcon,
} from './aegisDecals';
import {
  paintBackdrop,
  paintBorder,
  paintBorderFill,
  paintFog,
  paintHover,
  paintPulse,
  paintRiverArm,
  paintRoadArm,
  paintRoadHub,
  paintSelect,
  paintZone,
  paintZoneFill,
  plinth,
} from './decals';
import {
  paintBattleBeacon,
  paintIntel,
  paintPod,
  paintRouteArm,
  paintTarget,
} from './missionDecals';
import { paintStoryBeacon, paintStorySiteFlat } from './storyDecals';
import { paintSalvagePickup, paintSalvageSite } from './salvageDecals';
import { paintKindlingFix, paintKindlingWreck } from './kindlingDecals';
import type { MissionKind, RunOrder, ShuttleUpgradeId } from '../../shared/colony/types';

export interface EdenTextureSpec {
  key: string;
  frame: EdenFrameName;
  w: number;
  h: number;
}

/** Every texture the Eden scene can ask for, with its nominal size. */
export function placeholderEdenSpecs(): EdenTextureSpec[] {
  return edenTextures().map(({ key, frame }) => ({
    key,
    frame,
    w: FRAMES[frame].w,
    h: FRAMES[frame].h,
  }));
}

type Ctx = CanvasRenderingContext2D;

const TOP: Record<string, [number, number]> = {
  flats: [0x6c7646, 0x7b8869],
  forest: [0x45502f, 0x3f4b2f],
  canyon: [0x8a5636, 0xa88d68],
  mountains: [0x6a655e, 0x7f7466],
  glass: [0x17191d, 0x2a2e34],
  ash: [0x9c9a95, 0x75736f],
  coast: [0x7b8869, 0x3f585a],
};

/** Plan point (px from the hex centre) to frame px. */
const at = (f: Frame, x: number, z: number): [number, number] => [
  f.anchor.x + x,
  f.anchor.y + z * SQUASH,
];

function glyphs(g: Ctx, terrain: string, seed: number, site: boolean): void {
  const f = FRAMES.tile;
  const R = HEX_R * 0.7;
  const n = site ? 4 : 9;
  for (let i = 0; i < n; i++) {
    let x = (hash2(i, seed, 1) * 2 - 1) * R;
    let z = (hash2(i, seed, 2) * 2 - 1) * R * 0.85;
    if (site) {
      // Pushed to the back rim.
      x = (i - 1.5) * R * 0.5;
      z = -R * 0.75 + Math.abs(x) * 0.3;
    }
    const [px, py] = at(f, x, z);
    switch (terrain) {
      case 'forest':
        g.fillStyle = rgb(0x2f3a22);
        g.beginPath();
        g.ellipse(px + 1, py + 1, 9, 5, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = rgb(i % 2 ? 0x52603c : 0x5f6c46);
        g.beginPath();
        g.ellipse(px, py - 10, 9, 6, 0, 0, Math.PI * 2);
        g.fill();
        break;
      case 'mountains':
        if (i > 3) break;
        g.fillStyle = rgb(0x4f4b46);
        g.beginPath();
        g.moveTo(px - 18, py + 6);
        g.lineTo(px + 2, py - 34 + i * 6);
        g.lineTo(px + 20, py + 6);
        g.fill();
        g.fillStyle = rgb(0xc9c6bd);
        g.beginPath();
        g.moveTo(px - 4, py - 22 + i * 6);
        g.lineTo(px + 2, py - 34 + i * 6);
        g.lineTo(px + 8, py - 22 + i * 6);
        g.fill();
        break;
      case 'canyon':
        if (i > 2) break;
        g.fillStyle = rgb(0x6a4430);
        g.fillRect(px - 14, py - 10, 28, 12);
        g.fillStyle = rgb(0xa88d68);
        g.fillRect(px - 14, py - 13, 28, 4);
        break;
      case 'glass':
        g.fillStyle = rgb(0x2c3038);
        g.beginPath();
        g.moveTo(px - 3, py);
        g.lineTo(px, py - 14);
        g.lineTo(px + 3, py);
        g.fill();
        break;
      case 'ash':
        g.strokeStyle = rgb(0x2c2a28);
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + 2, py - 14);
        g.moveTo(px + 1, py - 8);
        g.lineTo(px + 6, py - 12);
        g.stroke();
        break;
      default:
        g.fillStyle = rgb(0x55603a);
        g.fillRect(px - 1, py - 4, 2, 4);
    }
  }
}

function drawTerrain(g: Ctx, s: number, key: string): void {
  const [, , terrain, v] = key.split('.') as [string, string, string, string];
  const site = v === 'site';
  const [a, b] = TOP[terrain] ?? [0x666666, 0x777777];
  const grad = g.createLinearGradient(0, FRAMES.tile.anchor.y - 48, 0, FRAMES.tile.anchor.y + 48);
  grad.addColorStop(0, rgb(b));
  grad.addColorStop(1, rgb(a));
  plinth(g, s, grad);
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  if (terrain === 'coast') {
    // Water on the lower right half.
    const [cx, cy] = at(FRAMES.tile, 0, 0);
    g.fillStyle = rgb(0x3f585a);
    g.beginPath();
    g.moveTo(cx + 48, cy - 30);
    g.lineTo(cx - 10, cy + 40);
    g.lineTo(cx + 48, cy + 26);
    g.fill();
  }
  if (terrain === 'ash') {
    g.strokeStyle = 'rgba(80,78,74,0.6)';
    g.lineWidth = 1;
    const [cx, cy] = at(FRAMES.tile, 0, 0);
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.moveTo(cx - 40, cy + i * 9 - 10);
      g.lineTo(cx + 40, cy + i * 9 + 10);
      g.stroke();
    }
  }
  glyphs(g, terrain, site ? 99 : Number(v) * 13 + terrain.length, site);
  g.restore();
}

function shadow(g: Ctx, f: Frame, w: number): void {
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(f.anchor.x + 3, f.anchor.y + 2, w, w * SQUASH * 0.7, 0, 0, Math.PI * 2);
  g.fill();
}

function block(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  face: number,
  top: number,
): void {
  g.fillStyle = rgb(top);
  g.fillRect(x, y - h - 5, w, 5);
  g.fillStyle = rgb(face);
  g.fillRect(x, y - h, w, h);
}

function drawModel(g: Ctx, s: number, key: string): void {
  const f = FRAMES.model;
  const [ax, ay] = [f.anchor.x, f.anchor.y];
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const [, kind, id] = key.split('.') as [string, string, string];
  shadow(g, f, kind === 'settlement' ? 46 : 34);
  if (kind === 'settlement' || kind === 'improvement' || kind === 'construction') {
    const tier = kind === 'settlement' ? Number(id) : 1;
    const n = kind === 'settlement' ? 2 + tier : 2;
    for (let i = 0; i < n; i++) {
      const x = ax - 30 + ((i * 23) % 56);
      const y = ay - 4 + (i % 2) * 10;
      block(g, x, y, 20, 12, 0x6c7886, 0x535c66);
      g.fillStyle = rgb(0xffb35a);
      g.fillRect(x + 8, y - 8, 8, 2);
    }
    if (kind === 'settlement') {
      g.fillStyle = rgb(0x8b96a1);
      g.fillRect(ax - 1, ay - 50, 2, 40);
      g.fillStyle = rgb(PALETTE.squad);
      g.beginPath();
      g.arc(ax, ay - 52, 3, 0, Math.PI * 2);
      g.fill();
    } else if (id === 'farm') {
      g.fillStyle = rgb(0x6b7a3c);
      for (let r = 0; r < 4; r++) g.fillRect(ax - 34, ay + 2 + r * 5, 50, 2.5);
    } else if (id === 'mine' || kind === 'construction') {
      g.strokeStyle = rgb(kind === 'construction' ? 0xb98f2c : 0x7d4c30);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(ax - 10, ay);
      g.lineTo(ax, ay - 40);
      g.lineTo(ax + 10, ay);
      g.stroke();
    } else if (id === 'sensor_mast') {
      g.strokeStyle = rgb(0x8b96a1);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(ax, ay - 60);
      g.stroke();
      g.fillStyle = rgb(0xff4a3a);
      g.fillRect(ax - 1.5, ay - 63, 3, 3);
    } else if (id === 'landing_pad') {
      g.strokeStyle = rgb(0xb98f2c);
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(ax, ay, 22, 22 * SQUASH, 0, 0, Math.PI * 2);
      g.stroke();
    } else if (id === 'dig_site') {
      g.fillStyle = rgb(0x1c1814);
      g.beginPath();
      g.ellipse(ax, ay + 4, 16, 9, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'feature') {
    const hostile = id === 'foundry' || id === 'stronghold' || id === 'pylon';
    if (id === 'ruin') {
      block(g, ax - 20, ay, 10, 14, 0x8e8994, 0x5d5868);
      block(g, ax + 4, ay + 4, 18, 5, 0x8e8994, 0x5d5868);
    } else {
      const body = hostile ? 0x3d3349 : 0x9c8fc0;
      const glow = hostile ? 0xff4636 : 0x2fe0cc;
      g.fillStyle = rgb(hostile ? 0x241f2c : 0x463a62);
      g.fillRect(ax - 26, ay - 4, 52, 8);
      g.fillStyle = rgb(body);
      g.beginPath();
      g.moveTo(ax - 12, ay);
      g.lineTo(ax - 3, ay - (hostile ? 44 : 56));
      g.lineTo(ax + 3, ay - (hostile ? 44 : 56));
      g.lineTo(ax + 12, ay);
      g.fill();
      if (hostile) {
        for (const sx of [-22, -14, 14, 22]) {
          g.beginPath();
          g.moveTo(ax + sx - 3, ay);
          g.lineTo(ax + sx * 1.15, ay - 26);
          g.lineTo(ax + sx + 3, ay);
          g.fill();
        }
      }
      g.fillStyle = rgb(glow);
      g.fillRect(ax - 1, ay - (hostile ? 36 : 48), 2, hostile ? 26 : 40);
    }
  }
  g.restore();
}

function drawShuttle(g: Ctx, s: number): void {
  const f = FRAMES.shuttle;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  shadow(g, f, 14);
  const x = f.anchor.x;
  const y = f.anchor.y - 34;
  g.fillStyle = rgb(0x6c7886);
  g.beginPath();
  g.moveTo(x - 16, y + 6);
  g.lineTo(x + 16, y - 6);
  g.lineTo(x + 10, y + 6);
  g.lineTo(x - 14, y + 12);
  g.fill();
  g.fillStyle = rgb(0xbfe4ff, 0.8);
  g.fillRect(x - 10, y + 12, 4, 3);
  g.fillRect(x + 4, y + 8, 4, 3);
  g.restore();
}

/** The dropship: the shuttle's wedge mirrored (nose to the left), gunmetal, a blue stripe and beacon. */
function drawDropship(g: Ctx, s: number): void {
  const f = FRAMES.shuttle;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  shadow(g, f, 16);
  const x = f.anchor.x;
  const y = f.anchor.y - 34;
  g.fillStyle = rgb(0x4f5862);
  g.beginPath();
  g.moveTo(x + 18, y + 6);
  g.lineTo(x - 18, y - 7);
  g.lineTo(x - 12, y + 8);
  g.lineTo(x + 16, y + 14);
  g.fill();
  g.fillStyle = rgb(0x2a3038);
  g.fillRect(x + 12, y - 4, 4, 10);
  g.strokeStyle = rgb(PALETTE.squad);
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x + 14, y + 6);
  g.lineTo(x - 12, y - 3);
  g.stroke();
  g.fillStyle = rgb(PALETTE.squad);
  g.beginPath();
  g.arc(x + 6, y - 2, 2.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgb(0xbfe4ff, 0.8);
  g.fillRect(x - 10, y + 12, 4, 3);
  g.fillRect(x + 6, y + 15, 4, 3);
  g.restore();
}

/** The squad marker: a blue-rimmed disc, four little figures and a mast with a blue beacon. */
function drawSquad(g: Ctx, s: number): void {
  const f = FRAMES.marker;
  const { x: ax, y: ay } = f.anchor;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(ax + 2, ay + 2, 21, 21 * SQUASH, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgb(0x1b2733);
  g.strokeStyle = rgb(PALETTE.squad);
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(ax, ay, 19, 19 * SQUASH, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  for (const [dx, dz] of [
    [-8, 0],
    [8, 1],
    [-1, -8],
    [0, 8],
  ] as const) {
    const x = ax + dx;
    const y = ay + dz * SQUASH;
    g.fillStyle = rgb(0x48523c);
    g.fillRect(x - 2, y - 5, 4, 5);
    g.fillStyle = rgb(0x6f7c8a);
    g.fillRect(x - 2.5, y - 10, 5, 5);
    g.beginPath();
    g.arc(x, y - 12, 2, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = rgb(0x8b96a1);
  g.fillRect(ax + 12, ay - 38, 1.5, 34);
  g.fillStyle = rgb(PALETTE.squad);
  g.beginPath();
  g.moveTo(ax + 13.5, ay - 36);
  g.lineTo(ax + 21, ay - 33);
  g.lineTo(ax + 13.5, ay - 30);
  g.fill();
  g.beginPath();
  g.arc(ax + 12.75, ay - 40, 2.8, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Flat Aegis drop pods coming down (SHUTTLE frame): pearl teardrops with red heat trails. */
function drawAegisInbound(g: Ctx, s: number): void {
  const f = FRAMES.shuttle;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  shadow(g, f, 14);
  for (const [dx, y, k] of [
    [0, 38, 1],
    [-12, 24, 0.8],
    [12, 18, 0.75],
  ] as const) {
    const x = f.anchor.x + dx;
    const trail = g.createLinearGradient(0, y - 30 * k, 0, y);
    trail.addColorStop(0, 'rgba(255,74,58,0)');
    trail.addColorStop(1, 'rgba(255,74,58,0.7)');
    g.fillStyle = trail;
    g.fillRect(x - 3 * k, y - 30 * k, 6 * k, 30 * k);
    g.fillStyle = rgb(0x9a84b4);
    g.beginPath();
    g.ellipse(x, y, 5 * k, 8 * k, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = rgb(0xff7a3a);
    g.beginPath();
    g.ellipse(x, y + 5 * k, 4 * k, 3 * k, 0, 0, Math.PI);
    g.fill();
    g.fillStyle = rgb(0x2fe0cc);
    g.fillRect(x - 4 * k, y - 1, 8 * k, 1.5);
  }
  g.restore();
}

/** The flat Aegis strike force (MARKER frame): a red-rimmed disc, two opened pods, a hovering drone. */
function drawAegisForce(g: Ctx, s: number): void {
  const f = FRAMES.marker;
  const { x: ax, y: ay } = f.anchor;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(ax + 2, ay + 2, 21, 21 * SQUASH, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgb(0x1d1622);
  g.strokeStyle = rgb(PALETTE.vael);
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(ax, ay, 19, 19 * SQUASH, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  for (const [dx, dy] of [
    [-6, -2],
    [7, 3],
  ] as const) {
    g.fillStyle = rgb(0x9a84b4);
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(ax + dx, ay + dy);
      g.lineTo(ax + dx + sx * 7, ay + dy - 9);
      g.lineTo(ax + dx + sx * 2, ay + dy - 2);
      g.fill();
    }
    g.fillStyle = rgb(0x2fe0cc);
    g.beginPath();
    g.arc(ax + dx, ay + dy - 3, 2.2, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = rgb(0xc4b6d2);
  g.beginPath();
  g.ellipse(ax, ay - 34, 7, 3.5, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgb(0x2fe0cc);
  g.beginPath();
  g.arc(ax + 5, ay - 34, 1.8, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** A flat Wall piece: rampart blocks along edge `dir` (or every edge for the full ring), or the post. */
function drawWall(g: Ctx, s: number, dirs: readonly number[], post: boolean): void {
  const f = FRAMES.model;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const A = HEX_R * 0.54 * 1.25;
  const half = A * Math.tan(Math.PI / 6);
  for (const d of dirs) {
    const a = (-60 * d * Math.PI) / 180;
    const [ux, uz] = [Math.cos(a), Math.sin(a)];
    const [tx, tz] = [-uz, ux];
    const p0 = at(f, ux * A - tx * half, uz * A - tz * half);
    const p1 = at(f, ux * A + tx * half, uz * A + tz * half);
    g.strokeStyle = rgb(0x5c5d58);
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(p0[0], p0[1] + 2);
    g.lineTo(p1[0], p1[1] + 2);
    g.stroke();
    g.strokeStyle = rgb(0x8d8f8a);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(p0[0], p0[1] - 3);
    g.lineTo(p1[0], p1[1] - 3);
    g.stroke();
    g.strokeStyle = rgb(0x8a7a58);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(p0[0], p0[1] - 7);
    g.lineTo(p1[0], p1[1] - 7);
    g.stroke();
  }
  if (post) {
    const { x: ax, y: ay } = f.anchor;
    g.fillStyle = rgb(0x8a7a58);
    g.beginPath();
    g.ellipse(ax, ay, 11, 7, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = rgb(0x8b96a1);
    g.fillRect(ax - 5, ay - 30, 1.5, 28);
    g.fillRect(ax + 3.5, ay - 30, 1.5, 28);
    block(g, ax - 7, ay - 28, 14, 8, 0x434c57, 0x535c66);
    g.fillStyle = rgb(0xffb35a);
    g.fillRect(ax - 3, ay - 33, 6, 2);
  }
  g.restore();
}

/** A flat Turret Nest: a sandbag ring, a pedestal and twin barrels to the front right. */
function drawTurretNest(g: Ctx, s: number): void {
  const f = FRAMES.model;
  const { x: ax, y: ay } = f.anchor;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  shadow(g, f, 30);
  g.strokeStyle = rgb(0x8a7a58);
  g.lineWidth = 6;
  g.beginPath();
  g.ellipse(ax, ay, 26, 26 * SQUASH, 0, 0.3, Math.PI * 2 - 0.9);
  g.stroke();
  block(g, ax - 7, ay - 2, 14, 12, 0x2a3038, 0x5e6a58);
  g.strokeStyle = rgb(0x2a3038);
  g.lineWidth = 2.5;
  for (const dy of [-2, 2]) {
    g.beginPath();
    g.moveTo(ax + 4, ay - 16 + dy);
    g.lineTo(ax + 26, ay - 10 + dy);
    g.stroke();
  }
  g.fillStyle = rgb(0xffb23e);
  g.fillRect(ax + 14, ay - 24, 2.5, 2.5);
  g.restore();
}

function drawCard(g: Ctx, s: number, outcome: InterceptOutcome): void {
  paintCardBackground(g, s, outcome);
  paintCardUnder(g, s, outcome);
  paintCardActorsFlat(g, s, outcome);
  paintCardOver(g, s, outcome);
}

/**
 * Covering fire (M4c) over the shuttle: every source draws the pixel art (1 art px = 2 nominal px), at `s` px per
 * nominal px.
 */
export function paintCoveringFire(g: Ctx, s: number, frame: number): void {
  const b = coveringFire(frame);
  const k = 2 * s;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const c = b.px[y * b.w + x] as number;
      if (c === TRANSPARENT) continue;
      g.fillStyle = PIXEL_PALETTE[c] as string;
      g.fillRect(x * k, y * k, k, k);
    }
}

/** Draw one texture onto a context with an identity transform, at `s` px per nominal px. */
export function drawEdenSpec(g: Ctx, s: number, spec: EdenTextureSpec): void {
  const k = spec.key;
  const dir = Number(k.split('.').pop());
  if (paintSignalPiece(g, s, k)) return;
  if (paintGroundPiece(g, s, k)) return;
  if (paintRegionPiece(g, s, k)) return;
  if (k.startsWith('eden.look.')) {
    // M4f: a regional look is its terrain here
    const [, , look, v] = k.split('.');
    const variant = v === 'site' ? v : Number(v) % TERRAIN_VARIANTS;
    return drawTerrain(g, s, `eden.terrain.${LOOK_TERRAIN[look as TerrainLook]}.${variant}`);
  }
  if (k.startsWith('eden.terrain.')) return drawTerrain(g, s, k);
  if (k.startsWith('eden.fog.')) return paintFog(g, s, dir);
  if (k.startsWith('eden.river.')) return paintRiverArm(g, s, dir);
  if (k === 'eden.road.hub') return paintRoadHub(g, s);
  if (k.startsWith('eden.road.')) return paintRoadArm(g, s, dir);
  if (k === 'eden.border.fill') return paintBorderFill(g, s);
  if (k.startsWith('eden.border.')) return paintBorder(g, s, dir);
  if (k === 'eden.zone.fill') return paintZoneFill(g, s);
  if (k.startsWith('eden.zone.')) return paintZone(g, s, dir);
  if (k === 'eden.select') return paintSelect(g, s);
  if (k === 'eden.hover') return paintHover(g, s);
  if (k === 'eden.pulse') return paintPulse(g, s);
  if (k === 'eden.backdrop') return paintBackdrop(g, s, spec.w, spec.h);
  if (k === 'eden.shuttle') return drawShuttle(g, s);
  if (k === 'eden.dropship') return drawDropship(g, s);
  if (k.startsWith('eden.covering.')) return paintCoveringFire(g, s, dir);
  if (k === 'eden.squad') return drawSquad(g, s);
  if (k === 'eden.beacon.battle') return paintBattleBeacon(g, s);
  if (k === 'eden.beacon.story') return paintStoryBeacon(g, s);
  if (k === 'eden.salvage.site') return paintSalvageSite(g, s);
  if (k === 'eden.salvage.pickup') return paintSalvagePickup(g, s);
  if (k === 'eden.kindling.fix') return paintKindlingFix(g, s);
  if (k.startsWith('eden.kindling.wreck.'))
    return paintKindlingWreck(g, s, Number(k.split('.')[3]), Number(k.split('.')[4]));
  if (k.startsWith('eden.story.')) return paintStorySiteFlat(g, s, k.slice(11) as StorySite);
  if (k.startsWith('eden.target.')) return paintTarget(g, s, k.slice(12) as MissionKind);
  if (k.startsWith('eden.intel.')) return paintIntel(g, s, k.slice(11) as IntelOverlay);
  if (k.startsWith('eden.route.')) return paintRouteArm(g, s, dir);
  if (k.startsWith('eden.strike.')) return paintRouteArm(g, s, dir, true);
  if (k.startsWith('eden.pod.')) return paintPod(g, s, k.slice(9) as PodMark);
  if (k === 'eden.wall.core') return drawWall(g, s, [], true);
  if (k.startsWith('eden.wall.')) return drawWall(g, s, [dir], false);
  if (k === 'eden.improvement.wall') return drawWall(g, s, [0, 1, 2, 3, 4], true);
  if (k === 'eden.improvement.turret_nest') return drawTurretNest(g, s);
  if (k.startsWith('eden.contested.')) return paintContested(g, s, dir);
  if (k === 'eden.attack.warning') return paintAttackWarning(g, s);
  if (k === 'eden.aegis.inbound') return drawAegisInbound(g, s);
  if (k === 'eden.aegis.force') return drawAegisForce(g, s);
  if (k === 'eden.aegis.launch') return paintAegisLaunch(g, s);
  if (k.startsWith('eden.intercept.')) return drawCard(g, s, k.slice(15) as InterceptOutcome);
  if (k.startsWith('eden.order.')) return paintRunOrderIcon(g, s, k.slice(11) as RunOrder);
  if (k.startsWith('eden.upgrade.')) return paintUpgradeIcon(g, s, k.slice(13) as ShuttleUpgradeId);
  if (k === 'eden.icon.lock') return paintLockIcon(g, s);
  if (k.startsWith('eden.alert.'))
    return paintAlertTier(g, s, Number(k.slice(11)) as AlertTierGlyph);
  return drawModel(g, s, k);
}

export const placeholderEdenArt: EdenArtSource = {
  baked: false,
  async load(scene, dpr) {
    for (const spec of placeholderEdenSpecs()) {
      // what an earlier source put up may be on screen already (the Alert chip's glyph): it stays
      if (scene.textures.exists(spec.key)) continue;
      const s = spec.frame === 'backdrop' ? 1 : dpr;
      const canvas = makeCanvas(spec.w * s, spec.h * s);
      drawEdenSpec(canvas.getContext('2d', { willReadFrequently: true }) as Ctx, s, spec);
      scene.textures.addCanvas(spec.key, canvas);
    }
  },
};
