/**
 * Colony colonist sheets: frames in the colony art contract (src/game/colony/art.ts): COLONIST_W x
 * COLONIST_H at zoom 1, the feet at (W / 2, H), facing right, frames named `${pose}${index}` in sheet order
 * idle0 idle1 walk0..walk3 work0 work1.
 */
import { COLONIST_FRAMES, COLONIST_H, COLONIST_W, type ColonistPose } from '../../colony/art';
import type { Ctx } from './geom';
import { colonistVariantSpec } from './colonist';
import { COLONIST_UNIT, paintChibi } from './paint';
import { poseAt, type Pose } from './pose';
import type { ChibiSpec } from './types';

/** Frame names of one colonist sheet, in sheet order (left to right). */
export function colonistFrameNames(): string[] {
  const names: string[] = [];
  for (const pose of ['idle', 'walk', 'work'] as const) {
    for (let i = 0; i < COLONIST_FRAMES[pose]; i++) names.push(`${pose}${i}`);
  }
  return names;
}

/**
 * The colony view: a side view facing right, turned a little (about 20 degrees) towards the camera so that both
 * eyes, the brows and the mouth keep reading at 48 x 72 while the silhouette stays a side silhouette.
 */
export const COLONIST_VIEW = 0.95;

/** Floor line inside the frame: the soles sit a couple of pixels above the bottom so the shadow shows. */
export const COLONIST_FLOOR = COLONIST_H - 3;

/** The pose of a colony frame; work frames are pulled back a little so tools stay inside the frame. */
function framePose(pose: ColonistPose, index: number): Pose {
  const p = poseAt(pose, index);
  return pose === 'work' ? { ...p, sway: p.sway - 2 } : p;
}

/** Draws one colonist frame with its frame's top-left at (ox, oy) in logical (zoom 1) pixels. */
export function paintColonistFrame(
  ctx: Ctx,
  spec: ChibiSpec,
  pose: ColonistPose,
  index: number,
  ox = 0,
  oy = 0,
): void {
  paintChibi(
    ctx,
    spec,
    framePose(pose, index),
    COLONIST_VIEW,
    ox + COLONIST_W / 2,
    oy + COLONIST_FLOOR,
    COLONIST_UNIT,
  );
}

/** Draws a whole variant sheet into a context already scaled to logical pixels. */
export function paintColonistSheet(ctx: Ctx, variant: number): void {
  const spec = colonistVariantSpec(variant);
  colonistFrameNames().forEach((name, i) => {
    const m = /^([a-z]+)(\d+)$/.exec(name)!;
    paintColonistFrame(ctx, spec, m[1] as ColonistPose, Number(m[2]), i * COLONIST_W, 0);
  });
}

/** A sheet canvas at `scale` pixels per logical pixel (frames are COLONIST_W * scale wide, rounded). */
export function makeColonistSheet(variant: number, scale: number): HTMLCanvasElement {
  const fw = Math.round(COLONIST_W * scale);
  const fh = Math.round(COLONIST_H * scale);
  const n = colonistFrameNames().length;
  const canvas = document.createElement('canvas');
  canvas.width = fw * n;
  canvas.height = fh;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.scale(fw / COLONIST_W, fh / COLONIST_H);
  paintColonistSheet(ctx, variant);
  return canvas;
}
