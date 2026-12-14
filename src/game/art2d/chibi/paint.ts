/**
 * The human figure painter of the chibi kit (Canvas 2D, no Phaser, no Three).
 *
 *   paintChibi(ctx, spec, pose, view, x, y, scale)
 *
 * `(x, y)` is the floor point between the feet; `scale` is pixels per rig unit. The same spec, pose and view
 * always draw the same pixels. Works with HTMLCanvasElement and OffscreenCanvas contexts.
 *
 * HOW IT FITS TOGETHER
 *   types.ts   ChibiSpec: the data describing one character (parts, colours, mood).
 *   pose.ts    Pose: joint angles and offsets. `poseAt('walk', frame)` gives animated poses.
 *   space.ts   body-local 3D and the view projection; rig.ts solves the skeleton and the head frame
 *              (colonists: Fallout Shelter dweller proportions, a big head on a waisted body with
 *              long legs and slim arms; soldiers: a taller, heavier-set armoured body).
 *   body.ts    legs, boots, arms, hands, torso and outfits. face.ts: head, ears, face. hair.ts: hair,
 *              hats, head accessories. items.ts: hand tools.
 *   geom.ts    `paint(ctx, shape, colour)`: outline, flat fill, soft shade and highlight ramps.
 * Draw order: shadow, hat backs and back hair, far arm, legs (far first), neck, torso and outfit, near arm and
 * tool, ears, head, face, hair, hat, head accessories. Soldiers (soldier.ts) reuse the rig, the limbs and the
 * head frame and paint armour instead.
 */
import type { Ctx, Pt } from './geom';
import { css, ellipseShape, fillFlat, paint, shadeOf, tubeShape } from './geom';
import { handPt, isFar, paintArm, paintHand, paintLeg, paintScarf, paintTorso } from './body';
import { paintEars, paintFace, paintHeadBase } from './face';
import {
  paintHairBack,
  paintHairFront,
  paintHeadAccessories,
  paintHeadgearBack,
  paintHeadgearFront,
} from './hair';
import { paintCrate, paintItem } from './items';
import type { Pose } from './pose';
import type { Rig, RigArm } from './rig';
import { DWELLER_BODY, DWELLER_BUILDS, DWELLER_HEAD, solveRig } from './rig';
import type { ChibiSpec, View } from './types';

export { solveRig } from './rig';
export type { Rig } from './rig';

/** The colonists' rig options: dweller proportions. */
export const DWELLER = {
  body: DWELLER_BODY,
  builds: DWELLER_BUILDS,
  head: DWELLER_HEAD,
  soft: true,
} as const;

/** Pixels per rig unit for the colony colonists (a figure about 62 px tall in a 72 px frame). */
export const COLONIST_UNIT = 0.6;

export function paintShadow(ctx: Ctx, pose: Pose, width = 1): void {
  const lying = Math.abs(pose.roll) > 0.5;
  const squash = 1 - Math.min(0.4, pose.rise / 14);
  const rx = (lying ? 44 : 20) * squash * width;
  const ry = lying ? 5.4 : 4.8;
  const cx = lying ? -36 : pose.sway * 0.5;
  ctx.save();
  ctx.fillStyle = css(0x0c0810, 0.16);
  ctx.beginPath();
  ellipseShape(cx, 0.4, rx * 1.12, ry * 1.2)(ctx, 0, 0);
  ctx.fill();
  ctx.fillStyle = css(0x0c0810, 0.24);
  ctx.beginPath();
  ellipseShape(cx, 0.4, rx * 0.8, ry * 0.85)(ctx, 0, 0);
  ctx.fill();
  ctx.restore();
}

export function withHead(ctx: Ctx, rig: Rig, fn: () => void): void {
  ctx.save();
  ctx.translate(rig.head.c.x, rig.head.c.y);
  ctx.rotate(rig.head.rot);
  fn();
  ctx.restore();
}

