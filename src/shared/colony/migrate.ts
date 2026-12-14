/** Colony save versions. v1 is the first format, v2 adds Eden; add a step here whenever COLONY_VERSION goes up. */
import { COLONY_VERSION } from '../../data/colony/balance';
import { generateEden } from '../eden/generate';
import type { ColonyState } from './types';

/** `MIGRATIONS[n]` upgrades a version-n save to version n + 1. */
export type Migration = (save: Record<string, unknown>) => Record<string, unknown>;
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  /** v1 -> v2 (M3b1): add Eden (generated from the seed, its shuttle scheduled from the save's minute) and `settlementId`. */
  1: (save) => {
    const seed = typeof save.seed === 'number' ? save.seed : 0;
    const minute = typeof save.minute === 'number' ? save.minute : 0;
    const colonists = Array.isArray(save.colonists) ? save.colonists : [];
    return {
      ...save,
      colonists: colonists.map((c: Record<string, unknown>) => ({ ...c, settlementId: null })),
      eden: generateEden(seed, minute),
    };
  },
};

/**
 * Parse (a JSON string or an object) and upgrade a saved colony to the current version. Throws on
 * unreadable data, a missing step, or a save from a newer game.
 */
export function migrateColony(
  raw: unknown,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  target: number = COLONY_VERSION,
): ColonyState {
  let save: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!save || typeof save !== 'object' || Array.isArray(save)) {
    throw new Error('colony save is not an object');
  }
  let version = (save as { version?: unknown }).version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new Error('colony save has no version');
  }
  if (version > target) throw new Error(`colony save is from a newer game (v${version})`);
  while (version < target) {
    const step = migrations[version];
    if (!step) throw new Error(`no migration from colony save v${version}`);
    save = { ...step(save as Record<string, unknown>), version: version + 1 };
    version += 1;
  }
  return save as ColonyState;
}
