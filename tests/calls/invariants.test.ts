/** Calls (M4k): split invariance, nobody and nothing lost offline, and old saves. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { buildColonyReport } from '../../src/shared/colony/report';
import { openCall } from '../../src/shared/calls/draw';
import { newCalls } from '../../src/shared/calls/state';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState, deserializeColony, serializeColony } from '../../src/shared/colony/state';
import { dropUnknownActions, parseSyncRequest } from '../../src/shared/colony/sync';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { heldKeys } from '../../src/shared/eden/rules';
import { Rng } from '../../src/shared/rng';
import { colony, launchCall, must, rawFixture, run, squad, withCall } from './helpers';

const DAY = 1440;

/** The same span in one jump and in many uneven steps. */
function both(s: ColonyState, minutes: number, seed: number) {
  const to = s.minute + minutes;
  const jump = simulate(cloneState(s), to);
  const rng = new Rng(seed);
  let state = cloneState(s);
  const events: ColonyEvent[] = [];
  while (state.minute < to) {
    const r = simulate(state, Math.min(to, state.minute + rng.int(1, 137)));
    state = r.state;
    events.push(...r.events);
  }
  return { jump, split: { state, events } };
}

const calls = (events: ColonyEvent[]) =>
  events.filter((e) => e.type === 'call_opened' || e.type === 'call_closed');

describe('split invariance', () => {
  it('draws, expires and pays out the same in one jump as in many steps', () => {
    let opened = 0;
    let closed = 0;
    for (const seed of [2, 5, 9]) {
      const s = colony('done');
      s.seed = seed;
      s.calls = { ...newCalls(), nextAt: s.minute + 45 };
      const { jump, split } = both(s, 5 * DAY, seed);
      expect(serializeColony(split.state)).toBe(serializeColony(jump.state));
      expect(calls(split.events)).toEqual(calls(jump.events));
      opened += jump.events.filter((e) => e.type === 'call_opened').length;
      closed += jump.events.filter((e) => e.type === 'call_closed').length;
    }
    expect(opened).toBeGreaterThan(0);
    expect(closed).toBeGreaterThan(0);
  }, 60_000);

  it('the same with a squad on a call, a relief strike coming and effects running out', () => {
    const { s, call } = withCall('act2', 'garrison_relief', 'second_wave');
    const out = must(s, launchCall(s, call, squad(s, { rank: 'corporal', weapon: 1, armor: 1 })));
    out.calls!.effects.push(
      { kind: 'signature', amount: 2, until: out.minute + 700 },
      { kind: 'footprint', amount: 2, until: out.minute + 900 },
    );
    const { jump, split } = both(out, 3 * DAY, 4);
    expect(serializeColony(split.state)).toBe(serializeColony(jump.state));
    expect(jump.state.calls!.effects).toHaveLength(0);
  }, 60_000);
});

describe('offline', () => {
  it('costs nobody their life and no held land, however many calls close unanswered', () => {
    for (const seed of [1, 2, 3, 4]) {
      let s = colony('done');
      s.seed = seed;
      s.calls = { ...newCalls(), nextAt: s.minute + 60 };
      const people = s.colonists.length;
      const held = [...heldKeys(s.eden)].sort();
      const rooms = s.rooms.map((r) => r.id);
      let lapsed = 0;
      for (let i = 0; i < 12; i++) {
        const r = simulate(s, s.minute + 9 * 60);
        s = r.state;
        lapsed += r.events.filter((e) => e.type === 'call_closed' && e.away).length;
      }
      expect(lapsed).toBeGreaterThan(0);
      expect(s.colonists.length).toBeGreaterThanOrEqual(people);
      for (const k of held) expect(heldKeys(s.eden).has(k), k).toBe(true);
      expect(s.rooms.map((r) => r.id)).toEqual(expect.arrayContaining(rooms));
    }
  }, 60_000);
});

