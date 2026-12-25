/** Helpers for the ground war's tests: an Act II colony with the Signal begun, a squad, and the rooms laid by hand. */
import { GROUND_WAR_ROOMS } from '../../src/data/colony/balance';
import type { ColonyState, Room, RoomTypeId } from '../../src/shared/colony/types';
import { isCinder } from '../../src/shared/ground/rules';
import { ensureSignal } from '../../src/shared/signal/state';
import { addRoom } from '../colony/helpers';
import { missionColony } from '../kindlings/helpers';

/** A colony in Act II (the ground war's rooms open), a base and five soldiers, the wreck and pod positions generated. */
export function warColony(seed = 1): { s: ColonyState; ids: string[] } {
  const { s, ids } = missionColony(seed);
  s.aegis.act = 2;
  s.campaign.act = 2;
  ensureSignal(s, s.minute);
  for (const g of GROUND_WAR_ROOMS) if (!s.vault.unlocks.includes(g)) s.vault.unlocks.push(g);
  // Power for the war rooms: a big Reactor on its own deck, crewed.
  const reactor = addRoom(s, 'reactor', 4, 0, 3, { tier: 3 });
  const hands = s.colonists.filter(
    (c) => !c.soldier && c.roomId === null && c.settlementId === null,
  );
  for (const c of hands.slice(0, 6)) c.roomId = reactor.id;
  return { s, ids };
}

/** A finished room on a free deck (the hull ring for the Drop Bay), nobody in it. */
export function put(s: ColonyState, type: RoomTypeId, tier: 1 | 2 | 3 = 1): Room {
  const layer = type === 'drop_bay' ? 0 : 1;
  for (let x = 0; x + 2 <= 10; x++) {
    if (!s.rooms.some((r) => r.layer === layer && x < r.x + r.cells && r.x < x + 2)) {
      return addRoom(s, type, layer, x, 2, { tier });
    }
  }
  return addRoom(s, type, layer + 1, 0, 2, { tier });
}

/** Put the first idle colonist at a room's post. */
export function crew(s: ColonyState, room: Room): void {
  const c = s.colonists.find((x) => !x.soldier && x.roomId === null && x.settlementId === null);
  if (!c) throw new Error('nobody idle to crew the room');
  c.roomId = room.id;
}

/** Make these soldiers Cinders (the course is its own test). */
export function makeCinders(s: ColonyState, ids: readonly string[]): void {
  for (const id of ids) {
    const rec = s.colonists.find((c) => c.id === id)?.soldier;
    if (rec) rec.cinder = true;
  }
}

export const cindersOf = (s: ColonyState): string[] =>
  s.colonists.filter((c) => c.soldier && isCinder(c)).map((c) => c.id);

import { simulate } from '../../src/shared/colony/sim';
import type { ColonyEvent } from '../../src/shared/colony/types';

/** Step minute by minute to `minute`, the player here the whole time (`lastSeen` follows the clock). */
export function stepOnline(
  s: ColonyState,
  minute: number,
): { state: ColonyState; events: ColonyEvent[] } {
  let state = s;
  const events: ColonyEvent[] = [];
  while (state.minute < minute) {
    state.aegis.lastSeen = state.minute;
    const r = simulate(state, state.minute + 1);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}
