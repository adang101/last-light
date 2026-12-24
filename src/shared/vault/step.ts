/**
 * The vault step (step 10 of the colony simulation, M3e): Vigil passes and lances, incidents answered a minute at a
 * time, fire spreading, surges turning into fires, rooms wrecked at 0, crew patching, the injured healing in the
 * Medbay, the Shield Array recharging. Pure and deterministic: every roll is seeded from the campaign seed and the
 * minute (and the thing it is about), and every transition depends only on the state and the minute, so one
 * long jump equals any split. Offline, the ship answers itself (the Bridge sends up to 2 idle crew to each
 * incident), and nobody dies (incidents in Act I never kill).
 */
import {
  ARMED_INJURY_PERCENT,
  AUTO_RESPONDERS,
  BOARDER_DEATH_PERCENT,
  BOARDING_SALVAGE,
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
  REACTIVATION_PERCENT,
} from '../../data/vault/balance';
import { actOf, alertTierOf, tierCap } from '../aegis/footprint';
import { isSpared } from '../campaign/people';
import { riledTier } from '../signal/spikes';
import { sweeping } from '../signal/sweeps';
import { bridgeResponders, medbaySpeed } from '../campaign/trust';
import { healSpeedBonus } from '../research/effects';
import { isHereNow, isOnline } from '../aegis/online';
import { autoAssignColonists } from '../colony/autoassign';
import { isAboard } from '../colony/colonists';
import type { Colonist, ColonyEvent, ColonyState, Incident, Room } from '../colony/types';
import { Rng, seedFromString } from '../rng';
import { answerPerMinute, answerers, isBoarders } from './answer';
import { unfoughtMinutes } from './route';
import { armedIds } from './defense';
import { killColonist } from './fallen';
import { addSalvage } from '../research/salvage';
import {
  damageRoom,
  lanceHit,
  releaseResponders,
  resolveIncident,
  startIncident,
} from './incidents';
import { advanceBoarders } from './route';
import { chooseProloguePlace } from './prologue';
import { numeric, pickIdle, sendTo } from './crew';
import { incidentsIn, isCrewed, isWrecked, neighboursOnDeck } from './rooms';
import { passMinute } from './state';

const HOUR = 60;

