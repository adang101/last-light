/** Calls (M4k): the registry, what may be drawn when and where, and that nothing rerolls a call. */
import { describe, expect, it } from 'vitest';
import {
  ARCHETYPES,
  CALL_GAP,
  CALL_HEX_RANGE,
  CALL_MAX_OPEN,
  CALL_OPEN,
  CALL_PAIR_DISTANCE,
  CALL_UNTOUCHED,
  getArchetype,
  getTwist,
  TWISTS,
} from '../../src/data/calls';
import { hasKey, t } from '../../src/i18n';
import { markSeen } from '../../src/shared/aegis/online';
import { callsBlocked, callsPossible, openCall } from '../../src/shared/calls/draw';
import { newCalls } from '../../src/shared/calls/state';
import { closeCall } from '../../src/shared/calls/step';
import { createColony, deserializeColony, serializeColony } from '../../src/shared/colony/state';
import { simulate } from '../../src/shared/colony/sim';
import type { Call, ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { hexDistance, hexKey, parseHexKey } from '../../src/shared/eden/hex';
import { heldKeys } from '../../src/shared/eden/rules';
import { alertTier } from '../../src/shared/missions/alert';
import { colony, launchCall, must, run, squad, STAGE_GEAR } from './helpers';
import type { Stage } from './helpers';

const DAY = 1440;

describe('the registry', () => {
  it('gives every archetype a kind, a hex rule, a reward, a consequence, twists and text', () => {
    expect(ARCHETYPES).toHaveLength(10);
    expect(new Set(ARCHETYPES.map((a) => a.id)).size).toBe(10);
    for (const a of ARCHETYPES) {
      expect(['scout', 'gather', 'capture', 'assault', 'sabotage', 'recovery']).toContain(a.kind);
      expect(a.hex).toBeDefined();
      expect(Object.keys(a.pay).length, a.id).toBeGreaterThan(0);
      expect(a.cost.id, a.id).toBeTruthy();
      expect(a.pods.length, a.id).toBeGreaterThan(0);
      expect(a.twists.length, a.id).toBeGreaterThanOrEqual(3);
      for (const id of a.twists) expect(getTwist(id), `${a.id} ${id}`).toBeDefined();
      const keys = [a.nameKey, ...a.openKeys, a.payKey, a.costKey];
      if (a.objectiveKey) keys.push(a.objectiveKey);
      for (const k of keys) expect(hasKey(k), k).toBe(true);
      // Three different ways of saying it.
      expect(new Set(a.openKeys.map((k) => t(k))).size, a.id).toBe(3);
    }
    expect(TWISTS).toHaveLength(9);
    for (const tw of TWISTS) {
      expect(hasKey(tw.nameKey) && hasKey(tw.descKey), tw.id).toBe(true);
      expect(
        ARCHETYPES.some((a) => a.twists.includes(tw.id)),
        tw.id,
      ).toBe(true);
    }
    for (const r of ['won', 'partial', 'failed', 'failed_away', 'let_go', 'let_go_away']) {
      expect(hasKey(`call.result.${r}`), r).toBe(true);
    }
  });
});

/** Draw one call (or pair) after another by letting each lapse, and collect them. */
function sequence(stage: Stage, seed: number, draws: number): { s: ColonyState; calls: Call[] } {
  let s = colony(stage);
  s.seed = seed;
  const calls: Call[] = [];
  const seen = new Set<string>();
  for (let i = 0; calls.length < draws && i < 40 * draws; i++) {
    // The player is here, so nothing lapses at half strength and nothing waits for their return.
    s = simulate(markSeen(s, s.minute), s.minute + 6 * 60).state;
    for (const c of s.calls?.open ?? []) {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        calls.push(c);
      }
    }
    s.aegis.attacks = [];
  }
  return { s, calls };
}

