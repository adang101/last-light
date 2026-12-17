/**
 * Precursor salvage (M4a): the stocked resource (cap 300) and where it comes from. Its sources are rolled or counted
 * from the minute, the campaign seed and the hex, never from a stream that depends on how time was split, so one jump
 * equals any split. Mission loot and boarding parties are added where those happen (`missions/resolve.ts`).
 */
import {
  DIG_SITE_SALVAGE,
  DIG_SITE_SALVAGE_CHANCE,
  SALVAGE_CAP,
  TURRET_SALVAGE,
  VAULT_SALVAGE_PER_HOUR,
} from '../../data/colony/balance';
import type { ColonyEvent, ColonyState, SalvageSource } from '../colony/types';
import { hexKey } from '../eden/hex';
import { Rng, seedFromString } from '../rng';

const HOUR = 60;

/** Add salvage to the ship's stock up to the cap. Returns what was actually added. */
export function addSalvage(
  s: Pick<ColonyState, 'resources'>,
  amount: number,
  events?: ColonyEvent[],
  info?: { source: SalvageSource; minute: number; hex?: string },
): number {
  const room = Math.max(0, SALVAGE_CAP - s.resources.salvage);
  const added = Math.min(Math.max(0, Math.floor(amount)), room);
  s.resources.salvage += added;
  if (added > 0 && events && info) {
    events.push({
      type: 'salvage_found',
      minute: info.minute,
      source: info.source,
      amount: added,
      ...(info.hex !== undefined ? { hex: info.hex } : {}),
    });
  }
  return added;
}

/** Does a crewed Dig Site find salvage in the hour that ends at `minute`? Seeded by the hex and the hour. */
export function digSiteFinds(seed: number, hex: string, minute: number): boolean {
  return new Rng(seedFromString(`${seed}:salvage:${hex}:${Math.floor(minute / HOUR)}`)).chance(
    DIG_SITE_SALVAGE_CHANCE,
  );
}

/**
 * The hourly sources, run at the end of each hour (minute a multiple of 60): each crewed Dig Site has a 20% chance of
 * 5 salvage, and each held Fabrication vault (a `vault` feature on land a settlement holds) gives 10. `crewed` is the
 * set of crewed hex keys of every settlement, worked out by Eden's step.
 */
export function stepSalvage(
  s: ColonyState,
  now: number,
  events: ColonyEvent[],
  crewed: ReadonlySet<string>,
): void {
  if (now % HOUR !== 0) return;
  const held = new Set<string>();
  for (const st of s.eden.settlements) for (const k of st.held) held.add(k);
  for (const h of s.eden.hexes) {
    const key = hexKey(h.q, h.r);
    if (h.improvement === 'dig_site' && crewed.has(key) && h.contested === undefined) {
      if (digSiteFinds(s.seed, key, now)) {
        addSalvage(s, DIG_SITE_SALVAGE, events, { source: 'dig_site', minute: now, hex: key });
      }
    } else if (h.feature === 'vault' && held.has(key) && h.contested === undefined) {
      addSalvage(s, VAULT_SALVAGE_PER_HOUR, events, { source: 'vault', minute: now, hex: key });
    }
  }
}

/** The shuttle's Tail turret brings down a drone on an intercepted run: 5 salvage. */
export const turretSalvage = (): number => TURRET_SALVAGE;
