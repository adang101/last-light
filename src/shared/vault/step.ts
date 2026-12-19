/**
 * The vault step (step 10 of the colony simulation, M3e): Vigil passes and lances, incidents answered a minute at a
 * time, fire spreading, surges turning into fires, rooms wrecked at 0, crew patching, the injured healing in the
 * Medbay, the Shield Array recharging. Pure and deterministic: every roll is seeded from the campaign seed and the
 * minute (and the thing it is about), and every transition depends only on the state and the minute, so one
 * long jump equals any split. Offline, the ship answers itself (the Bridge sends up to 2 idle crew to each
 * incident), and nobody dies (incidents in Act I never kill).
 */
import {
  AUTO_RESPONDERS,
  INCIDENTS,
  INJURY_BASE_MINUTES,
  LANCE_BASE_PERCENT,
  LANCE_PER_TIER_PERCENT,
  MAX_INTEGRITY,
  MAX_RESPONDERS,
  MEDBAY_CAPACITY_PER_CELL,
  MEDBAY_SPEED_BONUS,
  PATCH_PER_HOUR,
  PROLOGUE_AUTO_MINUTES,
  SENSOR_WARNING_MINUTES,
  SHIELD_CHARGES,
  SHIELD_RECHARGE_MINUTES,
} from '../../data/vault/balance';
import { alertTierOf } from '../aegis/footprint';
import { bridgeResponders, medbaySpeed } from '../campaign/trust';
import { healSpeedBonus } from '../research/effects';
import { isOnline } from '../aegis/online';
import { autoAssignColonists } from '../colony/autoassign';
import { isAboard } from '../colony/colonists';
import type { Colonist, ColonyEvent, ColonyState, Incident, Room } from '../colony/types';
import { Rng, seedFromString } from '../rng';
import { answerPerMinute, answerers } from './answer';
import { damageRoom, lanceHit, resolveIncident, startIncident } from './incidents';
import { chooseProloguePlace } from './prologue';
import { numeric, pickIdle, sendTo } from './crew';
import { incidentsIn, isCrewed, isWrecked, neighboursOnDeck } from './rooms';
import { passMinute } from './state';

const HOUR = 60;

/** A standing room that works: complete, not offline. */
const operational = (r: Room): boolean => !r.construction && !r.down;

/** Warning lead time of a lance: the Sensor Suite's, by tier, while staffed (0 without one). */
export function sensorLead(s: ColonyState): number {
  let best = 0;
  for (const r of s.rooms) {
    if (r.type !== 'sensor_suite' || !operational(r) || !isCrewed(s, r, s.minute)) continue;
    best = Math.max(best, SENSOR_WARNING_MINUTES[r.tier - 1] as number);
  }
  return best;
}

/** Shield Array capacity: the charges its staffed, working rooms hold. */
export function shieldCapacity(s: ColonyState): number {
  let cap = 0;
  for (const r of s.rooms) {
    if (r.type !== 'shield_array' || !operational(r) || !isCrewed(s, r, s.minute)) continue;
    cap += SHIELD_CHARGES[r.tier - 1] as number;
  }
  return cap;
}

/** The chance (percent) that a pass strikes, by the Aegis Alert tier. */
export const lanceChance = (tier: number): number =>
  LANCE_BASE_PERCENT + LANCE_PER_TIER_PERCENT * tier;

function hurt(s: ColonyState, c: Colonist, room: Room, now: number, events: ColonyEvent[]): void {
  c.injuredUntil = now + INJURY_BASE_MINUTES;
  c.roomId = null;
  s.vault.responders = s.vault.responders.filter((r) => r.id !== c.id);
  events.push({
    type: 'crew_injured',
    minute: now,
    colonistId: c.id,
    roomId: room.id,
    until: c.injuredUntil,
  });
}

/** Is there a Bridge able to send crew: a complete room that is not offline. */
const bridgeUp = (s: ColonyState): boolean =>
  s.rooms.some((r) => r.type === 'command_bunker' && operational(r));

function autoAnswer(s: ColonyState, room: Room, now: number, events: ColonyEvent[]): boolean {
  if (!bridgeUp(s)) return false;
  const here = s.vault.responders.filter((r) => r.roomId === room.id).length;
  const send = Math.min(bridgeResponders(s, AUTO_RESPONDERS), MAX_RESPONDERS); // Wren's trust: 3 instead of 2
  if (here >= send) return false;
  const lead = incidentsIn(s, room.id)[0] as Incident;
  const skill = INCIDENTS[lead.kind].skill;
  const pick = pickIdle(s, Math.min(send - here, MAX_RESPONDERS - here), skill, now);
  if (pick.length === 0) return false;
  sendTo(
    s,
    room,
    pick.map((c) => c.id),
    true,
    now,
    events,
  );
  return true;
}

