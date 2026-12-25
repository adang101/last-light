/**
 * Mission battles (M3c part 2): the pure half of the handoff between the colony's missions and the M1 battle.
 * Everything here is deterministic and free of Phaser, so tests can build, play and score a mission battle:
 *
 *   BattleSpec (colony rules)  ->  buildMissionMap / buildMissionBattle  ->  a BattleState on a large generated map
 *   a finished BattleState     ->  battleResultFrom                      ->  the BattleResult the colony takes
 *
 * Mapping of the colony's mission kinds to battle mission types (the spec's `missionType`, from
 * `BATTLE_MISSION` in src/data/missions/garrison.ts):
 *   Capture -> capture_node (hack the node console, the battle is won on the spot),
 *   Assault -> eliminate (clear the stronghold's pods), Scout and Gather -> eliminate (the closest type),
 *   Recovery -> kindling_recovery (the crash site: pull the black box, bring the survivors out).
 */
import { nobodyOut } from '../../shared/calls/mission';
import type { ArchetypeId } from '../../data/calls';
import { getSite } from '../../data/campaign/chapters';
import { isSuccess } from '../../shared/missions/autoresolve';
import { ENEMIES } from '../../data';
import { BOSS_UNITS, PLOUGH_UNITS } from '../../data/enemies';
import type { BattleResult, BattleSoldierResult, SoldierRecord } from '../../shared/colony';
import type { ClassId, RankId } from '../../shared/types';
import type { BattleSpec } from '../../shared/missions';
import { type BattleState, type BattleUnit, type Pos } from '../../shared/battle';
import { promotedRank } from '../../shared/missions';
import { kindlingById } from '../../shared/kindlings';
import { applyAction as applyColonyAction, holdView } from '../../shared/colony';
import { defenseMinMinutes } from '../../shared/aegis';
import { DEFENSE_OPEN_MAX_MINUTES } from '../../data/aegis/balance';
import type { ColonyState } from '../../shared/colony';
import { BATTLE_MAX_MINUTES, MIN_BATTLE_MINUTES } from '../../data/missions/balance';

import { AMBUSH_POD, SquadNames } from '../../shared/missions/handBattle';
export {
  buildMissionMap,
  withSpawns,
  placeGarrison,
  AMBUSH_POD,
  placeAmbush,
  squadFromSpec,
  applyAlertTier,
  buildMissionBattle,
  killsFromLog,
  battleResultFrom,
  type SquadNames,
} from '../../shared/missions/handBattle';

/** Hold the Landfall's fights are at night: a hand-played defense while the night runs (M3e). */
export const holdNight = (state: ColonyState, spec: BattleSpec): boolean =>
  spec.kind === 'defense' && holdView(state)?.status === 'running';

// ------------------------------------------------------------------------------------------------ intel marks

export interface PodMark {
  id: string;
  /** The leader's starting tile. */
  pos: Pos;
  /** The pod's battle unit ids; null when the intel does not reveal what is in it. */
  units: string[] | null;
  /** Ids of the battle units, to follow the pod while it lives. */
  unitIds: string[];
}

/** What the player knows of the map before the first move, from the hex's intel (bible: "Auto-resolve and manual play"). */
export interface IntelMarks {
  level: BattleSpec['intel'];
  /** The objective's tile (the node console), marked on the board; null when unknown or the mission has none. */
  objective: Pos | null;
  /** How many pods are on the map; null when unknown. */
  podCount: number | null;
  /** Every pod's position and make-up (full intel only). */
  pods: PodMark[];
}

/** None marks nothing; partial the objective and the number of pods; full also each pod's position and make-up. */
export function intelMarksOf(spec: BattleSpec, state: BattleState): IntelMarks {
  const objective =
    spec.marks.objective && state.mission?.objective.kind === 'interact'
      ? (state.pois?.find((p) => p.id === (state.mission?.objective as { poiId: string }).poiId)
          ?.pos ?? null)
      : null;
  const pods: PodMark[] = [];
  // The bait's pod is in no report: the count and the marks are the same whether or not the beacon is bait.
  const known = state.pods.filter((p) => p.id !== AMBUSH_POD);
  if (spec.marks.podDetail) {
    for (const pod of known) {
      const leader = state.units.find((u) => u.id === (pod.leaderId ?? pod.unitIds[0]));
      if (!leader) continue;
      pods.push({
        id: pod.id,
        pos: { ...leader.pos },
        units: pod.unitIds.map((id) => state.units.find((u) => u.id === id)?.defId ?? ''),
        unitIds: [...pod.unitIds],
      });
    }
  }
  return {
    level: spec.intel,
    objective: objective ? { ...objective } : null,
    podCount: spec.marks.podCount ? known.length : null,
    pods,
  };
}

