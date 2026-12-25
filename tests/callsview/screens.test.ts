import { describe, expect, it } from 'vitest';
import { t } from '../../src/i18n';
import { CALL_LAST_HOURS, callRingKey, edenKeys } from '../../src/game/eden/art';
import { hexSheetModel } from '../../src/game/eden/hexSheet';
import { markerAt } from '../../src/game/squads/missionLayers';
import {
  briefingModel,
  callCandidates,
  launchAction,
  openingCallDraft,
  switchMode,
} from '../../src/game/squads/briefingModel';
import { CALL_ASIDE, callMarkers } from '../../src/game/calls/markers';
import { callCardModel, callChipModel, callListModel, callNews } from '../../src/game/calls/model';
import { parsePairings, withCalls } from '../../src/game/colony/devCalls';
import { TipEngine, TIPS } from '../../src/game/colony/tips';
import { walkHomeMinutes } from '../../src/shared/calls/mission';
import { ARCHETYPES, getArchetype } from '../../src/data/calls';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { callMarks, callNotes, callPieces } from '../../src/game/battle/callBattle';
import { groundWarSprites } from '../../src/game/battle/groundWar';
import { canPerform } from '../../src/shared/colony';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { missionBattleSpec } from '../../src/shared/missions/battle';
import { kindName } from '../../src/game/squads/squadText';
import { rosterModel, type SoldierRow } from '../../src/game/squads/rosterModel';
import { rowText } from '../../src/game/squads/rosterText';
import { eventText } from '../../src/game/colony/colonyText';
import { lookupFrom, reportModel } from '../../src/game/colony/reportText';
import { buildColonyReport } from '../../src/shared/colony/report';
import { stageBossBattle } from '../../src/game/colony/devStory';
import { holdSheet } from '../../src/game/story/storyModel';
import { convoySheet } from '../../src/game/story/actTwoModel';
import { soldiersOutRows } from '../../src/game/calls/model';
import { storyBriefRows } from '../../src/game/squads/briefingModel';
import { at } from '../campaign/actTwoStates';
import type { Call, ColonyState } from '../../src/shared/colony/types';
import { colony, squad, STAGE_GEAR } from '../calls/helpers';

/** An Act II colony with a squad on its roster and the asked calls on the board. */
function board(pairings: string): ColonyState {
  const base = colony('act2');
  squad(base, STAGE_GEAR.act2);
  const s = withCalls(base, parsePairings(pairings));
  expect(s.calls?.open.length).toBe(pairings.split(',').length);
  return s;
}
const first = (s: ColonyState): Call => s.calls!.open[0]!;
const text = (m: { rows: { text: string; value?: string }[] }): string =>
  m.rows.map((r) => `${r.text} ${r.value ?? ''}`).join('\n');
const above = (m: { rows: { text: string; top?: boolean; kind: string }[] }): string =>
  m.rows
    .filter((r) => r.top)
    .map((r) => r.text)
    .join('\n');

describe('the chip', () => {
  it('counts the calls and the shortest clock, and says the last hours in words', () => {
    const s = board('pod_beacon:guest,listening_post:hard_light');
    const soonest = Math.min(...s.calls!.open.map((c) => c.closesAt));
    const chip = callChipModel(s, s.minute)!;
    expect(chip.count).toBe(2);
    expect(chip.minutesLeft).toBe(soonest - s.minute);
    expect(chip.urgent).toBe(false);
    const late = callChipModel(s, soonest - 60)!;
    expect(late.urgent).toBe(true);
    expect(late.text).toContain('last');
    expect(callChipModel({ calls: undefined }, s.minute)).toBeNull();
  });
});

