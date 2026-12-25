/**
 * The calls' minute (M4k; after the campaign's step): ended effects fall away, calls nobody answered close, and the
 * next call opens when its time comes: a gap after the last draw opened, and only while a place is free. And what ending a call brings: the terms on a win, the consequence otherwise.
 * Every transition depends only on the state and the minute, so one long jump equals any split.
 */
import {
  CALL_AWAY_STRENGTH,
  CALL_FIRST_DELAY,
  CALL_GAP,
  CALL_LEAD_DELAY,
  CALL_MAX_OPEN,
  CALL_PAIR_PERCENT,
  CALL_PARTIAL_PAY,
  CALL_RARE_TRAITS,
  getArchetype,
} from '../../data/calls';
import { gearKey } from '../../data/gear/items';
import { MIN_SQUAD } from '../../data/missions/balance';
import { attackPods, attackUnits } from '../aegis/counterattack';
import { weakestHexes } from '../aegis/garrison';
import { tierCap } from '../aegis/footprint';
import { isOnline } from '../aegis/online';
import { nextColonistNo } from '../campaign/people';
import { autoAssignColonists } from '../colony/autoassign';
import { generateColonists } from '../colony/colonists';
import type {
  Attack,
  Call,
  CallResult,
  CallsState,
  ColonyEvent,
  ColonyState,
  RegionId,
} from '../colony/types';
import { hexKey, parseHexKey } from '../eden/hex';
import { heldKeys } from '../eden/rules';
import { seedFromString } from '../rng';
import { addSpike } from '../signal/spikes';
import { ensureSignal, signalOn } from '../signal/state';
import { callRng, callsBlocked, callsPossible, openCall, untouched } from './draw';
import { newCalls } from './state';

const DAY = 1440;

function announce(c: Call, lead: boolean, events: ColonyEvent[]): void {
  events.push({
    type: 'call_opened',
    minute: c.openedAt,
    callId: c.id,
    archetype: c.archetype,
    twist: c.twist,
    hex: c.hex,
    closesAt: c.closesAt,
    lead,
    paired: c.pair !== undefined,
  });
}

/** One draw: a call, or (one draw in three) a pair far enough apart to need two squads. */
function draw(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const n = s.calls!.count + 1;
  const paired = callRng(s.seed, n, 'pair').chance(CALL_PAIR_PERCENT);
  const first = openCall(s, now);
  if (!first) return false;
  // A pair needs both places: with one call still standing the draw brings one.
  const second =
    paired && s.calls!.open.length < CALL_MAX_OPEN ? openCall(s, now, { apart: first.hex }) : null;
  if (second) {
    first.pair = second.id;
    second.pair = first.id;
  }
  announce(first, false, events);
  if (second) announce(second, false, events);
  return true;
}

export function stepCalls(s: ColonyState, now: number, events: ColonyEvent[]): void {
  if (s.campaign.mode !== 'story' || s.campaign.opening) return;
  const have = s.calls;
  if (have) {
    if (have.effects.some((e) => e.until <= now)) {
      have.effects = have.effects.filter((e) => e.until > now);
    }
    for (const c of [...have.open]) {
      // A call with its squad on the way does not close: the squad still plays it.
      if (c.missionId === undefined && now >= c.closesAt) {
        closeCall(s, c, 'let_go', !isOnline(s.aegis, now), now, events);
      }
    }
  }
  if (!callsPossible(s)) return;
  const calls = (s.calls ??= newCalls());
  // With no squad to raise, nothing is offered (and so nothing is lost by it): the draw waits.
  if (s.colonists.filter((c) => c.soldier?.active).length < MIN_SQUAD) return;

  if (calls.lead) {
    const lead = calls.lead;
    // It takes the place of the next ordinary draw, so it keeps that draw's pace too.
    if (now < Math.max(lead.at, calls.nextAt ?? 0) || calls.open.length >= CALL_MAX_OPEN) return;
    if (callsBlocked(s, now) || untouched(s, now)) return;
    const c = openCall(s, now, { archetype: lead.archetype, chain: lead.chain });
    if (!c) {
      lead.at = now + 60;
      return;
    }
    // The next lead waiting, if any, takes its place.
    calls.lead = calls.queued?.shift() ?? null;
    if (calls.queued?.length === 0) delete calls.queued;
    calls.nextAt = now + gapFrom(s, calls, CALL_GAP);
    announce(c, true, events);
    return;
  }
  if (calls.nextAt === null) {
    // The first call of all, or a colony whose calls were saved before the gap was set at a draw's opening.
    if (calls.count === 0) calls.nextAt = now + gapFrom(s, calls, CALL_FIRST_DELAY);
    else calls.nextAt = now + gapFrom(s, calls, CALL_GAP);
    return;
  }
  // Two already stand: the draw waits for a place.
  if (now < calls.nextAt || calls.open.length >= CALL_MAX_OPEN) return;
  if (callsBlocked(s, now) || untouched(s, now)) return;
  if (!draw(s, now, events)) {
    // Nothing fits today (no free ground): look again in an hour.
    calls.nextAt = now + 60;
    return;
  }
  // The gap runs from this draw's opening, whatever the player does with what it brought.
  calls.nextAt = now + gapFrom(s, calls, CALL_GAP);
}

