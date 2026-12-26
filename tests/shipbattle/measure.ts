/** What the balance harness (`scripts/ship-battle-balance.mjs`) and the balance test measure. */
import { ENEMIES } from '../../src/data/shipbattle/enemies';
import {
  BEGINNER_CAPTAIN,
  CAPTAIN_EVERY,
  PLAIN_CAPTAIN,
  captainTurn,
  createShipBattle,
  shipBattleOutcome,
  shipBattleSetup,
  stepShipBattle,
} from '../../src/shared/shipbattle';
import type {
  BattleEvent,
  CaptainStyle,
  EnemyId,
  ShipBattleState,
} from '../../src/shared/shipbattle';
import { MAX_ORDERS } from '../../src/data/shipbattle/balance';
import { SHIP_IDS, shipColony } from './ships';
import type { ShipId } from './ships';

export const CAPTAINS = ['plain', 'beginner', 'nothing', 'no_crew', 'no_power'] as const;
/**
 * `late_wing`: the plain captain, but the Kindlings go out half a minute in (the Vigil only). `hunter`: the plain
 * captain, going for the kill where outlasting would do (the cutter only).
 */
export type CaptainId = (typeof CAPTAINS)[number] | 'late_wing' | 'hunter';

const STYLES: Readonly<Record<CaptainId, CaptainStyle | null>> = {
  plain: PLAIN_CAPTAIN,
  beginner: BEGINNER_CAPTAIN,
  nothing: null,
  no_crew: { crew: false, power: true },
  no_power: { crew: true, power: false },
  late_wing: { crew: true, power: true, wingFrom: 300 },
  hunter: { crew: true, power: true, hunt: true },
};

/** Something a player would look up from: what the enemy does and what it costs, not the guns' own routine. */
const noteworthy = (e: BattleEvent): boolean =>
  e.type === 'shot_fired'
    ? e.side === 'enemy'
    : e.type === 'shot_hit' ||
      ![
        'shot_stopped',
        'craft_lost',
        'hazard_ended',
        'vent',
        'ended',
        // told for the screen's sake: what caused them is counted already
        'power_lost',
        'drive_slowed',
      ].includes(e.type);

export interface Fight {
  state: ShipBattleState;
  /** The longest stretch with nothing noteworthy and no order, in ticks. */
  quiet: number;
}

export function fight(
  enemy: EnemyId,
  ship: ShipId,
  captain: CaptainId,
  seed: number,
  change?: (s: ShipBattleState) => void,
): Fight {
  const state = createShipBattle(shipBattleSetup(shipColony(ship, 1 + (seed % 17)), enemy), seed);
  change?.(state);
  const style = STYLES[captain];
  let orders = 0;
  let last = 0;
  let quiet = 0;
  while (state.result === null) {
    let beat = false;
    if (style && state.tick % (style.every ?? CAPTAIN_EVERY) === 0 && orders < MAX_ORDERS - 100) {
      const given = captainTurn(state, style).length;
      orders += given;
      beat = given > 0;
    }
    stepShipBattle(state);
    if (beat || state.events.some(noteworthy)) last = state.tick;
    quiet = Math.max(quiet, state.tick - last);
  }
  return { state, quiet };
}

/** Sums over battles, so that parts measured apart can be added up. */
export interface Tally {
  n: number;
  won: number;
  sunk: number;
  lost: number;
  ticks: number;
  longest: number;
  hull: number;
  rooms: number;
  injured: number;
  quiet: number;
  quietest: number;
}

export const emptyTally = (): Tally => ({ n: 0, won: 0, sunk: 0, lost: 0, ticks: 0, longest: 0, hull: 0, rooms: 0, injured: 0, quiet: 0, quietest: 0 }); // prettier-ignore

export function addTally(a: Tally, b: Tally): Tally {
  const out = { ...a };
  for (const k of Object.keys(out) as (keyof Tally)[]) {
    out[k] = k === 'longest' || k === 'quietest' ? Math.max(a[k], b[k]) : a[k] + b[k];
  }
  return out;
}

