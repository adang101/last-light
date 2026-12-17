/**
 * The Vael unit models: Warden, Mote, Skitter as toy blocks. `makeVaelUnit(kind)` returns a model that
 * faces +z and stands on y = 0 with the idle / aim / downed poses the sprite baker needs.
 */
import * as THREE from 'three';
import { layOnGround } from '../toy';
import { buildMote, buildSkitter, buildWarden, type Form, type VaelPose } from './forms';

export type VaelKind =
  | 'warden'
  | 'mote'
  | 'skitter'
  | 'kel_vas'
  | 'sentry'
  | 'stalker'
  | 'stalker_cloak'
  | 'colossus'
  | 'colossus_enraged'
  | 'walker'
  | 'walker_crippled'
  | 'skiff'
  | 'hierarch';
export const VAEL_KINDS: readonly VaelKind[] = [
  'warden',
  'mote',
  'skitter',
  'kel_vas',
  'sentry',
  'stalker',
  'stalker_cloak',
  'colossus',
  'colossus_enraged',
  'walker',
  'walker_crippled',
  'skiff',
  'hierarch',
];
export const isVaelKind = (k: string): k is VaelKind =>
  (VAEL_KINDS as readonly string[]).includes(k);

/**
 * The toy form each kind is built from. The battle art of every kind is the 2D kit (art2d/chibi); these 3D toys only
 * serve the labs, so the M4b constructs borrow the nearest first-draft form.
 */
const TOY_FORM: Record<VaelKind, 'warden' | 'mote' | 'skitter'> = {
  warden: 'warden',
  mote: 'mote',
  skitter: 'skitter',
  kel_vas: 'warden',
  sentry: 'warden',
  stalker: 'skitter',
  stalker_cloak: 'skitter',
  colossus: 'warden',
  colossus_enraged: 'warden',
  walker: 'skitter',
  walker_crippled: 'skitter',
  skiff: 'mote',
  hierarch: 'warden',
};

export interface VaelUnit {
  root: THREE.Group;
  pose(p: VaelPose): void;
}

export function makeVaelUnit(kind: VaelKind): VaelUnit {
  const toy = TOY_FORM[kind];
  const form: Form =
    toy === 'warden' ? buildWarden() : toy === 'mote' ? buildMote() : buildSkitter();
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
