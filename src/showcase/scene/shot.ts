import * as THREE from 'three';
import type { PostCfg } from './post';

export interface ShotDef {
  id: 1 | 2 | 3;
  name: string;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  target: THREE.Vector3;
  post: PostCfg;
  sun: THREE.DirectionalLight;
  sky?: THREE.Mesh;
  update(t: number, dt: number): void;
  /** optional extra views for the same scene: [name, camera pos, target, fov] */
  views?: Record<
    string,
    { pos: [number, number, number]; target: [number, number, number]; fov: number }
  >;
  setSpin?(on: boolean): void;
  orbit?: { minDist: number; maxDist: number; maxPolar: number };
}

export function makeSun(
  color: THREE.ColorRepresentation,
  intensity: number,
  dir: THREE.Vector3,
  target: THREE.Vector3,
  half: number,
  depth: number,
  mapSize = 4096,
): THREE.DirectionalLight {
  const l = new THREE.DirectionalLight(color, intensity);
  const d = dir.clone().normalize();
  l.position.copy(target).addScaledVector(d, depth * 0.5);
  l.target.position.copy(target);
  l.castShadow = true;
  l.shadow.mapSize.set(mapSize, mapSize);
  const c = l.shadow.camera;
  c.left = -half;
  c.right = half;
  c.top = half;
  c.bottom = -half;
  c.near = 0.5;
  c.far = depth;
  l.shadow.bias = -0.0002;
  l.shadow.normalBias = 0.05;
  c.updateProjectionMatrix();
  l.shadow.radius = 3;
  l.shadow.blurSamples = 16;
  return l;
}

let _lap = 0;
export function lap(label: string) {
  const n = performance.now();
  if (_lap) console.log(`[showcase] +${((n - _lap) / 1000).toFixed(2)}s ${label}`);
  _lap = n;
}