/** Pod marks still worth drawing: some unit of the pod lives, and none of its units is in sight right now. */
export function liveMarks(
  marks: IntelMarks,
  state: BattleState,
  seen: (p: Pos) => boolean,
): { mark: PodMark; pos: Pos }[] {
  const out: { mark: PodMark; pos: Pos }[] = [];
  for (const mark of marks.pods) {
    const alive = mark.unitIds
      .map((id) => state.units.find((u) => u.id === id))
      .filter((u): u is BattleUnit => !!u && u.status !== 'dead');
    const lead = alive[0];
    if (!lead || alive.some((u) => seen(u.pos))) continue;
    out.push({ mark, pos: { ...lead.pos } });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the debrief

export interface DebriefSoldier {
  id: string;
  name: string;
  classId: ClassId;
  hp: number;
  maxHp: number;
  wounded: boolean;
  dead: boolean;
  kills: number;
  xp: number;
  /** The rank reached when it rose with this mission. */
  promotedTo: RankId | null;
}

/** What the after-action report shows, computed by the colony's own rules (the report is applied to a copy). */
export interface Debrief {
  outcome: BattleResult['outcome'];
  loot: Partial<Record<string, number>>;
  /** The target was already held land: nothing to loot. */
  held: boolean;
  soldiers: DebriefSoldier[];
  /** The enemy units the squad put down, and the garrison's total. */
  enemiesDown: number;
  enemies: number;
  turns: number;
  /** The mission's hex (the map tab selects it on return). */
  hex: string;
  kind: BattleSpec['kind'];
  /** The call this mission answered (M4k), for its name. */
  callKind?: ArchetypeId;
  /** A defense: how the counterattack ended (the hex held or Contested). Absent for a mission. */
  defense?: { held: boolean };
  /**
   * The battle ran past `BATTLE_MAX_MINUTES`: the mission auto-resolved on Cautious meanwhile, so this result will
   * not apply (the figures shown are what it would have been).
   */
  expired: boolean;
  /**
   * A Kindling recovery (M4j): the survivors who reached the evac zone of those the wreck had on the map, whether the
   * black box came out, and the load the wreck's beacon reported (known once Located). Absent on every other battle.
   */
  kindling?: { out: number; of: number; box: boolean; load: string | null };
  /** A held crew's pen: the captives brought out of those on the map (left behind, the site still holds the crew). */
  captives?: { out: number; of: number };
  /** A story mission won: what that meant (the site's win line). */
  winKey?: string;
  /** A rescue call with nobody brought out: the call failed, whatever the battle came to. */
  callFailed?: boolean;
}

/**
 * The after-action report: the result is run through `reportBattle` on a copy of the colony at the minute the
 * server would take it (`max(openedAt + MIN_BATTLE_MINUTES, now)`), so XP, loot, wounds and deaths are exactly what
 * the colony will apply (they do not depend on the minute). When `now` is past the 24-hour cap the mission has
 * auto-resolved and the result will not apply: the report is still worked out at the floor and marked `expired`.
 * Returns null when the colony no longer accepts the result (the mission is gone).
 */
export function debriefOf(
  colony: ColonyState,
  spec: BattleSpec,
  result: BattleResult,
  state: BattleState,
  names: SquadNames,
  now: number = colony.minute,
): Debrief | null {
  if (spec.kind === 'defense') return defenseDebriefOf(colony, spec, result, state, names, now);
  const m = colony.missions.find((x) => x.id === spec.missionId);
  if (!m) return null;
  const opened = m.openedAt ?? colony.minute;
  const floor = Math.max(colony.minute, opened + MIN_BATTLE_MINUTES);
  const expired = now >= opened + BATTLE_MAX_MINUTES;
  const minute = expired ? floor : Math.max(floor, now);
  const res = applyColonyAction(
    colony,
    { type: 'reportBattle', missionId: spec.missionId, result },
    minute,
  );
  const after = res.state.missions.find((x) => x.id === spec.missionId)?.result;
  if (!res.ok || !after) return null;
  const soldiers: DebriefSoldier[] = spec.squad.map((s) => {
    const r = result.soldiers.find((x) => x.id === s.id) as BattleSoldierResult;
    const rec: SoldierRecord | undefined = colony.colonists.find((c) => c.id === s.id)?.soldier;
    const xp = after.xp[s.id] ?? 0;
    // who the rules say died or was hurt: Sgt. Hale is spared what the battle did to her
    const dead = after.dead.includes(s.id);
    const rank = rec && !dead ? promotedRank(rec.rank, rec.xp + xp) : null;
    return {
      id: s.id,
      name: names[s.id] ?? s.id,
      classId: s.classId,
      hp: r.hp,
      maxHp: r.maxHp,
      wounded: !dead && (r.wounded || after.injured.includes(s.id)),
      dead,
      kills: after.kills[s.id] ?? 0,
      xp,
      promotedTo: rec && rank && rank !== rec.rank ? rank : null,
    };
  });
  const enemies = state.units.filter((u) => u.team === 'enemy');
  const callFailed =
    m.callKind !== undefined && nobodyOut({ archetype: m.callKind }, { ...after, auto: false });
  const winKey = m.story && isSuccess(after.outcome) ? getSite(m.story)?.winKey : undefined;
  return {
    ...(winKey ? { winKey } : {}),
    outcome: callFailed
      ? 'failure'
      : after.captives && after.outcome === 'partial'
        ? 'partial'
        : result.outcome,
    ...(callFailed ? { callFailed } : {}),
    ...(after.captives ? { captives: { ...after.captives } } : {}),
    loot: after.loot,
    held: after.held,
    soldiers,
    enemiesDown: enemies.filter((u) => u.status === 'dead').length,
    enemies: enemies.length,
    turns: state.turn,
    hex: m.hex,
    kind: m.kind,
    ...(m.callKind ? { callKind: m.callKind } : {}),
    expired,
    ...(m.kind === 'recovery'
      ? {
          kindling: {
            out: result.survivors ?? 0,
            of: spec.survivors ?? 0,
            box: state.objectiveDone === true,
            load: (m.kindlingId ? kindlingById(colony, m.kindlingId)?.load : null) ?? null,
          },
        }
      : {}),
  };
}

/**
 * The after-action report of a hand-played defense: the same `reportBattle` run on a copy, the XP and ranks read back
 * from the soldiers' records and how it ended from the `counterattack_resolved` event. No loot: a defense takes none.
 */
function defenseDebriefOf(
  colony: ColonyState,
  spec: BattleSpec,
  result: BattleResult,
  state: BattleState,
  names: SquadNames,
  now: number,
): Debrief | null {
  const a = colony.aegis.attacks.find((x) => x.id === spec.missionId);
  if (!a || a.hex === null) return null;
  const opened = a.openedAt ?? colony.minute;
  const floor = Math.max(colony.minute, opened + defenseMinMinutes(a.garrisonSize));
  const expired = now >= opened + DEFENSE_OPEN_MAX_MINUTES;
  const minute = expired ? floor : Math.max(floor, now);
  const res = applyColonyAction(
    colony,
    { type: 'reportBattle', missionId: spec.missionId, result },
    minute,
  );
  const ended = res.ok
    ? res.events.find((e) => e.type === 'counterattack_resolved' && e.attackId === spec.missionId)
    : undefined;
  if (!res.ok || ended?.type !== 'counterattack_resolved') return null;
  const soldiers: DebriefSoldier[] = spec.squad.map((s) => {
    const r = result.soldiers.find((x) => x.id === s.id) as BattleSoldierResult;
    const before: SoldierRecord | undefined = colony.colonists.find((c) => c.id === s.id)?.soldier;
    const after: SoldierRecord | undefined = res.state.colonists.find(
      (c) => c.id === s.id,
    )?.soldier;
    return {
      id: s.id,
      name: names[s.id] ?? s.id,
      classId: s.classId,
      hp: r.hp,
      maxHp: r.maxHp,
      // nobody dies on the convoy's road, and Sgt. Hale is spared: the report says what the rules did
      wounded: !ended.dead.includes(s.id) && (r.wounded || ended.injured.includes(s.id)),
      dead: ended.dead.includes(s.id),
      kills: r.kills,
      xp: before && after ? after.xp - before.xp : 0,
      promotedTo: before && after && after.rank !== before.rank ? after.rank : null,
    };
  });
  const enemies = state.units.filter((u) => u.team === 'enemy');
  return {
    outcome: result.outcome,
    loot: {},
    held: false,
    soldiers,
    enemiesDown: enemies.filter((u) => u.status === 'dead').length,
    enemies: enemies.length,
    turns: state.turn,
    hex: a.hex,
    kind: 'defense',
    defense: { held: ended.result === 'held' },
    expired,
  };
}

/** Name of an enemy battle id (for the intel line); falls back to the id. */
export function enemyNameKey(id: string): string {
  return [...ENEMIES, ...BOSS_UNITS, ...PLOUGH_UNITS].find((e) => e.id === id)?.nameKey ?? id;
}
