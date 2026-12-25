/**
 * Spikes (bible: the Spikes table, "Signal link"): Detection added at once, counted from Act II and doubled while a Pale
 * sweep passes. A spike of 2 or more in a region with an Aegis Foundry or an active Vigil also riles the Aegis there: its
 * attacks and lances are one tier higher for 24 hours (never past the act's cap; the cadence does not change).
 */
import {
  MISSION_SPIKE,
  OVERWHELMING_FACTOR,
  RILED_MIN_SPIKE,
  RILED_MINUTES,
  SILENT_NOTICE_PERCENT,
  SILENT_NOTICE_SUPPRESSED_PERCENT,
  SPIKES,
  SUPPRESSOR_ID,
  SWEEP_SPIKE_FACTOR,
} from '../../data/signal/balance';
import type {
  ColonyEvent,
  ColonyState,
  Mission,
  MissionKind,
  RegionId,
  SpikeSource,
} from '../colony/types';
import { hexKey, parseHexKey } from '../eden/hex';
import { Rng, seedFromString } from '../rng';
import { sweeping } from './sweeps';
import { factorsOf } from '../ground/effects';
import { detectionCap, ensureSignal, signalOn } from './state';

/** What a spike source adds, from the bible's table; a breakthrough's is the research balance's (passed in). */
export const spikeOf = (source: Exclude<SpikeSource, MissionKind | 'breakthrough'>): number =>
  SPIKES[source];

/** The region a hex key lies in, or undefined for a hex off the board. */
export function regionOfHex(s: Pick<ColonyState, 'eden'>, hex: string): RegionId | undefined {
  const at = parseHexKey(hex);
  if (!at) return undefined;
  const key = hexKey(at.q, at.r);
  return s.eden.hexes.find((h) => hexKey(h.q, h.r) === key)?.region;
}

/** Has the Aegis something to be angry with in this region: a Foundry on the map or an active Vigil overhead. */
export function aegisHolds(s: Pick<ColonyState, 'eden' | 'vault'>, region: RegionId): boolean {
  return (
    s.vault.vigils.some((v) => v.active && v.region === region) ||
    s.eden.hexes.some((h) => h.region === region && h.feature === 'foundry')
  );
}

/**
 * Add `amount` to Detection at once. Returns the Detection actually added (0 in Act I, where nothing counts, and at the
 * act's cap). `region` is where the noise was made, if it was made on Eden.
 */
export function addSpike(
  s: ColonyState,
  source: SpikeSource,
  amount: number,
  now: number,
  events: ColonyEvent[],
  region?: RegionId,
  /** `flat`: a story choice costs exactly what its card says, sweep or no sweep. */
  opts: { flat?: boolean } = {},
): number {
  if (!signalOn(s) || amount <= 0) return 0;
  const g = ensureSignal(s, now);
  if (!g) return 0;
  const doubled = opts.flat !== true && sweeping(s, now);
  const asked = amount * (doubled ? SWEEP_SPIKE_FACTOR : 1);
  const before = g.detection;
  g.detection = Math.min(detectionCap(s), before + asked);
  events.push({
    type: 'signal_spike',
    minute: now,
    source,
    amount: asked,
    added: g.detection - before,
    detection: g.detection,
    doubled,
  });
  if (region !== undefined && amount >= RILED_MIN_SPIKE && aegisHolds(s, region)) {
    g.boosts[region] = now + RILED_MINUTES;
    events.push({ type: 'aegis_riled', minute: now, region, until: now + RILED_MINUTES });
  }
  return g.detection - before;
}

/** The Aegis's tier for an attack or a lance in `region` at `now`: one higher while the region is riled, within `cap`. */
export function riledTier(
  s: Pick<ColonyState, 'aegis' | 'signal'>,
  tier: number,
  region: RegionId | undefined,
  now: number,
  cap: number,
): number {
  if (!signalOn(s) || region === undefined) return tier;
  const until = s.signal?.boosts[region];
  return until !== undefined && now < until ? Math.min(cap, tier + 1) : tier;
}

/** How many of these soldiers carry a Suppressor (the briefing's note reads it before the squad is sent). */
export function suppressorCarriers(
  s: Pick<ColonyState, 'colonists'>,
  soldierIds: string[],
): number {
  return soldierIds.filter((id) =>
    s.colonists.find((c) => c.id === id)?.soldier?.attachments?.includes(SUPPRESSOR_ID),
  ).length;
}

