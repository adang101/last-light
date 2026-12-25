/** What the balance harness (`scripts/ship-battle-balance.mjs`) and the balance test measure. */
import { ENEMIES } from '../../src/data/shipbattle/enemies';
import {
  autoShipBattle,
  createShipBattle,
  advanceShipBattle,
  shipBattleOutcome,
  shipBattleSetup,
} from '../../src/shared/shipbattle';
import type { EnemyId, ShipBattleState } from '../../src/shared/shipbattle';
import { MAX_TICKS } from '../../src/data/shipbattle/balance';
import { SHIP_IDS, shipColony } from './ships';
import type { ShipId } from './ships';

export const CAPTAINS = ['plain', 'nothing', 'no_crew', 'no_power'] as const;
export type CaptainId = (typeof CAPTAINS)[number];

export function fight(
  enemy: EnemyId,
  ship: ShipId,
  captain: CaptainId,
  seed: number,
): ShipBattleState {
  const setup = shipBattleSetup(shipColony(ship, 1 + (seed % 17)), enemy);
  if (captain === 'nothing') {
    const s = createShipBattle(setup, seed);
    advanceShipBattle(s, MAX_TICKS);
    return s;
  }
  return autoShipBattle(setup, seed, {
    crew: captain !== 'no_crew',
    power: captain !== 'no_power',
  }).state;
}

export interface Row {
  enemy: EnemyId;
  ship: ShipId;
  captain: CaptainId;
  /** Percent of battles sunk or (where outlasting is the aim) outlasted; the ambush counts hull above the floor. */
  win: number;
  sunk: number;
  lost: number;
  seconds: number;
  hull: number;
  rooms: number;
  injured: number;
}

export function measure(enemy: EnemyId, ship: ShipId, captain: CaptainId, n: number): Row {
  const def = ENEMIES[enemy];
  const row: Row = { enemy, ship, captain, win: 0, sunk: 0, lost: 0, seconds: 0, hull: 0, rooms: 0, injured: 0 }; // prettier-ignore
  for (let i = 0; i < n; i++) {
    const s = fight(enemy, ship, captain, 1000 + i * 7919);
    const out = shipBattleOutcome(s);
    if (!out) throw new Error('a battle did not end');
    const won =
      out.result === 'won' || (def.survive && out.result === 'escaped') || out.result === 'ambush';
    row.win += won ? 1 : 0;
    row.sunk += out.result === 'won' ? 1 : 0;
    row.lost += out.result === 'lost' ? 1 : 0;
    row.seconds += s.tick / 10;
    row.hull += s.hull / s.hullMax;
    row.rooms += s.rooms.filter((r) => r.integrity < r.startIntegrity).length;
    row.injured += out.injured.length;
  }
  return {
    ...row,
    win: Math.round((100 * row.win) / n),
    sunk: Math.round((100 * row.sunk) / n),
    lost: Math.round((100 * row.lost) / n),
    seconds: Math.round(row.seconds / n),
    hull: Math.round((100 * row.hull) / n),
    rooms: Math.round((10 * row.rooms) / n) / 10,
    injured: Math.round((10 * row.injured) / n) / 10,
  };
}

export function report(n: number, only?: string): string {
  const lines = ['enemy          ship    captain    win%  sunk%  lost%  secs  hull%  rooms  hurt'];
  for (const enemy of Object.keys(ENEMIES) as EnemyId[]) {
    if (only && enemy !== only) continue;
    for (const ship of SHIP_IDS) {
      for (const captain of CAPTAINS) {
        const r = measure(enemy, ship, captain, n);
        lines.push(
          `${r.enemy.padEnd(14)} ${r.ship.padEnd(7)} ${r.captain.padEnd(9)} ${String(r.win).padStart(5)} ${String(r.sunk).padStart(6)} ${String(r.lost).padStart(6)} ${String(r.seconds).padStart(5)} ${String(r.hull).padStart(6)} ${String(r.rooms).padStart(6)} ${String(r.injured).padStart(5)}`,
        );
      }
    }
  }
  return lines.join('\n');
}
