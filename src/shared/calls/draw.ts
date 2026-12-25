/**
 * The draw (M4k; bible: "Calls (M4k)"). Everything about a call is settled here, once, when it opens: each roll comes
 * from a stream of its own, seeded by the campaign seed, the number of the call and what is being rolled, so nothing the
 * player does afterwards (reloading, launching, cancelling) rerolls any of it. What the colony looks like at that minute
 * only rules choices out: the first choice that fits is taken from a seeded order.
 */
import {
  ARCHETYPES,
  CALL_CHAIN_MAX,
  CALL_CHAPTER_QUIET,
  CALL_GEAR,
  CALL_HEX_RANGE,
  CALL_LEAD_PAY,
  CALL_LEAD_PERCENT,
  CALL_MODIFIER_PERCENT,
  CALL_OPEN,
  CALL_PAIR_DISTANCE,
  CALL_RARE_TRAITS,
  CALL_UNTOUCHED,
  CALLS_FROM_CHAPTER,
  getArchetype,
  getTwist,
  TRAP_ODDS,
  WAVE_TURNS,
  WAVE_UNITS,
} from '../../data/calls';
import type { ArchetypeDef, ArchetypeId, TwistId } from '../../data/calls';
import { AEGIS_SITE_BIOME, biomeOf, BIOME_BY_TERRAIN } from '../../data/missions/garrison';
import { MODIFIERS_FOR } from '../../data/missions/modifiers';
import type { ModifierId } from '../../data/missions/modifiers';
import { weakestHexes } from '../aegis/garrison';
import { onConvoy } from '../colony/colonists';
import type { Call, CallPay, Colonist, ColonyState, EdenHex } from '../colony/types';
import { hexDistance, hexKey, parseHexKey } from '../eden/hex';
import { heldKeys, isCentre } from '../eden/rules';
import { alertTier } from '../missions/alert';
import { Rng, seedFromString } from '../rng';

/** Draws from a stream of their own: nothing else in the game moves it, and it moves nothing else. */
export const callRng = (seed: number, n: number, what: string): Rng =>
  new Rng(seedFromString(`${seed}:call:${n}:${what}`));

const actOf = (s: Pick<ColonyState, 'campaign'>): number => s.campaign.act;

/** Has the story reached the point where Eden calls (Act I, chapter 3, and everything after it)? Never in a sandbox. */
export function callsPossible(s: Pick<ColonyState, 'campaign'>): boolean {
  const c = s.campaign;
  if (c.mode !== 'story' || c.opening || c.phase === 'prologue') return false;
  return c.act >= 2 || c.chapter >= CALLS_FROM_CHAPTER;
}

export const archetypeOpen = (s: Pick<ColonyState, 'campaign'>, a: ArchetypeDef): boolean =>
  actOf(s) > a.act || (actOf(s) === a.act && s.campaign.chapter >= a.chapter);

/** A colony nobody has touched for two days draws nothing until its player is back. */
export const untouched = (s: Pick<ColonyState, 'aegis'>, now: number): boolean =>
  now - s.aegis.lastSeen >= CALL_UNTOUCHED;

/**
 * No new call comes during a story mission's window (a story squad in the field, Hold the Landfall, the Kel-Vas fight, a
 * story strike, the first boarding while aboard), a convoy, the Plough, or the first 12 hours of a chapter (which also covers the
 * race for the probe wreck).
 */
export function callsBlocked(s: Pick<ColonyState, 'campaign' | 'missions'>, now: number): boolean {
  const c = s.campaign;
  if (c.phase === 'hold' || c.phase === 'boss' || c.phase === 'convoy' || c.phase === 'plough') {
    return true;
  }
  if (c.phase === 'chapter' && now - c.chapterStartedAt < CALL_CHAPTER_QUIET) return true;
  if (s.missions.some((m) => m.story !== undefined)) return true;
  if (Object.keys(c.attacks).length > 0) return true;
  // The first boarding, while it is aboard (waiting for the player it can sit for days).
  return c.act2?.boarding === 'active';
}

