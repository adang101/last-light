/**
 * Staging for Eden's war-table art: one orthographic camera looking down from the south at the table's tilt
 * (sin(elevation) = SQUASH, so the baked hexes tile exactly with `hexToScreen`), a fixed lighting rig (a
 * warm key from the upper left, a cool fill, a blue holo rim from behind) and the render call.
 *
 * Model units: 1 unit = HEX_R nominal px of plan distance. x east, z south (towards the camera), y up. The
 * hex centre on the plinth top is the origin, which the camera maps onto the frame's anchor.
 */
import {
  AmbientLight,
  DirectionalLight,
  Group,
  HemisphereLight,
  OrthographicCamera,
  PointLight,
  Scene,
} from 'three';
import { HEX_R, LIFT, PLINTH_INSET, PLINTH_SIDE, SQUASH, type Frame } from '../../eden/art';
import type { Foundry, RenderOptions } from '../foundry';

/** Nominal px per model unit. */
export const U = HEX_R;
/** Plinth radius (corner) in units and its height (so its side shows PLINTH_SIDE px on screen). */
export const PR = 1 - PLINTH_INSET;
export const PLINTH_DEPTH = PLINTH_SIDE / U / LIFT;
/** The plinth's apothem in units. */
export const PA = (PR * Math.sqrt(3)) / 2;

export function makeCamera(f: Frame): OrthographicCamera {
  const cam = new OrthographicCamera(
    -f.anchor.x / U,
    (f.w - f.anchor.x) / U,
    f.anchor.y / U,
    -(f.h - f.anchor.y) / U,
    0.5,
    80,
  );
  const dist = 30;
  cam.position.set(0, SQUASH * dist, LIFT * dist);
  cam.up.set(0, 1, 0);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

export interface Rig {
  key?: number;
  keyColor?: number;
  fill?: number;
  ambient?: number;
  /** Half extent of the lit volume (units) for the shadow frustum. */
  extent?: number;
  /** Optional local lights (warm windows, furnace cores), always two so shader programs are shared. */
  points?: { color: number; intensity: number; pos: [number, number, number] }[];
}

export function lightScene(scene: Scene, o: Rig = {}): { dispose(): void } {
  const group = new Group();
  const key = new DirectionalLight(o.keyColor ?? 0xffe6c8, o.key ?? 3.0);
  key.position.set(-6, 9, 4);
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.015;
  key.shadow.radius = 3;
  key.shadow.blurSamples = 8;
  const r = o.extent ?? 1.8;
  const sc = key.shadow.camera;
  sc.left = -r;
  sc.right = r;
  sc.top = r;
  sc.bottom = -r;
  sc.near = 1;
  sc.far = 30;
  sc.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024);
  group.add(key, key.target);
  const fill = new DirectionalLight(0x9fb4d4, o.fill ?? 1.1);
  fill.position.set(7, 4, 6);
  group.add(fill);
  // The table's projector: a cool rim from behind that catches tops and back edges.
  const rim = new DirectionalLight(0x6fb6e0, 0.9);
  rim.position.set(1, 3, -8);
  group.add(rim);
  group.add(new HemisphereLight(0xc4ccd8, 0x384656, o.ambient ?? 0.85));
  group.add(new AmbientLight(0x8a96a8, 0.2));
  for (let i = 0; i < 2; i++) {
    const p = o.points?.[i];
    const l = new PointLight(p?.color ?? 0xffffff, p ? p.intensity : 0, 2.5, 2);
    l.position.set(...(p?.pos ?? [0, 1, 0]));
    group.add(l);
  }
  scene.add(group);
  return { dispose: () => key.shadow.map?.dispose() };
}

/** Dispose the geometry of a built scene (materials are shared and owned by the Mats library). */
export function disposeGeometry(root: Scene): void {
  root.traverse((o) => {
    const g = (o as unknown as { geometry?: { dispose(): void } }).geometry;
    g?.dispose();
  });
}

export const EDEN_RENDER: Partial<RenderOptions> = {
  ss: 1.5,
  exposure: 1.0,
  envIntensity: 0.55,
  shadows: true,
  bloom: { strength: 0.5, radius: 0.4, threshold: 0.55 },
};

/** Render `scene` into a frame at `scale` px per nominal px. */
export function renderFrame(
  f: Foundry,
  scene: Scene,
  frame: Frame,
  scale: number,
  opts: Partial<RenderOptions> = {},
): HTMLCanvasElement {
  return f.render(scene, makeCamera(frame), {
    width: Math.round(frame.w * scale),
    height: Math.round(frame.h * scale),
    ...EDEN_RENDER,
    ...opts,
  });
}
