/**
 * One minute of missions (step 8 of the colony simulation, after Eden). A squad's life: outbound until it arrives;
 * then an auto mission works until it is done and rolls its outcome (seeded by the mission), while a hand-played one
 * waits at contact (`awaiting_battle`) for `openBattle`. Once opened (`in_battle`) it takes a `reportBattle` at any
 * minute: one filed before `MIN_BATTLE_MINUTES` is held on the mission and applied here at the floor. Left alone for `BATTLE_MAX_MINUTES`, resolves on Cautious. A battle nobody opens in
 * `MANUAL_WAIT_MINUTES` goes to work like an auto mission on Cautious (never faster than one); then returning until it is home. Every transition depends only on the state and the minute, so one
 * jump equals any split.
 */
import {
  AUTO_RESOLVE_DEATHS,
  BATTLE_MAX_MINUTES,
  MANUAL_WAIT_MINUTES,
  MIN_BATTLE_MINUTES,
} from '../../data/missions/balance';
import { hasAbility } from '../soldiers/ranks';
import { Rng } from '../rng';
import type { ColonyEvent, ColonyState, Mission } from '../colony/types';
import { missionLanded, missionUnattended } from '../signal/spikes';
import { rollMission } from './autoresolve';
import { stepEvent } from '../ground/midMission';
import { intelOf } from './intel';
import { meetUnits } from '../codex/met';
import { battlePods, battleUnits, oddsFor } from './plan';
import { timeoutResolveAt } from './timeout';
import { applyBattleResult, finishMission, resolveMission } from './resolve';
import { fieldIds } from './field';
import { CALL_GUEST_MARK } from '../../data/calls';

function autoResolve(
  s: ColonyState,
  m: Mission,
  now: number,
  events: ColonyEvent[],
  cautious: boolean,
): void {
  // A timed-out hand-played mission is fought on Cautious; the odds use that doctrine from here on.
  if (cautious) m.doctrine = 'cautious';
  const odds = oddsFor(s, m, m.intel, now, true);
  // Reinforcing Cinders run the same risks as the squad they dropped in beside (their strength is the flat +10).
  const squad = fieldIds(m).flatMap((id) => {
    // A call's guest runs the squad's risks, in the plainest armor.
    if (id === m.guestId) {
      return [{ id, armorMark: CALL_GUEST_MARK, classId: 'rifleman' as const }];
    }
    const rec = s.colonists.find((c) => c.id === id)?.soldier;
    return rec ? [{ id, armorMark: rec.armorMark, classId: rec.classId }] : [];
  });
  const roll = rollMission(
    odds,
    squad,
    squad.some((f) => f.classId === 'medic'),
    new Rng(m.battleSeed),
    AUTO_RESOLVE_DEATHS && m.support?.medevac !== true, // a Medevac: a failure loses no one to death
  );
  resolveMission(
    s,
    m,
    {
      outcome: roll.outcome,
      roll: roll.roll,
      chance: odds.chance,
      auto: true,
      injured: roll.injured,
      dead: roll.dead,
    },
    now,
    events,
  );
}

/** Run the missions' step for the minute `now`. Returns true when colonists left the colony (the fallen). */
export function stepMissions(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  if (s.missions.length === 0) return false;
  const before = s.colonists.length;
  for (const m of [...s.missions]) {
    if (m.status === 'outbound') {
      if (now < m.arriveAt) continue;
      m.intel = intelOf(s, m.hex, now);
      // A Pathfinder's Forward Recon: the squad reads the ground on landing (no intel becomes partial).
      if (
        m.intel === 'none' &&
        m.soldierIds.some((id) => {
          const r = s.colonists.find((c) => c.id === id)?.soldier;
          return r !== undefined && hasAbility(r, 'forward_recon');
        })
      ) {
        m.intel = 'partial';
      }
      // M4d: the squad's landing is heard (Act II): its doctrine's spike, and a Silent squad may be noticed.
      missionLanded(s, m, now, events);
      meetUnits(s, battlePods(s, m).flat());
      if (m.mode === 'manual') {
        m.status = 'awaiting_battle';
        m.contactAt = now;
        m.garrisonSize = battleUnits(s, m);
        events.push({ type: 'mission_contact', minute: now, missionId: m.id });
      } else {
        m.status = 'working';
      }
    } else if (m.status === 'working') {
      stepEvent(s, m, now, events); // a mid-mission event may take the squad out of auto (Take Command) or move its end
      if (m.status === 'working' && m.completeAt !== null && now >= m.completeAt)
        autoResolve(s, m, now, events, false);
    } else if (m.status === 'awaiting_battle') {
      if (m.contactAt !== null && now >= m.contactAt + MANUAL_WAIT_MINUTES) {
        // Nobody opened the battle: the squad fights it on its own, Cautious, at the pace of an auto mission.
        m.status = 'working';
        missionUnattended(s, m, now, events);
        m.doctrine = 'cautious';
        m.completeAt = timeoutResolveAt(m);
      }
    } else if (m.status === 'in_battle') {
      if (m.openedAt === null) continue;
      if (m.pendingResult && now >= m.openedAt + MIN_BATTLE_MINUTES) {
        // A result filed before the floor is applied at the first minute the floor allows (always before the cap).
        applyBattleResult(s, m, m.pendingResult, now, events);
      } else if (now >= m.openedAt + BATTLE_MAX_MINUTES) {
        missionUnattended(s, m, now, events);
        autoResolve(s, m, now, events, true);
      }
    } else if (m.returnAt !== null && now >= m.returnAt) {
      finishMission(s, m, now, events);
    }
  }
  return s.colonists.length !== before;
}
