/** Fixes from the M3c3 review: timings, odds, place words, the one-sheet rule's pure parts, enlist costs. */
import { describe, expect, it } from 'vitest';
import {
  AUTO_LOOT_FACTOR,
  CHANCE_MAX,
  DOCTRINES,
  INTEL_FULL_MINUTES,
  MANUAL_WAIT_MINUTES,
  MIN_SQUAD,
} from '../../src/data/missions/balance';
import { afterAction } from '../../src/game/squads/afterAction';
import type { ResolvedEvent } from '../../src/game/squads/afterAction';
import {
  briefingModel,
  defaultDraft,
  draftShortfall,
  hexLaunchGate,
  launchAvailability,
} from '../../src/game/squads/briefingModel';
import type { Draft } from '../../src/game/squads/briefingModel';
import { enlistCandidates, lossText, roomLoss } from '../../src/game/squads/enlistPlan';
import {
  autoResolveAt,
  lootPercent,
  missionSheetModel,
  missionStripLine,
  timeLeft,
} from '../../src/game/squads/missionSheet';
import { rowText } from '../../src/game/squads/rosterText';
import { rosterModel, rowIndexAt } from '../../src/game/squads/rosterModel';
import {
  chanceBand,
  chanceText,
  compassOf,
  placeLabel,
  spanText,
} from '../../src/game/squads/squadText';
import { soldierSheetModel } from '../../src/game/squads/soldierSheet';
import { hexSheetModel } from '../../src/game/eden/hexSheet';
import { eventText } from '../../src/game/colony/colonyText';
import { t } from '../../src/i18n';
import { fieldOdds, timeoutResolveAt } from '../../src/shared/colony';
import type { ColonyState, MissionKind } from '../../src/shared/colony';
import { baseWithSquad, launch, mission, must, soldier, stepTo, target } from '../missions/helpers';
import { runningColony, uniformColony } from '../colony/helpers';

const ctx = (nowMs: number, resultPending = false) => ({ nowMs, resultPending });
const kv = (rows: { kind: string; text: string; value?: string }[], text: string) =>
  rows.find((r) => r.kind === 'kv' && r.text === text)?.value;

describe('the timeout resolution minute (#2)', () => {
  const kinds: { kind: MissionKind; feature?: 'relay' | 'stronghold' }[] = [
    { kind: 'scout' },
    { kind: 'gather' },
    { kind: 'capture', feature: 'relay' },
    { kind: 'assault', feature: 'stronghold' },
  ];
  for (const { kind, feature } of kinds) {
    it(`names the minute an unattended ${kind} resolves, found by stepping the sim`, () => {
      const { s, ids } = baseWithSquad(1, 0);
      const hex = target(s, 2, 0, 'canyon', feature);
      const out = must(s, launch(kind, hex, ids, 'manual'));
      const contact = stepTo(out, mission(out).arriveAt).state;
      const m = mission(contact);
      expect(m.status).toBe('awaiting_battle');
      const expected = timeoutResolveAt(m)!;
      expect(autoResolveAt(m)).toBe(expected);
      let cur = contact;
      let resolvedAt = -1;
      while (cur.minute < contact.minute + 24 * 60) {
        cur = stepTo(cur, cur.minute + 1).state;
        if (mission(cur).result) {
          resolvedAt = cur.minute;
          break;
        }
      }
      expect(resolvedAt).toBe(expected);
      // the wait is never skipped and the work is never faster than an auto mission's
      expect(expected).toBeGreaterThan(m.contactAt! + MANUAL_WAIT_MINUTES);
    });
  }

  it('is the strip and the sheet countdown alike, in one time format', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const out = must(s, launch('scout', hex, ids.slice(0, 4), 'manual'));
    const state = stepTo(out, mission(out).arriveAt).state;
    const m = mission(state);
    const nowMs = (m.contactAt! + 10) * 60_000;
    const sheet = missionSheetModel(state, m.id, ctx(nowMs), m.contactAt! + 10)!;
    const eta = sheet.rows.find((r) => r.text === t('ui.squads.mission.auto_in'))!;
    expect(eta.value).toBe(timeLeft(timeoutResolveAt(m)!, nowMs));
    const strip = missionStripLine(state, nowMs)!;
    // the banner counts to the same minute as the sheet (it used to say 46 min where the sheet said 5 h 46 min)
    expect(strip.text).toContain(timeLeft(timeoutResolveAt(m)!, nowMs));
    // the strip's words change once a minute, not every second (no per-second redraw of the map)
    expect(missionStripLine(state, nowMs + 1000)!.text).toBe(strip.text);
    expect(missionStripLine(state, nowMs + 61_000)!.text).not.toBe(strip.text);
  });
});

