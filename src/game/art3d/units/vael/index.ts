/**
 * The Vael unit models: Warden, Mote, Skitter. `makeVaelUnit(kind)` returns a model that faces +z and
 * stands on y = 0, with the idle / aim / downed poses the sprite baker needs.
 */
import * as THREE from 'three';
import { makeGlows, vaelMats } from './mats';
import type { VaelBuild, VaelPose } from './rig';
import { buildMote } from './mote';
import { buildSkitter } from './skitter';
import { buildWarden } from './warden';

export type VaelKind = 'warden' | 'mote' | 'skitter';
export const VAEL_KINDS: readonly VaelKind[] = ['warden', 'mote', 'skitter'];
export const isVaelKind = (k: string): k is VaelKind =>
  k === 'warden' || k === 'mote' || k === 'skitter';

export interface VaelUnit {
  root: THREE.Group;
  pose(p: VaelPose): void;
}

export function makeVaelUnit(kind: VaelKind): VaelUnit {
  const kit = { m: vaelMats(), g: makeGlows() };
  const b: VaelBuild =
    kind === 'warden' ? buildWarden(kit) : kind === 'mote' ? buildMote(kit) : buildSkitter(kit);
  const root = new THREE.Group();
  root.add(b.root);
  const pose = (p: VaelPose): void => {
    // The stage re-parents and scales `root` (and spins its holder), so grounding and centring are
    // measured with the model detached: world space == the model's own space.
    const parent = root.parent;
    const sc = root.scale.clone();
    const rot = root.quaternion.clone();
    parent?.remove(root);
    root.scale.set(1, 1, 1);
    root.quaternion.identity();
    root.position.set(0, 0, 0);
    b.root.position.set(0, 0, 0);
    root.updateMatrixWorld(true);
    b.pose(p);
    if (p === 'downed') {
      b.root.position.set(0, 0, 0);
      b.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(b.root, true);
      const c = box.getCenter(new THREE.Vector3());
      b.root.position.set(-c.x, 0, -c.z);
    }
    root.scale.copy(sc);
    root.quaternion.copy(rot);
    parent?.add(root);
  };
  pose('idle');
  return { root, pose };
}

export type { VaelPose };