/** The gap after the calls drawn so far: its own stream, keyed by their count. */
const gapFrom = (s: ColonyState, calls: CallsState, [lo, hi]: readonly [number, number]): number =>
  callRng(s.seed, calls.count, 'gap').int(lo, hi);

/** An ordinary strike sent by a patrol nobody stopped: it waits for the player like any other, then warns. */
function relief(s: ColonyState, c: Call, force: number, now: number): void {
  const held = heldKeys(s.eden);
  const target = c.target !== undefined && held.has(c.target) ? c.target : weakestHexes(s)[0]?.hex;
  if (target === undefined) return;
  const tier = Math.min(tierCap(s), s.aegis.tier);
  const id = `acall${c.n}`;
  const attack: Attack = {
    id,
    status: 'waiting',
    tier,
    hex: null,
    target,
    ...(force !== 1 ? { force } : {}),
    dueAt: now,
    landAt: now,
    choice: 'none',
    soldierIds: [],
    garrison: 0,
    garrisonSize: attackUnits(attackPods(tier, force)),
    battleSeed: seedFromString(`${s.seed}:${id}`),
    contactAt: null,
    openedAt: null,
  };
  s.aegis.attacks.push(attack);
}

const regionAt = (s: ColonyState, hex: string): RegionId | undefined => {
  const at = parseHexKey(hex);
  return s.eden.hexes.find((h) => h.q === at?.q && h.r === at?.r)?.region;
};

/** What a call let go (or lost) costs, at full strength or half. */
function consequence(s: ColonyState, c: Call, k: number, now: number, events: ColonyEvent[]): void {
  const cost = getArchetype(c.archetype).cost;
  const calls = s.calls!;
  switch (cost.id) {
    case 'gone':
      calls.gone++;
      break;
    case 'strike_boost':
      calls.strikeBoost = Math.max(calls.strikeBoost, cost.amount * k);
      break;
    case 'noise':
      if (signalOn(s))
        addSpike(s, 'call', cost.detection * k, now, events, undefined, { flat: true });
      else {
        calls.effects.push({
          kind: 'footprint',
          amount: cost.footprint * k,
          until: now + cost.minutes,
        });
      }
      break;
    case 'signature':
      calls.effects.push({ kind: 'signature', amount: cost.amount * k, until: now + cost.minutes });
      break;
    case 'strike':
      relief(s, c, k, now);
      break;
    case 'region_garrisons': {
      const region = regionAt(s, c.hex);
      if (region) {
        calls.effects.push({
          kind: 'garrison',
          region,
          amount: cost.amount * k,
          until: now + cost.minutes,
        });
      }
      break;
    }
    default:
      break;
  }
}