describe('who can go, with wounded about (#3)', () => {
  function woundedRoster(wounded = 1) {
    const { s, ids } = baseWithSquad(1, 0, ['rifleman', 'marksman', 'heavy', 'engineer']);
    for (let i = 0; i < wounded; i++) soldier(s, ids[i]!).woundedUntil = 26 + i;
    return { s, ids };
  }

  it('keeps the hex action on when the rules allow the launch, wounded or not', () => {
    const { s } = woundedRoster();
    const hex = target(s, 2, 0, 'flats');
    expect(hexLaunchGate(s, 'scout', hex, 0)).toEqual({ enabled: true });
    const action = hexSheetModel(s, hex, 0)!.actions.find((a) => a.id === 'mission_scout')!;
    expect(action.enabled).toBe(true);
    expect(action.reasonKey).toBeUndefined();
  });

  it('pre-picks the wounded to make four, and says when they will be fit', () => {
    const { s, ids } = woundedRoster();
    const d = defaultDraft(s, 'scout', 0);
    expect(d.soldierIds).toHaveLength(MIN_SQUAD);
    expect(d.soldierIds).toContain(ids[0]);
    expect(launchAvailability(s, 'scout', target(s, 2, 0, 'flats'), d, 0).enabled).toBe(true);
    expect(draftShortfall(s, d, 0)).toEqual({ ready: 3, wounded: 1, fitIn: 26 });
    const hex = target(s, 2, 0, 'flats');
    const b = briefingModel(s, 'scout', hex, d, 0)!;
    const row = b.sheet.rows.find((r) => r.kind === 'warn' && r.text.includes('wounded'))!;
    expect(row.text).toBe(t('ui.squads.brief.shortfall', { ready: 3, wounded: 1, time: '26 min' }));
    expect(b.launch.enabled).toBe(true);
  });

  it('counts the wounded as healed in the odds when they will be fit by the roll', () => {
    const { s, ids } = woundedRoster();
    const hex = target(s, 2, 0, 'flats');
    const d = defaultDraft(s, 'gather', 0);
    const b = briefingModel(s, 'gather', hex, d, 0)!;
    // out takes ~46 min and the wound runs out at 26: judged at the roll, nobody is hurt
    const fit = soldier(s, ids[0]!);
    fit.woundedUntil = 0;
    const healed = briefingModel(s, 'gather', hex, d, 0)!;
    expect(b.odds!.strength).toBe(healed.odds!.strength);
  });

  it('still refuses for the target, a busy hex and the squad limit, and for too few soldiers free', () => {
    const { s } = woundedRoster();
    const held = '0,0';
    expect(hexLaunchGate(s, 'gather', held, 0).enabled).toBe(false);
    const hex = target(s, 2, 0, 'flats');
    expect(hexLaunchGate(s, 'capture', hex, 0).enabled).toBe(false); // not a capturable feature
    const few = baseWithSquad(1, 0, ['rifleman', 'marksman', 'heavy']);
    const h2 = target(few.s, 2, 0, 'flats');
    expect(hexLaunchGate(few.s, 'scout', h2, 0)).toEqual({
      enabled: false,
      reasonKey: 'ui.squads.reason.too_few',
    });
    const out = must(s, launch('scout', hex, defaultDraft(s, 'scout', 0).soldierIds));
    expect(hexLaunchGate(out, 'scout', hex, 0).reasonKey).toBe('colony.error.mission_hex_busy');
  });
});

