/**
 * The Vael of the battle board, drawn with the same Canvas 2D kit as the soldiers: chibi proportions but
 * alien and elegant, smooth pearl and violet shells with no hard edges, teal glowing seams and eyes.
 *
 *   paintVael(ctx, 'warden' | 'mote' | 'skitter', 'idle' | 'aim' | 'downed', view, x, y, scale)
 *
 * `aim` is the attack pose. Same conventions as `paintSoldier`.
 */
import type { Ctx } from './geom';
import { css, hull, mix, strokeLine, type Pt } from './geom';
import type { VaelParts } from './parts/vael';
import { PEARL, TEAL, kelVasParts, moteParts, skitterParts, wardenParts } from './parts/vael';
import {
  ENRAGED,
  colossusParts,
  hierarchParts,
  sentryParts,
  skiffParts,
  stalkerParts,
  turretParts,
  walkerParts,
} from './parts/aegis';
import { paintPrims } from './parts/prims';
import type { Local3 } from './space';
import { project, viewOf } from './space';
import type { View } from './types';
import type { SoldierState } from './soldier';

/**
 * `kel_vas` is Kel-Vas, Sentinel Prime, the Act I boss (bible: Enemy roster, Bosses). M4b adds the Lancer (`sentry`),
 * Stalker, Bulwark (`colossus`), Breaker (`walker`), Skiff and Castellan (`hierarch`) (parts/aegis.ts), three looks
 * of them the battle switches to (`stalker_cloak`: cloaked, a ghost with lit seams; `colossus_enraged`: its partner
 * fell; `walker_crippled`: legs destroyed), and the squad's Field Turret (`turret`), drawn with the same kit.
 */
export type VaelKind =
  | 'warden'
  | 'mote'
  | 'skitter'
  | 'kel_vas'
  | 'sentry'
  | 'stalker'
  | 'stalker_cloak'
  | 'colossus'
  | 'colossus_enraged'
  | 'walker'
  | 'walker_crippled'
  | 'skiff'
  | 'hierarch'
  | 'turret';
export const VAEL_KINDS: readonly VaelKind[] = [
  'warden',
  'mote',
  'skitter',
  'kel_vas',
  'sentry',
  'stalker',
  'stalker_cloak',
  'colossus',
  'colossus_enraged',
  'walker',
  'walker_crippled',
  'skiff',
  'hierarch',
  'turret',
];
/** The Aegis constructs added in M4b (and the turret), each with its own parts builder. */
export const M4B_CONSTRUCTS: readonly VaelKind[] = VAEL_KINDS.slice(4);

export function isVaelKind(k: string): k is VaelKind {
  return (VAEL_KINDS as readonly string[]).includes(k);
}

/** Figure height in rig units (feet or hover glow to the top of the shell or tail). */
export function vaelHeight(kind: VaelKind): number {
  return HEIGHT[kind];
}
const HEIGHT: Record<VaelKind, number> = {
  warden: 84,
  mote: 41,
  skitter: 34,
  kel_vas: 96,
  sentry: 80,
  stalker: 66,
  stalker_cloak: 66,
  colossus: 82,
  colossus_enraged: 82,
  walker: 90,
  walker_crippled: 90,
  skiff: 70,
  hierarch: 96,
  turret: 34,
};
/** Kinds laid down by a canvas rotation when downed (the upright ones); the rest build their own wreck. */
const FALLS: ReadonlySet<VaelKind> = new Set<VaelKind>([
  'warden',
  'kel_vas',
  'sentry',
  'stalker',
  'stalker_cloak',
  'hierarch',
]);
/** Contact shadow half-width (rig units). */
const SHADOW_W: Record<VaelKind, number> = {
  warden: 22,
  mote: 13,
  skitter: 20,
  kel_vas: 26,
  sentry: 18,
  stalker: 22,
  stalker_cloak: 14,
  colossus: 30,
  colossus_enraged: 30,
  walker: 40,
  walker_crippled: 44,
  skiff: 34,
  hierarch: 18,
  turret: 15,
};
/** Hovering kinds: a glow on the deck under them. */
const HOVERS: ReadonlySet<VaelKind> = new Set<VaelKind>(['mote', 'skiff', 'hierarch']);

export interface VaelOpts {
  lie?: number;
  noShadow?: boolean;
  /** Hover phase for the mote (rig units of lift). */
  time?: number;
}

function parts(kind: VaelKind, state: SoldierState, time: number): VaelParts {
  switch (kind) {
    case 'warden':
      return wardenParts(state, state === 'aim' ? 0.35 : 0);
    case 'mote':
      return moteParts(state, state === 'downed' ? -17 : time);
    case 'skitter':
      return skitterParts(state);
    case 'kel_vas':
      return kelVasParts(state);
    case 'sentry':
      return sentryParts(state);
    case 'stalker':
    case 'stalker_cloak':
      return stalkerParts(state);
    case 'colossus':
      return colossusParts(state);
    case 'colossus_enraged':
      return colossusParts(state, ENRAGED);
    case 'walker':
      return walkerParts(state);
    case 'walker_crippled':
      return walkerParts(state, true);
    case 'skiff':
      return skiffParts(state);
    case 'hierarch':
      return hierarchParts(state);
    case 'turret':
      return turretParts(state);
  }
}

