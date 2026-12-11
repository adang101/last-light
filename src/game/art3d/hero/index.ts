// Public API of the character showcase module.
import * as THREE from 'three';
import { applyPose, type PoseName } from './rig';
import { buildArmoredTrooper, type TrooperVariant } from './armored';
import { buildTacticalSoldier } from './tactical';
import { buildAlienWarden, buildAlienDrone } from './aliens';

export type { TrooperVariant };
export { buildArmoredTrooper, buildTacticalSoldier, buildAlienWarden, buildAlienDrone };

export function setPose(g: THREE.Group, pose: PoseName): void {
  const custom = g.userData.setPose as ((p: PoseName) => void) | undefined;
  if (custom) custom(pose);
  else applyPose(g, pose);
}