describe('the card', () => {
  it('puts the price, the odds and the twist above Send a squad', () => {
    const s = board('pod_beacon:guest');
    const m = callCardModel(s, first(s).id, s.minute)!;
    const top = above(m);
    const guest = s.colonists.find((c) => c.id === first(s).guestId)!;
    expect(top).toContain(t(guest.givenKey));
    expect(top).toContain('Pays:');
    expect(top).toContain('If let go:');
    expect(top).toContain('Garrison');
    expect(
      m.rows.some(
        (r) => r.top && r.kind === 'kv' && /^\d+% \((good|fair|poor)\)$/.test(r.value ?? ''),
      ),
    ).toBe(true);
    expect(m.actions.map((a) => a.id)).toEqual(['call_send', 'call_letgo']);
  });

  it('asks before letting go, and the confirm is the colony rule', () => {
    const s = board('supply_column:scattered');
    const armed = callCardModel(s, first(s).id, s.minute, { letGoArmed: true })!;
    expect(armed.actions.map((a) => a.id)).toEqual(['call_keep', 'call_letgo_yes']);
    const yes = armed.actions[1]!.command;
    expect(yes.kind === 'dispatch' && canPerform(s, yes.action, s.minute).ok).toBe(true);
    expect(text(armed)).toContain(t('call.supply_column.cost'));
  });

  it('says on the button why no squad can go', () => {
    const s = board('supply_column:scattered');
    for (const c of s.colonists) if (c.soldier) c.soldier.fatigueUntil = s.minute + 600;
    const send = callCardModel(s, first(s).id, s.minute)!.actions[0]!;
    expect(send.enabled).toBe(false);
    expect(send.reasonKey).toBe('colony.error.call_no_squad');
  });

  it('gives both chances for a false call and never says which it is', () => {
    const s = board('pod_beacon:false_call');
    const other: ColonyState = structuredClone(s);
    first(other).trap = !first(s).trap;
    const a = callCardModel(s, first(s).id, s.minute)!;
    const b = callCardModel(other, first(other).id, other.minute)!;
    expect(text(a)).toEqual(text(b));
    expect(text(a)).toMatch(/\d+% \(\w+\), or \d+% \(\w+\) if it is bait/);
    const draft = openingCallDraft(s, first(s).id, s.minute)!;
    const brief = briefingModel(s, 'recovery', first(s).hex, draft, s.minute)!;
    expect(text(brief.sheet)).toMatch(/\d+% \(\w+\), or \d+% \(\w+\) if it is bait/);
    expect(brief.loot).toEqual(
      briefingModel(other, 'recovery', first(other).hex, draft, other.minute)!.loot,
    );
  });

  it('keeps the picture under the buttons on a short screen', () => {
    const s = board('pod_beacon:guest');
    const m = callCardModel(s, first(s).id, s.minute, { compact: true })!;
    expect(m.rows.find((r) => r.kind === 'card')?.top).toBeFalsy();
  });
});

describe('the list', () => {
  it('keeps a pair together', () => {
    const s = board('pod_beacon:guest,listening_post:hard_light');
    const groups = callListModel(s, s.minute);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.paired).toBe(true);
    expect(groups[0]!.blocks).toHaveLength(2);
  });
});

