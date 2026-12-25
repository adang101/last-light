/**
 * What a battle leaves behind, and applying it to the colony. The engine never touches the colony: these two are the
 * only way a battle reaches it. Nobody dies in a ship battle.
 */
import { SALVAGE_CAP } from '../../data/colony/balance';
import { INJURY_BASE_MINUTES, MAX_INTEGRITY } from '../../data/vault/balance';
import { ENEMIES } from '../../data/shipbattle/enemies';
import { INJURED_BELOW } from '../../data/shipbattle/balance';
import { cloneState } from '../colony/state';
import type { ColonyEvent, ColonyState } from '../colony/types';
import { wreckRoom } from '../vault/incidents';
import { integrityOf } from '../vault/rooms';
import type { BattleResultId, ShipBattleState } from './types';

export interface ShipBattleOutcome {
  result: BattleResultId;
  /** Rooms left worse than they started, with the integrity (0 to 100) they are left at. */
  rooms: { id: string; integrity: number }[];
  injured: string[];
  salvage: number;
  /** The rooms the ambush's three lances strike next; the story applies them. */
  lances: string[];
}

/** The outcome of an ended battle; null while it is still being fought. */
export function shipBattleOutcome(s: ShipBattleState): ShipBattleOutcome | null {
  if (s.result === null) return null;
  const def = ENEMIES[s.enemyId];
  return {
    result: s.result,
    rooms: s.rooms.flatMap((r) => {
      // A story fight leaves every room at least partly whole (a room that began worse stays as it began).
      // A room still out of action is left wrecked.
      const at = Math.ceil(Math.max(r.wrecked ? 0 : r.integrity, def.keepRoomsAt) / 10);
      return at < Math.ceil(r.startIntegrity / 10) ? [{ id: r.id, integrity: at }] : [];
    }),
    injured: s.crew.filter((p) => p.hurt || p.health < INJURED_BELOW).map((p) => p.id),
    salvage: s.result === 'won' ? def.salvage : 0,
    lances: s.result === 'ambush' ? [...s.lanceRooms] : [],
  };
}

/** A new colony state with the outcome applied; the one given is not changed. */
export function applyShipBattleOutcome(
  colony: ColonyState,
  outcome: ShipBattleOutcome,
): ColonyState {
  const out = cloneState(colony);
  const events: ColonyEvent[] = [];
  for (const hit of outcome.rooms) {
    const room = out.rooms.find((r) => r.id === hit.id);
    if (!room || hit.integrity >= integrityOf(room)) continue;
    if (hit.integrity <= 0) wreckRoom(out, room, out.minute, events);
    else room.integrity = Math.min(MAX_INTEGRITY, hit.integrity);
  }
  const hurt = new Set(outcome.injured);
  for (const c of out.colonists) {
    if (hurt.has(c.id))
      c.injuredUntil = Math.max(c.injuredUntil ?? 0, out.minute + INJURY_BASE_MINUTES);
  }
  out.resources.salvage = Math.min(SALVAGE_CAP, out.resources.salvage + outcome.salvage);
  return out;
}
