/**
 * The ten archetypes of calls (bible: the table under "Calls (M4k)"): what is happening, the mission it is fought as,
 * where it may stand, what holds it, what it pays and what letting it go costs. The garrisons are written for tier 3
 * and stood down by `garrisonAtTier` like every other garrison. Text: `call.<id>.name`, `.open.<0..2>`, `.pay`,
 * `.cost` and `.objective`.
 */
import type { MissionKind, RegionId, TerrainId } from '../../shared/colony/types';
import type { Pod } from '../missions/garrison';
import type { TwistId } from './twists';

export type ArchetypeId =
  | 'pod_beacon'
  | 'supply_column'
  | 'downed_drone'
  | 'precursor_cache'
  | 'listening_post'
  | 'cut_off_crew'
  | 'garrison_relief'
  | 'courier_hunt'
  | 'storm_salvage'
  | 'quiet_ground';

/** Where a call may stand: always plain ground that nothing and nobody holds, within reach. */
export interface HexRule {
  terrain?: readonly TerrainId[];
  region?: RegionId;
  /** Beside held land (a patrol forming up to strike it). */
  nearHeld?: boolean;
}

/** What a won call pays. Pairs are `[least, most]`, one value drawn when the call opens. */
export interface PayDef {
  alloys?: readonly [number, number];
  data?: readonly [number, number];
  salvage?: readonly [number, number];
  colonists?: readonly [number, number];
  /** Full intel on this many other hexes. */
  intelHexes?: number;
  /** Full intel on every garrison of the call's region. */
  intelRegion?: boolean;
  /** Detection taken off at once. */
  detection?: number;
  /** Signature taken off for a time. */
  signature?: number;
  /** The patrol never strikes. */
  stopsStrike?: boolean;
  /** The chance (percent) of a piece of gear as well. */
  gearPercent?: number;
  /** One of the colonists carries a rare trait. */
  rareTrait?: boolean;
}

export type CostDef =
  /** The survivors go to ground: the next survivor call may be theirs. */
  | { id: 'gone' }
  /** The next strike is this much stronger (a share). */
  | { id: 'strike_boost'; amount: number }
  /** Detection rises; in Act I the Alert's Footprint does, for a time. */
  | { id: 'noise'; detection: number; footprint: number; minutes: number }
  | { id: 'seals' }
  | { id: 'signature'; amount: number; minutes: number }
  /** An ordinary strike on the held hex, announced as usual. */
  | { id: 'strike' }
  | { id: 'region_garrisons'; amount: number; minutes: number }
  | { id: 'buried' }
  | { id: 'nothing' };

export interface ArchetypeDef {
  id: ArchetypeId;
  /** The act and (in that act) the first chapter it can be drawn in. */
  act: number;
  chapter: number;
  kind: MissionKind;
  /** The battle mission type by hand, when it is not the kind's own. */
  battle?: string;
  /** People standing on the map to be brought out. */
  survivors?: number;
  hex: HexRule;
  pods: readonly Pod[];
  /**
   * A unit that leads the first pod at every tier (the courier): added after the garrison is stood down to the tier, so
   * it stays what it is.
   */
  courier?: string;
  /** How heavy its guards weigh on auto-resolve, against the act's call weight (see `CALL_GUARD_WEIGHT`). */
  weight: number;
  pay: PayDef;
  cost: CostDef;
  twists: readonly TwistId[];
  /** Silent doctrine only. */
  silent?: boolean;
  /** The battle is lost at the end of this turn; auto-resolve takes `chance` points off. */
  clock?: { turns: number; chance: number };
  nameKey: string;
  openKeys: readonly [string, string, string];
  payKey: string;
  costKey: string;
  /** The battle's objective line, when the map type's own would be wrong. */
  objectiveKey?: string;
}

const DAY = 24 * 60;

const call = (
  d: Omit<ArchetypeDef, 'nameKey' | 'openKeys' | 'payKey' | 'costKey'>,
): ArchetypeDef => ({
  ...d,
  nameKey: `call.${d.id}.name`,
  openKeys: [`call.${d.id}.open.0`, `call.${d.id}.open.1`, `call.${d.id}.open.2`],
  payKey: `call.${d.id}.pay`,
  costKey: `call.${d.id}.cost`,
});