describe('odds the roll will use (#4, #5)', () => {
  it('judges the hex as it will be on arrival and warns when full intel fades', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const minute = 100;
    s.minute = minute;
    s.intel[hex] = minute - (INTEL_FULL_MINUTES - 5); // full now, for five more minutes
    const d = defaultDraft(s, 'gather', minute);
    const b = briefingModel(s, 'gather', hex, d, minute)!;
    expect(b.intel).toBe('partial'); // what the roll will see
    expect(b.odds!.parts.intel).toBe(10);
    const sub = b.sheet.rows.filter((r) => r.kind === 'sub').map((r) => r.text);
    expect(sub.some((x) => x.includes('full now') || x.includes('full'))).toBe(true);
    expect(b.sheet.rows.some((r) => r.kind === 'warn' && r.text.includes('arrives'))).toBe(true);
    // and the roll does exactly that
    const out = must(s, launch('gather', hex, d.soldierIds));
    const m0 = mission(out);
    const done = stepTo(out, m0.completeAt! + 1).state;
    const m = mission(done);
    expect(m.intel).toBe('partial');
    expect(m.result!.chance).toBe(b.odds!.chance);
  });

  it('shows the Cautious odds of a hand-played mission nobody fights', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const d: Draft = { soldierIds: ids.slice(0, 4), doctrine: 'aggressive', mode: 'manual' };
    const b = briefingModel(s, 'gather', hex, d, 0)!;
    expect(b.ifLeftAlone).toBe(true);
    expect(b.odds!.parts.doctrine).toBe(DOCTRINES.cautious.chance);
    expect(kv(b.sheet.rows, t('ui.squads.brief.chance_alone'))).toBe(chanceText(b.odds!.chance));
    const out = must(s, launch('gather', hex, d.soldierIds, 'manual', { doctrine: 'aggressive' }));
    const contact = stepTo(out, mission(out).arriveAt).state;
    const field = fieldOdds(contact, mission(contact), contact.minute)!;
    expect(field.ifLeftAlone).toBe(true);
    expect(field.odds.chance).toBe(b.odds!.chance);
    let cur = contact;
    while (!mission(cur).result) cur = stepTo(cur, cur.minute + 1).state;
    expect(mission(cur).result!.chance).toBe(b.odds!.chance);
    expect(mission(cur).result!.auto).toBe(true);
  });

  it('the sheet of a mission in the field uses the intel it arrived with', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    s.intel[hex] = 0;
    const out = must(s, launch('gather', hex, ids.slice(0, 4)));
    const m = mission(out);
    const sheetOdds = (st: ColonyState, minute: number) =>
      kv(
        missionSheetModel(st, m.id, ctx(minute * 60_000), minute)!.rows,
        t('ui.squads.mission.odds'),
      );
    // intel is partial by arrival (full lasts a day; the trip is short, so it is still full here)
    expect(sheetOdds(out, 0)).toBe(chanceText(fieldOdds(out, m, 0)!.odds.chance));
    const arrived = stepTo(out, m.arriveAt).state;
    expect(mission(arrived).intel).toBe('full');
    expect(sheetOdds(arrived, arrived.minute)).toBe(
      chanceText(fieldOdds(arrived, mission(arrived), arrived.minute)!.odds.chance),
    );
  });

  it('adds up: a cap row when the sum overshoots, a floor row when it undershoots, and blind means no number', () => {
    const { s, ids } = baseWithSquad(1, 0);
    for (const id of ids) {
      soldier(s, id).weaponMark = 60;
      soldier(s, id).armorMark = 60;
    }
    const hex = target(s, 2, 0, 'flats');
    const strong = briefingModel(s, 'gather', hex, defaultDraft(s, 'gather', 0), 0)!;
    expect(strong.odds!.chance).toBe(CHANCE_MAX);
    expect(strong.sheet.rows.some((r) => r.text === t('ui.squads.brief.capped', { max: 95 }))).toBe(
      true,
    );
    // blind (no intel): the squad's strength is shown, the garrison and its delta are not
    expect(strong.intel).toBe('none');
    expect(strong.sheet.rows.some((r) => r.text.includes('garrison unknown'))).toBe(true);
    expect(
      strong.sheet.rows.some((r) => r.kind === 'kv' && r.text.includes('against garrison')),
    ).toBe(false);
    s.intel[hex] = 0;
    const known = briefingModel(s, 'gather', hex, defaultDraft(s, 'gather', 0), 0)!;
    const force = known.sheet.rows.find(
      (r) => r.kind === 'kv' && r.text.startsWith('Squad ') && r.text.includes('against garrison'),
    )!;
    expect(force.value).toMatch(/^\+\d+%$/);
    const weak = baseWithSquad(1, 0);
    const hard = target(weak.s, 0, 3, 'canyon', 'stronghold');
    const f = briefingModel(weak.s, 'assault', hard, defaultDraft(weak.s, 'assault', 0), 0)!;
    const p = f.odds!.parts;
    expect(p.base + p.intel + p.doctrine + p.alert).toBeLessThan(5);
    expect(f.odds!.chance).toBe(5);
    expect(f.sheet.rows.some((r) => r.text === t('ui.squads.brief.floored', { min: 5 }))).toBe(
      true,
    );
    expect(f.odds!.chance / 100).toBeCloseTo(f.sheet.rows.find((r) => r.kind === 'bar')!.frac!);
  });

  it('colours the odds bar by band: green from 70, amber 40 to 69, red below', () => {
    expect([
      chanceBand(95),
      chanceBand(70),
      chanceBand(69),
      chanceBand(40),
      chanceBand(39),
    ]).toEqual(['good', 'good', 'mid', 'mid', 'bad']);
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const b = briefingModel(s, 'gather', hex, defaultDraft(s, 'gather', 0), 0)!;
    const bar = b.sheet.rows.find((r) => r.kind === 'bar')!;
    expect(bar.tone).toBe(chanceBand(b.odds!.chance));
  });
});