describe('the briefing of a call', () => {
  it('launches the call the rules accept, Silent where the call asks for it', () => {
    const s = board('quiet_ground:borrowed_ground');
    const c = first(s);
    for (const mode of ['auto', 'manual'] as const) {
      const draft = { ...openingCallDraft(s, c.id, s.minute)!, mode };
      const action = launchAction('scout', c.hex, draft);
      expect(action).toMatchObject({ callId: c.id, doctrine: 'silent' });
      expect(canPerform(s, action, s.minute)).toEqual({ ok: true });
    }
    const brief = briefingModel(s, 'scout', c.hex, openingCallDraft(s, c.id, s.minute)!, s.minute)!;
    expect(brief.sheet.actions.find((a) => a.id === 'doctrine')!.enabled).toBe(false);
  });

  it('warns that the fallen stay dead by hand, and of the long walk home', () => {
    const s = board('storm_salvage:no_dropship');
    const c = first(s);
    const draft = openingCallDraft(s, c.id, s.minute)!;
    const auto = briefingModel(s, 'gather', c.hex, draft, s.minute)!;
    const hand = briefingModel(s, 'gather', c.hex, { ...draft, mode: 'manual' }, s.minute)!;
    const lost = t('ui.squads.brief.lost_for_good');
    expect(text(auto.sheet)).not.toContain(lost);
    expect(text(hand.sheet)).toContain(lost);
    expect(above(auto.sheet)).toContain(t('ui.calls.walk_home'));
    // the walk: the rules' own minutes, not the dropship's
    const ground = auto.backMinutes;
    expect(ground).toBeGreaterThan(auto.outMinutes);
    expect(ground).toBeGreaterThanOrEqual(walkHomeMinutes(0));
  });

  it('leaves out those who went on the other call of the pair', () => {
    const s = board('pod_beacon:guest,listening_post:hard_light');
    const [a, b] = s.calls!.open as [Call, Call];
    const went = openingCallDraft(s, a.id, s.minute)!.soldierIds[0]!;
    b.spent = [went];
    expect(callCandidates(s, s.minute, b.id).map((x) => x.id)).not.toContain(went);
    expect(openingCallDraft(s, b.id, s.minute)!.soldierIds).not.toContain(went);
  });
});

describe('the war table', () => {
  it('draws the ring under the marker, and the link over it', () => {
    const s = board('pod_beacon:guest,listening_post:hard_light');
    const [a] = s.calls!.open as [Call, Call];
    const marks = callMarkers(s, s.minute, 0, true, new Set());
    const mine = marks.filter((m) => m.callId === a.id);
    expect(mine.map((m) => m.kind)).toEqual(['call_ring', 'call', 'call_mark']);
    expect(mine[0]!.key).toBe(callRingKey(a.closesAt - s.minute, a.closesAt - a.openedAt, 0));
    expect(mine[1]!.key).toBe(edenKeys.callMarker(a.archetype, 0));
    const late = callMarkers(s, a.closesAt - CALL_LAST_HOURS * 60 + 30, 0, true, new Set());
    expect(late.find((m) => m.id === `${a.id}:ring`)!.key).toContain('eden.call.last');
  });

  it('holds frame 0 under reduced motion', () => {
    const s = board('pod_beacon:guest');
    const keys = (time: number, still: boolean) =>
      callMarkers(s, s.minute, time, still, new Set()).map((m) => m.key);
    expect(keys(600, true)).toEqual(keys(0, true));
    expect(keys(600, false)).not.toEqual(keys(0, false));
  });

  it('steps aside, without its ring, on a hex something else is on, and a tap there goes to the other', () => {
    const s = board('pod_beacon:guest');
    const c = first(s);
    const [plain] = callMarkers(s, s.minute, 0, true, new Set()).filter((m) => m.kind === 'call');
    const aside = callMarkers(s, s.minute, 0, true, new Set([c.hex]));
    expect(aside.some((m) => m.kind === 'call_ring')).toBe(false);
    expect(aside[0]).toMatchObject({ x: plain!.x + CALL_ASIDE.x, y: plain!.y + CALL_ASIDE.y });
    const story = {
      id: 'story:x',
      missionId: '',
      kind: 'story' as const,
      key: 'k',
      x: plain!.x,
      y: plain!.y,
      alpha: 1,
    };
    const hit = markerAt([story, ...aside], (x, y) => ({ x, y }), plain!.x, plain!.y - 8, 40);
    expect(hit!.kind).toBe('story');
    const onCall = markerAt(
      [story, ...aside],
      (x, y) => ({ x, y }),
      aside[0]!.x,
      aside[0]!.y - 8,
      40,
    );
    expect(onCall!.callId).toBe(c.id);
  });

  it("opens the call from its hex's sheet too", () => {
    const s = board('pod_beacon:guest');
    const c = first(s);
    const m = hexSheetModel(s, c.hex, s.minute)!;
    expect(m.actions[0]).toMatchObject({ id: 'open_call', command: { arg: c.id } });
    expect(above(m)).toContain(t('call.pod_beacon.name'));
  });
});

