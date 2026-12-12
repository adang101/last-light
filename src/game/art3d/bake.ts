/**
 * Baking: turns the 3D models into the images the game uses. Unit atlases hold, per unit kind,
 * 8 facings x poses (idle, aim) + 4 downed frames; lighting is attached to the camera, so a sprite is
 * valid at every one of the four camera rotations. The board is baked per rotation.
 */
import type { Group } from 'three';
import type { TileType } from '../../shared/battle';
import type { ArtKind } from '../art/unitArt';
import { yawForGroundAngle } from './camera';
import { Foundry } from './foundry';
import { MaterialLib } from './materials';
import { buildShieldShell } from './hero/shield';
import { makeUnit } from './units';
import { drawOutlined, sideOfKind } from './outline';
import { UNIT_FRAME, UnitStage, renderPropFrame } from './stage';

export const FACINGS = 8;
export const DOWNED_FACINGS = 4;

export interface Posable {
  root: Group;
  pose(p: 'idle' | 'aim' | 'downed'): void;
}

/** The hero characters (src/game/art3d/hero) at in-game detail; one look per art kind. */
export function makeUnitModel(kind: ArtKind, lib: MaterialLib): Posable {
  void lib; // the hero characters own their materials (shared, cached textures)
  return makeUnit(kind);
}

/** Vael units glow (seams, eyes), so only they pay for the bloom pass. */
function hasGlow(kind: ArtKind): boolean {
  return kind === 'mote' || kind === 'skitter' || kind === 'warden';
}

export const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

export function shieldSize(kind: ArtKind): 'small' | 'tall' {
  return kind === 'mote' || kind === 'skitter' ? 'small' : 'tall';
}

/**
 * Units are small on screen (a soldier is ~38 world px tall) and the frame is tight around them, so they are
 * baked denser than the board: more texels per world pixel keeps them crisp at the close zoom and on DPR 2
 * phones, while the atlas stays smaller than the old, emptier frames.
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
  /** Render the downed and aim rows. Called after boot so the loading bar only waits for idle. */
  bakeAim(onFrame?: () => Promise<void> | void): Promise<void>;
  dispose(): void;
}

/** Render the idle row of a unit atlas now; the downed and aim rows follow via `bakeAim`. */
export async function bakeUnitAtlas(
  f: Foundry,
  lib: MaterialLib,
  kind: ArtKind,
  scale: number,
  onFrame?: () => Promise<void> | void,
): Promise<AtlasBuild> {
  scale *= UNIT_BAKE_BOOST;
  const { frameW, frameH, w, h } = atlasLayout(scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const model = makeUnitModel(kind, lib);
  const stage = new UnitStage(f, model.root, {
    scale,
    bloom: hasGlow(kind),
    ss: 1,
  });
  const side = sideOfKind(kind);
  const draw = async (col: number, row: number, yaw: number, cb?: () => Promise<void> | void) => {
    drawOutlined(g, stage.render(yaw), col * frameW, row * frameH, frameW, frameH, side, scale);
    await cb?.();
  };
  model.pose('idle');
  for (let i = 0; i < FACINGS; i++)
    await draw(i, ATLAS_ROWS.idle, yawForGroundAngle(Math.PI / 2 + (i * Math.PI) / 4), onFrame);
  return {
    info: { canvas, frameW, frameH, scale },
    async bakeAim(cb) {
      // Boot only needs the idle row; the downed and aim rows follow in the background.
      model.pose('downed');
      for (let i = 0; i < DOWNED_FACINGS; i++)
        await draw(i, ATLAS_ROWS.downed, yawForGroundAngle(Math.PI / 2 + (i * Math.PI) / 2), cb);
      model.pose('aim');
      for (let i = 0; i < FACINGS; i++)
        await draw(i, ATLAS_ROWS.aim, yawForGroundAngle(Math.PI / 2 + (i * Math.PI) / 4), cb);
    },
    dispose: () => stage.dispose(),
  };
}

/** Frame of the shield shell sprite (world px, feet anchored). */
export const SHIELD_FRAME = { x: -40, y: -66, w: 80, h: 88 };

export function bakeShield(f: Foundry, size: 'small' | 'tall', scale: number): HTMLCanvasElement {
  return renderPropFrame(f, buildShieldShell(size), SHIELD_FRAME, scale, {
    bloom: true,
    shadows: false,
  });
}

export type { TileType };

/** Synchronous variant for lazily baking a single missing kind (no yielding). */
export function bakeUnitAtlasSync(
  f: Foundry,
  lib: MaterialLib,
  kind: ArtKind,
  scale: number,
): HTMLCanvasElement {
  scale *= UNIT_BAKE_BOOST;
  const { frameW, frameH, w, h } = atlasLayout(scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const model = makeUnitModel(kind, lib);
  const side = sideOfKind(kind);
  const stage = new UnitStage(f, model.root, {
    scale,
    bloom: hasGlow(kind),
    ss: 1,
  });
  for (const pose of ['idle', 'aim'] as const) {
    model.pose(pose);
    for (let i = 0; i < FACINGS; i++)
      drawOutlined(
        g,
        stage.render(yawForGroundAngle(Math.PI / 2 + (i * Math.PI) / 4)),
        i * frameW,
        ATLAS_ROWS[pose] * frameH,
        frameW,
        frameH,
        side,
        scale,
      );
  }
  model.pose('downed');
  for (let i = 0; i < DOWNED_FACINGS; i++)
    drawOutlined(
      g,
      stage.render(yawForGroundAngle(Math.PI / 2 + (i * Math.PI) / 2)),
      i * frameW,
      ATLAS_ROWS.downed * frameH,
      frameW,
      frameH,
      side,
      scale,
    );
  stage.dispose();
  return canvas;
}
