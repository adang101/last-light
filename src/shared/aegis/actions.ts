/**
 * Garrison and defense actions (M3d). Like Eden's, they run inside colony `applyAction` (which simulates first,
 * validates on a copy and applies), so this file only validates and changes the state it is given.
 * `openDefense` and `reportDefense` are the hand-played defense's side of the `openBattle` and `reportBattle`
 * actions, which name an attack by its id exactly as they name a mission.
 */
import { STATION_ARRIVE_MINUTES } from '../../data/aegis/balance';
import type {
  Attack,
  BattleResult,
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Colonist,
} from '../colony/types';
import { battleResultError } from '../missions/actions';
import { applyDefenseResult, autoDefend, defenseMinMinutes, leaveHex } from './counterattack';
import { ownerOf } from '../eden/rules';
import { parseHexKey } from '../eden/hex';
import { strikeAt } from './garrison';
import { battleSetupOf } from '../missions/setup';

export type AegisAction = Extract<ColonyAction, { type: 'station' | 'relieve' | 'respond' }>;

export const AEGIS_ACTION_TYPES: readonly AegisAction['type'][] = ['station', 'relieve', 'respond'];

export type AegisOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };

const fail = (error: ColonyErrorKey): AegisOutcome => ({ error });
const ok = (events: ColonyEvent[] = []): AegisOutcome => ({ ok: true, events });

const soldiersNamed = (s: ColonyState, ids: unknown) => {
  if (!Array.isArray(ids) || ids.length === 0) return 'colony.error.unknown_colonist' as const;
  const out: Colonist[] = [];
  for (const id of ids) {
    const c = typeof id === 'string' ? s.colonists.find((x) => x.id === id) : undefined;
    if (!c) return 'colony.error.unknown_colonist' as const;
    if (!c.soldier?.active) return 'colony.error.soldier_not_enlisted' as const;
    if (c.soldier.missionId !== null) return 'colony.error.mission_busy' as const;
    if (out.includes(c)) return 'colony.error.station_bad_soldier' as const;
    out.push(c);
  }
  return out;
};

function station(s: ColonyState, a: Extract<AegisAction, { type: 'station' }>): AegisOutcome {
  const home = s.eden.settlements.find((x) => x.id === a.settlementId);
  if (!home) return fail('colony.error.eden_unknown_settlement');
  const named = soldiersNamed(s, a.soldierIds);
  if (typeof named === 'string') return fail(named);
  for (const c of named) {
    // Soldiers waiting in the Shuttle Bay are not soldiers any more (enlisting needs them aboard); this cannot happen.
    if (c.settlementId !== null) return fail('colony.error.eden_away');
    // A Cinder still riding home from a drop is not anywhere to be posted from.
    if (c.soldier?.homeAt !== undefined) return fail('colony.error.mission_busy');
  }
  // The garrison is fixed from the warning until the strike is over, at the post they go to and the one they leave.
  if (strikeAt(s, home.id)) return fail('colony.error.station_strike');
  for (const c of named) {
    const from = c.soldier?.stationedAt;
    if (from && strikeAt(s, from)) return fail('colony.error.station_strike');
  }
  for (const c of named) {
    const rec = c.soldier as NonNullable<typeof c.soldier>;
    if (rec.stationedAt === home.id) continue; // already there: the walk is not restarted
    rec.stationedAt = home.id;
    rec.arrivesAt = s.minute + STATION_ARRIVE_MINUTES; // they count toward the garrison once they have walked out
  }
  return ok();
}

function relieve(s: ColonyState, a: Extract<AegisAction, { type: 'relieve' }>): AegisOutcome {
  const named = soldiersNamed(s, a.soldierIds);
  if (typeof named === 'string') return fail(named);
  for (const c of named) {
    const from = c.soldier?.stationedAt;
    if (from && strikeAt(s, from)) return fail('colony.error.station_strike');
  }
  for (const c of named) {
    const rec = c.soldier as NonNullable<typeof c.soldier>;
    rec.stationedAt = null;
    delete rec.arrivesAt;
  }
  return ok();
}

