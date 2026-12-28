/** Story text in pages: every word reaches the player, in order, at the size it was asked for, on every screen. */
import { describe, expect, it, vi } from 'vitest';
import { codexSections } from '../../src/game/codex/model';
import { seenCards } from '../../src/game/codex/cards';
import { onSay, forgetAnnouncements } from '../../src/game/access/announce';
import { writeSetting } from '../../src/game/settings';
import { AfterActionPanel } from '../../src/game/battle/AfterActionPanel';
import { EndingScene } from '../../src/game/story/EndingScene';
import { fitPages, onOneSheet, sheetText, writtenPages } from '../../src/game/story/pages';
import { StoryUi } from '../../src/game/story/StoryUi';
import { storyMemory } from '../../src/game/story/storyMemory';
import type { CardModel } from '../../src/game/story/storyModel';
import { fontPx } from '../../src/game/ui/theme';
import { t, tables } from '../../src/i18n';
import { audit } from '../accessibility/audit';
import { fakeScene, Text, type FakeScene, type Obj } from '../accessibility/fakePhaser';
import { at } from '../campaign/actTwoStates';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));
const ink: object = new Proxy(() => ink, { get: () => ink, apply: () => ink });
vi.stubGlobal('location', { search: '' });
vi.stubGlobal('document', {
  createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ink }),
});
vi.stubGlobal(
  'ImageData',
  class {
    data: Uint8ClampedArray;
    constructor(a: unknown, b: number) {
      this.data = a instanceof Uint8ClampedArray ? a : new Uint8ClampedArray((a as number) * b * 4);
    }
  },
);
const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => stored.set(k, v),
  removeItem: (k: string) => stored.delete(k),
});

const flat = (s: string): string => s.replace(/\s+/g, ' ').trim();
const wholeOf = (lines: readonly string[]): string => flat(writtenPages(lines).flat().join(' '));

describe('pages as they were written', () => {
  it('start at a line of three dashes, and paragraphs at a blank line', () => {
    expect(writtenPages(['One.\n\nTwo.\n---\nThree.', 'Four.'])).toEqual([
      ['One.', 'Two.'],
      ['Three.'],
      ['Four.'],
    ]);
    expect(onOneSheet('One.\n---\nTwo.')).toBe('One.\n\nTwo.');
  });

  it('are left alone when they fit', () => {
    const pages = [['One.', 'Two.'], ['Three.']];
    expect(fitPages(pages, () => true)).toEqual(pages);
  });

  it('are cut between paragraphs first, then between sentences, and lose nothing', () => {
    const fits = (max: number) => (page: string[]) => page.join('  ').length <= max;
    expect(fitPages([['One two.', 'Three four.']], fits(12))).toEqual([
      ['One two.'],
      ['Three four.'],
    ]);
    expect(fitPages([['He went. “Dr. Vey is in,” she said. He sat.']], fits(30))).toEqual([
      ['He went.'],
      ['“Dr. Vey is in,” she said.'],
      ['He sat.'],
    ]);
    // a sentence longer than a page goes on over the leaf
    expect(fitPages([['One very long sentence.']], fits(10))).toEqual([
      ['One very'],
      ['long'],
      ['sentence.'],
    ]);
  });
});

interface Inside {
  page: number;
  pages: number;
  cardObjs: Obj[];
  turnCard(): void;
}

function open(card: CardModel, w: number, h: number) {
  const scene = fakeScene(w, h);
  const ui = new StoryUi(
    scene as unknown as Phaser.Scene,
    { state: {}, busy: () => false, changed: () => {}, closeOthers: () => {} } as never,
    storyMemory(0, { getItem: () => null, setItem: () => {} }),
  );
  ui.replay(card, () => {});
  return { scene, ui, inside: ui as unknown as Inside };
}
const texts = (scene: FakeScene): Text[] =>
  scene.all.filter((o): o is Text => o instanceof Text && o.shown);