/** The hexes nothing else has a claim on: a call there blocks no capture, no strike and no story. */
function freeHex(s: ColonyState): (h: EdenHex) => boolean {
  const held = heldKeys(s.eden);
  const taken = new Set<string>([
    ...Object.values(s.campaign.sites),
    ...(s.calls?.open.map((c) => c.hex) ?? []),
    ...s.aegis.attacks.flatMap((a) => (a.hex === null ? [] : [a.hex])),
    ...s.kindlings.wing.flatMap((k) =>
      [k.hex, k.site, ...k.pods.map((p) => p.hex)].flatMap((h) => (h === null ? [] : [h])),
    ),
    ...s.kindlings.emberPods.flatMap((p) => (p.hex === null ? [] : [p.hex])),
    s.eden.landing,
  ]);
  return (h) => {
    const key = hexKey(h.q, h.r);
    return (
      h.feature === undefined &&
      h.improvement === undefined &&
      h.road === undefined &&
      h.contested === undefined &&
      h.restoring === undefined &&
      !held.has(key) &&
      !isCentre(s.eden, key) &&
      !taken.has(key)
    );
  };
}

function bases(s: Pick<ColonyState, 'eden'>): { q: number; r: number }[] {
  if (s.eden.settlements.length > 0) return s.eden.settlements;
  return [parseHexKey(s.eden.landing) ?? { q: 0, r: 0 }];
}

/**
 * The hex the call stands on: the first legal one in a seeded order of the board. The fog has no say (or scouting before
 * a call would move it), and nor has where the squads are: only what claims a hex for good rules it out.
 */
function pickHex(s: ColonyState, a: ArchetypeDef, n: number, apart: string | null): string | null {
  const free = freeHex(s);
  const from = bases(s);
  const held = [...heldKeys(s.eden)].map((k) => parseHexKey(k)!);
  const other = apart === null ? null : parseHexKey(apart);
  const fits = (h: EdenHex): boolean => {
    if (!free(h)) return false;
    if (a.hex.terrain && !a.hex.terrain.includes(h.terrain)) return false;
    if (a.hex.region && h.region !== a.hex.region) return false;
    if (other && hexDistance(h, other) < CALL_PAIR_DISTANCE) return false;
    if (a.hex.nearHeld) return held.some((x) => hexDistance(x, h) <= 2);
    const d = Math.min(...from.map((b) => hexDistance(b, h)));
    // A region of its own may lie far from every base (the Glass Flats): it only has to be flown to.
    if (a.hex.region) return d >= CALL_HEX_RANGE[0];
    return d >= CALL_HEX_RANGE[0] && d <= CALL_HEX_RANGE[1];
  };
  const order = callRng(s.seed, n, `hex:${a.id}`).shuffle(s.eden.hexes);
  const found = order.find(fits);
  return found ? hexKey(found.q, found.r) : null;
}

/** Who could come along as a guest: somebody aboard with no post in a squad; story crew and Kindling officers first. */
function guestFor(s: ColonyState, n: number, now: number): string | undefined {
  const free = s.colonists.filter(
    (c) =>
      c.settlementId === null &&
      !c.soldier?.active &&
      !c.building &&
      !onConvoy(c) &&
      !c.onCall &&
      (c.injuredUntil ?? 0) <= now &&
      !s.eden.shuttle.down.includes(c.id),
  );
  const named = free.filter((c: Colonist) => c.named !== undefined || c.kindling !== undefined);
  const pool = named.length > 0 ? named : free;
  if (pool.length === 0) return undefined;
  return callRng(s.seed, n, 'guest').pick(pool).id;
}

/**
 * The archetypes in the order they are tried: the ones met least often first; among equals, one a standing call's lead
 * already names waits behind the others (winning that call brings it), then a seeded order.
 */
