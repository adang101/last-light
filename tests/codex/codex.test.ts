import { describe, expect, it } from 'vitest';
import { createColony, serializeColony } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import { markSeen } from '../../src/shared/aegis/online';
import { buildMissionDemo } from '../../src/game/battle/missionDemo';
import { garrisoned, strike } from '../aegisview/helpers';
import { BOSS_UNITS, ENEMIES, PLOUGH_UNITS } from '../../src/data/enemies';
import { hasKey } from '../../src/i18n';
import { PIXEL_UNITS } from '../../src/game/pixel/units';
import { TIPS, TIPS_SEEN_KEY } from '../../src/game/colony/tips';
import { nextCard } from '../../src/game/story/storyModel';
import { seenCards } from '../../src/game/codex/cards';
import { AEGIS_UNITS, codexSections, metUnits } from '../../src/game/codex/model';
import type { CodexSectionId } from '../../src/game/codex/model';
import { codexEntry, codexRoot, codexSection, type CodexHost } from '../../src/game/codex/pages';
import { ReadMarks } from '../../src/game/codex/read';
import { tipsSeen } from '../../src/game/codex/flow';
import { startedStory } from '../campaign/prologuePlayer';
import { at, begun } from '../campaign/actTwoStates';

const none = { tipSeen: () => false };
const sections = (s: ColonyState) => codexSections(s, none);
const section = (s: ColonyState, id: CodexSectionId) => sections(s).find((x) => x.id === id)!;
/** Every word the Codex would show for a colony. */
const words = (s: ColonyState): string =>
  sections(s)
    .flatMap((x) => [x.title, x.count ?? '', ...x.entries.flatMap((e) => [e.title, ...e.body])])
    .join('\n');

/** Names that belong to later than the point they are checked at. */
const ACT_TWO = [
  'Silverrun',
  'Glass Flats',
  'Plough',
  'Stalker',
  'Bulwark',
  'Breaker',
  'Skiff',
  'convoy',
  'Pale sweep',
  'fragment',
];
const LATER = ['Pyre', 'Castellan', 'Triad', 'sealed orders', 'Herald'];

const expectAbsent = (s: ColonyState, names: string[]): void => {
  // the section titles name no story matter
  const shown = sections(s)
    .flatMap((x) => x.entries.flatMap((e) => [e.title, e.art ?? '', ...e.body]))
    .join('\n');
  for (const name of names) expect(shown, name).not.toMatch(new RegExp(name, 'i'));
};

describe('the Codex shows only what has been met', () => {
  it('a colony the story has not reached has nothing to spoil', () => {
    const s = createColony(4, 0);
    for (const x of sections(s)) expect(x.entries, x.id).toEqual([]);
    expect(section(s, 'archive').count).toBeUndefined();
    expectAbsent(s, [...ACT_TWO, ...LATER, 'Kel-Vas']);
  });

  it('early in Act I counts only Act I', { timeout: 60_000 }, () => {
    const s = startedStory(3);
    expect(section(s, 'archive')).toMatchObject({ entries: [] });
    expect(section(s, 'archive').count).toBeUndefined();
    const act1 = AEGIS_UNITS.filter((u) => u.firstSeenAct === 1).length;
    expect(section(s, 'units').count).toBe(`0 of ${act1} found`);
    expect(section(s, 'logs').count).toBe('1 of 7 found');
    expectAbsent(s, [...ACT_TWO, ...LATER, 'Kel-Vas', 'Hale is aboard', 'one word']);
  });

  it('mid Act I has no later chapter, boss or act', { timeout: 60_000 }, () => {
    const s = startedStory(3);
    s.campaign.chapter = 3;
    s.campaign.won = ['pod'];
    s.campaign.flags.push('hale_joined');
    expect(section(s, 'logs').entries.map((e) => e.id)).toEqual([
      'log:arrival',
      'log:base',
      'log:hale',
    ]);
    expect(section(s, 'units').entries.length).toBeGreaterThan(0);
    expect(seenCards(s).map((c) => c.id)).toEqual(['chapter:1', 'chapter:2', 'chapter:3', 'hale']);
    expectAbsent(s, [...ACT_TWO, ...LATER, 'Kel-Vas', 'Canyon Mouth', 'Hold the Landfall']);
  });

  it('at the start of Act II has nothing from later in it', { timeout: 60_000 }, () => {
    const s = begun(3);
    expect(section(s, 'archive').count).toBe('0 of 1 found');
    expect(section(s, 'logs').entries.map((e) => e.id)).not.toContain('log:river');
    expect(seenCards(s).map((c) => c.id)).toContain('act2:opening');
    expect(seenCards(s).map((c) => c.id)).not.toContain('act2:chapter:6');
    for (const name of ['Plough', 'The probe', 'Grass where', 'Pale sweep passes through'])
      expect(words(s)).not.toContain(name);
    expectAbsent(s, [...LATER, 'Plough']);
  });

  it('at the end of Act II has its logs, fragment and places', { timeout: 60_000 }, () => {
    const s = at('done');
    expect(section(s, 'archive').entries.map((e) => e.id)).toEqual(['fragment:1']);
    expect(section(s, 'logs').count).toBe('13 of 13 found');
    expect(section(s, 'places').entries.map((e) => e.id)).toContain('place:glass_flats');
    expect(seenCards(s).map((c) => c.id)).toContain('act2:plough');
    expectAbsent(s, ['Pyre', 'Triad', 'sealed orders', 'Herald']);
  });

  it('counts the tips this device has shown', () => {
    const stored = new Map([[TIPS_SEEN_KEY, JSON.stringify(['welcome'])]]);
    const tipSeen = tipsSeen({ getItem: (k) => stored.get(k) ?? null });
    const s = createColony(4, 0);
    const t = codexSections(s, { tipSeen }).find((x) => x.id === 'tutorials')!;
    expect(t.entries.map((e) => e.id)).toEqual(['tip:welcome']);
    for (const tip of TIPS) expect(hasKey(`codex.tip.${tip.id}`), tip.id).toBe(true);
  });
});

