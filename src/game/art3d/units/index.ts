/**
 * Unit models for the sprite baker, the title screen and the lab: the human squad is built here
 * (units/squad), the Vael in units/vael. Both return the same shape.
 */
import type { Group } from 'three';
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

export function makeUnit(kind: ArtKind): Unit {
  if (isVaelKind(kind)) return makeVaelUnit(kind);
  return makeSquadUnit(kind);
}
