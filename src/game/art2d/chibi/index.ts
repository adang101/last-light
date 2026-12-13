/** The chibi character kit: pure Canvas 2D figures (see paint.ts for the guide). */
export { paintChibi, COLONIST_UNIT, solveRig } from './paint';
export type { Rig } from './paint';
export { poseAt, makePose, walkPose, lerpPose, POSE_NAMES, POSE_FRAMES } from './pose';
export type { Pose, PoseName, LegPose, ArmPose } from './pose';
export * from './types';
export {
  colonistSpec,
  colonistVariantSpec,
  COLONIST_VARIANT_SPECS,
  COLONIST_ROLES,
  seededRng,
  hashSeed,
} from './colonist';
export type { ColonistRole, ColonistOpts } from './colonist';
export {
  colonistFrameNames,
  paintColonistFrame,
  paintColonistSheet,
  makeColonistSheet,
  COLONIST_FLOOR,
} from './sheet';
export * from './palette';
