/**
 * The live-fire range's battle, free of Phaser (M4j; bible: "Trials: live fire"): Sgt. Hale's range on the Anvil. Three
 * Marines against range drones; the battle scene plays it like any other and keeps the result on this device until the
 * colony has filed it (`reportBattle` naming `live_fire`). Nothing is saved mid-battle: leaving it starts the range
 * again, and the trials cannot be lost.
 */
import { RANKS } from '../../data';
import { ANVIL_RANGE } from '../../data/maps/anvil_range';
import { createBattle } from '../../shared/battle';
import type { BattleState, MapDef, SquadMember } from '../../shared/battle';
import { LIVE_FIRE_CLASSES, liveFireSeed } from '../../shared/campaign';
import type { BattleResult, ColonyState } from '../../shared/colony';
import type { BattleSpec } from '../../shared/missions';
import { killsFromLog, battleResultFrom } from './missionBattle';
import { squadNames } from './missionHandoff';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** What the battle scene needs to run the range. */
export interface RangeBattleStart {
  slot: number;
  /** The three Marines (colonist ids) and their callsigns. */
  squad: string[];
  names: Record<string, string>;
  seed: number;
}

export function rangeStart(
  s: ColonyState,
  slot: number,
  translate: (key: string) => string,
): RangeBattleStart | null {
  const squad = s.campaign.opening?.squad ?? [];
  if (s.campaign.opening?.step !== 'live_fire' || squad.length === 0) return null;
  return { slot, squad: [...squad], names: squadNames(s, squad, translate), seed: liveFireSeed(s) };
}

/** The range's map. */
export const rangeMap = (): MapDef => ANVIL_RANGE;

/** The Marines of the range, in the order they take the spawns. */
export function rangeSquad(start: RangeBattleStart): SquadMember[] {
  return start.squad.map((id, i) => ({
    id,
    callsign: start.names[id] ?? id,
    classId: LIVE_FIRE_CLASSES[i] ?? 'rifleman',
  }));
}

/** The first state of the range battle. */
export function buildRangeBattle(start: RangeBattleStart): BattleState {
  return createBattle({ seed: start.seed, map: ANVIL_RANGE, squad: rangeSquad(start) });
}

/** The result the colony takes: nobody is ever hurt on the range, so only the outcome and the kills matter. */
export function rangeResult(
  initial: BattleState,
  state: BattleState,
  start: RangeBattleStart,
): BattleResult {
  const kills = killsFromLog(
    initial,
    state.actionLog.map((l) => l.action),
  );
  const rank = RANKS[0]?.id ?? 'recruit';
  const squad: BattleSpec['squad'] = rangeSquad(start).map((m) => ({
    id: m.id,
    classId: m.classId,
    rank,
    weaponMark: 1,
    armorMark: 1,
    wounded: false,
  }));
  return battleResultFrom(state, { battleSeed: start.seed, squad }, kills);
}

export const rangeReportKey = (slot: number): string => `lastlight.rangeReport.${slot}`;

export function queueRangeReport(store: Store, slot: number, result: BattleResult): void {
  store.setItem(rangeReportKey(slot), JSON.stringify(result));
}

export function readRangeReport(store: Store, slot: number): BattleResult | null {
  try {
    const raw = store.getItem(rangeReportKey(slot));
    const r = raw ? (JSON.parse(raw) as Partial<BattleResult>) : null;
    return r && typeof r.battleSeed === 'number' && Array.isArray(r.soldiers)
      ? (r as BattleResult)
      : null;
  } catch {
    return null;
  }
}

export const dropRangeReport = (store: Store, slot: number): void =>
  store.removeItem(rangeReportKey(slot));
