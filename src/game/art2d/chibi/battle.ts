/**
 * Battle frames of the chibi soldiers and Vael: the facing-to-view table, the frame geometry shared with the
 * 3D sprite atlas (UNIT_FRAME 80 x 88 world px, feet anchor at (40, 66)), and `paintUnitFrame`, which draws
 * one frame of the board's atlas. The renderer's facing index is 0 = toward the camera, then clockwise on
 * screen: 1 SW, 2 W, 3 NW, 4 N (away), 5 NE, 6 E, 7 SE. Five views are drawn; SW, W and NW are the mirror
 * images of SE, E and NE.
 */
import type { Ctx } from './geom';
import type { SoldierKind, SoldierState } from './soldier';
import { isSoldierKind, paintSoldier, soldierHeight } from './soldier';
import type { View } from './types';
import type { VaelKind } from './vael';
import { isVaelKind, paintVael, vaelHeight } from './vael';

export type UnitKind = SoldierKind | VaelKind;
export type UnitState = SoldierState;

/** Sprite frame in world px relative to the unit's feet (mirrors art3d/stage.ts UNIT_FRAME). */
export const BATTLE_FRAME = { x: -40, y: -66, w: 80, h: 88 } as const;
export const FACINGS = 8;
export const DOWNED_FACINGS = 4;

export interface FacingView {
  view: View;
  mirror: boolean;
}

/** Which drawn view (and mirror) each of the 8 board facings uses. */
export const FACING_VIEWS: readonly FacingView[] = [
  { view: 'front', mirror: false }, // 0 S, toward the camera
  { view: 'front3q', mirror: true }, // 1 SW
  { view: 'side', mirror: true }, // 2 W
  { view: 'back3q', mirror: true }, // 3 NW
  { view: 'back', mirror: false }, // 4 N, away
  { view: 'back3q', mirror: false }, // 5 NE
  { view: 'side', mirror: false }, // 6 E
  { view: 'front3q', mirror: false }, // 7 SE
];

/** The four facings of the 2D fallback (0 SE, 1 SW, 2 NW, 3 NE) as board facing indices. */
export const FALLBACK_FACINGS: readonly number[] = [7, 1, 3, 5];

/** Lying angle (canvas rotation) of a downed frame 0..3 (S, W, N, E): head to the lower left, upper left... */
export const DOWNED_LIE: readonly number[] = [-1.9, -1.2, 1.2, 1.9];

/** World px per rig unit of a kind, so a standing figure reaches its head height on the board. */
export function unitWorldScale(kind: UnitKind): number {
  return isSoldierKind(kind) ? HEAD_TOP[kind] / soldierHeight(kind) : vaelWorldScale(kind);
}

const HEAD_TOP: Record<SoldierKind, number> = {
  rifleman: 38,
  marksman: 38,
  heavy: 39,
  medic: 37,
  engineer: 38,
  scout: 37,
};

function vaelWorldScale(kind: VaelKind): number {
  return VAEL_TOP[kind] / vaelHeight(kind);
}
/** World px to the top of the figure; Kel-Vas towers over a warden (about 1.6 tiles to the crown). */
const VAEL_TOP: Record<VaelKind, number> = {
  warden: 47,
  mote: 23,
  skitter: 20,
  kel_vas: 60,
  // M4b: a Lancer stands a little under a Sentinel, a Stalker hunches low, a Bulwark is broad and tall, a Breaker
  // nearly fills the frame, a Skiff hovers about a tile and a half up, the Castellan towers like Kel-Vas.
  sentry: 45,
  stalker: 37,
  stalker_cloak: 37,
  colossus: 50,
  colossus_enraged: 50,
  walker: 60,
  walker_crippled: 60,
  skiff: 50,
  hierarch: 56,
  turret: 19,
};

/**
 * Draws one atlas frame with its top-left at (ox, oy) in output pixels; `s` is output pixels per world px.
 * `facing` is the board facing 0..7 (downed frames use 0..3 with `state` 'downed').
 */
export function paintUnitFrame(
  ctx: Ctx,
  kind: UnitKind,
  state: UnitState,
  facing: number,
  ox: number,
  oy: number,
  s: number,
  opts: { noShadow?: boolean; time?: number } = {},
): void {
  const ax = ox - BATTLE_FRAME.x * s;
  const ay = oy - BATTLE_FRAME.y * s;
  const k = unitWorldScale(kind) * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, BATTLE_FRAME.w * s, BATTLE_FRAME.h * s);
  ctx.clip();
  if (state === 'downed') {
    const i = ((facing % DOWNED_FACINGS) + DOWNED_FACINGS) % DOWNED_FACINGS;
    const lie = DOWNED_LIE[i] as number;
    ctx.translate(ax, ay);
    const l = lie;
    if (isSoldierKind(kind))
      paintSoldier(ctx, kind, 'downed', 'front', 0, 0, k, { lie: l, noShadow: opts.noShadow });
    else paintVael(ctx, kind, 'downed', 'front3q', 0, 0, k, { lie: l, noShadow: opts.noShadow });
  } else {
    const fv = FACING_VIEWS[((facing % FACINGS) + FACINGS) % FACINGS] as FacingView;
    ctx.translate(ax, ay);
    if (fv.mirror) ctx.scale(-1, 1);
    if (isSoldierKind(kind))
      paintSoldier(ctx, kind, state, fv.view, 0, 0, k, { noShadow: opts.noShadow });
    else if (isVaelKind(kind))
      paintVael(ctx, kind, state, fv.view, 0, 0, k, { noShadow: opts.noShadow, time: opts.time });
  }
  ctx.restore();
}

export interface Atlas {
  canvas: HTMLCanvasElement;
  frameW: number;
  frameH: number;
}

/** Atlas layout shared with art3d: 8 facings across, rows idle / aim / downed (4 frames). */
export function atlasSize(s: number): { frameW: number; frameH: number; w: number; h: number } {
  const frameW = Math.ceil(BATTLE_FRAME.w * s);
  const frameH = Math.ceil(BATTLE_FRAME.h * s);
  return { frameW, frameH, w: frameW * FACINGS, h: frameH * 3 };
}

/** Paints a row of the atlas (0 idle, 1 aim, 2 downed) into `ctx`. */
export function paintAtlasRow(
  ctx: Ctx,
  kind: UnitKind,
  row: 0 | 1 | 2,
  s: number,
  noShadow = false,
): void {
  const { frameW, frameH } = atlasSize(s);
  const n = row === 2 ? DOWNED_FACINGS : FACINGS;
  for (let i = 0; i < n; i++) {
    const state: UnitState = row === 0 ? 'idle' : row === 1 ? 'aim' : 'downed';
    paintUnitFrame(ctx, kind, state, i, i * frameW, row * frameH, frameW / BATTLE_FRAME.w, {
      noShadow,
    });
  }
}