/** The people a survivor call brings home, one of them with a rare trait where the terms say so. */
function welcome(s: ColonyState, c: Call, count: number): void {
  const fresh = generateColonists(callRng(s.seed, c.n, 'people'), count, nextColonistNo(s));
  const trait = c.pay.trait;
  const first = fresh[0];
  if (trait && first && CALL_RARE_TRAITS.includes(trait) && !first.traits.includes(trait)) {
    fresh[0] = { ...first, traits: [trait, ...first.traits.slice(0, 2)] };
  }
  s.colonists.push(...fresh);
  autoAssignColonists(s, new Set(fresh.map((x) => x.id)));
}

/** The terms that are not goods (those ride home with the squad). Returns the colonists who came aboard. */
function reward(
  s: ColonyState,
  c: Call,
  share: number,
  saved: number | undefined,
  now: number,
): number {
  const pay = c.pay;
  const calls = s.calls!;
  let people = 0;
  if (pay.colonists !== undefined) {
    const of = getArchetype(c.archetype).survivors ?? 0;
    // Fought by hand, those who reached the way out are the ones who come.
    // A job half done (a guest who fell) halves it either way.
    const part = saved !== undefined && of > 0 ? (saved / of) * share : share;
    people = Math.round(pay.colonists * part);
    if (people > 0) welcome(s, c, people);
  }
  for (const hex of (pay.intel ?? []).slice(0, Math.ceil((pay.intel?.length ?? 0) * share))) {
    s.intel[hex] = now;
  }
  if (pay.intelRegion) {
    const sites = s.eden.hexes.filter(
      (h) => h.region === pay.intelRegion && h.feature !== undefined,
    );
    for (const h of sites.slice(0, Math.ceil(sites.length * share)))
      s.intel[hexKey(h.q, h.r)] = now;
  }
  if (pay.detection !== undefined && signalOn(s)) {
    const g = ensureSignal(s, now);
    if (g) g.detection = Math.max(0, g.detection - pay.detection * share);
  }
  if (pay.signature !== undefined) {
    calls.effects.push({ kind: 'signature', amount: -pay.signature * share, until: now + 2 * DAY });
  }
  if (pay.gear !== undefined && share === 1) {
    const key = gearKey(pay.gear, 1);
    s.military.armory[key] = (s.military.armory[key] ?? 0) + 1;
  }
  // Half a job leaves half the patrol.
  if (pay.stopsStrike && share < 1) relief(s, c, CALL_PARTIAL_PAY, now);
  return people;
}

/**
 * End a call. A win pays (a partial one pays half) and may leave a lead; letting it go or losing it costs what the card
 * said, at half strength when the player was away. `saved`: survivors a hand-played battle brought out.
 */
export function closeCall(
  s: ColonyState,
  c: Call,
  result: CallResult,
  away: boolean,
  now: number,
  events: ColonyEvent[],
  saved?: number,
): void {
  const calls = s.calls!;
  calls.open = calls.open.filter((x) => x.id !== c.id);
  let people = 0;
  let lead = false;
  const unseen = result === 'let_go' && s.aegis.lastSeen < c.openedAt;
  if (result === 'won' || result === 'partial') {
    people = reward(s, c, result === 'won' ? 1 : CALL_PARTIAL_PAY, saved, now);
    if (result === 'won' && c.lead !== undefined) {
      const wait = callRng(s.seed, c.n, 'lead-at').int(CALL_LEAD_DELAY[0], CALL_LEAD_DELAY[1]);
      const next = { archetype: c.lead, at: now + wait, chain: c.chain + 1 };
      if (calls.lead) (calls.queued ??= []).push(next);
      else calls.lead = next;
      lead = true;
    }
  } else if (!unseen) {
    // Nobody is worse off for a call they never saw: one that opened and closed between two visits costs nothing.
    consequence(s, c, away ? CALL_AWAY_STRENGTH : 1, now, events);
  }
  events.push({
    type: 'call_closed',
    minute: now,
    callId: c.id,
    archetype: c.archetype,
    hex: c.hex,
    result,
    away,
    colonists: people,
    lead,
    ...(unseen ? { unseen: true as const } : {}),
  });
}
