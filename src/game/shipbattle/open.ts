/**
 * Opening the battle screen: the dev link (`?backend=local&shipBattle=<enemy>[&ship=weak|normal|strong|hangar|hangars][&seed=n]`).
 * This module is only reached by a dynamic import, so the first download does not grow.
 */
import type Phaser from 'phaser';
import { ENEMIES } from '../../data/shipbattle/enemies';
import { shipBattleSetup, type EnemyId } from '../../shared/shipbattle';
import { aboardOf, flyers } from './bays';
import { devColony, isDevShip } from './devShips';
import { ShipBattleScene, type ShipBattleData } from './ShipBattleScene';

export function openShipBattle(game: Phaser.Game, search: string): boolean {
  const q = new URLSearchParams(search);
  const enemy = q.get('shipBattle') ?? '';
  if (!Object.hasOwn(ENEMIES, enemy)) return false;
  const ship = q.get('ship');
  const shipId = isDevShip(ship) ? ship : 'normal';
  const colony = devColony(shipId);
  const seed = Number(q.get('seed')) || 7;
  const saveKey = `lastlight.shipbattle.${enemy}.${shipId}.${seed}`;
  const aboard = aboardOf(colony);
  const { bays } = aboard;
  const data: ShipBattleData = {
    setup: shipBattleSetup(
      colony,
      enemy as EnemyId,
      bays.length ? { wing: flyers(bays, 2).length } : {},
    ),
    aboard,
    seed,
    saveKey,
    // both came before the Fall: her forward half unfinished, the wing aboard. A ship with a Hangar of her own is of after it
    half: !bays.length && (enemy === 'pale_cutter' || enemy === 'aegis_vigil'),
    unhurt: enemy === 'pale_cutter',
    onDone: (handover) => {
      // the dev link has no caller: what would be handed over is left where a check can read it
      (window as unknown as { __handover?: unknown }).__handover = handover;
    },
  };
  if (!game.scene.getScene('ShipBattle')) game.scene.add('ShipBattle', ShipBattleScene, false);
  game.scene.start('ShipBattle', data);
  return true;
}