export function tally(
  enemy: EnemyId,
  ship: ShipId,
  captain: CaptainId,
  from: number,
  n: number,
  change?: (s: ShipBattleState) => void,
): Tally {
  const def = ENEMIES[enemy];
  const t = emptyTally();
  for (let i = from; i < from + n; i++) {
    const { state: s, quiet } = fight(enemy, ship, captain, 1000 + i * 7919, change);
    const out = shipBattleOutcome(s);
    if (!out) throw new Error('a battle did not end');
    t.n++;
    // Where outlasting is the aim it wins; the ambush cannot be lost.
    if (out.result === 'won' || out.result === 'ambush') t.won++;
    else if (def.survive && out.result === 'escaped') t.won++;
    if (out.result === 'won') t.sunk++;
    if (out.result === 'lost') t.lost++;
    t.ticks += s.tick;
    t.longest = Math.max(t.longest, s.tick);
    t.hull += s.hull / s.hullMax;
    // What the colony gets back: the rooms left damaged and the people hurt.
    t.rooms += out.rooms.length;
    t.injured += out.injured.length;
    t.quiet += quiet;
    t.quietest = Math.max(t.quietest, quiet);
  }
  return t;
}

export interface Row {
  enemy: EnemyId;
  ship: ShipId;
  captain: CaptainId;
  win: number;
  sunk: number;
  lost: number;
  seconds: number;
  longest: number;
  hull: number;
  rooms: number;
  injured: number;
  /** The longest quiet stretch in seconds: the average battle's, and the worst. */
  quiet: number;
  quietest: number;
}

export function row(enemy: EnemyId, ship: ShipId, captain: CaptainId, t: Tally): Row {
  const percent = (v: number): number => Math.round((100 * v) / t.n);
  const tenth = (v: number): number => Math.round((10 * v) / t.n) / 10;
  return {
    enemy,
    ship,
    captain,
    win: percent(t.won),
    sunk: percent(t.sunk),
    lost: percent(t.lost),
    seconds: Math.round(t.ticks / t.n / 10),
    longest: Math.round(t.longest / 10),
    hull: percent(t.hull),
    rooms: tenth(t.rooms),
    injured: tenth(t.injured),
    quiet: Math.round(t.quiet / t.n / 10),
    quietest: Math.round(t.quietest / 10),
  };
}

export const measure = (enemy: EnemyId, ship: ShipId, captain: CaptainId, n: number): Row =>
  row(enemy, ship, captain, tally(enemy, ship, captain, 0, n));

export interface Job {
  enemy: EnemyId;
  ship: ShipId;
  captain: CaptainId;
  from: number;
  n: number;
}

export function jobs(n: number, only?: string): Job[] {
  return (Object.keys(ENEMIES) as EnemyId[])
    .filter((enemy) => !only || enemy === only)
    .flatMap((enemy) =>
      SHIP_IDS.flatMap((ship) =>
        [
          ...CAPTAINS,
          ...(ENEMIES[enemy].script ? (['late_wing'] as const) : []),
          ...(ENEMIES[enemy].survive ? (['hunter'] as const) : []),
        ].map((captain) => ({ enemy, ship, captain, from: 0, n })),
      ),
    );
}

export const HEADER =
  'enemy          ship    captain    win%  sunk%  lost%  secs  max  hull%  rooms  hurt  quiet  worst';

export function line(r: Row): string {
  const cell = (v: number, w: number): string => String(v).padStart(w);
  return `${r.enemy.padEnd(14)} ${r.ship.padEnd(7)} ${r.captain.padEnd(9)} ${cell(r.win, 5)} ${cell(r.sunk, 6)} ${cell(r.lost, 6)} ${cell(r.seconds, 5)} ${cell(r.longest, 4)} ${cell(r.hull, 6)} ${cell(r.rooms, 6)} ${cell(r.injured, 5)} ${cell(r.quiet, 6)} ${cell(r.quietest, 6)}`;
}
