import type { MissionKind } from '../../shared/colony/types';

/**
 * Mission modifiers (bible: "Squad deployment and mission resolution"): every mission rolls one, and one mission in
 * three a second. They make the same sector feel different on each visit. The formula's garrison factors (Night +10%,
 * Storm +10%, Elite presence +25%, Hostages +15%) add up; everything else is this table. Text: `modifier.<id>.name`
 * and `.desc`.
 */
export type ModifierId =
  'night' | 'storm' | 'elite' | 'timed' | 'hostages' | 'contested' | 'ambush_site' | 'relic';

export interface ModifierDef {
  id: ModifierId;
  nameKey: string;
  descKey: string;
  /** Added to the garrison's value as a share (0.1 = +10%). */
  garrison: number;
  /** Added to the success chance, in points. */
  chance: number;
  /** Multiplies the loot of a success (and a partial) by this. */
  loot: number;
  /** Multiplies the XP the soldiers earn by this. */
  xp: number;
  /** Multiplies the ground travel time by this (the dropship legs are not slowed). */
  travel: number;
  /** Precursor salvage a successful mission adds. */
  salvage: number;
  /** Cryo-stock a successful mission adds (the hostages brought out). */
  cryo: number;
  /** No orbital strike can be called (the weather is down). */
  noOrbital: boolean;
  /** A Silent squad is this many points less likely to be noticed on landing. */
  stealth: number;
  /** The mission always draws this mid-mission event (an auto mission). */
  event?: 'ambush';
}

const mod = (def: Partial<ModifierDef> & { id: ModifierId }): ModifierDef => ({
  nameKey: `modifier.${def.id}.name`,
  descKey: `modifier.${def.id}.desc`,
  garrison: 0,
  chance: 0,
  loot: 1,
  xp: 1,
  travel: 1,
  salvage: 0,
  cryo: 0,
  noOrbital: false,
  stealth: 0,
  ...def,
});

export const MODIFIERS: readonly ModifierDef[] = [
  // The battle map is dark (sight ranges are the day's), a stealth bonus for a Silent squad.
  mod({ id: 'night', garrison: 0.1, stealth: 10 }),
  // No air support, slower travel.
  mod({ id: 'storm', garrison: 0.1, travel: 1.25, noOrbital: true }),
  // A Castellan buffs the garrison.
  mod({ id: 'elite', garrison: 0.25 }),
  // A countdown for a bonus: a rush that pays a quarter more, and is a little harder to pull off.
  mod({ id: 'timed', chance: -5, loot: 1.25 }),
  // Held colonists: more guards, and a success brings them out.
  mod({ id: 'hostages', garrison: 0.15, cryo: 10 }),
  // Another squad's rival claim on the spoils: a quarter less loot, a harder-fought race (more XP).
  mod({ id: 'contested', loot: 0.75, xp: 1.25 }),
  // The garrison lies in wait: an ambush, always, on the way in.
  mod({ id: 'ambush_site', event: 'ambush' }),
  // Extra salvage, with a risk.
  mod({ id: 'relic', chance: -5, salvage: 10 }),
];

export const getModifier = (id: string): ModifierDef | undefined =>
  MODIFIERS.find((m) => m.id === id);

/** Every mission rolls one modifier, and this share (percent) of them a second (one in three). */
export const SECOND_MODIFIER_PERCENT = 100 / 3;

/** Which modifiers a mission kind can roll: a Kindling recovery or pod pickup has no garrison to buff and no loot to bonus. */
const WEATHER: readonly ModifierId[] = ['night', 'storm', 'ambush_site'];
export const MODIFIERS_FOR: Readonly<Record<MissionKind, readonly ModifierId[]>> = {
  scout: ['night', 'storm', 'elite', 'ambush_site'],
  gather: ['night', 'storm', 'elite', 'timed', 'contested', 'ambush_site', 'relic'],
  capture: ['night', 'storm', 'elite', 'timed', 'contested', 'ambush_site', 'relic'],
  assault: ['night', 'storm', 'elite', 'timed', 'hostages', 'ambush_site', 'relic'],
  sabotage: ['night', 'storm', 'elite', 'timed', 'hostages', 'ambush_site', 'relic'],
  recovery: WEATHER,
  pickup: WEATHER,
};