function archetypeOrder(s: ColonyState, n: number): ArchetypeDef[] {
  const rng = callRng(s.seed, n, 'kind');
  const seen = s.calls?.seen ?? {};
  // One roll each, in the registry's order, so which ones are open never moves another's roll.
  const promised = new Set((s.calls?.open ?? []).map((c) => c.lead));
  return ARCHETYPES.map((a) => ({
    a,
    seen: seen[a.id] ?? 0,
    held: promised.has(a.id) ? 1 : 0,
    roll: rng.next(),
  }))
    .sort((x, y) => x.seen - y.seen || x.held - y.held || x.roll - y.roll)
    .map((x) => x.a)
    .filter((a) => archetypeOpen(s, a));
}

function payOf(
  s: ColonyState,
  a: ArchetypeDef,
  twist: TwistId,
  n: number,
  hex: string,
  chain: number,
) {
  const rng = callRng(s.seed, n, 'pay');
  const lead = chain > 1 ? CALL_LEAD_PAY : 1;
  const goods = lead * getTwist(twist).pay;
  const out: CallPay = {};
  const roll = (range: readonly [number, number]): number => rng.int(range[0], range[1]);
  if (a.pay.alloys) out.alloys = Math.round(roll(a.pay.alloys) * goods);
  if (a.pay.data) out.data = Math.round(roll(a.pay.data) * goods);
  if (a.pay.salvage) out.salvage = Math.round(roll(a.pay.salvage) * goods);
  if (a.pay.colonists) out.colonists = Math.round(roll(a.pay.colonists) * lead);
  if (a.pay.rareTrait) out.trait = rng.pick(CALL_RARE_TRAITS);
  if (a.pay.detection) out.detection = Math.round(a.pay.detection * lead);
  if (a.pay.signature) out.signature = Math.round(a.pay.signature * lead);
  if (a.pay.stopsStrike) out.stopsStrike = true;
  if (a.pay.gearPercent && rng.chance(a.pay.gearPercent)) out.gear = rng.pick(CALL_GEAR);
  const at = parseHexKey(hex)!;
  const region = s.eden.hexes.find((h) => h.q === at.q && h.r === at.r)?.region;
  if (a.pay.intelRegion && region) out.intelRegion = region;
  if (a.pay.intelHexes) {
    // Elsewhere, where knowing is worth something: sites first, then open ground.
    const order = rng.shuffle(s.eden.hexes).filter((h) => hexKey(h.q, h.r) !== hex);
    order.sort((x, y) => Number(y.feature !== undefined) - Number(x.feature !== undefined));
    out.intel = order.slice(0, a.pay.intelHexes).map((h) => hexKey(h.q, h.r));
  }
  return out;
}

/** At most one modifier, from Act II, never one the twist or the archetype would contradict. */
function modifierOf(
  s: ColonyState,
  a: ArchetypeDef,
  twist: TwistId,
  n: number,
): ModifierId | undefined {
  const rng = callRng(s.seed, n, 'mod');
  if (actOf(s) < 2 || !rng.chance(CALL_MODIFIER_PERCENT)) return undefined;
  const never: ModifierId[] = ['elite', 'hostages', ...getTwist(twist).conflicts];
  if (a.clock) never.push('timed');
  if (a.silent) never.push('timed', 'contested', 'relic', 'ambush_site');
  const pool = MODIFIERS_FOR[a.kind].filter((m) => !never.includes(m));
  return pool.length > 0 ? rng.pick(pool) : undefined;
}

const BIOMES: readonly string[] = [
  ...new Set([...Object.values(BIOME_BY_TERRAIN), AEGIS_SITE_BIOME]),
];

export interface DrawOptions {
  /** A lead: the kind it named, and its place in the chain. */
  archetype?: ArchetypeId;
  chain?: number;
  /** The first call of a pair's hex: this one stands far from it. */
  apart?: string;
}

/** A capture flies from a settlement: with none, no squad could be sent to it. */
const launchable = (s: ColonyState, a: ArchetypeDef): boolean =>
  a.kind !== 'capture' || s.eden.settlements.length > 0;

