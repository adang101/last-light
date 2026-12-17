/**
 * Unit models for the sprite baker, the title screen and the lab: the human squad is built here
 * (units/squad), the Vael in units/vael. Both return the same shape.
 */
import { Group } from 'three';
import type { ArtKind } from '../../art/unitArt';
import { isVaelKind, makeVaelUnit } from './vael';
import { makeSquadUnit } from './squad';

export interface Unit {
  root: Group;
  pose(p: 'idle' | 'aim' | 'downed'): void;
}

export function isVael(kind: ArtKind): boolean {
  return isVaelKind(kind);
}

/**
 * World size of each kind, as a factor on the modelled size (the stage multiplies by UNIT_MODEL_SCALE, 1.18).
 * The world is 1 tile = 2 m: a soldier's head is ~0.95 tile up, a Vael Warden ~1.2, Motes and Skitters under 1.
 * (Models are ~1.63 / 1.84 / 1.0 / 0.84 units to the head at factor 1.)
 */
export const UNIT_SCALE: Record<ArtKind, number> = {
  rifleman: 0.5,
  engineer: 0.5,
  marksman: 0.5,
  scout: 0.5,
  heavy: 0.5,
  medic: 0.5,
  warden: 0.55,
  kel_vas: 0.72,
  skitter: 0.5,
  mote: 0.45,
  sentry: 0.52,
  stalker: 0.48,
  stalker_cloak: 0.48,
  colossus: 0.6,
  colossus_enraged: 0.6,
  walker: 0.7,
  walker_crippled: 0.7,
  skiff: 0.7,
  hierarch: 0.62,
  turret: 0.32,
};

/** `scale` overrides the per-kind world scale (the title screen stages units in its own, larger world). */
export function makeUnit(kind: ArtKind, scale: number = UNIT_SCALE[kind]): Unit {
  const u = isVaelKind(kind) ? makeVaelUnit(kind) : makeSquadUnit(kind);
  // The stage scales and spins the outer group; the model keeps its own size factor inside it.
  const root = new Group();
  u.root.scale.setScalar(scale);
  root.add(u.root);
  return { root, pose: u.pose };
}
