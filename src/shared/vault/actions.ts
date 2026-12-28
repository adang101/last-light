/**
 * Vault actions (M3e): send crew to an incident, repair a Wrecked room, overclock a room. Like Eden's and the
 * Aegis's they run inside colony `applyAction`, which simulates first, validates on a copy and applies.
 */
import { fliesKindling } from '../hangar/rules';
import { getRoomDef, pricedCells } from '../../data/colony/rooms';
import {
  MAX_RESPONDERS,
  OVERCLOCK_COOLDOWN_MINUTES,
  OVERCLOCK_HOURS,
  OVERCLOCK_RISK_PERCENT,
  REPAIR_COST_SHARE,
  REPAIR_MINUTES,
  INJURY_BASE_MINUTES,
  SHIP_UPGRADES,
} from '../../data/vault/balance';
import { TRAY_HOURS } from '../../data/colony/balance';
import { craftCostFactor } from '../campaign/trust';
import { isAboard } from '../colony/colonists';
import { fullRatePerHour, buildRuntime, isStriking, trayResource } from '../colony/core';
import type {
  Colonist,
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Room,
} from '../colony/types';
import { hasNode, repairFactor } from '../research/effects';
import { Rng, seedFromString } from '../rng';
import { numeric, sendTo } from './crew';
import { canRespond, startIncident } from './incidents';
import { holdRoom } from './prologue';
import { incidentsIn, isInjured, isWrecked } from './rooms';

export type VaultAction = Extract<
  ColonyAction,
  { type: 'sendCrew' | 'repairRoom' | 'overclock' | 'armCrew' | 'upgradeShip' }
>;
export const VAULT_ACTION_TYPES: readonly VaultAction['type'][] = [
  'sendCrew',
  'repairRoom',
  'overclock',
  'armCrew',
  'upgradeShip',
];
export const isVaultAction = (a: ColonyAction): a is VaultAction =>
  (VAULT_ACTION_TYPES as readonly string[]).includes(a.type);

export type VaultOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): VaultOutcome => ({ error });
const ok = (events: ColonyEvent[] = []): VaultOutcome => ({ ok: true, events });

function sendCrew(
  s: ColonyState,
  a: Extract<VaultAction, { type: 'sendCrew' }>,
  now: number,
): VaultOutcome {
  const room = s.rooms.find((r) => r.id === a.roomId);
  if (!room) return fail('colony.error.unknown_room');
  if (incidentsIn(s, room.id).length === 0) return fail('colony.error.no_incident');
  if (!Array.isArray(a.colonistIds) || a.colonistIds.length === 0) {
    return fail('colony.error.unknown_colonist');
  }
  const p = s.vault.prologue;
  if (p && p.saved !== null && p.saved !== room.id && p.roomIds.includes(room.id)) {
    return fail('colony.error.prologue_cut_off');
  }
  const ids: string[] = [];
  for (const id of a.colonistIds) {
    const c = s.colonists.find((x) => x.id === id);
    if (!c) return fail('colony.error.unknown_colonist');
    if (ids.includes(id) || c.roomId === room.id) continue; // already answering here
    const other = s.vault.responders.find((r) => r.id === id);
    if (other) {
      if (other.roomId === room.id) continue;
      return fail('colony.error.responding');
    }
    if (!canRespond(s, id, now)) return fail('colony.error.bad_responder');
    ids.push(id);
  }
  if (ids.length === 0) return fail('colony.error.bad_responder');
  const here = s.vault.responders.filter((r) => r.roomId === room.id).length;
  if (here + ids.length > MAX_RESPONDERS) return fail('colony.error.incident_full');
  const events: ColonyEvent[] = [];
  if (p && p.saved === null && p.roomIds.includes(room.id)) holdRoom(s, room.id);
  sendTo(s, room, ids, false, now, events);
  return ok(events);
}

/**
 * The cost of repairing a Wrecked room: a quarter of its tier 1 build cost, in Alloys. With the colony's state: Damage
 * Control (M4a) halves it, and Moreau's trust takes 15% off.
 */
export const repairCost = (
  room: Pick<Room, 'type' | 'cells'>,
  s?: Pick<ColonyState, 'research' | 'campaign'>,
): number => {
  const def = getRoomDef(room.type);
  const base = def.cost * pricedCells(def, room.cells) * REPAIR_COST_SHARE;
  return Math.ceil(s ? base * repairFactor(s) * craftCostFactor(s) : base);
};

/** Minutes of one crew member's work a repair takes: half with Damage Control. */
export const repairMinutes = (s: Pick<ColonyState, 'research'>): number =>
  Math.ceil(REPAIR_MINUTES * repairFactor(s));

/** Who can do a repair: aboard, well, not building, not on strike, not on the roster. */
export function canRepair(s: ColonyState, c: Colonist, now: number): boolean {
  return (
    isAboard(s, c) &&
    !c.soldier?.active &&
    !c.building &&
    !isInjured(c, now) &&
    !isStriking(c) &&
    s.eden.shuttle.pilot !== c.id && // the pilot at the stick repairs nothing (M4j)
    !fliesKindling(s, c.id) &&
    !s.vault.responders.some((r) => r.id === c.id)
  );
}