describe('the story cards played again', () => {
  it('are the ones the story showed, in the same words', { timeout: 60_000 }, () => {
    for (const s of [startedStory(3), begun(3), at('ch6'), at('ch8'), at('convoy')]) {
      const seen = new Set<string>();
      for (let card = nextCard(s, (id) => seen.has(id)); card;) {
        const again = seenCards(s).find((c) => c.id === card!.id);
        if (card.id !== 'act2:sweep') {
          expect(again, card.id).toBeDefined();
          expect(again).toMatchObject({
            art: card.art,
            title: card.title,
            lines: card.lines,
            kicker: card.kicker,
          });
        }
        seen.add(card.id);
        card = nextCard(s, (id) => seen.has(id));
      }
      expect(seen.size).toBeGreaterThan(0);
    }
  });
});

describe('reading the Codex', () => {
  it('opens every page and leaves the save byte for byte', { timeout: 60_000 }, () => {
    const s = at('done');
    const before = serializeColony(s);
    let opened = 0;
    const marks = new ReadMarks(0, null);
    const host: CodexHost = {
      scene: { textures: { exists: () => true, remove: () => {} } } as unknown as Phaser.Scene,
      state: () => s,
      context: { tipSeen: () => true },
      marks,
      open: (page) => void page.options(),
      openKindlings: () => {},
      replay: (_card, after) => after(),
    };
    codexRoot(host)
      .options()
      .rows.forEach((r) => r.onPick());
    for (const x of codexSections(s, host.context)) {
      if (x.id === 'kindlings') continue;
      codexSection(host, x.id)
        .options()
        .rows.forEach((r) => r.onPick());
      for (const e of x.entries) {
        const rows = codexEntry(host, x.id, e.id).options().rows;
        rows.forEach((r) => r.onPick());
        expect(marks.has(e.id)).toBe(true);
        opened++;
      }
    }
    expect(opened).toBeGreaterThan(30);
    expect(serializeColony(s)).toBe(before);
  });
});

describe('the Aegis files', () => {
  it('have one for every Aegis unit in the data, with words and a picture', () => {
    const inData = [...ENEMIES, ...BOSS_UNITS, ...PLOUGH_UNITS].filter((u) => u.faction === 'vael');
    expect(AEGIS_UNITS.map((u) => u.id).sort()).toEqual(inData.map((u) => u.id).sort());
    const s = createColony(1, 0);
    s.campaign.mode = 'story';
    s.campaign.act = 3;
    s.met = inData.map((u) => u.id);
    const files = section(s, 'units').entries;
    expect(files).toHaveLength(inData.length);
    for (const u of inData) {
      expect(PIXEL_UNITS[u.id as keyof typeof PIXEL_UNITS], u.id).toBeDefined();
      const file = files.find((f) => f.id === `unit:${u.id}`)!;
      expect(file.body).toHaveLength(3);
      expect(file.body.join(' ')).not.toMatch(/\b(enemy|boss|battle)\./);
    }
  });

  /** One jump and seven-minute steps to `end` note the same units; returns them. */
  const both = (start: ColonyState, end: number): string[] => {
    const here = (x: ColonyState, m: number) => simulate(markSeen(cloneState(x), m), m).state;
    const jump = here(start, end);
    let steps = start;
    for (let m = start.minute + 7; m < end; m += 7) steps = here(steps, m);
    steps = here(steps, end);
    expect(steps.met).toEqual(jump.met);
    return jump.met ?? [];
  };

  it('notes a unit when a squad reaches it, in one jump or many', { timeout: 60_000 }, () => {
    const s = begun(3);
    s.aegis.attacks = [];
    delete s.met;
    const demo = buildMissionDemo({ kind: 'capture', intel: 'full', nowMinute: s.minute });
    const m = structuredClone(demo.state.missions[0]!);
    Object.assign(m, {
      mode: 'auto',
      status: 'outbound',
      arriveAt: s.minute + 30,
      completeAt: s.minute + 90,
      contactAt: null,
      openedAt: null,
      soldierIds: [],
    });
    delete m.event;
    s.missions = [m];
    expect(both(s, s.minute + 20)).toEqual([]);
    expect(both(s, s.minute + 60).length).toBeGreaterThan(0);
  });

  it('notes the force that lands on held land, not one still inbound', { timeout: 60_000 }, () => {
    const { s, hex } = garrisoned();
    s.missions = [];
    strike(s, hex);
    expect(both(s, s.minute + 30)).toEqual([]);
    expect(both(s, s.minute + 90).length).toBeGreaterThan(0);
  });

  it('takes what the story won from a save that noted nothing', { timeout: 60_000 }, () => {
    const s = at('done');
    delete s.met;
    expect([...metUnits(s)]).toEqual(expect.arrayContaining(['kel_vas', 'plough_core', 'warden']));
  });
});
