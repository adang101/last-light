/**
 * Baking: turns the 3D models into the images the game uses. Unit atlases (painted by the 2D chibi kit) hold,
 * per unit kind, 8 facings x poses (idle, aim) + 4 downed frames; they are screen-space art, so a sprite is
 * valid at every one of the four camera rotations. The board is baked per rotation (3D).
 */
import type { TileType } from '../../shared/battle';
import type { ArtKind } from '../art/unitArt';
import { Foundry } from './foundry';
import { type ShieldSize, buildShieldShell } from './hero/shield';
import { drawOutlined, sideOfKind } from './outline';
import { UNIT_FRAME, renderPropFrame } from './stage';
import { paintUnitFrame } from '../art2d/chibi/battle';

export const FACINGS = 8;
export const DOWNED_FACINGS = 4;

export const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

export function shieldSize(kind: ArtKind): ShieldSize {
  if (kind === 'kel_vas' || kind === 'walker' || kind === 'walker_crippled' || kind === 'skiff')
    return 'prime';
  return kind === 'mote' || kind === 'skitter' || kind === 'turret' ? 'small' : 'tall';
}

/**
 * Units are small on screen (a soldier is ~38 world px tall) and the frame is tight around them, so they are
 * baked denser than the board: more texels per world pixel keeps them crisp at the close zoom and on DPR 2
 * phones.
 */
export const UNIT_BAKE_BOOST = 1.35;

export interface AtlasInfo {
  canvas: HTMLCanvasElement;
  frameW: number;
  frameH: number;
  scale: number;
}

export const ATLAS_ROWS = { idle: 0, aim: 1, downed: 2 } as const;

/** Frames of one atlas, for progress accounting. */
export const FRAMES_PER_KIND = FACINGS;

export function atlasLayout(scale: number): {
  frameW: number;
  frameH: number;
  w: number;
  h: number;
} {
  const frameW = Math.ceil(UNIT_FRAME.w * scale);
  const frameH = Math.ceil(UNIT_FRAME.h * scale);
  return { frameW, frameH, w: frameW * FACINGS, h: frameH * 3 };
}

export interface AtlasBuild {
  info: AtlasInfo;
  /** Render the downed and aim rows (cheap for the 2D figures: nothing is left to do after boot). */
  bakeAim(onFrame?: () => Promise<void> | void): Promise<void>;
  dispose(): void;
}

/**
 * The unit atlas of one kind, painted by the 2D chibi kit (art2d/chibi): 8 facings x idle / aim rows plus 4
 * downed frames at the same layout and feet anchor the 3D models used. Each frame gets the side outline and halo.
 */
function paintAtlas(kind: ArtKind, scale: number): HTMLCanvasElement {
  scale *= UNIT_BAKE_BOOST;
  const { frameW, frameH, w, h } = atlasLayout(scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const tmp = document.createElement('canvas');
  tmp.width = frameW;
  tmp.height = frameH;
  const t = tmp.getContext('2d') as CanvasRenderingContext2D;
  const side = sideOfKind(kind);
  const rows: [number, 'idle' | 'aim' | 'downed', number][] = [
    [ATLAS_ROWS.idle, 'idle', FACINGS],
    [ATLAS_ROWS.aim, 'aim', FACINGS],
    [ATLAS_ROWS.downed, 'downed', DOWNED_FACINGS],
  ];
  for (const [row, state, n] of rows)
    for (let i = 0; i < n; i++) {
      t.clearRect(0, 0, frameW, frameH);
      paintUnitFrame(t, kind, state, i, 0, 0, frameW / UNIT_FRAME.w);
      drawOutlined(g, tmp, i * frameW, row * frameH, frameW, frameH, side, scale);
    }
  return canvas;
}

/** Bake the whole unit atlas now (no WebGL involved). Progress ticks once per facing. */
export async function bakeUnitAtlas(
  kind: ArtKind,
  scale: number,
  onFrame?: () => Promise<void> | void,
): Promise<AtlasBuild> {
  const canvas = paintAtlas(kind, scale);
  for (let i = 0; i < FACINGS; i++) await onFrame?.();
  const lay = atlasLayout(scale * UNIT_BAKE_BOOST);
  return {
    info: { canvas, frameW: lay.frameW, frameH: lay.frameH, scale: scale * UNIT_BAKE_BOOST },
    bakeAim: async () => undefined,
    dispose: () => undefined,
  };
}

/** Synchronous variant for lazily baking a single missing kind. */
export function bakeUnitAtlasSync(kind: ArtKind, scale: number): HTMLCanvasElement {
  return paintAtlas(kind, scale);
}

/** Frame of the shield shell sprite (world px, feet anchored). */
export const SHIELD_FRAME = { x: -40, y: -66, w: 80, h: 88 };

export function bakeShield(f: Foundry, size: ShieldSize, scale: number): HTMLCanvasElement {
  return renderPropFrame(f, buildShieldShell(size), SHIELD_FRAME, scale, {
    bloom: true,
    shadows: false,
  });
}

export type { TileType };