describe('the news', () => {
  it('says a call once when it opens and once in its last hours', () => {
    const s = board('pod_beacon:guest');
    const c = first(s);
    const said = new Set<string>();
    expect(callNews(s, s.minute, said)).toContain(t('call.pod_beacon.name'));
    expect(callNews(s, s.minute + 1, said)).toBeNull();
    expect(callNews(s, c.closesAt - 30, said)).toContain('Last hours');
    expect(callNews(s, c.closesAt - 29, said)).toBeNull();
  });
});

describe('the dev pairings', () => {
  it('keeps only pairings the data allows', () => {
    expect(parsePairings('pod_beacon:guest,nope:guest,quiet_ground:hard_light')).toEqual([
      { archetype: 'pod_beacon', twist: 'guest' },
    ]);
  });
});

describe('the battle of a call', () => {
  /** The battle a call's hand-played squad meets. */
  function fight(pairing: string) {
    let s = board(pairing);
    const c = first(s);
    const draft = { ...openingCallDraft(s, c.id, s.minute)!, mode: 'manual' as const };
    const sent = applyAction(
      s,
      launchAction(getArchetype(c.archetype).kind, c.hex, draft),
      s.minute,
    );
    if (!sent.ok) throw new Error(sent.error);
    s = simulate(sent.state, sent.state.missions[0]!.arriveAt).state;
    const spec = missionBattleSpec(s, s.missions[0]!.id)!;
    return { s, spec, state: buildMissionBattle(spec, {}) };
  }

  it('picks the listening post and its hard light by id, both of them pylons', () => {
    const { s, spec, state } = fight('listening_post:hard_light');
    // by id, whichever stands first in the list
    state.pois!.sort((x) => (x.id === state.hardLight!.poiId ? -1 : 1));
    expect(state.pois![0]!.id).toBe(state.hardLight!.poiId);
    const pieces = callPieces(state, spec.call!);
    const light = pieces.find((p) => p.s === 'hard_light')!;
    const post = pieces.find((p) => p.s === 'listening_core')!;
    expect(post.pos).not.toEqual(light.pos);
    const core = groundWarSprites(state, s, spec, null).find((g) => g.id === 'core')!;
    expect(core.pos).toEqual(post.pos);
    expect(callNotes(state, spec.call!, null)).toContain(t('battle.call.hard_light'));
  }, 60_000);

  it('marks the guest and says to bring them home', () => {
    const { spec, state } = fight('pod_beacon:guest');
    expect(callMarks(state, spec.call!).get(spec.call!.guest!)).toBe('guest');
    expect(callNotes(state, spec.call!, 'Ana').join()).toContain('Ana');
    expect(callPieces(state, spec.call!).map((p) => p.s)).toContain('call_pod');
  }, 60_000);

  it('shows the way out with no dropship and names the second wave by its turn', () => {
    const walk = fight('storm_salvage:no_dropship');
    expect(callPieces(walk.state, walk.spec.call!).map((p) => p.s)).toContain('walk_out');
    const wave = fight('supply_column:second_wave');
    expect(callNotes(wave.state, wave.spec.call!, null)).toContain(
      t('battle.call.wave', { turn: wave.spec.call!.wave!.turn }),
    );
  }, 60_000);

  it('marks the courier of a hunt', () => {
    const { spec, state } = fight('courier_hunt:scattered');
    const marks = [...callMarks(state, spec.call!)];
    expect(marks).toHaveLength(1);
    expect(marks[0]![1]).toBe('courier');
  }, 60_000);
});

