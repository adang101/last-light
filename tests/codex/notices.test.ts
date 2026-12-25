import { describe, expect, it } from 'vitest';
import { ARCHETYPES } from '../../src/data/calls';
import { createColony, serializeColony } from '../../src/shared/colony';
import type { ColonyState, Mission } from '../../src/shared/colony';
import { buildMissionDemo } from '../../src/game/battle/missionDemo';
import { withCalls } from '../../src/game/colony/devCalls';
import { goTo } from '../../src/game/notices/go';
import { answerCount, waitingList, type Notice } from '../../src/game/notices/model';
import { HISTORY_LIMIT, NoticeHistory, historyKey } from '../../src/game/notices/history';
import { lookupFrom, reportModel } from '../../src/game/colony/reportText';
import { ReadMarks } from '../../src/game/codex/read';
import { buildColonyReport } from '../../src/shared/colony/report';
import { simulate } from '../../src/shared/colony/sim';
import { strike } from '../aegisview/helpers';
import { begun } from '../campaign/actTwoStates';

const nowOf = (s: ColonyState): number => s.minute * 60_000;
const list = (s: ColonyState): Notice[] => waitingList(s, nowOf(s));
const of = (s: ColonyState, kind: string): Notice[] => list(s).filter((n) => n.kind === kind);

/** Every entry must lead to something that is really there. */
function expectTargets(s: ColonyState): void {
  for (const n of list(s)) {
    const t = n.target;
    expect(n.title, n.id).not.toContain('.');
    switch (t.kind) {
      case 'strike':
      case 'hex':
        expect(
          s.eden.hexes.some((h) => `${h.q},${h.r}` === t.hex),
          n.id,
        ).toBe(true);
        break;
      case 'mission':
      case 'midEvent':
        expect(
          s.missions.some((m) => m.id === t.missionId),
          n.id,
        ).toBe(true);
        break;
      case 'call':
        expect(
          s.calls!.open.some((c) => c.id === t.callId),
          n.id,
        ).toBe(true);
        break;
      case 'room':
        expect(
          s.rooms.some((r) => r.id === t.roomId),
          n.id,
        ).toBe(true);
        break;
      case 'story':
        expect(s.campaign.mode).toBe('story');
        break;
      case 'craft':
        expect(
          s.rooms.some((r) => r.type === t.room),
          n.id,
        ).toBe(true);
        break;
      case 'research':
      case 'build':
        break;
      default:
        throw new Error(`no target: ${n.id}`);
    }
  }
  expect(new Set(list(s).map((n) => n.id)).size).toBe(list(s).length);
}

/** Act II just begun, with nothing of the Aegis or the vault under way. */
function quiet(): ColonyState {
  const s = begun(3);
  s.aegis.attacks = [];
  s.vault.incidents = [];
  s.missions = [];
  s.campaign.events.pending = null;
  if (s.calls) s.calls.open = [];
  return s;
}

const mission = (s: ColonyState): Mission => {
  const demo = buildMissionDemo({ kind: 'capture', intel: 'full', nowMinute: s.minute });
  const m = structuredClone(demo.state.missions[0]!);
  m.hex = s.eden.landing;
  s.missions.push(m);
  return m;
};

