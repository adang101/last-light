/**
 * The Vael unit models: Warden, Mote, Skitter as toy blocks. `makeVaelUnit(kind)` returns a model that
 * faces +z and stands on y = 0 with the idle / aim / downed poses the sprite baker needs.
 */
import * as THREE from 'three';
import { layOnGround } from '../toy';
import { buildMote, buildSkitter, buildWarden, type Form, type VaelPose } from './forms';

export type VaelKind = 'warden' | 'mote' | 'skitter' | 'kel_vas';
export const VAEL_KINDS: readonly VaelKind[] = ['warden', 'mote', 'skitter', 'kel_vas'];
export const isVaelKind = (k: string): k is VaelKind =>
  k === 'warden' || k === 'mote' || k === 'skitter' || k === 'kel_vas';

export interface VaelUnit {
  root: THREE.Group;
  pose(p: VaelPose): void;
}

export function makeVaelUnit(kind: VaelKind): VaelUnit {
  const form: Form =
    kind === 'warden' || kind === 'kel_vas'
      ? buildWarden()
      : kind === 'mote'
        ? buildMote()
        : buildSkitter();
  const root = new THREE.Group();
  root.add(form.root);
  const pose = (p: VaelPose): void => {
    form.root.position.set(0, 0, 0);
    form.pose(p);
    if (p === 'downed') {
      layOnGround(root, form.root);
      // Extruded plates have loose bounding boxes, so settle on the exact vertex extent.
      root.updateMatrixWorld(true);
      form.root.position.y -= new THREE.Box3().setFromObject(root, true).min.y;
    }
  };
  pose('idle');
  return { root, pose };
}

export type { VaelPose };