describe('text that matches the rules (#6)', () => {
  it('prints the loot an auto result really pays, doctrine included', () => {
    expect(lootPercent('standard')).toBe(Math.round(AUTO_LOOT_FACTOR * 100));
    expect(lootPercent('cautious')).toBe(
      Math.round(AUTO_LOOT_FACTOR * DOCTRINES.cautious.loot * 100),
    );
    expect(lootPercent('standard')).toBe(90);
    expect(lootPercent('cautious')).toBe(68);
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', hex, ids.slice(0, 4), 'auto', { doctrine: 'cautious' }));
    const m = mission(out);
    const note = missionSheetModel(out, m.id, ctx(0), 0)!.rows.find(
      (r) => r.kind === 'dim' && r.text.includes('Loot'),
    )!;
    expect(note.text).toContain(`${lootPercent('cautious')}%`);
  });

  it('says a hand-played mission pays full if fought, less if left alone, and explains the timeout', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', hex, ids.slice(0, 4), 'manual'));
    const m = mission(out);
    const rows = missionSheetModel(out, m.id, ctx(0), 0)!.rows;
    expect(
      rows.some(
        (r) => r.text === t('ui.squads.mission.loot_manual', { loot: lootPercent('cautious') }),
      ),
    ).toBe(true);
    expect(rows.some((r) => r.kind === 'kv' && r.text === t('ui.squads.mission.odds_alone'))).toBe(
      true,
    );
    expect(rows.find((r) => r.kind === 'sub' && r.text.startsWith('By hand'))).toBeDefined();
    expect(t('ui.squads.mode.manual.effect', { wait: '1 h' })).toContain('1 h');
    expect(t('ui.squads.mode.manual.effect', { wait: '1 h' })).not.toContain('waits for you');
    // past the wait the squad fights without the player: the status says so
    const contact = stepTo(out, m.arriveAt).state;
    const late = stepTo(contact, mission(contact).contactAt! + MANUAL_WAIT_MINUTES + 1).state;
    expect(mission(late).status).toBe('working');
    const sheet = missionSheetModel(late, m.id, ctx(0), late.minute)!;
    expect(sheet.rows[1]!.text).toContain('Fought without you');
    const row = rosterModel(late, late.minute).entries.find((e) => e.kind === 'soldier')!;
    if (row.kind !== 'soldier') throw new Error('not a soldier');
    expect(rowText(row).status).toContain('Fought without you');
  });

  it('files an unattended result as "Fought without you", and shows its outcome once', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const out = must(s, launch('scout', hex, ids.slice(0, 4), 'manual'));
    let cur = stepTo(out, mission(out).arriveAt).state;
    let before = cur;
    let events: ReturnType<typeof stepTo>['events'] = [];
    while (!mission(cur).result) {
      before = cur;
      const r = stepTo(cur, cur.minute + 1);
      cur = r.state;
      events = r.events;
    }
    const e = events.find((x) => x.type === 'mission_resolved') as ResolvedEvent;
    const a = afterAction(cur, before, e)!;
    expect(a.rows[1]!.text).toBe(t('ui.squads.after.how_unattended'));
    const outcome = t(`mission.outcome.${mission(cur).result!.outcome}`);
    expect(a.rows.filter((r) => r.text === outcome)).toHaveLength(1);
  });
});