export function armDirection(rig: Rig, arm: RigArm): number {
  const e = rig.P(arm.elbow);
  const h = rig.P(arm.hand);
  if (Math.hypot(h.x - e.x, h.y - e.y) < 2.5) return Math.PI / 2;
  return Math.atan2(h.y - e.y, h.x - e.x);
}

function paintArmWithTool(ctx: Ctx, rig: Rig, arm: RigArm, index: number): void {
  const spec = rig.spec;
  const pose = rig.pose;
  paintArm(ctx, rig, arm);
  const holds = pose.hold === 2 ? index === 0 || spec.tool === 'rifle' : pose.hold === index;
  if (holds && spec.tool !== 'none' && spec.tool !== 'crate') {
    const dir = armDirection(rig, arm);
    paintItem(ctx, spec.tool, handPt(rig, arm), dir + pose.toolRot * (Math.sign(rig.v.ca) || 1));
  }
  paintHand(ctx, rig, arm);
}

/** Draws one character. `(x, y)` is the floor point between the feet; `scale` is px per rig unit. */
export function paintChibi(
  ctx: Ctx,
  spec: ChibiSpec,
  pose: Pose,
  view: View | number,
  x: number,
  y: number,
  scale: number,
): void {
  const rig = solveRig(spec, pose, view, DWELLER);
  const k = scale * spec.stature;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  paintShadow(ctx, pose);
  if (Math.abs(pose.roll) > 0.01) {
    ctx.translate(0, -13);
    ctx.rotate(pose.roll);
  }
  const mood = pose.mood ?? spec.mood;

  withHead(ctx, rig, () => {
    paintHeadgearBack(ctx, rig.head, spec);
    paintHairBack(ctx, rig.head, spec, pose.swing);
  });

  const arms = rig.arms;
  arms.forEach((a, i) => {
    if (isFar(rig, a.shoulder)) paintArmWithTool(ctx, rig, a, i);
  });
  const legs = [...rig.legs].sort((a, b) => rig.P(a.hip).z - rig.P(b.hip).z);
  for (const leg of legs) paintLeg(ctx, rig, leg);

  // a short neck, the jaw's shadow across the top of it
  const nb = rig.P(rig.spine(rig.B.torso - 3));
  const neck = tubeShape([nb, { x: rig.head.c.x, y: rig.head.c.y + 8 }], [4.4, 4], 0.4);
  paint(ctx, neck, spec.skin, { k: 1, h: 0.7, warm: true });
  const jaw = rig.head.c.y + rig.head.chin;
  fillFlat(ctx, ellipseShape(rig.head.c.x, jaw - 1, 7, 3.4), shadeOf(spec.skin, true), neck, 0.85);

  paintTorso(ctx, rig);
  if (spec.accessories.includes('scarf')) paintScarf(ctx, rig);

  if (pose.hold === 2 && spec.tool === 'crate') {
    const a = rig.P(rig.arms[0].hand);
    const b = rig.P(rig.arms[1].hand);
    const mid: Pt = { x: (a.x + b.x) / 2 + 2 * (Math.sign(rig.v.ca) || 1), y: (a.y + b.y) / 2 - 2 };
    paintCrate(ctx, mid);
  }
  arms.forEach((a, i) => {
    if (!isFar(rig, a.shoulder)) paintArmWithTool(ctx, rig, a, i);
  });

  withHead(ctx, rig, () => {
    const h = rig.head;
    paintEars(ctx, h, spec, 'behind');
    const shape = paintHeadBase(ctx, h, spec);
    paintEars(ctx, h, spec, 'front');
    paintFace(ctx, h, spec, mood, { blink: !!pose.blink, gaze: pose.gaze }, shape);
    paintHairFront(ctx, h, spec, pose.swing);
    paintHeadgearFront(ctx, h, spec);
    paintHeadAccessories(ctx, h, spec);
  });
  ctx.restore();
}
