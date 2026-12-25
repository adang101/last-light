/**
 * Read-only views of the vault for the screens (M3e part 4) and mutating helpers for the campaign (part 2). The
 * views never change the state; the helpers change the state they are given (callers pass their own copy).
 */
import {
  MAX_RESPONDERS,
  MEDBAY_CAPACITY_PER_CELL,
  MEDBAY_SPEED_BONUS,
} from '../../data/vault/balance';
import { vigilRegion } from '../../data/eden/regions';
import { medbaySpeed } from '../campaign/trust';
import type { ColonyState, IncidentKind, IncidentSource } from '../colony/types';
import { answerPerMinute } from './answer';
import { repairCost } from './actions';
import { firstPass } from './state';
import { integrityOf, isCrewed, isInjured, isWrecked } from './rooms';
import { numeric } from './crew';

export interface IncidentView {
  id: string;
  kind: IncidentKind;
  roomId: string;
  source: IncidentSource;
  strength: number;
  max: number;
  startedAt: number;
  /** Points per minute the room's crew take off it now. */
  answerPerMinute: number;
  /** Whole minutes until it is beaten at the current answer; null when nobody is answering. */
  minutesLeft: number | null;
  /** The prologue's saved room: the crew hold it. */
  contained: boolean;
}

export const incidentView = (s: ColonyState): IncidentView[] =>
  [...s.vault.incidents]
    .sort((a, b) => numeric(a.id) - numeric(b.id))
    .map((i) => {
      const per = answerPerMinute(s, i);
      return {
        id: i.id,
        kind: i.kind,
        roomId: i.roomId,
        source: i.source,
        strength: i.strength,
        max: i.max,
        startedAt: i.startedAt,
        answerPerMinute: per,
        minutesLeft: per > 0 ? Math.ceil(i.strength / per) : null,
        contained: i.contained === true,
      };
    });

export interface RoomIncidentView {
  roomId: string;
  /** 0 to 100, rounded down. */
  integrity: number;
  wrecked: boolean;
  repairing: boolean;
  /** Alloys a repair would cost (for a Wrecked room). */
  repairCost: number;
  incidents: IncidentView[];
  /** Responders sent, and how many more the room can take (up to 4). */
  responders: string[];
  respondersFree: number;
  /** A lance on its way: the minute it lands (the warning marker's countdown), or null. */
  lanceAt: number | null;
}

export function roomIncidentView(s: ColonyState, roomId: string): RoomIncidentView | undefined {
  const room = s.rooms.find((r) => r.id === roomId);
  if (!room) return undefined;
  const responders = s.vault.responders.filter((r) => r.roomId === roomId).map((r) => r.id);
  const lance = s.vault.pending
    .filter((p) => p.roomId === roomId)
    .reduce<number | null>(
      (best, p) => (best === null ? p.strikeAt : Math.min(best, p.strikeAt)),
      null,
    );
  return {
    roomId,
    integrity: Math.floor(integrityOf(room)),
    wrecked: isWrecked(room),
    repairing: room.construction?.kind === 'repair',
    repairCost: repairCost(room, s),
    incidents: incidentView(s).filter((i) => i.roomId === roomId),
    responders,
    respondersFree: Math.max(0, MAX_RESPONDERS - responders.length),
    lanceAt: lance,
  };
}

export interface MedbayStatus {
  /** Patients treated at once, and the healing speed bonus (0.25 is 25% faster). */
  capacity: number;
  bonus: number;
  /** Injured colonist ids being treated, and the ones waiting in Quarters. */
  treated: string[];
  waiting: string[];
  /** Whether a staffed Medbay is working at all. */
  working: boolean;
}

export function medbayStatus(s: ColonyState): MedbayStatus {
  let capacity = 0;
  let bonus = 0;
  let working = false;
  for (const r of s.rooms) {
    if (r.type !== 'medbay' || r.construction || r.down || !isCrewed(s, r, s.minute)) continue;
    working = true;
    capacity += (MEDBAY_CAPACITY_PER_CELL[r.tier - 1] as number) * r.cells;
    bonus = Math.max(bonus, MEDBAY_SPEED_BONUS[r.tier - 1] as number);
  }
  if (working) bonus += medbaySpeed(s);
  const injured = s.colonists
    .filter((c) => c.settlementId === null && isInjured(c, s.minute))
    .sort(
      (a, b) =>
        (a.injuredUntil as number) - (b.injuredUntil as number) || numeric(a.id) - numeric(b.id),
    )
    .map((c) => c.id);
  return {
    capacity,
    bonus,
    working,
    treated: working ? injured.slice(0, capacity) : [],
    waiting: working ? injured.slice(capacity) : injured,
  };
}

/** A Vigil appears overhead (the prologue): its first pass is the next one at or after `minute`. */
export function activateVigil(s: ColonyState, id: string, minute: number): void {
  const have = s.vault.vigils.find((v) => v.id === id);
  if (have) {
    if (!have.active) {
      have.active = true;
      have.nextPass = firstPass(s.seed, id, minute);
    }
    return;
  }
  s.vault.vigils.push({
    id,
    region: vigilRegion(id),
    active: true,
    nextPass: firstPass(s.seed, id, minute),
  });
}

/** The Vigil's Uplink is captured: it no longer passes over. */
export function silenceVigil(s: ColonyState, id: string): void {
  const have = s.vault.vigils.find((v) => v.id === id);
  if (have) have.active = false;
}

/** Open a gated room (Shield Array, Sensor Suite) for building. */
export function unlockRoom(s: ColonyState, gate: string): void {
  if (!s.vault.unlocks.includes(gate)) s.vault.unlocks.push(gate);
}