describe('when and where', () => {
  it('stands every call on free ground within reach, with its terms fixed and legal', () => {
    let pairs = 0;
    let modifiers = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = colony(seed % 2 === 0 ? 'act2' : 'done');
      s.seed = seed;
      s.calls = newCalls();
      const first = openCall(s, s.minute)!;
      const second = openCall(s, s.minute, { apart: first.hex });
      const bases = s.eden.settlements;
      for (const c of [first, ...(second ? [second] : [])]) {
        const a = getArchetype(c.archetype);
        const at = parseHexKey(c.hex)!;
        const h = s.eden.hexes.find((x) => hexKey(x.q, x.r) === c.hex)!;
        expect(h.feature, `${seed} ${a.id}`).toBeUndefined();
        expect(h.improvement).toBeUndefined();
        expect(heldKeys(s.eden).has(c.hex)).toBe(false);
        expect(Object.values(s.campaign.sites)).not.toContain(c.hex);
        const wrecks = s.kindlings.wing.flatMap((k) => [k.hex, k.site]);
        expect(wrecks).not.toContain(c.hex);
        if (a.hex.nearHeld) {
          const near = [...heldKeys(s.eden)].some((k) => hexDistance(parseHexKey(k)!, at) <= 2);
          expect(near).toBe(true);
          expect(c.target !== undefined && heldKeys(s.eden).has(c.target)).toBe(true);
        } else {
          const d = Math.min(...bases.map((b) => hexDistance(b, at)));
          expect(d).toBeGreaterThanOrEqual(CALL_HEX_RANGE[0]);
          if (!a.hex.region) expect(d).toBeLessThanOrEqual(CALL_HEX_RANGE[1]);
        }
        if (a.hex.terrain) expect(a.hex.terrain).toContain(h.terrain);
        if (a.hex.region) expect(h.region).toBe(a.hex.region);
        expect(c.closesAt - c.openedAt).toBeGreaterThanOrEqual(CALL_OPEN[0]);
        expect(c.closesAt - c.openedAt).toBeLessThanOrEqual(CALL_OPEN[1]);
        expect(c.tier).toBe(alertTier(s));
        expect(a.twists).toContain(c.twist);
        if (c.modifier) {
          modifiers++;
          expect(getTwist(c.twist).conflicts).not.toContain(c.modifier);
          expect(['elite', 'hostages']).not.toContain(c.modifier);
          if (a.clock) expect(c.modifier).not.toBe('timed');
        }
      }
      if (second) {
        pairs++;
        expect(
          hexDistance(parseHexKey(first.hex)!, parseHexKey(second.hex)!),
        ).toBeGreaterThanOrEqual(CALL_PAIR_DISTANCE);
      }
    }
    expect(pairs).toBeGreaterThan(20);
    expect(modifiers).toBeGreaterThan(10);
  });

  it('keeps each chapter to its own archetypes, and gives a sandbox and chapter 2 none', () => {
    const kinds = (chapter: number, act = 1): Set<string> => {
      const out = new Set<string>();
      for (let seed = 1; seed <= 60; seed++) {
        const s = colony('act1');
        s.seed = seed;
        s.campaign.chapter = chapter;
        s.campaign.act = act;
        s.calls = newCalls();
        const c = openCall(s, s.minute);
        if (c) out.add(c.archetype);
      }
      return out;
    };
    expect([...kinds(3)].sort()).toEqual(['downed_drone', 'pod_beacon', 'supply_column']);
    expect([...kinds(4)].sort()).toEqual([
      'downed_drone',
      'pod_beacon',
      'precursor_cache',
      'supply_column',
    ]);

    const early = colony('act1');
    early.campaign.chapter = 2;
    expect(callsPossible(early)).toBe(false);
    early.campaign.chapter = 3;
    expect(callsPossible(early)).toBe(true);

    const sandbox = colony('act1');
    sandbox.campaign.mode = 'sandbox';
    delete sandbox.calls;
    const out = run(sandbox, sandbox.minute + 6 * DAY);
    expect(out.events.filter((e) => e.type === 'call_opened')).toHaveLength(0);
    expect(out.s.calls).toBeUndefined();
    expect(createColony(1, 0).calls).toBeUndefined();
  });

  const opened = (events: ColonyEvent[]) => events.filter((e) => e.type === 'call_opened');
  /** A colony whose next draw is overdue. */
  const due = (stage: Stage = 'act2'): ColonyState => {
    const s = colony(stage);
    s.calls = { ...newCalls(), nextAt: s.minute };
    return s;
  };

  it('opens none in a story window: a new chapter, a set piece, a convoy or a story squad', () => {
    expect(opened(run(due(), due().minute + 30).events).length).toBeGreaterThan(0);
    const blocked: [string, (s: ColonyState) => void][] = [
      ['a new chapter', (s) => (s.campaign.chapterStartedAt = s.minute - 11 * 60)],
      ['Hold the Landfall', (s) => (s.campaign.phase = 'hold')],
      ['Kel-Vas', (s) => (s.campaign.phase = 'boss')],
      ['the convoy', (s) => (s.campaign.phase = 'convoy')],
      ['the Plough', (s) => (s.campaign.phase = 'plough')],
      ['the first boarding', (s) => (s.campaign.act2!.boarding = 'active')],
    ];
    for (const [name, block] of blocked) {
      const s = due();
      block(s);
      expect(callsBlocked(s, s.minute), name).toBe(true);
      // (A boarding with no boarders aboard is put right by the campaign at once, so it is only asked, not run.)
      if (name !== 'the first boarding') {
        expect(opened(run(s, s.minute + 1).events), name).toHaveLength(0);
      }
    }
    const struck = due();
    struck.campaign.attacks = { a9: 'first_light|0,0' };
    expect(callsBlocked(struck, struck.minute)).toBe(true);
    // A story squad in the field.
    const s = due();
    const ids = squad(s, STAGE_GEAR.act2);
    const probe = due();
    const out = run(probe, probe.minute + 10).s;
    const call = out.calls!.open[0]!;
    s.calls!.open = [{ ...call, closesAt: s.minute + DAY }];
    s.calls!.count = 1;
    const flown = must(s, launchCall(s, s.calls!.open[0]!, ids));
    flown.missions[0]!.story = 'survey_team';
    delete flown.missions[0]!.callId;
    flown.calls = { ...newCalls(), nextAt: flown.minute };
    expect(opened(run(flown, flown.minute + 30).events)).toHaveLength(0);
  });

  it('draws nothing for a colony untouched for two days, and calls again when its player is back', () => {
    const s = due();
    s.aegis.lastSeen = s.minute - CALL_UNTOUCHED;
    const away = simulate(s, s.minute + 3 * DAY);
    expect(opened(away.events)).toHaveLength(0);
    const back = run(away.state, away.state.minute + 20);
    expect(opened(back.events).length).toBeGreaterThan(0);
  });

  it('runs each gap from the last draw opening, and waits for a place when two stand', () => {
    let gaps = 0;
    let whileOpen = 0;
    let waited = 0;
    for (const seed of [1, 2, 3]) {
      let s = due();
      s.seed = seed;
      let last: number | null = null;
      // When a place next came free after being full.
      let freed: number | null = null;
      for (let i = 0; i < 24 * 14; i++) {
        const out = run(s, s.minute + 60);
        s = out.s;
        s.aegis.attacks = [];
        expect(s.calls!.open.length).toBeLessThanOrEqual(CALL_MAX_OPEN);
        for (const e of out.events) {
          if (e.type === 'call_closed') freed = e.minute;
          if (e.type !== 'call_opened' || e.lead) continue;
          if (last !== null && e.minute !== last) {
            const gap: number = e.minute - last;
            expect(gap).toBeGreaterThanOrEqual(CALL_GAP[0]);
            gaps++;
            // Later than the longest gap only because it was waiting for a place.
            if (gap > CALL_GAP[1]) {
              expect(freed).not.toBeNull();
              expect(e.minute - freed!).toBeLessThanOrEqual(1);
              waited++;
            }
            if (s.calls!.open.some((c) => c.openedAt < e.minute)) whileOpen++;
          }
          last = e.minute;
        }
      }
    }
    expect(gaps).toBeGreaterThanOrEqual(20);
    // The pace holds whether or not the last draw has closed.
    expect(whileOpen).toBeGreaterThan(0);
    expect(waited).toBeGreaterThan(0);
  }, 60_000);

  it('never brings the same archetype with the same twist twice running', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { calls } = sequence('done', seed, 14);
      expect(calls.length).toBeGreaterThanOrEqual(14);
      for (let i = 1; i < calls.length; i++) {
        const a = calls[i - 1]!;
        const b = calls[i]!;
        expect(`${b.archetype}/${b.twist}`, `seed ${seed} call ${b.n}`).not.toBe(
          `${a.archetype}/${a.twist}`,
        );
      }
    }
    // The rule itself, with the draw forced to one kind.
    for (let seed = 1; seed <= 40; seed++) {
      const s = colony('act2');
      s.seed = seed;
      s.calls = newCalls();
      const first = openCall(s, s.minute, { archetype: 'supply_column' })!;
      s.calls.open = [];
      const next = openCall(s, s.minute, { archetype: 'supply_column' })!;
      if (next.archetype === 'supply_column') expect(next.twist).not.toBe(first.twist);
    }
  }, 60_000);
});

