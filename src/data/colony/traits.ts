/**
 * Colonist traits (bible: "Colony management systems"). Each working room type has one trait that makes a
 * worker count double there; the rest are flavour for now and matter for morale and missions later.
 */
import type { TraitDef } from '../../shared/colony/types';

const trait = (id: string, doublesIn?: TraitDef['doublesIn']): TraitDef => ({
  id,
  nameKey: `trait.${id}.name`,
  descKey: `trait.${id}.desc`,
  ...(doublesIn ? { doublesIn } : {}),
});

export const TRAITS: readonly TraitDef[] = [
  // Room specialists: double contribution in one room type.
  trait('steady_hands', 'reactor'),
  trait('born_farmer', 'hydroponics'),
  trait('tunnel_rat', 'mine_shaft'),
  trait('sharp_mind', 'lab'),
  trait('camp_cook', 'mess_hall'),
  // Flavour: no effect in M2.
  trait('haunted'),
  trait('night_owl'),
  trait('optimist'),
  trait('grudge_holder'),
  trait('light_sleeper'),
  trait('packrat'),
  trait('claustrophobic'),
  trait('superstitious'),
  trait('thrifty'),
  trait('restless'),
  trait('loyal'),
];

export function getTraitDef(id: string): TraitDef {
  const def = TRAITS.find((t) => t.id === id);
  if (!def) throw new Error(`unknown trait "${id}"`);
  return def;
}
