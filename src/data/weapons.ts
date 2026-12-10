import type { ArmorDef, WeaponDef } from '../shared/types';

const w = (
  id: string,
  classes: WeaponDef['classes'],
  damage: WeaponDef['damage'],
  range: WeaponDef['range'],
  ammo: WeaponDef['ammo'],
  type: WeaponDef['type'],
  requires?: WeaponDef['requires'],
): WeaponDef => ({
  id,
  nameKey: `weapon.${id}.name`,
  notesKey: `weapon.${id}.notes`,
  classes,
  damage,
  range,
  ammo,
  type,
  ...(requires ? { requires } : {}),
});

export const WEAPONS: readonly WeaponDef[] = [
  w('cr7', ['rifleman', 'engineer'], [3, 5], 'medium', 4, 'kinetic'),
  w('br9', ['rifleman', 'scout'], [4, 6], 'medium_long', 3, 'kinetic'),
  w('smg12', ['scout', 'medic'], [2, 4], 'short', 5, 'kinetic'),
  w('sg4', ['rifleman'], [5, 8], 'short', 3, 'kinetic', 'breacher'),
  w('dmr11', ['marksman'], [5, 7], 'long', 3, 'kinetic'),
  w('am50', ['marksman'], [7, 10], 'very_long', 1, 'kinetic'),
  w('hmg6', ['heavy'], [4, 6], 'medium', 6, 'kinetic'),
  w('rl3', ['heavy'], [6, 9], 'medium', 2, 'explosive'),
  w('p9', 'any', [2, 3], 'short', null, 'kinetic'),
  w('arc_caster', 'any', [3, 5], 'medium', 4, 'energy', 'salvage_research'),
  w('beam_lance', ['marksman'], [6, 9], 'long', 2, 'energy', 'salvage_research'),
  w('grav_maul', [], [7, 10], 'melee', null, 'energy', 'vanguard'),
];

const a = (
  id: ArmorDef['id'],
  classes: ArmorDef['classes'],
  armor: number,
  mobility: number,
  hp: number,
  notes = false,
): ArmorDef => ({
  id,
  nameKey: `armor.${id}.name`,
  ...(notes ? { notesKey: `armor.${id}.notes` } : {}),
  classes,
  armor,
  mobility,
  hp,
});

export const ARMOR: readonly ArmorDef[] = [
  a('light', ['scout', 'medic'], 1, 1, 0, true),
  a('medium', ['rifleman', 'marksman', 'engineer'], 2, 0, 2),
  a('heavy', ['heavy'], 3, -1, 4),
  a('skyfall', ['skyfall'], 2, 0, 3, true),
  a('powered', ['vanguard'], 4, 1, 6, true),
];
