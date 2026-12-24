import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { M1_SKIRMISH, M1_SKIRMISH_SMALL } from '../../src/data';
import { t, tables } from '../../src/i18n';
import {
  applyAction,
  createBattle,
  deserializeBattle,
  describeEvent,
  replayBattle,
  serializeBattle,
} from '../../src/shared/battle';
import type { Action, BattleState } from '../../src/shared/battle';
import { nextBotAction, playBotBattle } from './bot';

const setup = (seed: number) => ({ seed, map: M1_SKIRMISH });

describe('determinism and saves', () => {
  it('same seed + same actions => identical state', () => {
    const a = playBotBattle(createBattle(setup(7)));
    const b = playBotBattle(createBattle(setup(7)));
    expect(a.state).toEqual(b.state);
    expect(a.events).toEqual(b.events);
    const replay = replayBattle(setup(7), a.actions);
    expect(replay).toEqual(a.state);
    expect(replay.actionLog.map((l) => l.action)).toEqual(a.actions);
  });

  it('different seeds diverge', () => {
    const a = playBotBattle(createBattle(setup(1))).state;
    const b = playBotBattle(createBattle(setup(2))).state;
    expect(a.rngState).not.toBe(b.rngState);
  });

  it('every state round-trips through JSON exactly (no undefined, Map or Set)', () => {
    let state = createBattle(setup(11));
    for (let i = 0; i < 400 && state.outcome === 'ongoing'; i++) {
      const action: Action = nextBotAction(state) ?? { type: 'endTurn' };
      state = applyAction(state, action).state;
      expect(JSON.parse(JSON.stringify(state))).toStrictEqual(state);
    }
  });

  it('save at a turn start, load, continue => identical to the uninterrupted run', () => {
    const full = playBotBattle(createBattle(setup(5)));
    // Re-run until the start of turn 3, save, reload, finish.
    let state = createBattle(setup(5));
    const actions: Action[] = [];
    while (state.turn < 3 && state.outcome === 'ongoing') {
      const a: Action = nextBotAction(state) ?? { type: 'endTurn' };
      actions.push(a);
      state = applyAction(state, a).state;
    }
    const json = serializeBattle(state);
    let loaded: BattleState = deserializeBattle(json);
    expect(loaded).toStrictEqual(state);
    expect(serializeBattle(loaded)).toBe(json);
    const rest = playBotBattle(loaded);
    expect(rest.state).toEqual(full.state);
    expect([...actions, ...rest.actions]).toEqual(full.actions);
    // And the uninterrupted original also continues the same way.
    loaded = state;
    expect(playBotBattle(loaded).state).toEqual(full.state);
  });

  it('reloading never rerolls a shot', () => {
    const s0 = createBattle(setup(9));
    const s = structuredClone(s0);
    s.units[0]!.pos = { x: 5, y: 2 };
    s.pods[0]!.active = true;
    const shoot: Action = { type: 'shoot', unitId: 's1', targetId: 'e1' };
    const first = applyAction(s, shoot);
    const reloaded = applyAction(deserializeBattle(serializeBattle(s)), shoot);
    expect(reloaded.events).toEqual(first.events);
    expect(reloaded.state).toEqual(first.state);
  });

  it('illegal actions are rejected without touching state or the log', () => {
    const s = createBattle(setup(1));
    const bad: Action[] = [
      { type: 'move', unitId: 's1', to: { x: 0, y: 0 } },
      { type: 'shoot', unitId: 's1', targetId: 'e1' },
      { type: 'move', unitId: 'e1', to: { x: 0, y: 1 } },
      { type: 'move', unitId: 'nope', to: { x: 0, y: 1 } },
      { type: 'revive', unitId: 's1', targetId: 's2' },
    ];
    for (const a of bad) {
      const r = applyAction(s, a);
      expect(r.ok).toBe(false);
      expect(r.error?.key).toMatch(/^battle\.error\./);
      expect(r.state).toBe(s);
      expect(r.events).toEqual([]);
    }
    expect(s.actionLog).toHaveLength(0);
  });
});

describe('full simulated battles', () => {
  // The 56x56 skirmish takes a crude bot far more than 40 turns to cross, so this runs on the small map.
  it('reach an outcome within 40 turns for many seeds without throwing', () => {
    const outcomes = { victory: 0, defeat: 0, aborted: 0 };
    // A careless bot wins under 10% of the time (about 3% here since graze and the overwatch penalty),
    // so the sample is large enough to hold a few wins.
    for (let seed = 1; seed <= 150; seed++) {
      const { state } = playBotBattle(createBattle({ seed, map: M1_SKIRMISH_SMALL }), 40);
      expect(state.outcome).not.toBe('ongoing');
      outcomes[state.outcome as 'victory' | 'defeat' | 'aborted']++;
    }
    // Balance sanity: the fights are winnable, but a greedy bot loses most of them.
    expect(outcomes.victory).toBeGreaterThan(0);
    expect(outcomes.victory / 150).toBeLessThan(0.1);
  }, 60_000);

  it('the event stream ends with battle_ended matching the final state', () => {
    const { state, events } = playBotBattle(createBattle(setup(3)));
    expect(events.at(-1)).toMatchObject({ type: 'battle_ended', outcome: state.outcome });
    const alive = state.units.filter((u) => u.team === 'enemy' && u.status !== 'dead');
    if (state.outcome === 'victory') expect(alive).toHaveLength(0);
    else
      expect(state.units.filter((u) => u.team === 'player' && u.status === 'active')).toHaveLength(
        0,
      );
  });
});

describe('string keys', () => {
  const dir = 'src/shared/battle';
  const source = readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
    .join('\n');

  it('every literal battle.* key used by the engine exists in en.json', () => {
    const literal = [...source.matchAll(/'(battle\.[a-z_.]+)'/g)].map((m) => m[1] as string);
    expect(literal.length).toBeGreaterThan(30);
    expect(literal.filter((k) => !(k in tables.en))).toEqual([]);
  });

  it('dynamic key families exist too', () => {
    const keys = [
      ...['player', 'enemy', 'environment'].map((p) => `battle.log.turn_${p}`),
      ...['damage', 'bleed_out', 'hazard', 'burst'].map((c) => `battle.log.unit_died_${c}`),
      ...['victory', 'defeat', 'aborted'].map((o) => `battle.log.battle_${o}`),
      ...['hit', 'crit', 'graze', 'miss'].map((r) => `battle.log.shot_${r}`),
      ...['half', 'full'].flatMap((c) => [
        `battle.mod.cover_${c}`,
        `battle.mod.cover_${c}_hunkered`,
      ]),
    ];
    expect(keys.filter((k) => !(k in tables.en))).toEqual([]);
  });

  it('describeEvent renders every event of a full battle with no missing keys', () => {
    const seen = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { state, events } = playBotBattle(createBattle(setup(seed)));
      for (const e of events) {
        seen.add(e.type);
        const line = describeEvent(state, e, t);
        expect(line === null || !line.startsWith('battle.')).toBe(true);
      }
    }
    expect(seen.size).toBeGreaterThan(10);
  });

  it('describeEvent uses an optional name resolver (default behavior unchanged)', () => {
    const { state, events } = playBotBattle(createBattle(setup(1)));
    const shot = events.find((e) => e.type === 'shot');
    expect(shot).toBeDefined();
    if (!shot) return;
    const plain = describeEvent(state, shot, t) as string;
    expect(describeEvent(state, shot, t, undefined)).toBe(plain);
    const masked = describeEvent(state, shot, t, () => 'Unknown contact') as string;
    expect(masked).toContain('Unknown contact');
    expect(masked).not.toBe(plain);
  });
});
