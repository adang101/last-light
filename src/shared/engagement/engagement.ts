/**
 * Ship engagements (M4j; bible: "Ship engagements (the prologue only)"): exchanges, the three order cards, the
 * Dawnbreaker's charge and volleys resolved as ordinary vault incidents. Pure and deterministic: an exchange is a
 * function of the state and the card played. The prologue's own sub-clock (`opening.t`) paces the vault's minute-by-minute
 * rules, so the colony's real minute never moves while the prologue is played.
 */
import { getRoomDef, slotsOf } from '../../data/colony/rooms';
import {
  AMBUSH_FORCE_AT,
  BRACE_SHARE,
  DAWNBREAKER_DAMAGE,
  DAWNBREAKER_FIRES_AT,
  DAWNBREAKER_STAFFED_STEP,
  DAWNBREAKER_STEP,
  EXERCISE_FAST_EXCHANGES,
  JUMP_SPOOL,
  SCRIPTS,
  WING_LOSS_PER_EXCHANGE,
  WING_SIZE,
} from '../../data/engagement/scripts';
import type { EngagementScript, StrikeDef } from '../../data/engagement/scripts';
import { PROLOGUE_ROOMS } from '../../data/campaign/balance';
import { INCIDENTS } from '../../data/vault/balance';
import { generateKindlings } from '../kindlings/generate';
import type {
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  EngagementCard,
  EngagementId,
  EngagementState,
  OpeningState,
  Room,
} from '../colony/types';
import { stepVault } from '../vault/step';
import { releaseResponders, resolveIncident, startIncident } from '../vault/incidents';
import { strikePrologue } from '../vault/prologue';
import { crewIn, incidentsIn, isWrecked } from '../vault/rooms';

export type EngageResult = { error: ColonyErrorKey } | { ok: true; ended: boolean };
const fail = (error: ColonyErrorKey): EngageResult => ({ error });

/** A new engagement at its first exchange. */
export function newEngagement(id: EngagementId): EngagementState {
  return {
    id,
    exchange: 0,
    charge: 0,
    brace: false,
    hull: SCRIPTS[id].contacts.map((c) => c.hull),
    shots: 0,
    launched: false,
    wing: 0,
    spool: 0,
    online: 0,
    last: false,
  };
}

/** The minute the prologue's rules run at: the colony's frozen minute plus the prologue's own sub-clock. */
export const openingNow = (s: ColonyState, op: OpeningState): number => s.minute + op.t;

/**
 * One minute of the vault's answer rules on the prologue's sub-clock: the crew in a struck room work on its
 * incidents. The colony's minute is lent to the vault for the minute and put back.
 */
export function answerMinute(s: ColonyState, op: OpeningState, events: ColonyEvent[]): void {
  const base = s.minute;
  op.t++;
  s.minute = base + op.t;
  s.aegis.lastSeen = Math.max(s.aegis.lastSeen, s.minute); // the player is here: the Bridge sends nobody on its own
  stepVault(s, s.minute, events);
  s.minute = base;
}

/** Is the Reactor online: standing, complete, not on fire or wrecked. */
export function reactorOnline(s: ColonyState): boolean {
  return s.rooms.some(
    (r) => r.type === 'reactor' && !r.construction && !r.down && !isWrecked(r) && r.powered,
  );
}

/** Is the Reactor fully staffed (every crew place filled)? */
export function reactorStaffed(s: ColonyState, now: number): boolean {
  const r = s.rooms.find((x) => x.type === 'reactor' && !x.construction && !isWrecked(x));
  return r !== undefined && crewIn(s, r.id, now).length >= slotsOf(getRoomDef('reactor'), r.cells);
}

/** The Dawnbreaker's charge steps this exchange: 0 with the Reactor down, 1 online, 2 fully staffed. */
export function chargeStep(s: ColonyState, now: number): number {
  if (!reactorOnline(s)) return 0;
  return reactorStaffed(s, now) ? DAWNBREAKER_STAFFED_STEP : DAWNBREAKER_STEP;
}

/** The room a strike falls on: the first standing room of the type. */
function roomFor(s: ColonyState, strike: StrikeDef): Room | undefined {
  return s.rooms.find((r) => r.type === strike.room && !r.construction && !isWrecked(r));
}

