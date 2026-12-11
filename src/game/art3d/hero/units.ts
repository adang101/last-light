/**
 * Game integration of the hero characters: builds a unit model per art kind at the in-game detail
 * level (about 30k triangles, 512px textures cached across units) and exposes the idle / aim / downed
 * poses the sprite baker needs. Units face +Z and stand on y = 0, like every other model.
 */
import * as THREE from 'three';
import type { ArtKind } from '../../art/unitArt';
import { lod } from './geo';
import {
  buildArmoredTrooper,
  buildTacticalSoldier,
  buildAlienWarden,
  buildAlienDrone,
  setPose,
} from './index';
import { buildAlienSkitter } from './aliens';
import type { PoseName } from './rig';

/** Detail multiplier for in-game baking (see geo.ts `lod`). */
export const GAME_LOD = 0.3;

export type UnitPose = 'idle' | 'aim' | 'downed';

export interface HeroUnit {
  root: THREE.Group;
  pose(p: UnitPose): void;
}

interface Spec {
  /** Builder. */
  build: () => THREE.Group;
  /** Target standing height in metres (before the stage applies its own model scale). */
  height: number;
  /** How the downed pose is laid out. */
  down: 'human' | 'warden' | 'drone' | 'skitter';
}

/** Which look each squad class wears (seeded per class: the baker bakes one atlas per kind). */
export const SOLDIER_LOOK: Record<
  string,
  { variant: 'assault' | 'heavy' | 'marksman' | 'medic'; seed: number }
> = {
  rifleman: { variant: 'assault', seed: 11 },
  engineer: { variant: 'assault', seed: 23 },
  marksman: { variant: 'marksman', seed: 7 },
  scout: { variant: 'marksman', seed: 31 },
  heavy: { variant: 'heavy', seed: 5 },
  medic: { variant: 'medic', seed: 3 },
};

function specFor(kind: ArtKind): Spec {
  switch (kind) {
    case 'warden':
      return { build: buildAlienWarden, height: 2.05, down: 'warden' };
    case 'mote':
      return { build: buildAlienDrone, height: 1.25, down: 'drone' };
    case 'skitter':
      return { build: buildAlienSkitter, height: 0.82, down: 'skitter' };
    default: {
      const look = SOLDIER_LOOK[kind] ?? SOLDIER_LOOK.rifleman!;
      return {
        build: () => buildTacticalSoldier(look.variant, { seed: look.seed }),
        height: 1.62,
        down: 'human',
      };
    }
  }
}

export function makeHeroUnit(kind: ArtKind): HeroUnit {
  const spec = specFor(kind);
  const prev = lod.d;
  lod.d = GAME_LOD;
  let model: THREE.Group;
  try {
    model = spec.build();
  } finally {
    lod.d = prev;
  }
  // The game draws its own shield sprite.
  model.getObjectByName('shield')?.removeFromParent();
  const root = new THREE.Group();
  const scaler = new THREE.Group();
  const laid = new THREE.Group();
  laid.rotation.order = 'YXZ';
  laid.add(model);
  scaler.add(laid);
  root.add(scaler);
  setPose(model, 'idle');
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const s = spec.height / Math.max(0.01, box.max.y);
  scaler.scale.setScalar(s);

  const place = (): void => {
    root.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(laid).applyMatrix4(root.matrixWorld.clone().invert());
    const c = b.getCenter(new THREE.Vector3());
    laid.position.set(-c.x / s, -b.min.y / s, -c.z / s);
  };

  const pose = (p: UnitPose): void => {
    laid.rotation.set(0, 0, 0);
    laid.position.set(0, 0, 0);
    if (p !== 'downed') {
      setPose(model, p as PoseName);
      return;
    }
    switch (spec.down) {
      case 'human':
        setPose(model, 'idle');
        laid.rotation.set(-Math.PI / 2, 0.5, 0.0); // flat on the back, turned a little
        break;
      case 'warden':
        setPose(model, 'crouch');
        laid.rotation.set(0, 0.4, Math.PI / 2 - 0.1); // collapsed on its side
        break;
      case 'drone':
        setPose(model, 'downed' as PoseName);
        break;
      case 'skitter':
        setPose(model, 'downed' as PoseName);
        return;
    }
    if (spec.down !== 'drone') place();
  };
  pose('idle');
  return { root, pose };
}

export { buildArmoredTrooper };