const SCREENS = [
  [390, 844],
  [360, 640],
  [1440, 900],
  [820, 640],
] as const;

describe('a story card', () => {
  const cards = seenCards(at('done'));

  it.each(SCREENS.flatMap(([w, h]) => [1, 1.5].map((size) => [w, h, size] as const)))(
    'shows all of its words at %i by %i, text size %f',
    { timeout: 60_000 },
    (w, h, size) => {
      writeSetting('textSize', size as 1);
      // the narrow card's words, or a wide one's: at least as large
      const px = (w >= 820 ? [18, 16, 14] : [13]).map((n) => parseFloat(fontPx(n)));
      const goals = ['Build a Salvage Bay', 'Take the wrecked lander']; // (a replayed card has none)
      for (const seen of cards) {
        const card = seen.id.startsWith('chapter') ? { ...seen, goals } : seen;
        const { scene, ui, inside } = open(card, w, h);
        const read: string[] = [];
        const whole = wholeOf(card.lines);
        for (let guard = 0; ui.cardOpen && guard < 40; guard++) {
          expect(audit(scene, w, h), `${card.id}, page ${guard + 1}`).toEqual([]);
          const page = texts(scene).filter(
            (o) => whole.includes(flat(o.text)) && px.includes(o.size),
          );
          expect(page.length > 0 || inside.page === inside.pages - 1, card.id).toBe(true);
          read.push(...page.map((o) => o.text));
          const words = texts(scene).map((o) => o.text);
          expect(words).toContain(
            inside.page < inside.pages - 1 ? t('ui.story.next') : t(card.buttonKey),
          );
          if (inside.page === inside.pages - 1)
            for (const goal of card.goals) expect(words).toContain(`> ${goal}`);
          if (inside.pages > 1)
            expect(words.join('\n')).toContain(
              t('ui.story.page', { n: inside.page + 1, of: inside.pages }),
            );
          inside.turnCard();
        }
        expect(ui.cardOpen).toBe(false);
        expect(flat(read.join(' '))).toBe(whole);
      }
      writeSetting('textSize', 1);
    },
  );

  it.each([
    [390, 844],
    [1440, 900],
  ])(
    'keeps the pages the writer chose at %i by %i at the usual size',
    { timeout: 60_000 },
    (w, h) => {
      for (const card of cards) {
        const { inside } = open(card, w, h);
        expect(inside.pages, card.id).toBe(writtenPages(card.lines).length);
      }
    },
  );

  it('is left at once by Esc from any page', () => {
    const { ui, inside } = open(cards[1]!, 390, 844);
    expect(inside.pages).toBeGreaterThan(1);
    ui.escape();
    expect(ui.cardOpen).toBe(false);
  });

  it('tells a screen reader every page as it comes', () => {
    vi.useFakeTimers();
    forgetAnnouncements();
    const heard: string[] = [];
    onSay((line) => heard.push(line));
    const card = cards.find((c) => writtenPages(c.lines).length === 3)!;
    const { ui, inside } = open(card, 390, 844);
    for (let i = 0; ui.cardOpen && i < 9; i++) {
      vi.advanceTimersByTime(500);
      inside.turnCard();
    }
    vi.advanceTimersByTime(500);
    onSay(null);
    vi.useRealTimers();
    expect(heard).toHaveLength(3);
    const said = heard.join(' ');
    for (const p of writtenPages(card.lines).flat()) expect(said).toContain(flat(p));
  });
});