/** The strikes of the next volley that would land (the intent markers): the script's list. */
export function nextVolley(e: EngagementState): readonly StrikeDef[] {
  const script = SCRIPTS[e.id];
  if (script.volleys.length === 0 || e.last) return [];
  return script.volleys[e.exchange % script.volleys.length] ?? [];
}

/** The rooms the next volley will strike, in order (the plot strip's intent markers and the cutaway's red brackets). */
export function nextVolleyRooms(s: ColonyState, e: EngagementState): string[] {
  const out: string[] = [];
  for (const strike of nextVolley(e)) {
    const room = roomFor(s, strike);
    if (room) out.push(room.id);
  }
  return out;
}

/** The volley: each strike is an ordinary incident at the table's strength (halved by Brace); the wing takes the first. */
function volley(
  s: ColonyState,
  e: EngagementState,
  script: EngagementScript,
  now: number,
  events: ColonyEvent[],
): void {
  const strikes = nextVolley(e);
  let screened = e.launched && e.wing > 0;
  for (const strike of strikes) {
    if (screened) {
      screened = false; // the wing screens the ship: this strike hits the Kindlings instead
      continue;
    }
    const room = roomFor(s, strike);
    if (!room || incidentsIn(s, room.id).some((i) => i.kind === strike.kind)) continue;
    const incident = startIncident(
      s,
      strike.kind,
      room,
      script.drill ? 'drill' : 'engagement',
      now,
      events,
    );
    if (e.brace) {
      incident.strength = Math.max(1, Math.ceil(INCIDENTS[strike.kind].strength * BRACE_SHARE));
      incident.max = incident.strength;
    }
    incident.contained = true; // engagements cost crew time, never integrity
  }
  e.brace = false;
}

/** Put out every engagement incident (the engagement is over: the ship's crew clear what is left). */
export function clearEngagementIncidents(s: ColonyState, now: number): void {
  const events: ColonyEvent[] = [];
  const rooms = new Set<string>();
  for (const i of [...s.vault.incidents]) {
    if (i.source !== 'engagement' && i.source !== 'drill') continue;
    rooms.add(i.roomId);
    resolveIncident(s, i, now, events);
  }
  for (const id of rooms) releaseResponders(s, id);
  for (const r of s.rooms) if (rooms.has(r.id) && incidentsIn(s, r.id).length === 0) delete r.down;
}

/** Launch the Kindlings: the wing flies, and the lost wing is made from the campaign seed (M4j). */
export function launchWing(s: ColonyState, e: EngagementState, now: number): void {
  e.launched = true;
  e.wing = WING_SIZE;
  if (s.kindlings.wing.length === 0) s.kindlings = generateKindlings(s.seed, s.eden, now);
}

/** A Dawnbreaker shot at a contact (a contact with no hull cannot be hit). */
function fireGun(e: EngagementState, target: number): void {
  e.shots++;
  const hull = e.hull[target];
  if (hull !== undefined) e.hull[target] = Math.max(0, hull - DAWNBREAKER_DAMAGE);
}

/** The first contact that can be hit (hostile, with hull left). */
function firstHittable(script: EngagementScript, e: EngagementState): number {
  return script.contacts.findIndex((c, i) => c.hostile && (e.hull[i] ?? 0) > 0);
}

/** Cards the player may play now: allowed by the script and usable (the gun is charged, the wing not yet launched). */
export function playableCards(e: EngagementState): EngagementCard[] {
  if (e.last) return [];
  const script = SCRIPTS[e.id];
  return script.cards.filter((c) => {
    if (c === 'dawnbreaker')
      return e.charge >= DAWNBREAKER_FIRES_AT && firstHittable(script, e) >= 0;
    if (c === 'kindlings') return !e.launched;
    return !e.brace;
  });
}

/** The fleet exercise's grade: 0 an A (hull down fast), 1 a B (hull down), 2 a C (time up). */
function exerciseGrade(e: EngagementState): number {
  if ((e.hull[0] ?? 0) > 0) return 2;
  return e.exchange <= EXERCISE_FAST_EXCHANGES ? 0 : 1;
}

