/**
 * Relaxed timers (M4h) are a rule input: the mode is an action in the colony's log (`setRelaxedTimers`), the server
 * checks and applies it, and the simulation reads it from the state. These tests hold that the same log gives the
 * same colony, that a mode never changes what a mission pays, and that older saves are untouched.
 */
import { describe, expect, it } from 'vitest';
import { applyAction as colonyAction } from '../../src/shared/colony/actions';
import { migrateColony } from '../../src/shared/colony/migrate';
import { serializeColony } from '../../src/shared/colony/state';
import { simulate } from '../../src/shared/colony/sim';
import { processSync } from '../../src/shared/colony/sync';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { applyAction as battleAction } from '../../src/shared/battle';
import type { Action, BattleState } from '../../src/shared/battle';
import { eventShowAt } from '../../src/shared/ground/midMission';
import { missionBattleSpec } from '../../src/shared/missions/battle';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { nextEvent } from '../ground/forcing';
import { stepOnline, warColony } from '../ground/helpers';
import { launch, mission, target } from '../missions/helpers';

const MODES = ['standard', 'doubled', 'off'] as const;
type Mode = (typeof MODES)[number];

function evented(seed: number, run: 'auto' | 'manual' = 'auto') {
  const { s, ids } = warColony(seed);
  const hex = target(s, 2, 0, 'flats');
  if (run === 'auto') nextEvent(s, 'gather', hex, true);
  return { s, ids, hex };
}

/** What a device sends: the actions with their minutes, replayed by the server from the stored colony. */
function server(start: ColonyState, log: [number, ColonyAction][], nowMinute: number) {
  const row = {
    state: serializeColony(start),
    minute: start.minute,
    seq: 0,
    version: JSON.parse(serializeColony(start)).version as number,
  };
  const actions = log.map(([minute, action], i) => ({ seq: i + 1, minute, action }));
  return processSync(row, { slot: 0, op: 'actions', baseSeq: 0, actions }, nowMinute * 60_000, 1);
}

/** The same log played in the page, the colony moved on in `step`-minute jumps. */
function page(start: ColonyState, log: [number, ColonyAction][], end: number, step: number) {
  let s = migrateColony(serializeColony(start));
  const to = (minute: number) => {
    while (s.minute < minute) s = simulate(s, Math.min(minute, s.minute + step)).state;
  };
  for (const [minute, action] of log) {
    to(minute);
    const r = colonyAction(s, action, minute);
    if (!r.ok) throw new Error(String(r.error));
    s = r.state;
  }
  to(end);
  return s;
}

const logFor = (mode: Mode, s: ColonyState, hex: string, ids: string[]) =>
  [
    [s.minute, { type: 'setRelaxedTimers', mode }],
    [s.minute, launch('gather', hex, ids, 'auto')],
  ] as [number, ColonyAction][];

/** The colony without the setting and without where the player was last seen. */
const outcome = (s: ColonyState) => {
  const copy = structuredClone(s);
  delete copy.ground.relaxed;
  copy.aegis.lastSeen = 0;
  return copy;
};

describe('relaxed timers', () => {
  it('replays each choice identically, on the server and in one jump or many steps', () => {
    for (const mode of MODES) {
      const { s, ids, hex } = evented(1);
      const log = logFor(mode, s, hex, ids);
      const end = s.minute + 600;
      const jump = page(s, log, end, 10_000);
      for (const step of [1, 7]) {
        expect(serializeColony(page(s, log, end, step))).toBe(serializeColony(jump));
      }
      const a = server(s, log, end);
      expect(a.response.rejected).toEqual([]);
      expect(server(s, log, end).row.state).toBe(a.row.state);
      expect(a.row.state).toContain(mode === 'standard' ? '"ground":' : `"relaxed":"${mode}"`);
    }
  }, 60_000);

  it('keeps the card open 5 minutes, 10, or not at all', () => {
    const closes = MODES.map((mode) => {
      const { s, ids, hex } = evented(1);
      const set = page(s, logFor(mode, s, hex, ids), s.minute, 1);
      const due = eventShowAt(set, mission(set));
      const run = stepOnline(set, due + 30);
      const card = run.events.find((e) => e.type === 'mid_event');
      return card?.type === 'mid_event' ? card.closesAt - card.minute : null;
    });
    expect(closes).toEqual([5, 10, null]);
  });

  it('changes no odds and no rewards: left to the leader, every choice ends the same', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const ends = MODES.map((mode) => {
        const { s, ids, hex } = evented(seed);
        const set = page(s, logFor(mode, s, hex, ids), s.minute, 1);
        kinds.add(mission(set).event!.kind);
        // online throughout, so the card is shown and its window runs
        return outcome(stepOnline(set, mission(set).completeAt! + 120).state);
      });
      expect(ends[1]).toEqual(ends[0]);
      expect(ends[2]).toEqual(ends[0]);
    }
    expect(kinds.size).toBeGreaterThan(2);
  }, 60_000);

  it('refuses a mode it does not know, and leaves an older save on the normal window', () => {
    const { s, ids, hex } = evented(1);
    const bad = { type: 'setRelaxedTimers', mode: 'forever' } as unknown as ColonyAction;
    const res = server(s, [[s.minute, bad]], s.minute);
    expect(res.response.rejected).toHaveLength(1);
    expect(res.response.state).not.toContain('forever');
    // a save from before anyone chose has no field at all, and plays as it did
    const old = page(s, [[s.minute, launch('gather', hex, ids, 'auto')]], s.minute, 1);
    expect(old.ground.relaxed).toBeUndefined();
    const run = stepOnline(old, eventShowAt(old, mission(old)));
    expect(run.events).toContainEqual(expect.objectContaining({ type: 'mid_event' }));
    expect(mission(run.state).event!.shownAt).toBeDefined();
  });

  it('records a battle under each choice that replays identically, the same battle for all', () => {
    const names = { name: (id: string) => id } as never;
    const fought = MODES.map((mode) => {
      const { s, ids, hex } = evented(3, 'manual');
      const log: [number, ColonyAction][] = [
        [s.minute, { type: 'setRelaxedTimers', mode }],
        [s.minute, launch('gather', hex, ids, 'manual')],
      ];
      const sent = page(s, log, s.minute, 1);
      const state = stepOnline(sent, mission(sent).arriveAt + 1).state;
      const spec = missionBattleSpec(state, mission(state).id)!;
      const start: BattleState = buildMissionBattle(spec, names);
      let battle = start;
      const actions: Action[] = [];
      for (let turn = 0; turn < 40; turn++) {
        const r = battleAction(battle, { type: 'endTurn' });
        if (!r.ok) break;
        battle = r.state;
        actions.push({ type: 'endTurn' });
      }
      expect(actions.length).toBeGreaterThan(0);
      let again = buildMissionBattle(spec, names);
      for (const a of actions) {
        const r = battleAction(again, a);
        if (!r.ok) throw new Error('replay refused');
        again = r.state;
      }
      expect(again).toEqual(battle);
      return { spec, battle };
    });
    expect(fought[1]).toEqual(fought[0]);
    expect(fought[2]).toEqual(fought[0]);
  }, 60_000);
});
