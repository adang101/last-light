/**
 * Split invariance for the M4c rules (bible: one simulation, however the minutes are cut up): boardings (launch, fight,
 * spread, death), arming and Covering fire give the same state and the same events whether run in one jump or in pieces.
 */
import { describe, expect, it } from 'vitest';
import { markSeen } from '../../src/shared/aegis/online';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { launchBoarding } from '../../src/shared/vault';
import { Rng } from '../../src/shared/rng';
import { scenario, addDefense } from './scenarios';

const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x));

function pieces(
  s: ColonyState,
  span: number,
  seed: number,
): { state: ColonyState; events: ColonyEvent[] } {
  const rng = new Rng(seed);
  let t = s;
  let left = span;
  const events: ColonyEvent[] = [];
  while (left > 0) {
    const step = Math.min(left, rng.int(1, 37));
    const r = simulate(t, t.minute + step);
    t = r.state;
    events.push(...r.events);
    left -= step;
  }
  return { state: t, events };
}

function check(s: ColonyState, span: number, seeds: number[]): void {
  const once = simulate(s, s.minute + span);
  for (const seed of seeds) {
    const split = pieces(s, span, seed);
    expect(plain(split.state)).toEqual(plain(once.state));
    expect(plain(split.events)).toEqual(plain(once.events));
  }
}

function boarded(seed: number, act: 1 | 2 = 2): ColonyState {
  const s = scenario({ seed, act, tier: 2, vigils: ['v1', 'v2'], chapter: 8 });
  addDefense(s);
  markSeen(s, s.minute);
  for (let k = 0; k < 60; k++) {
    if (launchBoarding(s, `inv${seed}-${k}`, 2, s.minute, [])) break;
  }
  return s;
}

describe('split invariance (M4c)', () => {
  it('boardings: fought, spreading and lethal', () => {
    for (const seed of [1, 2, 3]) {
      const s = boarded(seed);
      expect(s.vault.incidents.some((i) => i.kind === 'boarding')).toBe(true);
      check(s, 29, [seed, seed + 10]);
    }
  }, 60_000);

  it('boardings left alone while the player is away, over days', () => {
    const s = boarded(4);
    s.aegis.lastSeen = s.minute - 100;
    s.colonists.forEach((c) => (c.roomId = null));
    check(s, 3 * 1440, [1]);
  }, 60_000);

  it('arming: pinned crew change who is armed, not the order of events', () => {
    const s = boarded(5);
    const pins = s.colonists.slice(8, 12).map((c) => c.id);
    const armed = applyAction(s, { type: 'armCrew', colonistIds: pins }, s.minute);
    expect(armed.ok).toBe(true);
    check(armed.state, 29, [3, 4, 5]);
  }, 60_000);

  it('Covering fire: the run and the 30 minutes after it', () => {
    const s = boarded(6);
    s.vault.incidents = [];
    const r = applyAction(s, { type: 'runOrder', order: 'covering' }, s.minute);
    expect(r.ok).toBe(true);
    const t = r.state;
    const span = t.eden.shuttle.nextRun - t.minute + 40;
    t.aegis.lastSeen = t.minute + span; // here for the whole span
    check(t, span, [7, 8]);
    const out = simulate(t, t.minute + span);
    expect(out.events.some((e) => e.type === 'covering_fire')).toBe(true);
  }, 60_000);
});
