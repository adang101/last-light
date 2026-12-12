/**
 * Camera math for the pre-rendered art. Pure (no three.js import) so it can be unit tested.
 *
 * The game's iso projection (battle/iso.ts) is a 2:1 dimetric: a unit tile becomes a 64x32 diamond.
 * For an orthographic camera that means an elevation of asin(1/2) = 30 degrees (a ground square's
 * screen height is sin(elevation) times its width, so 1/2 gives 2:1; atan(1/2) = 26.57 degrees would give
 * 0.447:1 and would NOT line up with the Phaser tile diamonds). The azimuth is 45 degrees plus a quarter
 * turn per camera rotation.
 *
 * Model space: x = grid x, z = grid y, y = up. One tile = one unit. Screen pixels are the game's
 * "world pixels" (what iso.gridToScreen returns).
 */
import { TILE_H, TILE_W, TILE_Z, rotateVector, type Rotation } from '../battle/iso';

/** Camera elevation above the ground plane. */
export const ELEVATION = Math.asin(TILE_H / TILE_W);
/** World pixels per model unit along the camera's horizontal (right) axis. */
export const PX_PER_UNIT = (TILE_W / 2) * Math.SQRT2;
/** World pixels per model unit of height. */
export const PX_PER_UNIT_V = PX_PER_UNIT * Math.cos(ELEVATION);
/** Height of one cover "level" in model units (so models can match iso.tileHeight). */
export const LEVEL_H = TILE_Z / PX_PER_UNIT_V;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Horizontal unit vector (x, z) from the scene toward the camera for a camera rotation. */
export function cameraHorizontal(rot: Rotation): { x: number; z: number } {
  const v = rotateVector({ x: 1, y: 1 }, ((4 - rot) % 4) as Rotation);
  const n = Math.SQRT2;
  return { x: v.x / n, z: v.y / n };
}

/** Camera right vector in model space (unit length, horizontal). */
export function cameraRight(rot: Rotation): { x: number; z: number } {
  const c = cameraHorizontal(rot);
  // right = forward x up with forward = -c (horizontal part): gives (c.z, -c.x).
  return { x: c.z, z: -c.x };
}

/**
 * Project a model-space point to game world pixels (relative to `origin`, a model-space point that
 * maps to screen (0,0)). This is the closed form of what the orthographic camera does and is what
 * the unit test checks against iso.gridToScreen.
 */
export function projectToWorldPx(p: Vec3, rot: Rotation, origin: Vec3): { x: number; y: number } {
  const r = cameraRight(rot);
  const c = cameraHorizontal(rot);
  const dx = p.x - origin.x;
  const dz = p.z - origin.z;
  const right = dx * r.x + dz * r.z;
  const toward = dx * c.x + dz * c.z;
  return {
    x: right * PX_PER_UNIT,
    y: toward * PX_PER_UNIT * Math.sin(ELEVATION) - (p.y - origin.y) * PX_PER_UNIT_V,
  };
}

/** Rectangle in world pixels (screen space of iso.ts) that a bake should cover. */
export interface WorldRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface IsoView {
  /** Camera position relative to its target, along the view axis (unit length * distance). */
  offset: Vec3;
  /** Frustum in model units around the target: left/right/top/bottom. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Pixel size of the output at `scale` bake pixels per world pixel. */
  pixelW: number;
  pixelH: number;
}

/**
 * Orthographic frustum for a world-pixel rectangle, looking at the model-space point that maps to
 * world pixel (0,0). `scale` is bake pixels per world pixel.
 */
export function isoView(rot: Rotation, rect: WorldRect, scale: number, distance = 60): IsoView {
  const c = cameraHorizontal(rot);
  const ce = Math.cos(ELEVATION);
  const se = Math.sin(ELEVATION);
  return {
    offset: { x: c.x * ce * distance, y: se * distance, z: c.z * ce * distance },
    left: rect.x / PX_PER_UNIT,
    right: (rect.x + rect.w) / PX_PER_UNIT,
    top: -rect.y / PX_PER_UNIT,
    bottom: -(rect.y + rect.h) / PX_PER_UNIT,
    pixelW: Math.ceil(rect.w * scale),
    pixelH: Math.ceil(rect.h * scale),
  };
}

/** Model-space target for a camera that should put grid-centre ground at world pixel (0, 0). */
export function boardTarget(dims: { w: number; h: number }): Vec3 {
  return { x: dims.w / 2, y: 0, z: dims.h / 2 };
}

/** Model-space point for a continuous grid position and height in levels. */
export function gridToModel(gx: number, gy: number, levels: number): Vec3 {
  return { x: gx, y: levels * LEVEL_H, z: gy };
}

/**
 * Yaw (rotation about +y, model space) that turns a model whose "front" is +z to face a screen
 * direction (dx right, dy down), seen from camera rotation `rot`. Used to bake the 8 screen facings.
 */
export function yawForScreenFacing(dx: number, dy: number, rot: Rotation = 0): number {
  // Screen right/down to model-space horizontal direction.
  const r = cameraRight(rot);
  const c = cameraHorizontal(rot);
  // Screen down on the ground is "toward the camera" (c), with a 2:1 foreshortening that we undo.
  const toward = dy / Math.sin(ELEVATION);
  const mx = r.x * dx + c.x * toward;
  const mz = r.z * dx + c.z * toward;
  return Math.atan2(mx, mz);
}

/**
 * Yaw for a model to face a direction on the ground plane as seen by the camera: `theta` is the angle
 * of the direction in the camera's ground frame, 0 = screen right, 90 degrees = toward the camera
 * (screen down), 180 = screen left. The eight grid directions are exactly the multiples of 45 degrees.
 */
export function yawForGroundAngle(theta: number, rot: Rotation = 0): number {
  const r = cameraRight(rot);
  const c = cameraHorizontal(rot);
  const mx = r.x * Math.cos(theta) + c.x * Math.sin(theta);
  const mz = r.z * Math.cos(theta) + c.z * Math.sin(theta);
  return Math.atan2(mx, mz);
}