describe('no rerolls', () => {
  it('opens the same calls whatever the player does in between, saved and reloaded or not', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const a = colony('act2');
      a.seed = seed;
      a.calls = { ...newCalls(), nextAt: a.minute + 120 };
      // One colony is left alone; the other is collected from, saved, reloaded and sends an ordinary squad out.
      let b = deserializeColony(serializeColony(a));
      b = must(b, { type: 'collectAll' });
      const ids = squad(b, STAGE_GEAR.act2);
      const h = b.eden.hexes.find(
        (x) => x.revealed && x.feature === undefined && x.terrain === 'canyon',
      )!;
      const sent = must(b, {
        type: 'launchMission',
        kind: 'scout',
        hex: hexKey(h.q, h.r),
        soldierIds: ids,
        mode: 'auto',
      });
      const terms = (s: ColonyState) =>
        s.calls!.open.map((c) => ({ ...c, openedAt: 0, closesAt: c.closesAt - c.openedAt }));
      const first = run(a, a.minute + 200).s;
      const other = run(deserializeColony(serializeColony(sent)), a.minute + 200).s;
      expect(terms(first).length).toBeGreaterThan(0);
      // The squad in the field may claim a hex; everything else about the call is the same.
      expect(terms(other)).toEqual(terms(first));
    }
  });

  it('keeps a call as it was when its squad is pulled out', () => {
    const s = colony('act2');
    s.calls = { ...newCalls(), nextAt: s.minute };
    const opened = run(s, s.minute + 1).s;
    const call = opened.calls!.open.find((c) => c.twist !== 'no_dropship')!;
    const ids = squad(opened, STAGE_GEAR.act2);
    const out = must(opened, launchCall(opened, call, ids));
    const before = { ...out.calls!.open.find((c) => c.id === call.id)!, missionId: undefined };
    let back = must(out, { type: 'extractSquad', missionId: out.missions[0]!.id });
    back = run(back, back.missions[0]?.returnAt ?? back.minute + 1).s;
    const after = back.calls!.open.find((c) => c.id === call.id)!;
    expect(after.missionId).toBeUndefined();
    expect({ ...after, spent: undefined }).toEqual({ ...before, spent: undefined });
    for (const c of back.colonists) if (c.soldier) c.soldier.fatigueUntil = 0;
    const again = must(back, launchCall(back, after, squad(back, STAGE_GEAR.act2)));
    expect(again.missions[0]!.battleSeed).toBe(out.missions[0]!.battleSeed);
  });
});

