/** Applying an event choice's effects (pure; callers pass their own copy of the state). */
import type { EventChoice, EventEffect } from '../../data/campaign/events';
import { TRUST_PER_EVENT_POINT } from '../../data/campaign/trust';
import { MORALE_MAX } from '../../data/colony/balance';
import { autoAssignColonists } from '../colony/autoassign';
import { generateColonists } from '../colony/colonists';
import { storageCap } from '../colony/core';
import type { ColonyEvent, ColonyState } from '../colony/types';
import { hexDistance, hexKey, neighbours, parseHexKey } from '../eden/hex';
import { edenIndex } from '../eden/rules';
import { promotedRank } from '../missions/squad';
import { Rng, seedFromString } from '../rng';
import { nextColonistNo } from './people';
import { addFlag } from './state';
import { moveTrust } from './trust';

/** Can the ship pay what the choice costs? */
export function canAfford(s: ColonyState, choice: EventChoice): boolean {
  return choice.effects.every(
    (e) => e.kind !== 'resource' || e.amount >= 0 || s.resources[e.resource] >= -e.amount,
  );
}

/** Reveal the fogged hexes that touch the revealed map, nearest the landing first. */
function reveal(s: ColonyState, count: number): void {
  const index = edenIndex(s.eden);
  const landing = parseHexKey(s.eden.landing) ?? { q: 0, r: 0 };
  const edge = s.eden.hexes
    .filter(
      (h) =>
        !h.revealed && neighbours(h).some((n) => index.get(hexKey(n.q, n.r))?.revealed === true),
    )
    .sort(
      (a, b) =>
        hexDistance(a, landing) - hexDistance(b, landing) ||
        (hexKey(a.q, a.r) < hexKey(b.q, b.r) ? -1 : 1),
    );
  for (const h of edge.slice(0, count)) h.revealed = true;
}

function applyOne(
  s: ColonyState,
  e: EventEffect,
  id: string,
  now: number,
  events: ColonyEvent[],
): void {
  switch (e.kind) {
    case 'resource': {
      const cap = storageCap(s.rooms, e.resource);
      const next = s.resources[e.resource] + e.amount;
      s.resources[e.resource] =
        e.amount >= 0 ? Math.max(s.resources[e.resource], Math.min(cap, next)) : Math.max(0, next);
      break;
    }
    case 'morale':
      for (const c of s.colonists)
        c.morale = Math.max(0, Math.min(MORALE_MAX, c.morale + e.amount));
      break;
    case 'xp':
      for (const c of s.colonists) {
        if (!c.soldier?.active) continue;
        c.soldier.xp += e.amount;
        c.soldier.rank = promotedRank(c.soldier.rank, c.soldier.xp);
      }
      break;
    case 'colonists': {
      const rng = new Rng(seedFromString(`${s.seed}:eventfolk:${id}`));
      const fresh = generateColonists(rng, e.count, nextColonistNo(s));
      s.colonists.push(...fresh);
      autoAssignColonists(s, new Set(fresh.map((c) => c.id)));
      break;
    }
    case 'reveal':
      reveal(s, e.count);
      break;
    case 'trust':
      moveTrust(s, e.who, e.amount * TRUST_PER_EVENT_POINT, 'event', now, events);
      break;
    case 'flag':
      addFlag(s.campaign, e.id);
      break;
    case 'heal': {
      const healed = new Set<string>();
      for (const c of s.colonists) {
        if ((c.injuredUntil ?? 0) > now && c.settlementId === null && !c.soldier?.missionId) {
          delete c.injuredUntil;
          healed.add(c.id);
        }
      }
      if (healed.size > 0) autoAssignColonists(s, healed);
      break;
    }
  }
}

export function applyEffects(
  s: ColonyState,
  choice: EventChoice,
  eventId: string,
  now: number,
  events: ColonyEvent[] = [],
): void {
  for (const e of choice.effects) applyOne(s, e, eventId, now, events);
}