describe('places in words (#14)', () => {
  it('names a hex by its feature or terrain and its way from the nearest settlement', () => {
    const { s } = baseWithSquad(1, 0);
    const relay = target(s, 3, 0, 'canyon', 'relay');
    expect(placeLabel(s, relay)).toBe('Power relay, 3 hexes E of Landfall Base');
    const flats = target(s, -2, 0, 'flats');
    expect(placeLabel(s, flats)).toBe('Flats, 2 hexes W of Landfall Base');
    expect(placeLabel(s, '0,0')).toBe('Landfall Base');
    expect(placeLabel(s, 'nope')).toBe('?');
    expect(placeLabel(s, relay)).not.toMatch(/\d,\s?-?\d/);
  });

  it('names the eight ways round the table, north up', () => {
    const o = { q: 0, r: 0 };
    expect(compassOf(o, { q: 1, r: 0 })).toBe('e');
    expect(compassOf(o, { q: -1, r: 0 })).toBe('w');
    expect(compassOf(o, { q: 1, r: -1 })).toBe('ne');
    expect(compassOf(o, { q: -1, r: 1 })).toBe('sw');
    expect(compassOf(o, { q: 1, r: 1 })).toBe('se');
    expect(compassOf(o, { q: 1, r: -2 })).toBe('n');
    expect(compassOf(o, { q: -1, r: 2 })).toBe('s');
  });

  it('measures from the landing site before any base stands', () => {
    const s = uniformColony(1, 0);
    expect(placeLabel(s, '2,0')).toMatch(/2 hexes E of the landing site$/);
  });

  it('puts words, not raw coordinates, on the event line and the strip', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, -2, 0, 'flats');
    const out = must(s, launch('gather', hex, ids.slice(0, 4), 'manual'));
    const state = stepTo(out, mission(out).arriveAt).state;
    const line = eventText(
      {
        type: 'mission_resolved',
        minute: 1,
        missionId: 'm1',
        kind: 'gather',
        hex,
        outcome: 'success',
        auto: true,
        injured: [],
        dead: [],
      },
      state,
    );
    expect(line).not.toContain(hex);
    expect(line).toContain('Flats, 2 hexes W of Landfall Base');
    expect(missionStripLine(state, state.minute * 60_000)!.text).not.toContain(hex);
  });

  it('says "Out: Assault at ..." on the soldier sheet, and the stand-down note has no stale job', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 0, 3, 'canyon', 'stronghold');
    const out = must(s, launch('assault', hex, ids.slice(0, 4)));
    const sheet = soldierSheetModel(out, ids[0]!, 0)!;
    const status = sheet.rows.find((r) => r.text.startsWith('Out:'))!;
    expect(status.text).toContain('Assault at');
    expect(status.text).not.toContain('Out on a');
    const note = sheet.rows.find((r) => r.text.startsWith('Stand down returns'))!;
    expect(note.text).not.toContain('now:');
  });

  it('prints garrison pods with proper plurals', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 3, 0, 'canyon', 'stronghold');
    s.intel[hex] = 0;
    const b = briefingModel(s, 'assault', hex, defaultDraft(s, 'assault', 10), 10)!;
    const pods = b.sheet.rows.filter((r) => /^Pod \d+: /.test(r.text)).map((r) => r.text);
    expect(pods.length).toBeGreaterThan(0);
    expect(pods.join(' ')).not.toMatch(/\b1 \w+s\b/); // never "1 Pickets"
    expect(pods.join(' ')).not.toMatch(/\b[2-9] (Mote|Picket|Sentinel|Lancer)\b/); // "2 Picket" is wrong
  });

  it('spans read the same everywhere', () => {
    expect(spanText(83)).toBe('1 h 23 min');
    expect(timeLeft(83, 0)).toBe('1 h 23 min');
    expect(timeLeft(1, 59_999)).toBe('1 min');
  });
});