/** Has the engagement reached its end (the exchange just played)? */
function ended(e: EngagementState, script: EngagementScript): boolean {
  if (e.exchange >= script.maxExchanges) return true;
  if (e.id === 'exercise') return (e.hull[0] ?? 0) <= 0;
  if (e.id === 'fall') return e.spool >= JUMP_SPOOL;
  return false; // the ambush ends with the prologue's last volley and the crew's choice
}

/** The three struck rooms of the ambush's last volley: Hydroponics, the Reactor and Quarters, those that still stand. */
function lastVolleyRooms(s: ColonyState): string[] {
  return PROLOGUE_ROOMS.flatMap((type) => {
    const r = s.rooms.find((x) => x.type === type && !x.construction && !isWrecked(x));
    return r ? [r.id] : [];
  });
}

/**
 * Play one exchange: order, volley, answer (bible). With `card` undefined the player holds. Returns whether the engagement
 * has ended (the campaign then moves to the next step). Never loses: the script always ends.
 */
export function playExchange(
  s: ColonyState,
  op: OpeningState,
  card: EngagementCard | undefined,
  target: number | undefined,
  events: ColonyEvent[],
): EngageResult {
  const e = op.engagement;
  if (!e) return fail('colony.error.prologue_wrong_step');
  const script = SCRIPTS[e.id];
  if (e.last) {
    if (card !== undefined) return fail('colony.error.prologue_final');
    answerMinute(s, op, events); // the last volley burns: the Bridge chooses after 3 minutes
    return { ok: true, ended: false };
  }
  if (card !== undefined) {
    if (!script.cards.includes(card)) return fail('colony.error.prologue_bad_card');
    if (card === 'dawnbreaker') {
      if (e.charge < DAWNBREAKER_FIRES_AT) return fail('colony.error.prologue_no_charge');
      const aim = target ?? firstHittable(script, e);
      if (aim < 0 || !script.contacts[aim]?.hostile || (e.hull[aim] ?? 0) <= 0) {
        return fail('colony.error.prologue_bad_card');
      }
    } else if (card === 'kindlings' ? e.launched : e.brace) {
      return fail('colony.error.prologue_bad_card');
    }
  }
  const now = openingNow(s, op);
  // 1. Order.
  if (card === 'dawnbreaker') {
    e.charge -= DAWNBREAKER_FIRES_AT;
    fireGun(e, target ?? firstHittable(script, e));
  } else if (card === 'brace') {
    e.brace = true;
  } else if (card === 'kindlings') {
    launchWing(s, e, now);
  }
  // The ambush is fixed: if the player has not played them by now the script launches the wing and fires the gun once.
  if (e.id === 'ambush' && e.exchange + 1 >= AMBUSH_FORCE_AT) {
    if (!e.launched) launchWing(s, e, now);
    if (e.shots === 0) fireGun(e, firstHittable(script, e));
  }
  // 2. Volley.  3. Answer: one minute of the incident rules.
  volley(s, e, script, now, events);
  answerMinute(s, op, events);
  e.exchange++;
  // Charge, the wing thinning and the jump drive's spool close the exchange.
  e.charge += chargeStep(s, openingNow(s, op));
  if (e.launched && e.wing > 0) e.wing = Math.max(0, e.wing - WING_LOSS_PER_EXCHANGE);
  if (e.id === 'fall') {
    const online = reactorOnline(s);
    if (online) e.online++;
    e.spool += online ? 2 : 1;
  }
  if (e.id === 'ambush') {
    if (e.launched && e.wing === 0 && e.shots >= 1) {
      // The wing has broken: the last volley is the old prologue's three lances.
      clearEngagementIncidents(s, openingNow(s, op));
      const ids = lastVolleyRooms(s);
      e.last = true;
      if (ids.length >= 2) strikePrologue(s, ids, openingNow(s, op), events);
      return { ok: true, ended: ids.length < 2 };
    }
    return { ok: true, ended: false };
  }
  if (!ended(e, script)) return { ok: true, ended: false };
  if (e.id === 'exercise') e.grade = exerciseGrade(e);
  clearEngagementIncidents(s, openingNow(s, op));
  return { ok: true, ended: true };
}