export const ARCHETYPES: readonly ArchetypeDef[] = [
  call({
    id: 'pod_beacon',
    act: 1,
    chapter: 3,
    kind: 'recovery',
    survivors: 4,
    hex: {},
    pods: [
      ['mote', 'mote', 'skitter'],
      ['mote', 'skitter', 'skitter'],
    ],
    weight: 0.95,
    pay: { colonists: [4, 10] },
    cost: { id: 'gone' },
    twists: ['scattered', 'guest', 'false_call', 'no_dropship', 'borrowed_ground', 'hard_light'],
    objectiveKey: 'call.pod_beacon.objective',
  }),
  call({
    id: 'supply_column',
    act: 1,
    chapter: 3,
    kind: 'assault',
    hex: { terrain: ['flats', 'canyon', 'glass', 'ash'] },
    pods: [
      ['mote', 'skitter', 'warden'],
      ['mote', 'mote', 'warden'],
    ],
    weight: 1,
    pay: { alloys: [200, 260], salvage: [25, 30] },
    cost: { id: 'strike_boost', amount: 0.1 },
    twists: ['second_wave', 'double_prize', 'scattered', 'borrowed_ground', 'hard_light', 'guest'],
  }),
  call({
    id: 'downed_drone',
    act: 1,
    chapter: 3,
    kind: 'gather',
    hex: {},
    pods: [
      ['skitter', 'mote', 'warden'],
      ['mote', 'mote', 'skitter'],
    ],
    weight: 1,
    pay: { data: [80, 100], intelHexes: 2 },
    cost: { id: 'noise', detection: 3, footprint: 2, minutes: 2 * DAY },
    twists: [
      'already_looted',
      'borrowed_ground',
      'no_dropship',
      'scattered',
      'false_call',
      'guest',
    ],
  }),
  call({
    id: 'precursor_cache',
    act: 1,
    chapter: 4,
    kind: 'capture',
    hex: {},
    pods: [
      ['skitter', 'skitter', 'mote'],
      ['warden', 'mote'],
    ],
    weight: 1.05,
    pay: { salvage: [30, 40] },
    cost: { id: 'seals' },
    twists: ['double_prize', 'hard_light', 'second_wave', 'already_looted', 'borrowed_ground'],
    objectiveKey: 'call.precursor_cache.objective',
  }),
  call({
    id: 'listening_post',
    act: 2,
    chapter: 5,
    kind: 'sabotage',
    hex: {},
    pods: [
      ['skitter', 'warden'],
      ['mote', 'warden', 'skitter', 'skitter'],
    ],
    weight: 0.95,
    pay: { signature: 3 },
    cost: { id: 'signature', amount: 2, minutes: 2 * DAY },
    twists: ['second_wave', 'hard_light', 'scattered', 'no_dropship', 'borrowed_ground'],
    objectiveKey: 'call.listening_post.objective',
  }),
  call({
    id: 'cut_off_crew',
    act: 2,
    chapter: 5,
    kind: 'recovery',
    battle: 'rescue',
    survivors: 3,
    hex: {},
    pods: [
      ['warden', 'skitter', 'skitter'],
      ['mote', 'mote', 'skitter'],
    ],
    weight: 0.95,
    pay: { colonists: [3, 5], rareTrait: true },
    cost: { id: 'gone' },
    twists: ['second_wave', 'scattered', 'guest', 'false_call', 'no_dropship', 'borrowed_ground'],
  }),
  call({
    id: 'garrison_relief',
    act: 2,
    chapter: 5,
    kind: 'assault',
    hex: { nearHeld: true },
    pods: [
      ['warden', 'skitter', 'skitter'],
      ['mote', 'mote', 'warden'],
    ],
    weight: 1,
    pay: { stopsStrike: true },
    cost: { id: 'strike' },
    twists: ['second_wave', 'hard_light', 'borrowed_ground', 'guest', 'scattered'],
  }),
  call({
    id: 'courier_hunt',
    act: 2,
    chapter: 5,
    kind: 'assault',
    hex: {},
    pods: [['skitter'], ['mote', 'skitter']],
    courier: 'stalker',
    weight: 1,
    pay: { intelRegion: true },
    cost: { id: 'region_garrisons', amount: 0.1, minutes: 2 * DAY },
    twists: ['scattered', 'borrowed_ground', 'guest', 'hard_light'],
    clock: { turns: 60, chance: -5 },
    objectiveKey: 'call.courier_hunt.objective',
  }),
  call({
    id: 'storm_salvage',
    act: 2,
    chapter: 5,
    kind: 'gather',
    hex: { region: 'glass_flats', terrain: ['glass', 'ash', 'canyon'] },
    pods: [
      ['skitter', 'skitter', 'warden'],
      ['mote', 'mote', 'skitter'],
    ],
    weight: 1,
    pay: { alloys: [100, 140], salvage: [20, 30], gearPercent: 33 },
    cost: { id: 'buried' },
    twists: ['already_looted', 'double_prize', 'no_dropship', 'false_call', 'borrowed_ground'],
  }),
  call({
    id: 'quiet_ground',
    act: 2,
    chapter: 5,
    kind: 'scout',
    battle: 'hack_relay',
    silent: true,
    hex: {},
    pods: [
      ['mote', 'mote', 'skitter', 'warden'],
      ['mote', 'skitter', 'warden'],
    ],
    weight: 1,
    pay: { detection: 5 },
    cost: { id: 'nothing' },
    twists: ['borrowed_ground', 'guest', 'no_dropship', 'scattered'],
    objectiveKey: 'call.quiet_ground.objective',
  }),
];

export const getArchetype = (id: ArchetypeId): ArchetypeDef =>
  ARCHETYPES.find((a) => a.id === id) as ArchetypeDef;