/**
 * The chance (percent) a Silent squad is noticed on landing: halved when every soldier carries a Suppressor, and `stealth`
 * points lower under cover of a modifier (Night).
 */
export function silentNoticeChance(
  s: Pick<ColonyState, 'colonists'>,
  soldierIds: string[],
  stealth = 0,
): number {
  const all = soldierIds.length > 0 && suppressorCarriers(s, soldierIds) === soldierIds.length;
  return Math.max(0, (all ? SILENT_NOTICE_SUPPRESSED_PERCENT : SILENT_NOTICE_PERCENT) - stealth);
}

/**
 * Do Silent and Overwhelming force mean anything for this mission? Only where the mission spikes at all (a scout, a Kindling
 * recovery or a pickup makes no noise to hide or to multiply), and only when the squad's work is auto-resolved: a battle
 * the player fights by hand is not shaped by the doctrine (its +15% is a roll modifier), so neither is its spike.
 */
export const signalDoctrineFits = (kind: Mission['kind'], mode: Mission['mode']): boolean =>
  (MISSION_SPIKE[kind] ?? 0) > 0 && mode === 'auto';

/** The Detection a mission of this kind and doctrine adds on landing (0 for a Silent one that was not noticed). */
export function missionSpike(kind: Mission['kind'], doctrine: Mission['doctrine']): number {
  const base = MISSION_SPIKE[kind] ?? 0;
  if (doctrine === 'silent') return 0;
  return doctrine === 'overwhelming' ? base * OVERWHELMING_FACTOR : base;
}

/** The chance that a Silent squad nobody is steering is noticed: the mission then becomes Standard. */
function noticeRoll(s: ColonyState, m: Mission, now: number, events: ColonyEvent[]): boolean {
  // A Silent-only call can be noticed even where its mission makes no noise (M4k).
  if (m.doctrine !== 'silent' || ((MISSION_SPIKE[m.kind] ?? 0) === 0 && m.silentCall !== true)) {
    return false;
  }
  const pct = silentNoticeChance(s, m.soldierIds, factorsOf(m).stealth);
  // Seeded as the mission's roll is, so it cannot be rerolled either.
  if (!new Rng(seedFromString(`${s.seed}:noticed:${m.battleSeed}`)).chance(pct)) return false;
  m.doctrine = 'standard';
  m.noticed = true;
  events.push({ type: 'signal_noticed', minute: now, missionId: m.id });
  return true;
}

/**
 * A by-hand Silent-only call whose battle is left to resolve itself: the roll that landing held back is made now, with
 * its spike if the squad is noticed. A save that rolled at landing has no Silent doctrine left to roll for, or draws the
 * same seed again.
 */
export function missionUnattended(
  s: ColonyState,
  m: Mission,
  now: number,
  events: ColonyEvent[],
): void {
  if (!signalOn(s) || m.signalLaunch !== true || m.silentCall !== true || m.mode !== 'manual') {
    return;
  }
  if (!noticeRoll(s, m, now, events)) return;
  const amount = missionSpike(m.kind, m.doctrine);
  if (amount > 0) {
    addSpike(s, m.kind as SpikeSource, amount, now, events, regionOfHex(s, m.hex));
  }
}

/**
 * The squad has landed: a Silent one may be noticed (20%, or 10% when every soldier carries a Suppressor), which makes the
 * mission Standard, spike and all; then the doctrine's spike is added. Seeded by the mission, so it is the same however
 * the time is simulated.
 */
export function missionLanded(
  s: ColonyState,
  m: Mission,
  now: number,
  events: ColonyEvent[],
): void {
  // A squad sent out in Act I makes no noise that counts, even if it lands in Act II (nothing done in Act I counts).
  if (!signalOn(s) || m.signalLaunch !== true) return;
  // A Silent-only call fought by hand is judged by what the squad does there, so nothing is rolled for it.
  if (!(m.silentCall === true && m.mode === 'manual')) noticeRoll(s, m, now, events);
  const amount = missionSpike(m.kind, m.doctrine);
  if (amount > 0) {
    addSpike(s, m.kind as SpikeSource, amount, now, events, regionOfHex(s, m.hex));
  }
  // A Cinder drop is a noise of its own (M4e): the pods come down through the Aegis's sky.
  if (m.drop === true) {
    addSpike(s, 'cinder_drop', SPIKES.cinder_drop, now, events, regionOfHex(s, m.hex));
  }
}
