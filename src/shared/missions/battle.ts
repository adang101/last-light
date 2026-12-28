import { getSite } from '../../data/campaign/chapters';
import { fighting } from './squad';
import { BATTLE_MISSION, biomeOf } from '../../data/missions/garrison';
import {
  BATTLE_MAP_SIZE,
  HAND_FIELD_ELITE,
  HAND_FIELD_INTEL,
  KEL_VAS_HAND,
} from '../../data/missions/balance';
import { TIMED_BONUS_TURNS } from '../../data/ground/balance';
import { groundWarOn } from '../ground/effects';
import { fieldIds } from './field';
import type { Pod } from '../../data/missions/garrison';
import type { ClassId, RankId } from '../types';
import type { ColonyState, IntelLevel, Mission, MissionKind } from '../colony/types';
import { edenIndex, hexAt } from '../eden/rules';
import { battleBonuses } from '../research/bonuses';
import type { BattleBonuses } from '../research/bonuses';
import { fieldShare } from './handField';
import { battlePods } from './plan';
import { alertTier } from './alert';
import { kindlingById, mapSurvivors, takenSurvivorsAt } from '../kindlings/states';
import { CALL_GUEST_MARK, getArchetype, HARD_LIGHT_SHIELD } from '../../data/calls';
import type { ArchetypeId, TwistId } from '../../data/calls';
import { callPods, callWave } from '../calls/garrison';
import { callOf } from '../calls/mission';

/** What the hand-played battle is built from (part 2 wires the M1 battle to this). */
export interface BattleSpec {
  missionId: string;
  /** The mission's kind, or 'defense' for a hand-played counterattack (its id is an attack's). */
  kind: MissionKind | 'defense';
  /** Seeds the map and the battle; the result must echo it. */
  battleSeed: number;
  /** Map generator biome and mission type ids (the same registries M1 uses). */
  biome: string;
  missionType: string;
  mapSize: { width: number; height: number };
  /** The garrison as pods of M1 enemy ids. */
  pods: Pod[];
  intel: IntelLevel;
  /** What intel marks on the map: None nothing; Partial the objective and the number of pods; Full every pod's
   * position and make-up and every objective. */
  marks: { objective: boolean; podCount: boolean; podDetail: boolean };
  squad: {
    id: string;
    classId: ClassId;
    rank: RankId;
    weaponMark: number;
    armorMark: number;
    wounded: boolean;
    /** M4b: the Private pick, branch and command ability; the weapon, attachments and utility item carried. */
    picks?: { private?: string; branch?: string; command?: string };
    weaponId?: string;
    attachments?: string[];
    utility?: string;
  }[];
  supportId: string | null;
  /** The Aegis Alert tier the garrison was built at (absent: 1); `buildMissionBattle` applies its stat rows. */
  alertTier?: number;
  /** What research and officer trust add to the battle (M4a). */
  bonuses: BattleBonuses;
  /** A defense only: the crewed Turret Nests and Walls standing on the hex (see `defenseBattleSpec`). */
  defense?: { turrets: number; walls: number };
  /** Kindling recovery: crew alive at the wreck who stand on the map (0 to 4; none for a Lost crew). */
  survivors?: number;
  /** The mission's modifiers (M4e): Night and the like shape the map's light. */
  modifiers?: string[];
  /** A Cinder drop (M4e): the squad lands mid-map with +1 AP, 1 less ammo and no evac zone. */
  drop?: boolean;
  /** The soldiers who dropped in as Cinders: a defense's drop team, or a mission's reinforcements. */
  cinders?: string[];
  /** An orbital strike was fired before Take Command: the strongest pod starts the battle broken. */
  strike?: boolean;
  /** A Timed mission: win by the end of this turn for the bonus. */
  bonusTurns?: number;
  /** A story mission (M3e): the site it fights for, and whether its garrison holds the boss (Kel-Vas). */
  story?: { site: string; boss: boolean };
  /** A boss fought by hand: its damage and the Motes it calls (absent: the unit's own, as older setups have it). */
  boss?: { damage: readonly [number, number]; motes: number };
  /** An Elite presence fought by hand: what its Castellan hits for (absent: its own, as older setups have it). */
  elite?: { damage: readonly [number, number] };
  /** A call (M4k) and what its twist does to the battle (see `shared/battle/twists`). */
  call?: CallBattle;
}

export interface CallBattle {
  archetype: ArchetypeId;
  twist: TwistId;
  /** The battle's objective line, when the map type's own would be wrong. */
  objectiveKey?: string;
  /** The battle is lost at the end of this turn. */
  turnLimit?: number;
  wave?: { turn: number; units: readonly string[] };
  /** Hard light: the shield on every guard until the pylon is broken. */
  hardLight?: number;
  /** The colonist in the squad as a guest. */
  guest?: string;
  /**
   * A false call that is bait: the pod lying in wait. Kept out of `pods`, so the map, the pod count and the intel marks
   * are the same either way.
   */
  ambush?: Pod;
  /** A courier hunt: the kind of unit that is the courier. */
  courier?: string;
}

/** The squad of a battle: each soldier with their gear, picks and wounds (missions and defenses alike). */
export function battleSquad(state: ColonyState, ids: readonly string[]): BattleSpec['squad'] {
  return ids.flatMap((id) => {
    const c = state.colonists.find((x) => x.id === id);
    const rec = c?.soldier && fighting(c);
    return rec
      ? [
          {
            id,
            classId: rec.classId,
            rank: rec.rank,
            weaponMark: rec.weaponMark,
            armorMark: rec.armorMark,
            wounded: rec.woundedUntil > state.minute,
            ...(rec.picks ? { picks: { ...rec.picks } } : {}),
            ...(rec.weaponId ? { weaponId: rec.weaponId } : {}),
            ...(rec.attachments && rec.attachments.length > 0
              ? { attachments: [...rec.attachments] }
              : {}),
            ...(rec.utility ? { utility: rec.utility } : {}),
          },
        ]
      : [];
  });
}