describe("Wren's tip", () => {
  const ctx = { busy: false, elapsedMs: 0, hasSelected: false, builtSomething: false };
  const memory = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  };
  /** Every tip the engine shows over half an hour, each closed with "Got it" at once. */
  const shown = (engine: TipEngine, state: ColonyState, from = 0): string[] => {
    const ids: string[] = [];
    for (let at = from; at < from + 30 * 60_000; at += 1000) {
      const def = engine.update(state, ctx, at);
      if (def) ids.push(def.id);
      engine.dismiss(at);
    }
    return ids;
  };

  it('comes with a call, not before it, once on the device', () => {
    const tip = TIPS.find((x) => x.id === 'calls')!;
    expect(tip.when(colony('act2'), ctx)).toBe(false);
    const open = board('pod_beacon:guest');
    const storage = memory();
    expect(shown(new TipEngine(storage), open).filter((id) => id === 'calls')).toEqual(['calls']);
    expect(shown(new TipEngine(storage), open)).not.toContain('calls');
  });

  it('is silenced by "Skip tips"', () => {
    const engine = new TipEngine(memory());
    engine.skipAll();
    expect(shown(engine, board('pod_beacon:guest'))).not.toContain('calls');
  });
});

describe('a Silent-only call', () => {
  it('stays Silent through the Mode button and launches by hand and on Auto', () => {
    const s = board('quiet_ground');
    const call = first(s);
    const ids = callCandidates(s, s.minute, call.id)
      .slice(0, 4)
      .map((c) => c.id);
    const auto = { ...openingCallDraft(s, call.id, s.minute)!, soldierIds: ids };
    const manual = switchMode(auto, 'scout', true);
    const back = switchMode(manual, 'scout', true);
    expect([manual.mode, back.mode]).toEqual(['manual', 'auto']);
    for (const d of [manual, back]) {
      expect(d.doctrine).toBe('silent');
      const m = briefingModel(s, 'scout', call.hex, d, s.minute);
      expect(m?.launch).toEqual({ enabled: true });
      const action = launchAction('scout', call.hex, d);
      expect(applyAction(structuredClone(s), action, s.minute).ok).toBe(true);
    }
  });
});

describe('the briefing', () => {
  const paid = (rows: { text: string }[]): string[] =>
    rows.map((r) => r.text).filter((x) => x.startsWith(t('ui.calls.pays', { pay: '' }).trim()));

  it('says the pay in the card words for every kind of call, by hand and on Auto', () => {
    for (const a of ARCHETYPES) {
      const s = board(a.id);
      const call = first(s);
      const card = paid(callCardModel(s, call.id, s.minute)!.rows);
      expect(card, a.id).toHaveLength(1);
      const opening = openingCallDraft(s, call.id, s.minute)!;
      for (const mode of ['auto', 'manual'] as const) {
        const m = briefingModel(s, a.kind, call.hex, { ...opening, mode }, s.minute)!;
        expect(paid(m.sheet.rows), `${a.id} ${mode}`).toEqual(card);
        expect(text(m.sheet)).not.toContain(t('ui.squads.brief.loot'));
      }
    }
  }, 60_000);

  it('says what Auto brings home of the goods, salvage too, and never whether a false call is bait', () => {
    const s = board('storm_salvage');
    const call = first(s);
    call.pay = { alloys: 200, salvage: 40 };
    const draft = openingCallDraft(s, call.id, s.minute)!;
    const rows = (mode: 'auto' | 'manual'): string =>
      text(briefingModel(s, 'gather', call.hex, { ...draft, mode }, s.minute)!.sheet);
    expect(rows('auto')).toContain(
      t('ui.calls.brief_goods', { loot: '+180 Alloys, +36 Precursor salvage' }),
    );
    call.twist = 'false_call';
    call.trapOdds = 25;
    call.trap = false;
    const honest = rows('auto');
    call.trap = true;
    expect(rows('auto')).toBe(honest);
  });
});