/** The cloaked Stalker: a faint glassy ghost of its shell, its seams and eyes lit, refraction bands across it. */
function paintCloak(
  ctx: Ctx,
  proj: (p: Local3) => { x: number; y: number; z: number },
  set: VaelParts,
): void {
  const body = set.prims.filter((p) => p.k !== 'line');
  const lines = set.prims.filter((p) => p.k === 'line');
  ctx.save();
  ctx.globalAlpha = 0.26;
  paintPrims(ctx, proj, body);
  ctx.restore();
  // a pale rim: each shell plate's outline traced in thin cold light (the limbs stay a faint ghost)
  for (const p of body) {
    if (p.k === 'hull') {
      const pts = hull(p.pts.map(proj));
      strokeLine(ctx, [...pts, pts[0] as Pt], CLOAK_RIM, 0.7, { alpha: 0.75 });
    } else if (p.k === 'dot') {
      const c = proj(p.c);
      ctx.strokeStyle = css(CLOAK_RIM, 0.75);
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(c.x, c.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  paintPrims(ctx, proj, lines);
  // refraction bands: short horizontal streaks over the figure's height
  let top = Infinity;
  let bottom = -Infinity;
  let left = Infinity;
  let right = -Infinity;
  for (const p of body) {
    const pts = p.k === 'hull' ? p.pts : p.k === 'cap' ? [p.a, p.b] : p.k === 'dot' ? [p.c] : [];
    for (const q of pts) {
      const s = proj(q);
      top = Math.min(top, s.y);
      bottom = Math.max(bottom, s.y);
      left = Math.min(left, s.x);
      right = Math.max(right, s.x);
    }
  }
  const h = bottom - top;
  for (let i = 0; i < 7; i++) {
    const y = top + h * (0.1 + i * 0.12);
    const w = (right - left) * (0.35 + ((i * 37) % 5) * 0.08);
    const x = left + ((right - left - w) * ((i * 53) % 7)) / 7;
    ctx.fillStyle = css(i % 2 ? CLOAK_RIM : TEAL, 0.32);
    ctx.fillRect(x, y, w, 0.9);
  }
}
const CLOAK_RIM = 0xbff8f0;

function glow(ctx: Ctx, x: number, y: number, r: number, col: number, a: number): void {
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = css(col, a * (0.1 + 0.1 * i));
    ctx.beginPath();
    ctx.arc(x, y, r * (2.2 - i * 0.45), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function paintVael(
  ctx: Ctx,
  kind: VaelKind,
  state: SoldierState,
  view: View | number,
  x: number,
  y: number,
  scale: number,
  opts: VaelOpts = {},
): void {
  const v = viewOf(view);
  const proj = (p: Local3) => project(v, p);
  const lying = state === 'downed';
  const power = lying ? 0.1 : state === 'aim' ? 1 : 0.75;
  const set = parts(kind, state, opts.time ?? 0);
  const H = vaelHeight(kind);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const sw = SHADOW_W[kind];
  const cloak = kind === 'stalker_cloak';
  if (lying && !FALLS.has(kind) && kind !== 'skitter' && kind !== 'mote') {
    // the heavy constructs build their own wreck: only a shadow and a mirror for variety
    if (!opts.noShadow) {
      ctx.fillStyle = css(0x0c0810, 0.24);
      ctx.beginPath();
      ctx.ellipse(0, 0.4, sw * 1.05, sw * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if ((opts.lie ?? 0) > 0) ctx.scale(-1, 1);
  } else if (lying) {
    ctx.scale(1, 0.8);
    if (!opts.noShadow) {
      ctx.fillStyle = css(0x0c0810, 0.22);
      ctx.beginPath();
      ctx.ellipse(0, 0.4, H * 0.55, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (FALLS.has(kind)) {
      const th = opts.lie ?? -1.2;
      const half = H / 2;
      ctx.translate(-half * Math.sin(th), -9 + half * Math.cos(th));
      ctx.rotate(th);
    } else if (kind === 'skitter') {
      // flipped on its back, legs curled up
      ctx.translate(0, -10);
      ctx.rotate(Math.PI + (opts.lie ?? 0) * 0.2);
    } else {
      ctx.rotate((opts.lie ?? 0.3) * 0.2);
    }
  } else if (!opts.noShadow && !cloak) {
    // a soft contact shadow: two translucent ellipses
    for (const [k, a] of [
      [1.15, 0.14],
      [0.8, 0.22],
    ] as const) {
      ctx.fillStyle = css(0x0c0810, a);
      ctx.beginPath();
      ctx.ellipse(0, 0.4, sw * k, sw * k * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (HOVERS.has(kind) && !lying) {
    // hover glow on the ground
    const k = kind === 'mote' ? 1 : sw / 12;
    ctx.fillStyle = css(TEAL, 0.14);
    ctx.beginPath();
    ctx.ellipse(0, 0.6, 9 * k, 3 * k, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (cloak) paintCloak(ctx, proj, set);
  else paintPrims(ctx, proj, set.prims);
  const eyeCol = set.eyeCol ?? TEAL;

  // glowing eyes (only those on the camera-facing side of the head)
  const hz = proj(set.head).z;
  for (const e of set.eyes) {
    const p = proj(e.c);
    if (p.z - hz < 0.8) continue;
    const r = e.r;
    glow(ctx, p.x, p.y, r, eyeCol, power);
    ctx.fillStyle = css(mix(eyeCol, 0x0c2a2c, 0.35 * (1 - power)));
    ctx.beginPath();
    ctx.ellipse(
      p.x,
      p.y,
      r * (0.4 + 0.6 * Math.min(1, Math.abs(v.sa) + 0.25)),
      r,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.fillStyle = css(PEARL, 0.5 + 0.4 * power);
    ctx.beginPath();
    ctx.arc(p.x - r * 0.25, p.y - r * 0.3, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
