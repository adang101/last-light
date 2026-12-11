/**
 * The human squad: armoured colonial troopers built from chamfered boxes on a jointed skeleton.
 * `makeSquadUnit(kind)` returns a model with the idle / aim / downed poses the sprite baker needs.
 */
import * as THREE from 'three';
import type { ArtKind } from '../../../art/unitArt';
import { buildSoldier } from './body';
import type { SquadClass } from './mats';
import { poseSoldier } from './pose';

export type UnitPose = 'idle' | 'aim' | 'downed';

export interface SquadUnit {
  root: THREE.Group;
  pose(p: UnitPose): void;
  /** Largest hand-to-grip miss (metres) of the last aim/idle pose, for the lab. */
  reach(): number;
}

/** Which squad look each human art kind wears. */
export const SQUAD_CLASS: Record<string, SquadClass> = {
  rifleman: 'rifleman',
  engineer: 'rifleman',
  marksman: 'marksman',
  scout: 'marksman',
  heavy: 'heavy',
  medic: 'medic',
};

/** Target standing height in game metres before the stage scale (kept from the previous models). */
const HEIGHT: Record<SquadClass, number> = {
  rifleman: 1.86,
  marksman: 1.82,
  heavy: 2.0,
  medic: 1.84,
};

export function makeSquadUnit(kind: ArtKind): SquadUnit {
  const cls = SQUAD_CLASS[kind] ?? 'rifleman';
  const soldier = buildSoldier(cls);
  const root = new THREE.Group();
  const scaler = new THREE.Group();
  const laid = new THREE.Group();
  laid.rotation.order = 'YXZ';
  laid.add(soldier.root);
  scaler.add(laid);
  root.add(scaler);
  poseSoldier(soldier, 'idle');
  root.updateMatrixWorld(true);
  const s = HEIGHT[cls] / new THREE.Box3().setFromObject(soldier.root).max.y;
  scaler.scale.setScalar(s);
  let miss = 0;

  const place = (): void => {
    root.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(laid).applyMatrix4(root.matrixWorld.clone().invert());
    const c = b.getCenter(new THREE.Vector3());
    laid.position.set(-c.x / s, -b.min.y / s, -c.z / s);
  };

  const pose = (p: UnitPose): void => {
    laid.rotation.set(0, 0, 0);
    laid.position.set(0, 0, 0);
    miss = poseSoldier(soldier, p);
    if (p === 'downed') {
      laid.rotation.set(0, 0.55, Math.PI / 2);
      place();
    }
  };
  pose('idle');
  return { root, pose, reach: () => miss };
}