const attackNamed = (s: ColonyState, id: unknown): Attack | undefined =>
  typeof id === 'string' ? s.aegis.attacks.find((x) => x.id === id) : undefined;

function respond(s: ColonyState, a: Extract<AegisAction, { type: 'respond' }>): AegisOutcome {
  const atk = attackNamed(s, a.attackId);
  if (!atk) return fail('colony.error.aegis_unknown_attack');
  // Auto can be asked for at contact too (the landed card), not only in the warning; Defend and Leave need the warning.
  const landed = atk.status === 'awaiting_battle' && a.response === 'auto';
  if ((atk.status !== 'warning' && !landed) || atk.hex === null) {
    return fail('colony.error.aegis_not_warning');
  }
  const events: ColonyEvent[] = [];
  switch (a.response) {
    case 'defend': {
      const at = parseHexKey(atk.hex);
      const owner = at ? ownerOf(s.eden, at.q, at.r) : undefined;
      if ((!owner && atk.story !== 'convoy') || atk.soldierIds.length === 0) {
        return fail('colony.error.aegis_no_garrison');
      }
      atk.choice = 'defend'; // the force lands at its time and the battle waits at contact
      return ok();
    }
    case 'auto':
      autoDefend(s, atk, s.minute, events);
      return ok(events);
    case 'leave':
      leaveHex(s, atk, s.minute, events);
      return ok(events);
    default:
      return fail('colony.error.aegis_not_warning');
  }
}

export const isAegisAction = (a: ColonyAction): a is AegisAction =>
  (AEGIS_ACTION_TYPES as readonly string[]).includes(a.type);

export function performAegis(s: ColonyState, a: AegisAction): AegisOutcome {
  switch (a.type) {
    case 'station':
      return station(s, a);
    case 'relieve':
      return relieve(s, a);
    case 'respond':
      return respond(s, a);
  }
}

/** `openBattle` on a defense: the battle is opened and the clock for its floor and cap starts. */
export function openDefense(s: ColonyState, id: unknown): AegisOutcome {
  const atk = attackNamed(s, id);
  if (!atk) return fail('colony.error.mission_unknown');
  if (atk.status !== 'awaiting_battle') return fail('colony.error.mission_not_awaiting');
  const setup = battleSetupOf(s, atk.id);
  atk.status = 'in_battle';
  atk.openedAt = s.minute;
  if (setup) atk.battle = setup;
  return ok();
}

/** `reportBattle` on a defense: validated like a mission's result, held until the floor if it came early. */
export function reportDefense(s: ColonyState, id: unknown, result: BattleResult): AegisOutcome {
  const atk = attackNamed(s, id);
  if (!atk) return fail('colony.error.mission_unknown');
  if (atk.status !== 'in_battle' || atk.openedAt === null) {
    return fail('colony.error.mission_not_in_battle');
  }
  if (atk.pendingResult) return ok();
  const bad = battleResultError(
    { battleSeed: atk.battleSeed, soldierIds: atk.soldierIds } as Parameters<
      typeof battleResultError
    >[0],
    result,
  );
  if (bad) return fail(bad);
  const clean: BattleResult = {
    battleSeed: result.battleSeed,
    outcome: result.outcome,
    soldiers: result.soldiers.map((e) => ({
      id: e.id,
      hp: e.hp,
      maxHp: e.maxHp,
      wounded: e.wounded,
      dead: e.dead,
      kills: e.kills,
    })),
    ...(result.unproven ? { unproven: true as const } : {}),
  };
  if (s.minute < atk.openedAt + defenseMinMinutes(atk.garrisonSize)) {
    atk.pendingResult = clean;
    return ok();
  }
  const events: ColonyEvent[] = [];
  applyDefenseResult(s, atk, clean, s.minute, events);
  return ok(events);
}