describe('enlisting shows what leaves the ship (#16)', () => {
  it('lists each colonist with the room output lost, idle crew first on equal fit', () => {
    const s = runningColony(3, 0);
    const worker = s.colonists.find((c) => c.roomId !== null)!;
    const idle = s.colonists.find((c) => c.roomId === null)!;
    const loss = roomLoss(s, worker);
    expect(loss).not.toBeNull();
    expect(loss!.perHour).toBeGreaterThan(0);
    expect(lossText(loss)).toContain('/h at');
    expect(lossText(roomLoss(s, idle))).toBe(t('ui.squads.enlist.no_loss'));
    // the same fit for everyone (uniform skills): the order is idle hands first, then the smallest loss
    const list = enlistCandidates(s, 'rifleman', 0);
    const at = (id: string) => list.findIndex((c) => c.id === id);
    expect(at(idle.id)).toBeLessThan(at(worker.id));
    const losses = list.map((c) => c.loss?.perHour ?? 0);
    expect(losses).toEqual([...losses].sort((x, y) => x - y));
    for (const c of list) expect(c.lossText.length).toBeGreaterThan(0);
    expect(list.find((c) => c.id === worker.id)!.lossText).toBe(lossText(loss));
  });

  it('says in the notice that fit is advisory', () => {
    expect(t('ui.squads.enlist.notice')).toContain('advisory');
    expect(t('ui.squads.confirm.fit_note')).toContain('advisory');
  });
});

describe('roster taps (#15)', () => {
  const list = { x: 10, y: 100, w: 300, h: 200 };
  it('ignores the header, the margins and the gaps, and follows the scroll', () => {
    expect(rowIndexAt(list, 0, 8, 78, 6, 50, 120)).toBe(0);
    expect(rowIndexAt(list, 0, 8, 78, 6, 50, 60)).toBe(-1); // the title above the list
    expect(rowIndexAt(list, 90, 8, 78, 6, 50, 60)).toBe(-1); // scrolled: still the title, not a row off-screen
    expect(rowIndexAt(list, 90, 8, 78, 6, 5, 120)).toBe(-1); // left of the list
    expect(rowIndexAt(list, 0, 8, 78, 6, 50, 100 + 80)).toBe(-1); // the gap between rows
    expect(rowIndexAt(list, 90, 8, 78, 6, 50, 120)).toBe(1);
    expect(rowIndexAt(list, 0, 8, 78, 6, 50, 350)).toBe(-1); // below the list
  });

  it('warns while a battle is open, like one that waits', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', hex, ids.slice(0, 4), 'manual'));
    const contact = stepTo(out, mission(out).arriveAt).state;
    const opened = must(contact, { type: 'openBattle', missionId: mission(contact).id });
    const row = rosterModel(opened, opened.minute).entries.find((e) => e.kind === 'soldier')!;
    if (row.kind !== 'soldier') throw new Error('not a soldier');
    expect(rowText(row).tone).toBe('warn');
  });
});
