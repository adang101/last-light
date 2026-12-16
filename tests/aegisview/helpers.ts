/** Shared setup for the Aegis screen tests: a founded colony with soldiers and a strike laid by hand. */
import { simulate } from '../../src/shared/colony/sim';
import type { Attack, ColonyEvent, ColonyState } from '../../src/shared/colony';
import { defendersAt, hexGarrison } from '../../src/shared/aegis';
import { ownerOf } from '../../src/shared/eden/rules';
import { RING1, must } from '../eden/helpers';
import { baseWithSquad } from '../missions/helpers';

export { must, RING1 };

/** A founded colony with five enlisted soldiers (not stationed). */
export function garrisoned(seed = 4): { s: ColonyState; ids: string[]; base: string; hex: string } {
  const { s, ids, base } = baseWithSquad(seed, 0);
  return { s, ids, base, hex: RING1[0] as string };
}

/** Lay an attack on a hex of the state (test setup), in any status. */
export function strike(s: ColonyState, hex: string, patch: Partial<Attack> = {}): Attack {
  const owner = ownerOf(s.eden, ...(hex.split(',').map(Number) as [number, number]));
  const defenders = owner ? defendersAt(s, owner.id, s.minute) : [];
  const a: Attack = {
    id: `a${s.nextId++}`,
    status: 'warning',
    tier: 2,
    hex,
    dueAt: s.minute,
    landAt: s.minute + 40,
    choice: 'none',
    soldierIds: defenders.map((c) => c.id),
    garrison: hexGarrison(s, hex, s.minute, undefined, defenders).total,
    garrisonSize: 6,
    battleSeed: 777,
    contactAt: null,
    openedAt: null,
    ...patch,
  };
  s.aegis.attacks.push(a);
  return a;
}

/** Simulate to a minute with the player here (so the Aegis counts the minutes). */
export function run(s: ColonyState, minute: number): { state: ColonyState; events: ColonyEvent[] } {
  const r = simulate({ ...s, aegis: { ...s.aegis, lastSeen: minute } }, minute);
  return { state: r.state, events: r.events };
}

/** Station soldiers and let them walk out (the 60 minutes it takes are over), so they count at once. */
export function post(s: ColonyState, base: string, ids: string[]): ColonyState {
  const posted = must(s, { type: 'station', settlementId: base, soldierIds: ids });
  for (const c of posted.colonists) if (ids.includes(c.id)) delete c.soldier!.arrivesAt;
  return posted;
}
