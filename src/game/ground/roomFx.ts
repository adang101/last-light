/**
 * The ground war's rooms in the cutaway (M4e, pure): what to draw over the Drop Bay, the Weapons Deck and the Hangar,
 * from the colony's state alone. The Drop Bay's tubes (one a tier: racked, or empty once that drop is made today, arming
 * while a Cinder team goes down), the Weapons Deck's capacitor columns (one for each Charge held) and the Hangar's
 * parked units (the armory's support units, up to the room's capacity). Nothing in Act I.
 */
import { SUPPORT_GEAR } from '../../data/ground/balance';
import { gearKey } from '../../data/gear/items';
import type { ColonyState, Room } from '../../shared/colony';
import { groundWarOn } from '../../shared/ground/effects';
import { dropsInDay } from '../../shared/ground/rules';
import { isWrecked } from '../../shared/vault/rooms';
import { HANGAR_UNITS } from '../colony/art';
import type { DropTubeState, HangarUnitId } from '../colony/art';
import { capsAtTier, DROP_BAY, HANGAR } from '../pixel/ship/groundRooms';

export type GroundRoomFx =
  | { kind: 'tube'; roomId: string; index: number; state: DropTubeState }
  | { kind: 'charge'; roomId: string; level: number }
  | { kind: 'hangar'; roomId: string; slot: number; unit: HangarUnitId };

/** A finished, standing room of this type: nothing is drawn over one that is being built or wrecked. */
const standing = (r: Room): boolean => !r.construction && !isWrecked(r);

/** The support units in the armory, in the Hangar's order (drone, turret kit, Mule, Bulldog), one entry a unit. */
export function parkedUnits(state: ColonyState): HangarUnitId[] {
  const out: HangarUnitId[] = [];
  for (const unit of HANGAR_UNITS) {
    const n = state.military.armory[gearKey(SUPPORT_GEAR[unit] as string, 1)] ?? 0;
    for (let i = 0; i < n; i++) out.push(unit);
  }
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
  if (!groundWarOn(state)) return [];
  const out: GroundRoomFx[] = [];
  const made = dropsInDay(state, now);
  const going = dropInFlight(state, now);
  const units = parkedUnits(state);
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
    } else if (room.type === 'hangar') {
      const cap = Math.min(room.tier * 2, HANGAR.slots.length);
      units.slice(0, cap).forEach((unit, slot) => {
        out.push({ kind: 'hangar', roomId: room.id, slot, unit });
      });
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
      : `${f.roomId}:hangar:${f.slot}`;