describe('the waiting list', () => {
  it('has a strike while it waits for an answer, and drops it after', { timeout: 60_000 }, () => {
    const s = quiet();
    expect(of(s, 'strike')).toEqual([]);
    strike(s, s.eden.landing);
    expect(of(s, 'strike')).toHaveLength(1);
    expect(of(s, 'strike')[0]!.answer).toBe(true);
    expectTargets(s);
    s.aegis.attacks = [];
    expect(of(s, 'strike')).toEqual([]);
  });

  it('has a squad in contact and a battle left open', { timeout: 60_000 }, () => {
    const s = quiet();
    const m = mission(s);
    Object.assign(m, { mode: 'manual', status: 'awaiting_battle', contactAt: s.minute });
    expect(of(s, 'contact')).toHaveLength(1);
    expectTargets(s);
    m.status = 'in_battle';
    expect(of(s, 'contact')).toHaveLength(1);
    m.status = 'returning';
    expect(of(s, 'contact')).toEqual([]);
  });

  it('has a mid-mission decision until it is made', { timeout: 60_000 }, () => {
    const s = quiet();
    const m = mission(s);
    Object.assign(m, {
      mode: 'auto',
      status: 'working',
      completeAt: s.minute + 60,
      event: { kind: 'ambush', at: s.minute, shownAt: s.minute },
    });
    expect(of(s, 'midEvent')).toHaveLength(1);
    expectTargets(s);
    m.event!.done = { choice: 0, how: 'answered', at: s.minute };
    expect(of(s, 'midEvent')).toEqual([]);
  });

  it('has an incident once a room, not the drill or a held fire', { timeout: 60_000 }, () => {
    const s = quiet();
    const room = s.rooms[0]!;
    const fire = {
      id: 'i1',
      kind: 'fire' as const,
      roomId: room.id,
      source: 'lance' as const,
      strength: 5,
      max: 5,
      startedAt: s.minute,
    };
    s.vault.incidents = [fire, { ...fire, id: 'i2', kind: 'breach' }];
    expect(of(s, 'incident')).toHaveLength(1);
    expectTargets(s);
    s.vault.incidents = [
      { ...fire, contained: true },
      { ...fire, id: 'i3', source: 'drill' },
    ];
    expect(of(s, 'incident')).toEqual([]);
  });

  it('has a call only near its end, and not after it', { timeout: 60_000 }, () => {
    // whichever archetype can be opened here
    const s = ARCHETYPES.map((a) =>
      withCalls(quiet(), [{ archetype: a.id, twist: a.twists[0]! }]),
    ).find((x) => (x.calls?.open.length ?? 0) > 0)!;
    const call = s.calls!.open[0]!;
    call.closesAt = s.minute + 24 * 60;
    expect(of(s, 'call')).toEqual([]);
    call.closesAt = s.minute + 60;
    expect(of(s, 'call')).toHaveLength(1);
    expectTargets(s);
    call.closesAt = s.minute;
    expect(of(s, 'call')).toEqual([]);
  });

  it('has the open story choices', { timeout: 60_000 }, () => {
    const s = quiet();
    expect(of(s, 'choice')).toEqual([]);
    s.campaign.events.pending = { id: 'sweep_echo', since: s.minute };
    expect(of(s, 'choice').map((n) => n.target)).toEqual([{ kind: 'story', view: 'event' }]);
    expectTargets(s);
    s.campaign.events.pending = null;
    s.campaign.act2!.convoy = {
      status: 'ready',
      route: null,
      path: [],
      costs: [],
      total: 0,
      progress: 0,
      ambushAt: [],
      passed: 0,
      attackId: null,
      soldierIds: [],
      settlerIds: [],
    };
    expect(of(s, 'choice').map((n) => n.id)).toEqual(['choice:convoy']);
  });

  it('lists idle work without counting it', { timeout: 60_000 }, () => {
    const s = quiet();
    s.research.active = [];
    s.research.queue = [];
    s.military.queue = [];
    for (const r of s.rooms) delete r.construction;
    delete s.dig;
    s.eden.shuttle.destroyed = false;
    const idle = list(s).filter((n) => ['research', 'craft', 'build'].includes(n.kind));
    expect(idle.map((n) => n.kind)).toContain('research');
    expect(idle.map((n) => n.kind)).toContain('build');
    expect(idle.every((n) => !n.answer)).toBe(true);
    expect(answerCount(list(s))).toBe(0);
    expectTargets(s);
    s.research.queue = [{ id: 'anything' }];
    expect(of(s, 'research')).toEqual([]);
  });

  it('sends a grounded shuttle to the bay, where it is rebuilt', () => {
    const s = quiet();
    s.eden.shuttle.destroyed = true;
    const [entry] = of(s, 'shuttle');
    const opened: string[] = [];
    goTo(
      { openShuttleBay: () => opened.push('bay'), showHex: () => opened.push('hex') } as never,
      entry!.target,
    );
    expect(opened).toEqual(['bay']);
  });

  it('is empty in the prologue and leaves the colony alone', () => {
    const fresh = createColony(5, 0);
    fresh.campaign.mode = 'story';
    fresh.campaign.phase = 'prologue';
    expect(list(fresh)).toEqual([]);
    const s = createColony(5, 0);
    const before = serializeColony(s);
    expectTargets(s);
    expect(serializeColony(s)).toBe(before);
  });
});

describe('the history', () => {
  const store = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
  };

  it('keeps the newest, bounded, per slot, across visits', () => {
    const device = store();
    const h = new NoticeHistory(1, device);
    for (let i = 0; i < HISTORY_LIMIT + 7; i++)
      h.toast({ missionId: `m${i}`, toast: `toast ${i}`, tone: 'ok', rows: [] }, i);
    const again = new NoticeHistory(1, device);
    expect(again.entries).toHaveLength(HISTORY_LIMIT);
    expect(again.entries[0]!.text).toBe(`toast ${HISTORY_LIMIT + 6}`);
    expect(new NoticeHistory(2, device).entries).toEqual([]);
  });

  it('starts again from a broken value', () => {
    const device = store();
    device.setItem(historyKey(0), '{not json');
    expect(new NoticeHistory(0, device).entries).toEqual([]);
  });
});

describe('what stays on the device', () => {
  const store = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
  };

  it('keeps an away report in the history', () => {
    const device = store();
    const s = createColony(2, 0);
    const later = simulate(s, 600).state;
    const model = reportModel(buildColonyReport(s, later, []), lookupFrom(later, s));
    new NoticeHistory(0, device).report('Away report', model, 600);
    expect(new NoticeHistory(0, device).entries[0]!.report).toEqual(model);
  });

  it('remembers what was read, per slot', () => {
    const device = store();
    new ReadMarks(0, device).mark('log:base');
    expect(new ReadMarks(0, device).has('log:base')).toBe(true);
    expect(new ReadMarks(1, device).has('log:base')).toBe(false);
  });
});
