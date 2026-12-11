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

const VAEL: ReadonlySet<ArtKind> = new Set<ArtKind>(['warden', 'mote', 'skitter']);

export function isVael(kind: ArtKind): boolean {
  return VAEL.has(kind);
}

/** Uniform size of each kind relative to the modelled size (the stage applies its own tile scale on top). */
export const UNIT_SCALE: Record<ArtKind, number> = {
  rifleman: 0.85,
  engineer: 0.85,
  marksman: 0.85,
  scout: 0.85,
  heavy: 0.85,
  medic: 0.85,
  warden: 0.85,
  skitter: 0.85,
  mote: 0.78,
};

export function makeUnit(kind: ArtKind): Unit {
  const u = isVaelKind(kind) ? makeVaelUnit(kind) : makeSquadUnit(kind);
  // The stage scales and spins the outer group; the model keeps its own size factor inside it.
  const root = new Group();
  u.root.scale.setScalar(UNIT_SCALE[kind]);
  root.add(u.root);
  return { root, pose: u.pose };
}
