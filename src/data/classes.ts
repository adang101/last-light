import type { ClassDef, RankDef } from '../shared/types';

export const RANKS: readonly RankDef[] = [
  ['recruit', 'recruit'],
  ['private', 'private'],
  ['corporal', 'corporal'],
  ['sergeant', 'sergeant'],
  ['lieutenant', 'lieutenant'],
  ['captain', 'captain'],
  ['major', 'major'],
].map(([id, k]) => ({
  id: id as RankDef['id'],
  nameKey: `rank.${k}.name`,
  roleKey: `rank.${k}.role`,
  unlocksKey: `rank.${k}.unlocks`,
}));

const branch = (id: string) => ({
  id,
  nameKey: `branch.${id}.name`,
  descKey: `branch.${id}.desc`,
});

const cls = (id: ClassDef['id'], armorId: ClassDef['armorId'], a: string, b: string): ClassDef => ({
  id,
  nameKey: `class.${id}.name`,
  roleKey: `class.${id}.role`,
  branches: [branch(a), branch(b)],
  armorId,
});

export const CLASSES: readonly ClassDef[] = [
  cls('rifleman', 'medium', 'fireteam_lead', 'breacher'),
  cls('marksman', 'medium', 'warden', 'reaper'),
  cls('heavy', 'heavy', 'bastion', 'demolisher'),
  cls('engineer', 'medium', 'fabricator', 'saboteur'),
  cls('medic', 'light', 'field_surgeon', 'combat_chemist'),
  cls('scout', 'light', 'pathfinder', 'ghost'),
];

export const getClass = (id: ClassDef['id']): ClassDef | undefined =>
  CLASSES.find((c) => c.id === id);

/** The two branch ids of a class, in the bible's order (the first is the fallback before a soldier picks). */
export const branchIdsOf = (id: ClassDef['id']): string[] =>
  getClass(id)?.branches.map((b) => b.id) ?? [];
