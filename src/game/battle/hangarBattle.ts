/**
 * The hangar deck's battle, free of Phaser (M4k; docs/prologue-script.md step 4): three Marines against a boarding
 * party. The battle scene plays it like any other; its action log is kept on this device after every action, so a
 * closed game resumes the fight, and the finished log goes to the colony, which plays it again (`reportOpeningBattle`).
 */
import { applyAction, createBattle, getVisibleEnemies } from '../../shared/battle';
import type { Action, BattleEvent, BattleState, SquadMember } from '../../shared/battle';
import { computeShot } from '../../shared/battle/combat';
import { hangarSetup } from '../../shared/campaign';
import type { ColonyState } from '../../shared/colony';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** What the battle scene needs to run the hangar. */
export interface HangarBattleStart {
  slot: number;
  /** The three Marines (colonist ids), their classes, and their callsigns. */
  squad: SquadMember[];
  names: Record<string, string>;
  seed: number;
}

export function hangarStart(
  s: ColonyState,
  slot: number,
  names: Readonly<Record<string, string>>,
): HangarBattleStart {
  const setup = hangarSetup(s);
  // the callsign on screen is the Marine's name; the rules read the id alone
  const squad = (setup.squad ?? []).map((m) => ({ ...m, callsign: names[m.id] ?? m.callsign }));
  return { slot, squad, names: { ...names }, seed: setup.seed };
}

export function buildHangarBattle(
  start: HangarBattleStart,
  map: Parameters<typeof createBattle>[0]['map'],
): BattleState {
  return createBattle({ seed: start.seed, map, squad: start.squad });
}

export interface HangarRecord {
  seed: number;
  log: Action[];
  done: boolean;
}

export const hangarKey = (slot: number): string => `lastlight.opening.hangar.${slot}`;

export function readHangar(store: Store, slot: number, seed?: number): HangarRecord | null {
  try {
    const r = JSON.parse(store.getItem(hangarKey(slot)) ?? 'null') as HangarRecord | null;
    if (!r || !Array.isArray(r.log) || (seed !== undefined && r.seed !== seed)) return null;
    return r;
  } catch {
    return null;
  }
}

export function keepHangar(store: Store, slot: number, seed: number, state: BattleState): void {
  const log = state.actionLog.map((l) => l.action);
  try {
    const record: HangarRecord = { seed, log, done: state.outcome !== 'ongoing' };
    store.setItem(hangarKey(slot), JSON.stringify(record));
  } catch {
    // a full or forbidden store: the battle goes on, it only cannot be resumed
  }
}

export const dropHangar = (store: Store, slot: number): void => store.removeItem(hangarKey(slot));

/** The battle as far as the record goes; the record is dropped where it cannot be played. */
export function resumeHangar(
  store: Store,
  slot: number,
  fresh: BattleState,
  seed: number,
): BattleState {
  let state = fresh;
  for (const action of readHangar(store, slot, seed)?.log ?? []) {
    const r = applyAction(state, action);
    if (!r.ok) {
      dropHangar(store, slot);
      return fresh;
    }
    state = r.state;
  }
  return state;
}

/** The script's lesson for where the fight stands, and the Marine's line that goes with it. */
export function hangarLesson(
  state: BattleState,
): 'start' | 'move' | 'shoot' | 'overwatch' | 'flank' {
  if (state.actionLog.length === 0) return 'start';
  const seen = getVisibleEnemies(state);
  if (seen.length === 0) return state.turn >= 2 ? 'overwatch' : 'move';
  return behindCover(state) ? 'flank' : 'shoot';
}

/** Is an enemy in sight really behind cover from one of the Marines who could shoot at it? */
export function behindCover(state: BattleState): boolean {
  const mine = state.units.filter((u) => u.team === 'player' && u.status === 'active');
  return getVisibleEnemies(state).some((enemy) =>
    mine.some((m) => computeShot(state, m, enemy).cover !== 'none'),
  );
}

export type HangarBark = 'hit' | 'miss' | 'hurt' | 'downed' | 'burst' | 'overwatch' | 'last';
/** How many ways each is said. */
export const HANGAR_BARKS: Readonly<Record<HangarBark, number>> = {
  hit: 3,
  miss: 3,
  hurt: 2,
  downed: 2,
  burst: 1,
  overwatch: 2,
  last: 1,
};

/** The one remark worth making of what an action did, the gravest first; null when there is nothing to say. */
export function hangarBark(events: readonly BattleEvent[], after: BattleState): HangarBark | null {
  const marine = (id: string): boolean =>
    after.units.some((u) => u.id === id && u.team === 'player');
  const has = (test: (e: BattleEvent) => boolean): boolean => events.some(test);
  if (has((e) => e.type === 'unit_downed' && marine(e.unitId))) return 'downed';
  if (has((e) => e.type === 'shot' && e.damage > 0 && marine(e.targetId))) return 'hurt';
  if (has((e) => e.type === 'burst')) return 'burst';
  const left = after.units.filter((u) => u.team === 'enemy' && u.status !== 'dead').length;
  if (left === 1 && has((e) => e.type === 'unit_died' && !marine(e.unitId))) return 'last';
  if (has((e) => e.type === 'overwatch_triggered' && marine(e.unitId))) return 'overwatch';
  const shot = events.find((e) => e.type === 'shot' && marine(e.attackerId));
  if (shot?.type === 'shot') return shot.result === 'miss' ? 'miss' : 'hit';
  return null;
}

/** The hangar's closing line, by how it went. */
export function hangarEnd(state: BattleState): 'won' | 'wounded' | 'down' {
  const mine = state.units.filter((u) => u.team === 'player');
  if (state.outcome !== 'victory') return 'down';
  // hurt is what the colony counts as hurt: whoever went down (the debrief's rows say the same)
  return mine.some((u) => u.status !== 'active') ? 'wounded' : 'won';
}
