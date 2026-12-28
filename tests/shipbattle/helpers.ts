/** Shared by the ship-battle tests: a setup, and a captain's battle stopped part way. */
import {
  captainTurn,
  createShipBattle,
  shipBattleSetup,
  stepShipBattle,
  CAPTAIN_EVERY,
} from '../../src/shared/shipbattle';
import type { EnemyId, LoggedOrder, Order, ShipBattleState } from '../../src/shared/shipbattle';
import { shipColony } from './ships';
import type { ShipId } from './ships';

export const ENEMY_IDS: readonly EnemyId[] = ['pale_cutter', 'aegis_vigil', 'aegis_harrier'];

export const setupFor = (enemy: EnemyId = 'aegis_harrier', ship: ShipId = 'normal') =>
  shipBattleSetup(shipColony(ship), enemy);

export const battle = (enemy?: EnemyId, ship?: ShipId, seed = 7): ShipBattleState =>
  createShipBattle(setupFor(enemy, ship), seed);

export function steps(s: ShipBattleState, n: number): void {
  for (let i = 0; i < n; i++) stepShipBattle(s);
}

export function captainSteps(s: ShipBattleState, n: number): LoggedOrder[] {
  const log: LoggedOrder[] = [];
  for (let i = 0; i < n && s.result === null; i++) {
    if (s.tick % CAPTAIN_EVERY === 0) log.push(...captainTurn(s));
    stepShipBattle(s);
  }
  return log;
}

export const room = (s: ShipBattleState, type: string) => {
  const r = s.rooms.find((x) => x.type === type);
  if (!r) throw new Error(`no ${type}`);
  return r;
};

export type { Order };
