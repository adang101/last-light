/**
 * The ground war's rooms in the cutaway (M4e, pure): what to draw over the Drop Bay, the Weapons Deck and the Hangar,
 * from the colony's state alone. The Drop Bay's tubes (one a tier: racked, or empty once that drop is made today, arming
 * while a Cinder team goes down), the Weapons Deck's capacitor columns (one for each Charge held) and what stands in
 * each Hangar (`hangarBays`, as far as its berths go), over the rack or cradle that holds it.
 */
import type { ColonyState, Room } from '../../shared/colony';
import { groundWarOn } from '../../shared/ground/effects';
import { dropsInDay } from '../../shared/ground/rules';
import { hangarBays, type HangarBay, type HangarBayCraft } from '../../shared/hangar/rules';
import { isWrecked } from '../../shared/vault/rooms';
import { HANGAR_NUMBERS } from '../colony/art';
import type { DropTubeState } from '../colony/art';
import { fittingOf, stow, type Fitting, type Load } from '../pixel/ship/tallHangar';
import { capsAtTier, DROP_BAY } from '../pixel/ship/groundRooms';

export type BayFx =
  | { kind: 'number'; roomId: string; n: number }
  | { kind: 'fitting'; roomId: string; fitting: Fitting }
  /** A craft in a Hangar, its foot in the room's picture (under the strip of its ceiling). */
  | { kind: 'craft'; roomId: string; id: string; load: Load; x: number; y: number };
export type GroundRoomFx =
  | BayFx
  | { kind: 'tube'; roomId: string; index: number; state: DropTubeState }
  | { kind: 'charge'; roomId: string; level: number };

/** A finished, standing room of this type: nothing is drawn over one that is being built or wrecked. */
const standing = (r: Room): boolean => !r.construction && !isWrecked(r);

/** What the picture of a craft in a Hangar is of. */
export function loadOf(c: HangarBayCraft): Load & { id: string } {
  const repair = c.state === 'repair';
  if (c.kind === 'kindling')
    return { id: c.id, kind: c.kind, n: c.no === 2 ? 2 : 1, state: repair ? 'repair' : 'whole' };
  if (c.kind === 'flint')
    return { id: c.id, kind: c.kind, look: Number(c.id.replace(/\D/g, '')) % 2, repair };
  return { id: c.id, kind: c.kind, repair };
}

/**
 * One Hangar, back to front: what holds the craft, its number in the order they were built, and what stands in it. The ship
 * battle draws the same (src/game/shipbattle/emberView.ts).
 */
export function bayFx(bay: HangarBay, tier: number): BayFx[] {
  const { roomId } = bay;
  const out: BayFx[] = [];
  const loads = bay.craft.map(loadOf);
  const fitting = fittingOf(tier, loads);
  if (fitting) out.push({ kind: 'fitting', roomId, fitting });
  if (bay.number <= HANGAR_NUMBERS) out.push({ kind: 'number', roomId, n: bay.number });
  for (const { load, x, y } of stow(tier, loads))
    out.push({ kind: 'craft', roomId, id: load.id, load, x, y });
  return out;
}

/** Is a Cinder team going down right now (a drop mission on its way, or a defense drop in a counterattack's warning)? */
export function dropInFlight(state: ColonyState, now: number): boolean {
  return (
    state.missions.some((m) => m.drop === true && m.status === 'outbound' && now < m.arriveAt) ||
    state.aegis.attacks.some((a) => a.status === 'warning' && (a.dropIds?.length ?? 0) > 0)
  );
}

/** Everything to draw over the ground war's rooms now. */
export function groundRoomFx(state: ColonyState, now: number): GroundRoomFx[] {
  const out: GroundRoomFx[] = [];
  for (const bay of hangarBays(state)) {
    const room = state.rooms.find((r) => r.id === bay.roomId);
    if (room && !isWrecked(room)) out.push(...bayFx(bay, room.tier));
  }
  if (!groundWarOn(state)) return out;
  const made = dropsInDay(state, now);
  const going = dropInFlight(state, now);
  for (const room of state.rooms) {
    if (!standing(room)) continue;
    if (room.type === 'drop_bay') {
      const open = Math.min(room.tier, DROP_BAY.tubes.length);
      for (let i = 0; i < open; i++) {
        // the tubes empty in order as the day's drops are made; the last emptied one arms while a team goes down
        const state_: DropTubeState =
          i < made ? (going && i === made - 1 ? 'arming' : 'empty') : 'racked';
        out.push({ kind: 'tube', roomId: room.id, index: i, state: state_ });
      }
    } else if (room.type === 'weapons_deck') {
      const level = room.powered ? Math.min(state.ground.charge, capsAtTier(room.tier), 5) : 0;
      if (level > 0) out.push({ kind: 'charge', roomId: room.id, level });
    }
  }
  return out;
}

/** A stable id for one drawn thing (the scene keeps one image for each). */
export const fxId = (f: GroundRoomFx): string =>
  f.kind === 'tube'
    ? `${f.roomId}:tube:${f.index}`
    : f.kind === 'charge'
      ? `${f.roomId}:charge`
      : f.kind === 'craft'
        ? `${f.roomId}:craft:${f.id}`
        : `${f.roomId}:${f.kind}`;