describe('a call mission’s name', () => {
  it('is the call’s own in the event lines, the sheets and the report, never a Kindling recovery', () => {
    const s = board('pod_beacon');
    const call = first(s);
    const d = { ...openingCallDraft(s, call.id, s.minute)!, mode: 'auto' as const };
    const sent = applyAction(s, launchAction('recovery', call.hex, d), s.minute);
    expect(sent.ok).toBe(true);
    const m = sent.state.missions[0]!;
    const own = t('call.pod_beacon.name');
    const borrowed = t('mission.kind.recovery');
    expect(kindName(m)).toBe(own);
    expect(
      rowText(
        rosterModel(sent.state, s.minute).entries.find(
          (e) => e.kind === 'soldier' && e.mission,
        ) as SoldierRow,
      ).status,
    ).toContain(own);
    const done = simulate(sent.state, s.minute + 3000);
    const events = [...sent.events, ...done.events];
    const lines = events
      .filter((e) => e.type === 'mission_launched' || e.type === 'mission_resolved')
      .map((e) => eventText(e, done.state));
    expect(lines).toHaveLength(2);
    const report = reportModel(buildColonyReport(s, done.state, events), lookupFrom(s, done.state));
    for (const line of [...lines, ...report.lines.map((l) => l.text)]) {
      expect(line).not.toContain(borrowed);
    }
    expect(lines.join('\n')).toContain(own);
    expect(report.lines.map((l) => l.text).join('\n')).toContain(own);
  });
});

describe('a call with a guest', () => {
  it('names the guest on the short card and in the briefing’s squad list', () => {
    const s = board('pod_beacon:guest');
    const call = first(s);
    const g = s.colonists.find((c) => c.id === call.guestId)!;
    const short = callCardModel(s, call.id, s.minute, { compact: true })!;
    expect(above(short)).toContain(t(g.givenKey));
    const draft = openingCallDraft(s, call.id, s.minute)!;
    const m = briefingModel(s, 'recovery', call.hex, draft, s.minute)!;
    const row = m.sheet.rows.find((r) => r.value === t('call.twist.guest.name'));
    expect(row?.text).toContain(t(g.givenKey));
    s.colonists = s.colonists.filter((c) => c.id !== g.id);
    expect(above(callCardModel(s, call.id, s.minute, { compact: true })!)).toContain(
      t('ui.calls.guest_gone'),
    );
  });
});

describe('Back in a briefing', () => {
  it('stands within the first three rows of buttons, before the support ones', () => {
    const s = board('pod_beacon');
    const call = first(s);
    const draft = openingCallDraft(s, call.id, s.minute)!;
    const ids = briefingModel(s, 'recovery', call.hex, draft, s.minute)!.sheet.actions.map(
      (a) => a.id,
    );
    // two to a row on a phone
    expect(ids.indexOf('back')).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf('back')).toBeLessThan(6);
  });
});

describe('a finale’s start button', () => {
  it('says how many soldiers are out answering a call, and the card says nothing of it', () => {
    const s = board('pod_beacon');
    expect(soldiersOutRows(s)).toEqual([]);
    const call = first(s);
    const d = openingCallDraft(s, call.id, s.minute)!;
    const sent = applyAction(s, launchAction('recovery', call.hex, d), s.minute).state;
    const n = sent.missions[0]!.soldierIds.length;
    expect(soldiersOutRows(sent).map((r) => r.text)).toEqual([t('ui.calls.soldiers_out', { n })]);

    const plough = stageBossBattle(sent, 'plough');
    const hex = plough.campaign.sites!.plough!;
    const line = t('ui.calls.soldiers_out', { n });
    expect(text({ rows: storyBriefRows(plough, hex) })).toContain(line);

    const night = structuredClone(sent);
    night.campaign.phase = 'hold';
    night.campaign.hold = {
      status: 'ready',
      hex: night.eden.landing,
      elapsed: 0,
      waves: 0,
      sacrifice: null,
      bonus: 0,
      attempts: 0,
    };
    expect(text(holdSheet(night, night.minute, { kind: 'menu' }))).toContain(line);

    const road = structuredClone(at('convoy'));
    road.missions = sent.missions;
    const escort = { kind: 'escort' as const, route: 'river' as const, ids: [] };
    expect(text(convoySheet(road, road.minute, escort)!)).toContain(line);
    road.missions = [];
    expect(text(convoySheet(road, road.minute, escort)!)).not.toContain(line);
  }, 60_000);
});