describe('calls nobody saw, and calls nobody could take', () => {
  const stands = (s: ColonyState) => ({
    effects: s.calls!.effects,
    strikeBoost: s.calls!.strikeBoost,
    gone: s.calls!.gone,
    attacks: s.aegis.attacks.length,
  });
  const nothing = { effects: [], strikeBoost: 0, gone: 0, attacks: 0 };

  it('cost nothing: one that opened and closed between two visits, the first of them too', () => {
    let paired = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = colony('done');
      s.seed = seed;
      // The first call of all opens after the player has left, and closes before they are back.
      s.calls = { ...newCalls(), nextAt: s.minute + 60 };
      s.aegis.nextAt = s.minute + 30 * 24 * 60;
      const opened = simulate(s, s.minute + 61).state;
      opened.calls!.nextAt = s.minute + 30 * 24 * 60;
      if (opened.calls!.open.length === 2) paired++;
      const r = simulate(opened, opened.minute + 37 * 60);
      const closed = r.events.filter((e) => e.type === 'call_closed');
      expect(closed.length, `seed ${seed}`).toBe(opened.calls!.open.length);
      expect(stands(r.state), `seed ${seed}`).toEqual(nothing);
      // And the report, which would name a price, passes over it.
      const report = buildColonyReport(s, r.state, [
        ...simulate(s, s.minute + 61).events,
        ...r.events,
      ]);
      expect(report.entries.filter((e) => e.kind === 'call')).toHaveLength(0);
    }
    expect(paired).toBeGreaterThan(0);
  }, 60_000);

  it('cost half once seen and left: the control', () => {
    const { s, call } = withCall('act2', 'supply_column', 'scattered');
    const r = simulate(s, call.closesAt + 1);
    expect(r.state.calls!.strikeBoost).toBeCloseTo(0.05);
  });

  it('are not drawn where no squad could be launched at them', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = colony('act1');
      s.seed = seed;
      s.campaign.chapter = 4;
      s.calls = newCalls();
      s.eden.settlements = [];
      expect(openCall(s, s.minute, { archetype: 'precursor_cache' })?.archetype).not.toBe(
        'precursor_cache',
      );
    }
    const few = colony('act2');
    let kept = 0;
    for (const c of few.colonists) if (c.soldier?.active && ++kept > 3) c.soldier.active = false;
    few.calls = { ...newCalls(), nextAt: few.minute };
    expect(simulate(few, few.minute + 24 * 60).state.calls!.open).toHaveLength(0);
  }, 60_000);
});

describe('old saves (version 13)', () => {
  it('a story colony of any chapter or act starts with no calls, and draws them from then on', () => {
    expect(COLONY_VERSION).toBe(16);
    for (const stage of ['act1', 'act2', 'done'] as const) {
      const raw = JSON.parse(rawFixture(stage)) as ColonyState;
      expect(raw.version).toBe(12);
      const s = deserializeColony(rawFixture(stage));
      expect(s.version).toBe(COLONY_VERSION);
      expect(s.calls).toBeUndefined();
      // v15 adds only the count of forward sections open (none), v16 the hangars' craft (none, two wrecks)
      const kindlings = [1, 2].map((no) => ({ no, status: 'wreck', post: 'stood_down', pilot: null, until: 0 })); // prettier-ignore
      expect({ ...s, version: 12 }).toEqual({
        ...raw,
        sectionsOpen: 0,
        hangar: { craft: [], kindlings },
      });
      const played = colony(stage);
      const out = run(played, played.minute + 2 * DAY);
      expect(out.events.filter((e) => e.type === 'call_opened').length, stage).toBeGreaterThan(0);
    }
  });

  it('a sandbox colony never gets them', () => {
    const file = new URL('../campaign/fixtures/v11-sandbox.json', import.meta.url);
    let s = deserializeColony(readFileSync(file, 'utf8'));
    expect(s.calls).toBeUndefined();
    s = run(s, s.minute + 4 * DAY).s;
    expect(s.calls).toBeUndefined();
  }, 60_000);
});

describe('sync', () => {
  const request = (action: unknown) => ({
    slot: 0,
    op: 'actions',
    baseSeq: 0,
    actions: [{ seq: 1, minute: 1, action }],
  });
  const launch = {
    type: 'launchMission',
    kind: 'gather',
    hex: '1,0',
    soldierIds: ['c1'],
    mode: 'auto',
    callId: 'call1',
  };

  it('takes the new actions and refuses bad shapes', () => {
    expect(() => parseSyncRequest(request({ type: 'letGoCall', callId: 'call1' }))).not.toThrow();
    expect(() => parseSyncRequest(request(launch))).not.toThrow();
    for (const bad of [
      { type: 'letGoCall' },
      { type: 'letGoCall', callId: 7 },
      { ...launch, callId: 7 },
      { ...launch, callId: '' },
    ]) {
      expect(() => parseSyncRequest(request(bad)), JSON.stringify(bad)).toThrow('bad action');
    }
    const queued = [{ seq: 1, minute: 1, action: { type: 'letGoCall', callId: 'call2' } }];
    expect(dropUnknownActions(queued as never)).toHaveLength(1);
  });
});