/** Vigil passes: schedule each lance that is inside the warning window. */
function stepVigils(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const lead = sensorLead(s);
  for (const vigil of s.vault.vigils) {
    if (!vigil.active) continue;
    for (let guard = 0; guard < 64; guard++) {
      const t = passMinute(s.seed, vigil.id, vigil.nextPass);
      if (t > now + lead) break;
      const rng = new Rng(seedFromString(`${s.seed}:lance:${vigil.id}:${vigil.nextPass}`));
      const hit = rng.chance(lanceChance(alertTierOf(s)));
      const candidates = s.rooms.filter((r) => !r.construction && !isWrecked(r));
      const pick = rng.int(0, Math.max(0, candidates.length - 1));
      vigil.nextPass++;
      const target = candidates[pick];
      if (!hit || !target) continue;
      const strikeAt = Math.max(t, now);
      s.vault.pending.push({
        id: `s${s.vault.nextId++}`,
        vigilId: vigil.id,
        roomId: target.id,
        warnAt: now,
        strikeAt,
      });
      if (strikeAt > now) {
        events.push({ type: 'lance_warning', minute: now, roomId: target.id, strikeAt });
      }
    }
  }
}

/** Lances that are due: a Shield Array charge blocks the hit, else the room is struck. */
function stepStrikes(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const due = s.vault.pending.filter((p) => p.strikeAt <= now);
  if (due.length === 0) return;
  s.vault.pending = s.vault.pending.filter((p) => p.strikeAt > now);
  for (const p of due) {
    const room = s.rooms.find((r) => r.id === p.roomId);
    if (!room || isWrecked(room)) continue;
    if (s.vault.shield.charges > 0) {
      s.vault.shield.charges--;
      events.push({
        type: 'lance_hit',
        minute: now,
        roomId: room.id,
        blocked: true,
        vigilId: p.vigilId,
      });
      continue;
    }
    events.push({
      type: 'lance_hit',
      minute: now,
      roomId: room.id,
      blocked: false,
      vigilId: p.vigilId,
    });
    lanceHit(s, room, now, events);
  }
}

/** Fire spreads through a bulkhead after its spread time; a surge left alone becomes a fire. */
function ageIncident(
  s: ColonyState,
  inc: Incident,
  room: Room,
  now: number,
  events: ColonyEvent[],
): void {
  const after = INCIDENTS[inc.kind].spreadAfter;
  if (after <= 0 || now - inc.startedAt < after || inc.contained || inc.source === 'prologue')
    return;
  if (inc.kind === 'surge') {
    resolveIncident(s, inc, now, events);
    startIncident(s, 'fire', room, 'surge', now, events);
    events.push({ type: 'surge_to_fire', minute: now, roomId: room.id });
    return;
  }
  if (inc.kind !== 'fire' || inc.spread) return;
  inc.spread = true;
  const options = neighboursOnDeck(s, room).filter(
    (r) => !r.construction && !isWrecked(r) && !incidentsIn(s, r.id).some((i) => i.kind === 'fire'),
  );
  if (options.length === 0) return;
  const rng = new Rng(seedFromString(`${s.seed}:spread:${inc.id}`));
  const next = rng.pick(options);
  startIncident(s, 'fire', next, 'spread', now, events);
  events.push({ type: 'incident_spread', minute: now, fromRoomId: room.id, roomId: next.id });
}

function stepIncidents(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  let moved = false;
  const online = isOnline(s.aegis, now);
  const rooms = new Set(s.vault.incidents.map((i) => i.roomId));
  if (!online) {
    for (const id of [...rooms].sort((a, b) => numeric(a) - numeric(b))) {
      const room = s.rooms.find((r) => r.id === id);
      const prologue = incidentsIn(s, id).every((i) => i.source === 'prologue');
      if (room && !prologue && autoAnswer(s, room, now, events)) moved = true;
    }
  }
  const pools = new Map<string, number>();
  const ordered = [...s.vault.incidents].sort((a, b) => numeric(a.id) - numeric(b.id));
  for (const inc of ordered) {
    if (!s.vault.incidents.includes(inc) || inc.startedAt >= now) continue; // gone, or started this minute
    const room = s.rooms.find((r) => r.id === inc.roomId);
    if (!room) {
      s.vault.incidents.splice(s.vault.incidents.indexOf(inc), 1);
      continue;
    }
    // The Reactor red-lined for Hold the Landfall burns until the night is over, whatever the crew do.
    if (inc.redline) {
      if (s.campaign.hold?.status === 'running') continue;
      delete inc.redline;
    }
    const residents = inc.source !== 'prologue' || inc.contained === true;
    const key = `${inc.roomId}:${INCIDENTS[inc.kind].skill}:${residents}`;
    const pool = pools.get(key) ?? answerPerMinute(s, inc);
    const take = Math.min(inc.strength, pool);
    pools.set(key, pool - take);
    inc.strength -= take;
    if (inc.strength <= 1e-9) {
      resolveIncident(s, inc, now, events);
      moved = true;
      continue;
    }
    const def = INCIDENTS[inc.kind];
    // Injury: each crew member in the room, each minute, seeded by the incident, the minute and the person.
    if (def.injuryPercent > 0) {
      const present = new Map<string, Colonist>();
      for (const c of answerers(s, room, true)) present.set(c.id, c);
      for (const c of [...present.values()].sort((a, b) => numeric(a.id) - numeric(b.id))) {
        const roll = new Rng(seedFromString(`${s.seed}:hurt:${inc.id}:${now}:${c.id}`));
        if (roll.chance(def.injuryPercent)) {
          hurt(s, c, room, now, events);
          moved = true;
        }
      }
    }
    if (!inc.contained && def.integrityPerMinute > 0) {
      if (damageRoom(s, room, def.integrityPerMinute, now, events)) {
        moved = true;
        continue;
      }
    }
    ageIncident(s, inc, room, now, events);
  }
  return moved;
}