/** The captives a mission's battle holds: a taken crew at the site of a Sabotage or an Assault, from Act II. */
export const captivesAt = (
  s: Pick<ColonyState, 'aegis' | 'kindlings'>,
  m: Pick<Mission, 'kind' | 'hex'>,
): number =>
  groundWarOn(s) && (m.kind === 'sabotage' || m.kind === 'assault')
    ? takenSurvivorsAt(s.kindlings.wing, m.hex)
    : 0;

/** The battle spec of a mission waiting at contact; null for any other mission (or none). */
function callBattle(state: ColonyState, m: Mission): CallBattle | undefined {
  const c = callOf(state, m);
  if (!c) return undefined;
  const a = getArchetype(c.archetype);
  const wave = callWave(c);
  return {
    archetype: c.archetype,
    twist: c.twist,
    ...(a.objectiveKey ? { objectiveKey: a.objectiveKey } : {}),
    ...(a.clock ? { turnLimit: a.clock.turns } : {}),
    ...(a.courier ? { courier: a.courier } : {}),
    ...(wave && c.waveTurn !== undefined ? { wave: { turn: c.waveTurn, units: wave } } : {}),
    ...(c.twist === 'hard_light' ? { hardLight: HARD_LIGHT_SHIELD } : {}),
    ...(m.guestId !== undefined ? { guest: m.guestId } : {}),
    ...(c.twist === 'false_call' && c.trap === true ? { ambush: callPods(c, true).at(-1)! } : {}),
  };
}

/** A call's guest as a soldier of the battle: an untrained rifleman. */
function guestSoldier(state: ColonyState, id: string): BattleSpec['squad'][number] {
  const c = state.colonists.find((x) => x.id === id);
  return {
    id,
    classId: 'rifleman',
    rank: 'recruit',
    weaponMark: CALL_GUEST_MARK,
    armorMark: CALL_GUEST_MARK,
    wounded: (c?.injuredUntil ?? 0) > state.minute,
  };
}

export function missionBattleSpec(state: ColonyState, missionId: string): BattleSpec | null {
  const m = state.missions.find((x) => x.id === missionId);
  if (!m || m.status !== 'awaiting_battle') return null;
  const h = hexAt(edenIndex(state.eden), m.hex);
  const call = callOf(state, m);
  const archetype = call ? getArchetype(call.archetype) : undefined;
  const biome = call?.biome ?? biomeOf(h);
  // A taken Kindling crew held at the site (M4e): a Sabotage carries its Rescue objective, an Assault is fought as one.
  const captives = captivesAt(state, m);
  // A story mission that brings people out (M4g: Takeda's survey team).
  const rescue = m.story ? (getSite(m.story)?.rescue ?? 0) : 0;
  const field = fieldIds(m);
  const cinders = m.support?.reinforce ?? [];
  // The part of the garrison a squad under command meets (never a call's, nor the Plough's).
  const site = m.story ? getSite(m.story) : undefined;
  const share =
    fieldShare(site ? (site.boss === true ? 'boss' : 'story') : m.kind, !groundWarOn(state)) *
    HAND_FIELD_INTEL[m.intel];
  return {
    missionId: m.id,
    kind: m.kind,
    battleSeed: m.battleSeed,
    biome,
    missionType:
      archetype?.battle ??
      ((m.kind === 'assault' && captives > 0) || rescue > 0 ? 'rescue' : BATTLE_MISSION[m.kind]),
    mapSize: { width: BATTLE_MAP_SIZE, height: BATTLE_MAP_SIZE },
    pods: call
      ? callPods(call, false)
      : m.story === 'plough'
        ? battlePods(state, m)
        : battlePods(state, m, share),
    alertTier: alertTier(state),
    intel: m.intel,
    marks: {
      objective: m.intel !== 'none',
      podCount: m.intel !== 'none',
      podDetail: m.intel === 'full',
    },
    squad: [
      ...battleSquad(
        state,
        field.filter((id) => id !== m.guestId),
      ),
      ...(m.guestId === undefined ? [] : [guestSoldier(state, m.guestId)]),
    ],
    supportId: m.supportId,
    bonuses: battleBonuses(state, field),
    ...(cinders.length > 0 ? { cinders: [...cinders] } : {}),
    ...(m.support?.orbital ? { strike: true } : {}),
    ...(m.modifiers?.includes('timed') ? { bonusTurns: TIMED_BONUS_TURNS } : {}),
    ...(m.kind === 'recovery' && !call
      ? { survivors: mapSurvivors(m.kindlingId ? kindlingById(state, m.kindlingId) : undefined) }
      : {}),
    ...(captives > 0 ? { survivors: captives } : {}),
    ...(rescue > 0 ? { survivors: rescue } : {}),
    ...(archetype?.survivors !== undefined ? { survivors: archetype.survivors } : {}),
    ...(call ? { call: callBattle(state, m)! } : {}),
    ...(m.story ? { story: { site: m.story, boss: getSite(m.story)?.boss === true } } : {}),
    ...(site?.boss === true && m.story !== 'plough' ? { boss: { ...KEL_VAS_HAND } } : {}),
    ...(!call && m.modifiers?.includes('elite')
      ? { elite: { damage: HAND_FIELD_ELITE.damage } }
      : {}),
    ...(m.modifiers && m.modifiers.length > 0 ? { modifiers: [...m.modifiers] } : {}),
    ...(m.drop ? { drop: true } : {}),
  };
}