const DAY_MINUTES = 24 * 60;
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
  // The Aegis goes still while a Pale recon sweep passes (M4d): the pass waits, and is not lost.
  if (sweeping(s, now)) return;
  const lead = sensorLead(s);
  for (const vigil of s.vault.vigils) {
    if (!vigil.active) continue;
    for (let guard = 0; guard < 64; guard++) {
      const t = passMinute(s.seed, vigil.id, vigil.nextPass);
      if (t > now + lead) break;
      const rng = new Rng(seedFromString(`${s.seed}:lance:${vigil.id}:${vigil.nextPass}`));
      // A noisy spike over the Vigil's region raised its tier for a day (M4d).
      const tier = riledTier(s, alertTierOf(s), vigil.region, now, tierCap(s));
      const hit = rng.chance(lanceChance(tier));
      const candidates = s.rooms.filter((r) => !r.construction && !isWrecked(r));
      const pick = rng.int(0, Math.max(0, candidates.length - 1));
      vigil.nextPass++;
      const target = candidates[pick];
      if (!hit || !target) continue;
      // A pass that came due while a sweep held the Aegis still lands one warning-lead after the sweep, so the
      // Sensor Suite still gives its warning (with no Suite it lands at once).
      const strikeAt = t >= now ? t : now + lead;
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

/**
 * The Precursor Vault (M4f): once a day, at a minute of its own seeded from the campaign, each standing vault has a
 * small chance of waking something: a power surge in its room, answered like any other.
 */
function stepReactivation(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const day = Math.floor(now / DAY_MINUTES);
  for (const room of s.rooms) {
    if (room.type !== 'precursor_vault' || room.construction || isWrecked(room)) continue;
    const rng = new Rng(seedFromString(`${s.seed}:reactivation:${room.id}:${day}`));
    const at = rng.int(0, DAY_MINUTES - 1);
    if (now % DAY_MINUTES !== at || !rng.chance(REACTIVATION_PERCENT)) continue;
    if (s.vault.incidents.some((i) => i.roomId === room.id)) continue;
    startIncident(s, 'surge', room, 'reactivation', now, events);
  }
}

/** Lances that are due: a Shield Array charge blocks the hit, else the room is struck. */
function stepStrikes(s: ColonyState, now: number, events: ColonyEvent[]): void {
  // Nothing lands while a Pale recon sweep passes: a lance that comes due waits for its end (M4d).
  if (sweeping(s, now)) return;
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
): boolean {
  // Boarders nobody has fought for a while cut into the next room toward the Bridge (20 minutes with Pressure doors).
  if (inc.kind === 'boarding') {
    if (inc.contained || now - (inc.fought ?? inc.startedAt) < unfoughtMinutes(s)) return false;
    if (!advanceBoarders(s, inc, now, events)) return false;
    if (incidentsIn(s, room.id).length === 0) releaseResponders(s, room.id);
    return true;
  }
  const doors = inc.kind === 'fire' && s.vault.pressureDoors ? 2 : 1; // Pressure doors: fire spreads after 20
  const after = INCIDENTS[inc.kind].spreadAfter * doors;
  if (after <= 0 || now - inc.startedAt < after || inc.contained || inc.source === 'prologue')
    return false;
  if (inc.kind === 'surge') {
    resolveIncident(s, inc, now, events);
    startIncident(s, 'fire', room, 'surge', now, events);
    events.push({ type: 'surge_to_fire', minute: now, roomId: room.id });
    return false;
  }
  if (inc.kind !== 'fire' || inc.spread) return false;
  inc.spread = true;
  const options = neighboursOnDeck(s, room).filter(
    (r) => !r.construction && !isWrecked(r) && !incidentsIn(s, r.id).some((i) => i.kind === 'fire'),
  );
  if (options.length === 0) return false;
  const rng = new Rng(seedFromString(`${s.seed}:spread:${inc.id}`));
  const next = rng.pick(options);
  startIncident(s, 'fire', next, 'spread', now, events);
  events.push({ type: 'incident_spread', minute: now, fromRoomId: room.id, roomId: next.id });
  return false;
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
    const boarders = isBoarders(inc.kind);
    if (boarders && take > 0) inc.fought = now;
    if (inc.strength <= 1e-9) {
      // A defeated boarding party leaves Precursor salvage (5).
      if (inc.kind === 'boarding') {
        addSalvage(s, BOARDING_SALVAGE, events, { source: 'boarding', minute: now });
      }
      resolveIncident(s, inc, now, events);
      moved = true;
      continue;
    }
    const def = INCIDENTS[inc.kind];
    // Injury: each crew member in the room, each minute, seeded by the incident, the minute and the person. Armed
    // crew are hurt less by boarders; while the player is here (and never in Act I) one boarder injury in five kills.
    if (def.injuryPercent > 0 && inc.source !== 'drill') {
      const armed = boarders ? armedIds(s, now) : null;
      const mayDie = boarders && actOf(s) >= 2 && isHereNow(s.aegis, now);
      const present = new Map<string, Colonist>();
      for (const c of answerers(s, room, true)) present.set(c.id, c);
      for (const c of [...present.values()].sort((a, b) => numeric(a.id) - numeric(b.id))) {
        const roll = new Rng(seedFromString(`${s.seed}:hurt:${inc.id}:${now}:${c.id}`));
        const percent = armed?.has(c.id)
          ? (def.injuryPercent * ARMED_INJURY_PERCENT) / INCIDENTS.boarding.injuryPercent
          : def.injuryPercent;
        if (!roll.chance(percent)) continue;
        moved = true;
        const fate = new Rng(seedFromString(`${s.seed}:death:${inc.id}:${now}:${c.id}`));
        if (mayDie && !isSpared(s, c) && fate.chance(BOARDER_DEATH_PERCENT)) {
          killColonist(s, c, 'boarding', room.id, now, events);
        } else {
          hurt(s, c, room, now, events);
        }
      }
    }
    if (!inc.contained && def.integrityPerMinute > 0) {
      if (damageRoom(s, room, def.integrityPerMinute, now, events)) {
        moved = true;
        continue;
      }
    }
    if (ageIncident(s, inc, room, now, events)) moved = true;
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
  stepReactivation(s, now, events);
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
