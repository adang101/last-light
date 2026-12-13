/**
 * Chibi kit: draws a 2D cartoon character with Canvas 2D (no Phaser, no Three).
 *
 *   paintChibi(ctx, spec, pose, view, x, y, scale)
 *
 * `(x, y)` is the point on the floor between the feet; `scale` is pixels per rig unit (the colony uses
 * COLONIST_UNIT = 0.66, so a figure is about 62 px tall). The same spec, pose and view always draw the
 * same pixels (no randomness, no clock). Works with HTMLCanvasElement and OffscreenCanvas contexts.
 *
 * HOW IT FITS TOGETHER
 *   types.ts    ChibiSpec: the data describing one character (parts, colours, mood). Plain JSON.
 *   pose.ts     Pose: joint angles and offsets (data). `poseAt('walk', frame)` gives animated poses.
 *   rig.ts      solveRig(spec, pose, view): skeleton, lengths, 3D to 2D projection (one yaw angle per view).
 *   parts/*     painters for one part each; paint.ts calls them back to front:
 *               shadow, back hair, far arm, legs, neck, torso + outfit layers, crate, near arm + tool,
 *               ears, head, face, front hair, headgear, head accessories.
 *   geom.ts     `paint(ctx, shape, colour)`: outline + flat fill + one shade + one highlight (light from
 *               the upper left). Use it for every new part so everything shares the look.
 *   colonist.ts colonistSpec(seed) and the 8 designed colony variants. sheet.ts bakes colony sheets.
 *
 * HOW TO ADD A PART
 *   Hair style: add a name to HairStyle (types.ts) and a row in HAIR_DEFS (parts/hair.ts): hairline
 *   elevation at front/side/back and inflation; `extra` hooks a back panel, tail, bun, braid or puffs.
 *   Headgear: add to Headgear (types.ts), then a case in paintHeadgearFront (parts/headgear.ts); a hat is a
 *   `paintCap` with its own hairline plus trim. Outfit layer: add to OuterLayer and an `if (o.layer === ..)`
 *   block in paintTorso (parts/torso.ts); use `bandShape` for bands around the body, `torsoPt` for decals on
 *   the front. Accessory: add to Accessory and handle it where its anchor is (belt in torso.ts, head items in
 *   headgear.ts). Tool: add to Tool and a function in parts/items.ts (grip at the origin, +x along the
 *   forearm). Always clip details to the part's shape and use `paint` / `fillFlat`.
 * HOW TO ADD A POSE
 *   A pose is data (pose.ts): leg {hip, knee}, arm {sh, el, abd} in radians from "straight down", torso lean,
 *   sway, rise, breath, head tilt, mood override. Write a function returning `makePose({...})`, add the name to
 *   POSE_NAMES and its frame count to POSE_FRAMES, and a case in `poseAt`. Feet are grounded automatically
 *   (the lowest sole sits on y = 0), so you never position the pelvis by hand.
 * HOW TO ADD A VIEW
 *   A view is a facing angle (types.ts VIEW_ANGLE: 0 = faces right, PI/2 = faces the camera, negative = away).
 *   Everything is projected from 3D joints, so a new angle needs no new art. The board's 8 facings are the five
 *   drawn views plus the mirror images of side, front-3/4 and back-3/4 (flip the canvas in x).
 */
import type { Ctx, Pt } from './geom';
import { capsuleShape, css, ellipseShape, paint } from './geom';
import { paintHairBack, paintHairFront } from './parts/hair';
import { paintEars, paintFace, paintHeadBase } from './parts/head';
import { paintHeadAccessories, paintHeadgearBack, paintHeadgearFront } from './parts/headgear';
import { paintCrate, paintItem } from './parts/items';
import { paintArm, paintHand, paintLeg } from './parts/limbs';
import { paintScarf, paintTorso } from './parts/torso';
import type { Pose } from './pose';
import type { Rig, RigArm } from './rig';
import { BODY, solveRig } from './rig';
import type { ChibiSpec, View } from './types';

export { solveRig } from './rig';
export type { Rig } from './rig';

/** Pixels per rig unit for the colony colonists (figure about 62 px tall in a 72 px frame). */
export const COLONIST_UNIT = 0.66;

function paintShadow(ctx: Ctx, pose: Pose): void {
  const lying = Math.abs(pose.roll) > 0.5;
  const squash = 1 - Math.min(0.4, pose.rise / 14);
  const rx = (lying ? 44 : 19) * squash;
  const ry = lying ? 5.2 : 4.4;
  const cx = lying ? -38 : -1 + pose.sway * 0.5;
  ctx.save();
  ctx.fillStyle = css(0x0c0810, 0.16);
  ctx.beginPath();
  ellipseShape(cx, 0.4, rx * 1.12, ry * 1.2)(ctx, 0, 0);
  ctx.fill();
  ctx.fillStyle = css(0x0c0810, 0.24);
  ctx.beginPath();
  ellipseShape(cx, 0.4, rx * 0.82, ry * 0.85)(ctx, 0, 0);
  ctx.fill();
  ctx.restore();
}

function withHead(ctx: Ctx, rig: Rig, fn: () => void): void {
  ctx.save();
  ctx.translate(rig.head.c.x, rig.head.c.y);
  ctx.rotate(rig.head.rot);
  fn();
  ctx.restore();
}

function armDirection(rig: Rig, arm: RigArm): number {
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
    const hand = rig.P(arm.hand);
    const dir = armDirection(rig, arm);
    paintItem(ctx, spec.tool, hand, dir + pose.toolRot * (Math.sign(rig.v.ca) || 1));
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
  const rig = solveRig(spec, pose, view);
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

  const armsBehind = (a: RigArm): boolean => rig.P(a.shoulder).z < -2;
  const arms = rig.arms;
  arms.forEach((a, i) => {
    if (armsBehind(a)) paintArmWithTool(ctx, rig, a, i);
  });
  const legs = [...rig.legs].sort((a, b) => rig.P(a.hip).z - rig.P(b.hip).z);
  for (const leg of legs) paintLeg(ctx, rig, leg);

  // neck
  const nb = rig.P(rig.spine(BODY.torso - 3));
  paint(ctx, capsuleShape(nb, { x: rig.head.c.x, y: rig.head.c.y + 4 }, 5, 4.8), spec.skin, {
    k: 1.2,
    h: 0.8,
    warm: true,
  });

  paintTorso(ctx, rig);
  if (spec.accessories.includes('scarf')) paintScarf(ctx, rig);

  if (pose.hold === 2 && spec.tool === 'crate') {
    const a = rig.P(rig.arms[0].hand);
    const b = rig.P(rig.arms[1].hand);
    const mid: Pt = { x: (a.x + b.x) / 2 + 2 * (Math.sign(rig.v.ca) || 1), y: (a.y + b.y) / 2 - 1 };
    paintCrate(ctx, mid);
  }
  arms.forEach((a, i) => {
    if (!armsBehind(a)) paintArmWithTool(ctx, rig, a, i);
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
