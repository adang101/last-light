import * as THREE from 'three';
import type { Glows, VaelMats } from './mats';

export type VaelPose = 'idle' | 'aim' | 'downed';

export interface VaelBuild {
  root: THREE.Group;
  /** Apply a pose; returns how the unit should be grounded. */
  pose(p: VaelPose): void;
  /** Whether the baker should drop the unit so its lowest point rests on y = 0 (false for hovering). */
  ground: boolean;
}

export type V3 = [number, number, number];

export function joint(parent: THREE.Object3D, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0]): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...p);
  g.rotation.set(...r);
  g.rotation.order = 'YXZ';
  parent.add(g);
  return g;
}

export function mesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  p: V3 = [0, 0, 0],
  r: V3 = [0, 0, 0],
  s: number | V3 = 1,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p);
  m.rotation.order = 'YXZ';
  m.rotation.set(...r);
  if (typeof s === 'number') m.scale.setScalar(s);
  else m.scale.set(...s);
  m.castShadow = !mat.userData.glow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export interface Kit {
  m: VaelMats;
  g: Glows;
}

/** Set rotations on joints from a table. */
export function apply(table: Record<string, V3>, joints: Record<string, THREE.Object3D>): void {
  for (const k of Object.keys(table)) {
    const j = joints[k];
    if (j) j.rotation.set(...table[k]!);
  }
}

export function setPos(o: THREE.Object3D, p: V3): void {
  o.position.set(...p);
}

/** Lowest y of an object tree in the parent's space (for grounding). */
export function minY(o: THREE.Object3D): number {
  o.updateWorldMatrix(true, true);
  const b = new THREE.Box3().setFromObject(o, true);
  return b.min.y;
}
