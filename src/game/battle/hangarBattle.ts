/**
 * The hangar deck's battle, free of Phaser (M4k; docs/prologue-script.md step 4): three Marines against a boarding
 * party. The battle scene plays it like any other; its action log is kept on this device after every action, so a
 * closed game resumes the fight, and the finished log goes to the colony, which plays it again (`reportOpeningBattle`).
 */
import { applyAction, createBattle } from '../../shared/battle';
import type { Action, BattleState, SquadMember } from '../../shared/battle';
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
  const seen = state.pods.some((p) => p.revealed);
  if (!seen) return state.turn >= 2 ? 'overwatch' : 'move';
  return state.turn >= 3 ? 'flank' : 'shoot';
}

/** The hangar's closing line, by how it went. */
export function hangarEnd(state: BattleState): 'won' | 'wounded' | 'down' {
  const mine = state.units.filter((u) => u.team === 'player');
  if (state.outcome !== 'victory') return 'down';
  return mine.some((u) => u.status !== 'active' || u.hp < u.maxHp) ? 'wounded' : 'won';
}
