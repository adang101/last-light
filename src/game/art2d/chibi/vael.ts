/**
 * The Vael of the battle board, drawn with the same Canvas 2D kit as the soldiers: chibi proportions but
 * alien and elegant, smooth pearl and violet shells with no hard edges, teal glowing seams and eyes.
 *
 *   paintVael(ctx, 'warden' | 'mote' | 'skitter', 'idle' | 'aim' | 'downed', view, x, y, scale)
 *
 * `aim` is the attack pose. Same conventions as `paintSoldier`.
 */
import type { Ctx } from './geom';
import { css, mix } from './geom';
import type { VaelParts } from './parts/vael';
import { PEARL, TEAL, kelVasParts, moteParts, skitterParts, wardenParts } from './parts/vael';
import { paintPrims } from './parts/prims';
import type { Local3 } from './space';
import { project, viewOf } from './space';
import type { View } from './types';
import type { SoldierState } from './soldier';

/** `kel_vas` is Kel-Vas, Sentinel Prime, the Act I boss (bible: Enemy roster, Bosses). */
export type VaelKind = 'warden' | 'mote' | 'skitter' | 'kel_vas';
export const VAEL_KINDS: readonly VaelKind[] = ['warden', 'mote', 'skitter', 'kel_vas'];

export function isVaelKind(k: string): k is VaelKind {
  return (VAEL_KINDS as readonly string[]).includes(k);
}

/** Figure height in rig units (feet or hover glow to the top of the shell or tail). */
export function vaelHeight(kind: VaelKind): number {
  return kind === 'kel_vas' ? 96 : kind === 'warden' ? 84 : kind === 'mote' ? 41 : 34;
}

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
  }
}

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

  const sw = kind === 'kel_vas' ? 26 : kind === 'warden' ? 22 : kind === 'mote' ? 13 : 20;
  if (lying) {
    ctx.scale(1, 0.8);
    if (!opts.noShadow) {
      ctx.fillStyle = css(0x0c0810, 0.22);
      ctx.beginPath();
      ctx.ellipse(0, 0.4, H * 0.55, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (kind === 'warden' || kind === 'kel_vas') {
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
  } else if (!opts.noShadow) {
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

  if (kind === 'mote' && !lying) {
    // hover glow on the ground
    ctx.fillStyle = css(TEAL, 0.14);
    ctx.beginPath();
    ctx.ellipse(0, 0.6, 9, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  paintPrims(ctx, proj, set.prims);

  // glowing eyes (only those on the camera-facing side of the head)
  const hz = proj(set.head).z;
  for (const e of set.eyes) {
    const p = proj(e.c);
    if (p.z - hz < 0.8) continue;
    const r = e.r;
    glow(ctx, p.x, p.y, r, TEAL, power);
    ctx.fillStyle = css(mix(TEAL, 0x0c2a2c, 0.35 * (1 - power)));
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
