/**
 * The human squad as toy figures: a plated, visored soldier on a simple block body (see soldier.ts). `makeSquadUnit(kind)` returns the idle / aim / downed poses the baker needs.
 */
import * as THREE from 'three';
import type { ArtKind } from '../../../art/unitArt';
import { layOnGround } from '../toy';
import {
  buildSoldier,
  poseSoldier,
  type SquadClass,
  type SquadVariant,
  type UnitPose,
} from './soldier';

export type { SquadClass, UnitPose };

export interface SquadUnit {
  root: THREE.Group;
  pose(p: UnitPose): void;
}

/** Which squad look each human art kind wears. */
export const SQUAD_CLASS: Record<string, SquadClass> = {
  rifleman: 'rifleman',
  engineer: 'rifleman',
  marksman: 'marksman',
  scout: 'marksman',
  heavy: 'heavy',
  medic: 'medic',
  // 3D toy stand-in only (labs): the turret's battle art is the 2D kit's.
  turret: 'heavy',
};

export function makeSquadUnit(kind: ArtKind): SquadUnit {
  const cls = SQUAD_CLASS[kind] ?? 'rifleman';
  const variant: SquadVariant =
    kind === 'engineer' ? 'engineer' : kind === 'scout' ? 'scout' : 'base';
  const soldier = buildSoldier(cls, variant);
  const root = new THREE.Group();
  root.add(soldier.root);
  const pose = (p: UnitPose): void => {
    soldier.root.position.set(0, 0, 0);
    soldier.root.rotation.set(0, p === 'downed' ? 0.5 : 0, 0);
    poseSoldier(soldier, p);
    if (p === 'downed') layOnGround(root, soldier.root);
  };
  pose('idle');
  return { root, pose };
}