function repairRoom(
  s: ColonyState,
  a: Extract<VaultAction, { type: 'repairRoom' }>,
  now: number,
): VaultOutcome {
  const room = s.rooms.find((r) => r.id === a.roomId);
  if (!room) return fail('colony.error.unknown_room');
  if (room.construction) return fail('colony.error.room_busy');
  if (!isWrecked(room)) return fail('colony.error.not_wrecked');
  let builder: Colonist | undefined;
  if (a.builderId === undefined) {
    // The best engineer who is not at a job first; else the best engineer there is.
    const able = s.colonists.filter((c) => canRepair(s, c, now));
    builder = [...able].sort(
      (x, y) =>
        Number(x.roomId !== null) - Number(y.roomId !== null) ||
        y.skills.engineering - x.skills.engineering ||
        numeric(x.id) - numeric(y.id),
    )[0];
    if (!builder) return fail('colony.error.unknown_colonist');
  } else {
    builder = s.colonists.find((c) => c.id === a.builderId);
    if (!builder) return fail('colony.error.unknown_colonist');
    if (!canRepair(s, builder, now)) return fail('colony.error.builder_busy');
  }
  const cost = repairCost(room, s);
  if (s.resources.alloys < cost) return fail('colony.error.cannot_afford');
  s.resources.alloys -= cost;
  for (const c of s.colonists) if (c.roomId === room.id && !c.building) c.roomId = null;
  room.construction = { kind: 'repair', remaining: repairMinutes(s), builderId: builder.id };
  builder.roomId = room.id;
  builder.building = true;
  return ok();
}

/**
 * Overclock: the room makes one hour of output at once (its tray gains an hour, up to the cap), at a 25% risk of an incident: a fire, a
 * power surge (in the Reactor) or an injured worker, rolled from the campaign seed, the room and the minute.
 */
function overclock(
  s: ColonyState,
  a: Extract<VaultAction, { type: 'overclock' }>,
  now: number,
): VaultOutcome {
  const room = s.rooms.find((r) => r.id === a.roomId);
  if (!room) return fail('colony.error.unknown_room');
  if (room.construction || room.down) return fail('colony.error.room_busy');
  if (now - (room.overclockedAt ?? -Infinity) < OVERCLOCK_COOLDOWN_MINUTES) {
    return fail('colony.error.overclock_cooldown');
  }
  const def = getRoomDef(room.type);
  const rt = buildRuntime(s).find((r) => r.room.id === room.id);
  const rate = rt ? fullRatePerHour(rt) : 0;
  if (trayResource(def) === undefined || rate <= 0) return fail('colony.error.overclock_nothing');
  const cap = rate * TRAY_HOURS;
  if (room.tray >= cap) return fail('colony.error.overclock_nothing');
  room.tray = Math.min(cap, room.tray + rate * OVERCLOCK_HOURS);
  room.overclockedAt = now;
  const events: ColonyEvent[] = [];
  const rng = new Rng(seedFromString(`${s.seed}:overclock:${room.id}:${now}`));
  if (!rng.chance(OVERCLOCK_RISK_PERCENT)) return ok(events);
  const kind = rng.pick(['fire', 'surge', 'injured'] as const);
  if (kind === 'injured') {
    const crew = s.colonists
      .filter((c) => c.roomId === room.id && !c.building && !isInjured(c, now))
      .sort((x, y) => numeric(x.id) - numeric(y.id));
    const hurt = crew.length > 0 ? rng.pick(crew) : undefined;
    if (hurt) {
      hurt.injuredUntil = now + INJURY_BASE_MINUTES;
      hurt.roomId = null;
      events.push({
        type: 'crew_injured',
        minute: now,
        colonistId: hurt.id,
        roomId: room.id,
        until: hurt.injuredUntil,
      });
      return ok(events);
    }
  }
  if (kind === 'surge') {
    const reactor = s.rooms.find(
      (r) => r.type === 'reactor' && !r.construction && !r.down && !isWrecked(r),
    );
    if (reactor) {
      startIncident(s, 'surge', reactor, 'overclock', now, events);
      return ok(events);
    }
  }
  startIncident(s, 'fire', room, 'overclock', now, events);
  return ok(events);
}

/** Most crew the player can ask to have armed first (the Armory's biggest tier arms 12 a room). */
export const MAX_ARMED_REQUESTS = 24;

/** Ask for crew to be armed first by the Armory (M4c); an empty list clears the request. Soldiers need no asking. */
function armCrew(s: ColonyState, a: Extract<VaultAction, { type: 'armCrew' }>): VaultOutcome {
  if (!Array.isArray(a.colonistIds) || a.colonistIds.length > MAX_ARMED_REQUESTS) {
    return fail('colony.error.unknown_colonist');
  }
  const seen = new Set<string>();
  for (const id of a.colonistIds) {
    if (seen.has(id) || !s.colonists.some((c) => c.id === id)) {
      return fail('colony.error.unknown_colonist');
    }
    seen.add(id);
  }
  s.vault.armed = [...a.colonistIds];
  return ok();
}

/** Buy a ship upgrade (M4c: Pressure doors, 300 A, opened by Damage Control). */
function upgradeShip(
  s: ColonyState,
  a: Extract<VaultAction, { type: 'upgradeShip' }>,
): VaultOutcome {
  if (!Object.prototype.hasOwnProperty.call(SHIP_UPGRADES, a.upgrade)) {
    return fail('colony.error.ship_upgrade_unknown');
  }
  const def = SHIP_UPGRADES[a.upgrade];
  if (s.vault.pressureDoors) return fail('colony.error.ship_upgrade_owned');
  if (!hasNode(s, def.node)) return fail('colony.error.ship_upgrade_locked');
  if (s.resources.alloys < def.cost) return fail('colony.error.cannot_afford');
  s.resources.alloys -= def.cost;
  s.vault.pressureDoors = true;
  return ok();
}

export function performVault(s: ColonyState, a: VaultAction, now: number): VaultOutcome {
  switch (a.type) {
    case 'armCrew':
      return armCrew(s, a);
    case 'upgradeShip':
      return upgradeShip(s, a);
    case 'sendCrew':
      return sendCrew(s, a, now);
    case 'repairRoom':
      return repairRoom(s, a, now);
    case 'overclock':
      return overclock(s, a, now);
  }
}
