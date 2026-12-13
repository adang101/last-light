/**
 * Staging for the colony cutaway art: one oblique orthographic camera (a "cabinet" projection) so the
 * front plane of every room maps 1:1 onto its cell rectangle while depth shifts up and to the right.
 * That shows the floor, the inside of the left wall and the back wall: the slight 3/4 tilt of the bible,
 * with exact tiling at cell edges. Lighting is a fixed key/fill rig in world space.
 */
import {
  AmbientLight,
  DirectionalLight,
  Group,
  HemisphereLight,
  Matrix4,
  OrthographicCamera,
  PointLight,
  SpotLight,
  Scene,
} from 'three';
import type { Foundry, RenderOptions } from '../foundry';

/** Model units per layout pixel: 1 unit = 40 px, so a cell is 4 x 3 units. */
export const U = 40;
/** Screen shift per unit of depth behind the front plane (in units): right and up. */
export const SHEAR = { x: 0.3, y: 0.22 };
/** The room cutaway tilts more than the colonists' camera so a clear floor band shows in front of the fixtures. */
export const ROOM_SHEAR = { x: 0.16, y: 0.3 };
/** Depth of a room behind its front plane, in units. */
export const ROOM_DEPTH = 2.6;

export interface View {
  /** Front-plane rectangle in model units (x right, y up). */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  shear?: { x: number; y: number };
}

export function makeObliqueCamera(v: View): OrthographicCamera {
  const dist = 40;
  const cam = new OrthographicCamera(v.x0, v.x1, v.y1, v.y0, 0.5, dist + 60);
  cam.position.set(0, 0, dist);
  cam.up.set(0, 1, 0);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const s = v.shear ?? SHEAR;
  // View space: the camera looks down -z with the front plane at z = -dist. Points behind it
  // (more negative z) are shifted by (+s.x, +s.y) per unit of depth.
  const a = -s.x;
  const b = -s.y;
  const shear = new Matrix4().set(1, 0, a, a * dist, 0, 1, b, b * dist, 0, 0, 1, 0, 0, 0, 0, 1);
  cam.projectionMatrix.multiply(shear);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  return cam;
}

export interface RigOptions {
  /** Centre of the lit volume (model units) and its half extents, for the shadow frustum. */
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  ry: number;
  key?: number;
  keyColor?: number;
  fill?: number;
  fillColor?: number;
  ambient?: number;
  /** Sky colour of the hemisphere light and the ambient light (warm for habitat rooms). */
  hemiColor?: number;
  ambientColor?: number;
  /** Interior accent lights (two, always present so shader programs are shared). */
  accent?: { color: number; intensity: number; positions: [number, number, number][] };
  shadowMap?: number;
  /** Overhead fixtures: cones of light onto the floor and the hero piece. */
  spots?: {
    pos: [number, number, number];
    target: [number, number, number];
    color: number;
    intensity: number;
    angle?: number;
  }[];
}

export function lightScene(scene: Scene, o: RigOptions): { group: Group; dispose(): void } {
  const group = new Group();
  const key = new DirectionalLight(o.keyColor ?? 0xffe9d0, o.key ?? 3.2);
  key.position.set(o.cx - 7, o.cy + 9, o.cz + 8);
  key.target.position.set(o.cx, o.cy, o.cz);
  key.castShadow = true;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  key.shadow.blurSamples = 8;
  const sc = key.shadow.camera;
  const r = Math.max(o.rx, o.ry) * 1.55;
  sc.left = -r;
  sc.right = r;
  sc.top = r;
  sc.bottom = -r;
  sc.near = 1;
  sc.far = 40;
  sc.updateProjectionMatrix();
  key.shadow.mapSize.set(o.shadowMap ?? 1024, o.shadowMap ?? 1024);
  group.add(key, key.target);
  const fill = new DirectionalLight(o.fillColor ?? 0x9fb4d4, o.fill ?? 1.5);
  fill.position.set(o.cx + 8, o.cy + 3, o.cz + 10);
  group.add(fill);
  group.add(new HemisphereLight(o.hemiColor ?? 0xb4c0d2, 0x6a5848, o.ambient ?? 0.9));
  group.add(new AmbientLight(o.ambientColor ?? 0x9098a8, 0.25));
  const acc = o.accent;
  const lights: PointLight[] = [];
  for (let i = 0; i < 2; i++) {
    const p = new PointLight(acc?.color ?? 0xffffff, acc ? acc.intensity : 0, 0, 2);
    const pos = acc?.positions[i] ?? [o.cx, o.cy, o.cz];
    p.position.set(...pos);
    lights.push(p);
    group.add(p);
  }
  for (const sp of o.spots ?? []) {
    const l = new SpotLight(sp.color, sp.intensity, 0, sp.angle ?? 0.62, 0.85, 2);
    l.position.set(...sp.pos);
    l.target.position.set(...sp.target);
    group.add(l, l.target);
  }
  scene.add(group);
  return {
    group,
    dispose: () => {
      key.shadow.map?.dispose();
    },
  };
}

/** Dispose the geometry of a built scene (materials are shared and owned by the Mats library). */
export function disposeGeometry(root: Scene): void {
  root.traverse((o) => {
    const g = (o as unknown as { geometry?: { dispose(): void } }).geometry;
    g?.dispose();
  });
}

export const ROOM_RENDER: Partial<RenderOptions> = {
  ss: 1.5,
  exposure: 1.0,
  envIntensity: 0.7,
  shadows: true,
  bloom: { strength: 0.42, radius: 0.45, threshold: 0.6 },
};

/** Render a colony scene to a canvas of `nominal` px x `scale` (rounded). */
export function renderView(
  f: Foundry,
  scene: Scene,
  v: View,
  scale: number,
  opts: Partial<RenderOptions> = {},
): HTMLCanvasElement {
  const cam = makeObliqueCamera(v);
  return f.render(scene, cam, {
    width: Math.round((v.x1 - v.x0) * U * scale),
    height: Math.round((v.y1 - v.y0) * U * scale),
    ...ROOM_RENDER,
    ...opts,
  });
}