/** Choose the archetype, twist and hex of call `n`, or null when nothing at all fits the colony today. */
function choose(
  s: ColonyState,
  n: number,
  now: number,
  o: DrawOptions,
): { a: ArchetypeDef; twist: TwistId; hex: string; guestId?: string } | null {
  const order = archetypeOrder(s, n);
  if (o.archetype) {
    const named = getArchetype(o.archetype);
    if (archetypeOpen(s, named)) order.unshift(named);
  }
  const last = s.calls?.last;
  for (const a of order) {
    if (!launchable(s, a)) continue;
    const hex = pickHex(s, a, n, o.apart ?? null);
    if (hex === null) continue;
    for (const twist of callRng(s.seed, n, `twist:${a.id}`).shuffle(a.twists)) {
      if (last && last.archetype === a.id && last.twist === twist) continue;
      if (twist !== 'guest') return { a, twist, hex };
      const guestId = guestFor(s, n, now);
      if (guestId !== undefined) return { a, twist, hex, guestId };
    }
  }
  return null;
}

/** Open the next call, updating the calls' state. Null when nothing fits (the count does not move). */
export function openCall(s: ColonyState, now: number, o: DrawOptions = {}): Call | null {
  const calls = s.calls!;
  const n = calls.count + 1;
  const picked = choose(s, n, now, o);
  if (!picked) return null;
  const { a, twist, hex, guestId } = picked;
  const chain = o.chain ?? 1;
  const rng = callRng(s.seed, n, 'terms');
  const call: Call = {
    id: `call${n}`,
    n,
    archetype: a.id,
    twist,
    line: rng.int(0, a.openKeys.length - 1),
    hex,
    openedAt: now,
    closesAt: now + rng.int(CALL_OPEN[0], CALL_OPEN[1]),
    tier: alertTier(s),
    pay: payOf(s, a, twist, n, hex, chain),
    chain,
  };
  const modifier = modifierOf(s, a, twist, n);
  if (modifier) call.modifier = modifier;
  if (guestId !== undefined) call.guestId = guestId;
  const extra = callRng(s.seed, n, 'twist-terms');
  if (twist === 'false_call') {
    call.trapOdds = extra.pick(TRAP_ODDS);
    call.trap = extra.chance(call.trapOdds);
  }
  if (twist === 'second_wave') {
    call.waveTurn = extra.pick(WAVE_TURNS);
    call.wave = extra.int(0, WAVE_UNITS.length - 1);
  }
  if (twist === 'borrowed_ground') {
    const at = parseHexKey(hex)!;
    const usual = biomeOf(s.eden.hexes.find((h) => h.q === at.q && h.r === at.r));
    call.biome = extra.pick(BIOMES.filter((b) => b !== usual));
  }
  if (a.hex.nearHeld) {
    const at = parseHexKey(hex)!;
    const near = weakestHexes(s).find((w) => hexDistance(parseHexKey(w.hex)!, at) <= 2);
    if (near) call.target = near.hex;
  }
  const lead = callRng(s.seed, n, 'lead');
  if (chain < CALL_CHAIN_MAX && (a.silent || lead.chance(CALL_LEAD_PERCENT))) {
    // It names one of the kinds met least, so a chain brings something new where it can.
    const promised = new Set(calls.open.map((x) => x.lead));
    const open = ARCHETYPES.filter((x) => x.id !== a.id && archetypeOpen(s, x));
    const unspoken = open.filter((x) => !promised.has(x.id));
    const others = unspoken.length > 0 ? unspoken : open;
    const least = Math.min(...others.map((x) => calls.seen[x.id] ?? 0));
    const kinds = others.filter((x) => (calls.seen[x.id] ?? 0) === least);
    if (kinds.length > 0) call.lead = lead.pick(kinds).id;
  }
  if (a.survivors !== undefined && calls.gone > 0) {
    call.theirs = true;
    call.pay.colonists = (call.pay.colonists ?? 0) + 1;
    calls.gone--;
  }
  calls.count = n;
  calls.last = { archetype: a.id, twist };
  calls.seen[a.id] = (calls.seen[a.id] ?? 0) + 1;
  calls.open.push(call);
  return call;
}