describe('leads', () => {
  it('take the place of the next draw, and come no sooner than it would', () => {
    const s = colony('done');
    s.calls = {
      ...newCalls(),
      count: 3,
      nextAt: s.minute + 600,
      lead: { archetype: 'supply_column', at: s.minute + 60, chain: 2 },
    };
    const early = run(s, s.minute + 590);
    expect(early.events.filter((e) => e.type === 'call_opened')).toHaveLength(0);
    const due = run(early.s, s.minute + 601);
    const opened = due.events.filter((e) => e.type === 'call_opened');
    expect(opened.map((e) => [e.archetype, e.lead])).toEqual([['supply_column', true]]);
    expect(due.s.calls!.nextAt! - (s.minute + 600)).toBeGreaterThanOrEqual(CALL_GAP[0]);
  });

  it('wait their turn when one is already waiting, and an older save with one lead loads', () => {
    const s = colony('done');
    s.calls = newCalls();
    for (const kind of ['downed_drone', 'pod_beacon'] as const) {
      const call = openCall(s, s.minute, { archetype: kind })!;
      call.lead = 'supply_column';
      closeCall(s, call, 'won', false, s.minute, []);
      if (kind === 'downed_drone') {
        // The save as it was before leads queued: one `lead`, no queue.
        expect(s.calls.queued).toBeUndefined();
        const old = deserializeColony(serializeColony(s));
        expect(old.calls!.lead).toEqual(s.calls.lead);
        s.calls.lead!.archetype = 'courier_hunt';
      }
    }
    expect(s.calls.lead?.archetype).toBe('courier_hunt');
    expect(s.calls.queued?.map((x) => x.archetype)).toEqual(['supply_column']);
    expect(deserializeColony(serializeColony(s)).calls).toEqual(s.calls);
    // Both come, one draw after the other.
    s.calls.nextAt = s.minute;
    const led: string[] = [];
    let at = s;
    for (let day = 1; day <= 6 && led.length < 2; day++) {
      const r = run(at, s.minute + day * DAY);
      at = r.s;
      for (const e of r.events) if (e.type === 'call_opened' && e.lead) led.push(e.archetype);
    }
    expect(led).toEqual(['courier_hunt', 'supply_column']);
    expect(at.calls!.lead).toBeNull();
    expect(at.calls!.queued).toBeUndefined();
  }, 60_000);

  it('keep an ordinary draw off the kind a standing call already names', () => {
    let checked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = colony('done');
      s.seed = seed;
      s.calls = newCalls();
      for (const a of ARCHETYPES) s.calls.seen[a.id] = 1;
      delete s.calls.seen.supply_column;
      delete s.calls.seen.courier_hunt;
      const first = openCall(s, s.minute, { archetype: 'quiet_ground' })!;
      first.lead = 'supply_column';
      delete s.calls.seen.supply_column;
      delete s.calls.seen.courier_hunt;
      const next = openCall(s, s.minute)!;
      expect(next.archetype, `seed ${seed}`).toBe('courier_hunt');
      checked++;
    }
    expect(checked).toBe(40);
  }, 60_000);

  it('name one of the kinds met least', () => {
    let checked = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = colony('done');
      s.seed = seed;
      s.calls = newCalls();
      // Every kind met once but two.
      for (const a of ARCHETYPES) s.calls.seen[a.id] = 1;
      delete s.calls.seen.supply_column;
      delete s.calls.seen.courier_hunt;
      const call = openCall(s, s.minute, { archetype: 'quiet_ground' })!;
      if (call.archetype !== 'quiet_ground') continue;
      checked++;
      expect(['supply_column', 'courier_hunt']).toContain(call.lead);
    }
    expect(checked).toBeGreaterThan(20);
  });
});