describe('an act’s ending', () => {
  const build = (act: 1 | 2, canBegin: boolean, w: number, h: number, page: number) => {
    const scene = fakeScene(w, h);
    // every fade is over at once: what is checked is where things stand in the end
    const add = (c: { targets: Obj | Obj[]; alpha?: number }) => {
      for (const o of [c.targets].flat()) if (c.alpha !== undefined) o.setAlpha(c.alpha);
      return { stop() {}, remove() {} };
    };
    scene.tweens = { add, killTweensOf: () => {} };
    const ending = new EndingScene();
    Object.assign(ending, scene, { data0: { from: 'Title', act, canBegin }, page });
    const inside = ending as unknown as {
      useArt: () => void;
      build(): void;
      page: number;
      pages: number;
    };
    inside.useArt = () => {};
    inside.build();
    return { scene, inside };
  };

  it.each(SCREENS.flatMap(([w, h]) => [1, 1.5].map((size) => [w, h, size] as const)))(
    'is told to its end at %i by %i, text size %f',
    (w, h, size) => {
      writeSetting('textSize', size as 1);
      for (const [act, begin, key] of [
        [1, true, 'campaign.ending.text'],
        [1, false, 'campaign.ending.text'],
        [2, false, 'campaign.act2.ending.text'],
      ] as const) {
        const whole = wholeOf([t(key)]);
        const read: string[] = [];
        for (let page = 0, pages = 1; page < pages; page++) {
          const { scene, inside } = build(act, begin, w, h, page);
          pages = inside.pages;
          expect(audit(scene, w, h)).toEqual([]);
          const page_ = texts(scene).filter((o) => o.text && whole.includes(flat(o.text)));
          read.push(...page_.filter((o) => o.size === parseFloat(fontPx(13))).map((o) => o.text));
        }
        expect(flat(read.join(' '))).toBe(whole);
      }
      writeSetting('textSize', 1);
    },
  );
});

describe('a text on a sheet', () => {
  it('shows its page breaks as paragraphs', { timeout: 60_000 }, () => {
    const s = at('done');
    const bodies = codexSections(s, { tipSeen: () => true }).flatMap((x) =>
      x.entries.flatMap((e) => e.body),
    );
    expect(bodies.length).toBeGreaterThan(50);
    expect(bodies.filter((b) => b.includes('---'))).toEqual([]);
  });
});

describe('a text on a side panel or a bottom sheet', () => {
  const long = Object.entries(tables.en).filter(([k]) =>
    /^campaign\.(site\.\w+\.(brief|win)|event\.\w+\.(text|result\.\d)|wreck\.text|convoy\.text)$/.test(
      k,
    ),
  );

  it('is told in rows that a small phone can show whole, and loses nothing', () => {
    expect(long.length).toBeGreaterThan(80);
    for (const [key] of long) {
      const said = t(key);
      const rows = sheetText(said);
      expect(rows.join(' '), key).toBe(said.replace(/\n---\n|\n+/g, ' '));
      for (const row of rows)
        expect(row.split(/\s+/).length, `${key}: ${row}`).toBeLessThanOrEqual(45);
    }
  });
});

describe('a won mission after a battle', () => {
  it.each([
    [360, 640],
    [1440, 900],
  ])('tells the whole of its win at %i by %i with large text', (w, h) => {
    writeSetting('textSize', 1.5 as 1);
    const scene = fakeScene(w, h);
    const panel = new AfterActionPanel(scene as unknown as Phaser.Scene, () => {});
    const won = t('campaign.site.cinderfall.win');
    const story = sheetText(won);
    const rows = [1, 2, 3, 4, 5].map((n) => ({
      head: `Soldier ${n}`,
      detail: 'HP 6/8',
      tone: 'ok' as const,
    }));
    const told = { title: 'Won', subtitle: 'x', tone: 'ok' as const, rows, story };
    panel.show({ ...told, summary: ['Loot'], note: 'A note.', button: 'Return' }, w, h);
    const inside = panel as unknown as { from: number; next: number | null };
    const read: string[] = [];
    for (let guard = 0; guard < 9; guard++) {
      expect(audit(scene, w, h)).toEqual([]);
      read.push(...texts(scene).flatMap((o) => (story.includes(o.text) ? [o.text] : [])));
      if (inside.next === null) break;
      inside.from = inside.next;
      panel.layout(w, h);
    }
    expect(read.join(' ')).toBe(won);
    writeSetting('textSize', 1);
  });
});
