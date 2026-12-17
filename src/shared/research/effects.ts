/**
 * What finished research does to the rules that already exist (M4a): small pure reads the rest of the rules call. Nodes
 * whose system is built in a later slice are in the tree and read here when that slice lands.
 */
import {
  DAMAGE_CONTROL_FACTOR,
  DECK_RESTORATION_FROM_LAYER,
  FIELD_HOSPITAL_SPEED,
  FORTRESS_GARRISON_FACTOR,
  FRONTIER_COST_FACTOR,
  FRONTIER_TIME_FACTOR,
  HACK_TURNS,
  HACK_TURNS_NODE_HACKING,
  HYDROPONICS_II_RATIONS,
  MORALE_PROGRAMS_FACTOR,
} from '../../data/research/balance';
import type { ColonyState } from '../colony/types';

type R = { research?: Pick<ColonyState['research'], 'done'> };

/** Has this node finished? */
export const hasNode = (s: R, id: string): boolean => s.research?.done.includes(id) === true;

/** Hydroponics II: Rations +10%, in the ship's Hydroponics and in every settlement's yield. */
export const rationsMult = (s: R): number =>
  hasNode(s, 'hydroponics_ii') ? HYDROPONICS_II_RATIONS : 1;

/** Morale Programs: the Mess Hall's and Rec Deck's morale effects +50%. */
export const moraleBonusMult = (s: R): number =>
  hasNode(s, 'morale_programs') ? MORALE_PROGRAMS_FACTOR : 1;

/** Field Hospital: healing 25% faster, for everybody (the Medbay's bonus comes on top). */
export const healSpeedBonus = (s: R): number =>
  hasNode(s, 'field_hospital') ? FIELD_HOSPITAL_SPEED : 0;

/** The minutes a wound or injury of `base` minutes takes to heal: 25% faster with Field Hospital. */
export const healMinutes = (s: R, base: number): number =>
  Math.ceil(base / (1 + healSpeedBonus(s)));

/** Damage Control: repairs cost half and take half the time. */
export const repairFactor = (s: R): number =>
  hasNode(s, 'damage_control') ? DAMAGE_CONTROL_FACTOR : 1;

/** Fortress Settlements: Walls and crewed Turret Nests count 50% more in a garrison. */
export const fortressFactor = (s: R): number =>
  hasNode(s, 'fortress_settlements') ? FORTRESS_GARRISON_FACTOR : 1;

/** Open Frontier: an improvement on new land (a hex nobody holds yet) costs 25% less and builds 50% faster. */
export const frontier = (s: R): { cost: number; time: number } =>
  hasNode(s, 'open_frontier')
    ? { cost: FRONTIER_COST_FACTOR, time: FRONTIER_TIME_FACTOR }
    : { cost: 1, time: 1 };

/** Node Hacking: an Engineer captures an Aegis node in 1 turn instead of 2 (read by the battle spec). */
export const hackTurns = (s: R): number =>
  hasNode(s, 'node_hacking') ? HACK_TURNS_NODE_HACKING : HACK_TURNS;

/** Deck Restoration: decks 4 to 6 can be restored. Only the story gates this (a colony outside it has every deck). */
export const deckOpen = (
  s: R & { campaign: Pick<ColonyState['campaign'], 'mode'> },
  layer: number,
): boolean =>
  s.campaign.mode !== 'story' ||
  layer < DECK_RESTORATION_FROM_LAYER ||
  hasNode(s, 'deck_restoration');