/** Crew patch damaged rooms back at `PATCH_PER_HOUR`; rooms that take no crew patch themselves. */
function stepPatching(s: ColonyState, now: number): void {
  for (const room of s.rooms) {
    const integrity = room.integrity;
    if (integrity === undefined || integrity <= 0 || room.construction) continue;
    if (incidentsIn(s, room.id).length > 0) continue;
    if (!isCrewed(s, room, now)) continue;
    const next = integrity + PATCH_PER_HOUR / HOUR;
    if (next >= MAX_INTEGRITY) delete room.integrity;
    else room.integrity = next;
  }
}

/** Everyone heals at the base rate; the worst-off, up to the Medbay's beds, heal faster (the tier bonus). Never slower than none. */
function stepHealing(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const injured = s.colonists
    .filter((c) => c.injuredUntil !== undefined && c.injuredUntil > now - 1)
    .sort(
      (a, b) =>
        (a.injuredUntil as number) - (b.injuredUntil as number) || numeric(a.id) - numeric(b.id),
    );
  if (injured.length === 0) return false;
  let capacity = 0;
  let bonus = 0;
  for (const r of s.rooms) {
    if (r.type !== 'medbay' || !operational(r) || !isCrewed(s, r, now)) continue;
    capacity += (MEDBAY_CAPACITY_PER_CELL[r.tier - 1] as number) * r.cells;
    bonus = Math.max(bonus, MEDBAY_SPEED_BONUS[r.tier - 1] as number);
  }
  if (capacity > 0) bonus += medbaySpeed(s); // Takeda's trust: the Medbay heals 25% faster
  const field = healSpeedBonus(s); // Field Hospital: everybody heals 25% faster
  const healed: string[] = [];
  let treated = 0;
  for (const c of injured) {
    let faster = field;
    if (c.settlementId === null && treated < capacity) {
      treated++;
      faster += bonus;
    }
    if (faster > 0) c.injuredUntil = (c.injuredUntil as number) - faster;
    if ((c.injuredUntil as number) <= now) {
      healed.push(c.id);
      events.push({ type: 'crew_healed', minute: now, colonistId: c.id });
    }
  }
  if (healed.length === 0) return false;
  autoAssignColonists(
    s,
    new Set(healed.filter((id) => s.colonists.some((c) => c.id === id && isAboard(s, c)))),
  );
  return true;
}

function stepShield(s: ColonyState): void {
  const shield = s.vault.shield;
  const cap = shieldCapacity(s);
  if (shield.charges > cap) shield.charges = cap;
  if (shield.charges >= cap) {
    shield.progress = 0;
    return;
  }
  shield.progress++;
  if (shield.progress >= SHIELD_RECHARGE_MINUTES) {
    shield.charges++;
    shield.progress = 0;
  }
}

/** Offline flags: a room with an incident, or Wrecked, is down. */
function refreshDown(s: ColonyState): void {
  const hot = new Set(s.vault.incidents.map((i) => i.roomId));
  for (const r of s.rooms) {
    if (hot.has(r.id) || isWrecked(r)) r.down = true;
    else if (r.down) delete r.down;
  }
}

/** The prologue's choice: when the player has not sent crew after a few minutes, the Bridge picks the first room. */
function stepPrologue(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const p = s.vault.prologue;
  if (!p || p.saved !== null || now < p.startedAt + PROLOGUE_AUTO_MINUTES) return false;
  const roomId = p.roomIds.find((id) => s.rooms.some((r) => r.id === id && !isWrecked(r)));
  if (roomId === undefined) return false;
  return chooseProloguePlace(s, roomId, now, events);
}

export function stepVault(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const v = s.vault;
  let moved = false;
  if (v.responders.length > 0) {
    const before = v.responders.length;
    v.responders = v.responders.filter((r) => s.colonists.some((c) => c.id === r.id));
    if (v.responders.length !== before) moved = true;
  }
  if (v.vigils.length > 0) stepVigils(s, now, events);
  if (v.pending.length > 0) stepStrikes(s, now, events);
  if (v.prologue && stepPrologue(s, now, events)) moved = true;
  if (v.incidents.length > 0 && stepIncidents(s, now, events)) moved = true;
  stepPatching(s, now);
  if (stepHealing(s, now, events)) moved = true;
  stepShield(s);
  refreshDown(s);
  return moved;
}
