/**
 * How the story is told (docs/voice.md), as far as a machine can hear it: which texts are narrated and which are
 * spoken, how long each kind is, and the habits that are cut on sight. What it cannot hear is in the guide.
 */
import { describe, expect, it } from 'vitest';
import { ACT_TWO_EVENTS, COURIER_EVENT } from '../../src/data/campaign/actTwo';
import { EVENTS } from '../../src/data/campaign/events';
import { seenCards } from '../../src/game/codex/cards';
import { STORY_CAST, type StoryCast } from '../../src/game/story/art';
import { writtenPages } from '../../src/game/story/pages';
import { EVENT_SPEAKER } from '../../src/game/story/storyModel';
import { t, tables } from '../../src/i18n';
import { at } from '../campaign/actTwoStates';

const NAME: Readonly<Record<StoryCast, RegExp>> = {
  wren: /\bWren\b/,
  okafor_reyes: /\bOkafor-Reyes\b/,
  takeda: /\bTakeda\b/,
  moreau: /\bMoreau\b/,
  hale: /\bHale\b/,
};

interface Kind {
  /** The keys it covers. */
  keys: RegExp;
  words: [number, number];
  pages?: number;
  /** `scene`: narrated. `brief`: a duty officer's. `wren`: in her own words. `record`: a file or a note. */
  told: 'scene' | 'brief' | 'wren' | 'record';
}

const KINDS: Readonly<Record<string, Kind>> = {
  'a chapter’s opening': {
    keys: /^campaign\.chapter\.(\d|act2\.\d)\.(intro|outro)(\.\w+)?$/,
    words: [45, 230],
    pages: 3,
    told: 'scene',
  },
  'the act’s opening and the endings': {
    keys: /^campaign\.(act2\.start|ending\.text|act2\.ending\.text)$/,
    words: [120, 270],
    pages: 4,
    told: 'scene',
  },
  'a moment’s card': {
    keys: /^(campaign\.(hale\.arrival|wreck\.text|hold\.won\.card|prologue\.done)|ui\.act2\.card\.\w+_text)$/,
    words: [55, 150],
    pages: 3,
    told: 'scene',
  },
  'a won mission': { keys: /^campaign\.site\.\w+\.win$/, words: [40, 90], told: 'scene' },
  'a mission brief': { keys: /^campaign\.site\.\w+\.brief$/, words: [40, 90], told: 'brief' },
  'an event': { keys: /^campaign\.event\.\w+\.text$/, words: [40, 85], told: 'scene' },
  'an event’s result': {
    keys: /^campaign\.event\.\w+\.result\.\d$/,
    words: [20, 52],
    told: 'scene',
  },
  'a log': { keys: /^codex\.log\.\w+\.text$/, words: [50, 110], told: 'wren' },
  'a call from Eden': { keys: /^call\.\w+\.open\.\d$/, words: [20, 40], told: 'wren' },
  'a Codex person or place': {
    keys: /^codex\.(person|place)\.\w+\.text$/,
    words: [35, 85],
    told: 'record',
  },
};

const LINES = Object.entries(KINDS).flatMap(([name, kind]) =>
  Object.keys(tables.en)
    .filter((k) => kind.keys.test(k))
    .map((key): [string, string, Kind] => [name, key, kind]),
);

const say = (key: string): string => t(key, { room: 'Quarters' });
const count = (s: string): number => s.split(/\s+/).filter((w) => /\w/.test(w)).length;
/** The narrator's own words: what is left without the speech. */
const outside = (s: string): string => s.replace(/“[^”]*”/g, '“”');
const sentences = (s: string): string[] =>
  s
    .replace(/\b(Dr|Mr|Sgt|Cmdr)\./g, '$1')
    .split(/(?<=[.!?]|[.!?]”)\s+/)
    .filter((x) => /\w/.test(x));

/** What is cut on sight, wherever it stands. */
const HABITS: readonly [string, RegExp][] = [
  ['a dash for drama', /[—–]|\s-\s/],
  ['dots for suspense', /…|\.\.\./],
  ['somehow', /\bsomehow\b/i],
  ['something is out there', /something (is |was )?out there/i],
  ['as if by magic', /\bas if it (knew|were alive)\b/i],
  ['not X but Y', /\bnot (just |only |merely )?(a |an |the )?\w+( \w+)?,? but (a|an|the)\b/i],
  ['not only', /\bnot (only|just) \w+[^.]{0,40}\bbut\b/i],
  ['a straight quotation mark', /["]|\w'\w/],
];

/** What only later acts may tell. */
const SECRETS =
  /\bPyre\b|sealed orders|harvest fleet|\b(High Command|Okafor-Reyes|Wren) (knew|has known) about|\bOAST team\b/i;

describe('the story’s texts', () => {
  it('are all of a kind', () => {
    expect(LINES.length).toBeGreaterThan(170);
    for (const name of Object.keys(KINDS)) expect(LINES.some(([n]) => n === name)).toBe(true);
  });

  it.each(LINES)('%s has its length and its pages: %s', (_, key, kind) => {
    const pages = writtenPages([say(key)]);
    const words = count(pages.flat().join(' '));
    expect(words).toBeGreaterThanOrEqual(kind.words[0]);
    expect(words).toBeLessThanOrEqual(kind.words[1]);
    expect(pages.length).toBeLessThanOrEqual(kind.pages ?? 1);
    // a page is what a phone shows at once
    if (kind.pages) for (const page of pages) expect(count(page.join(' '))).toBeLessThanOrEqual(92);
  });

  it.each(LINES)('%s keeps the narrator out of it: %s', (_, key, kind) => {
    const said = say(key);
    expect(said).not.toBe(key);
    if (kind.told === 'wren') {
      // her own words: she does not name herself, and she is there
      expect(said).not.toMatch(NAME.wren);
      return;
    }
    // everything else is told by somebody who is not in the story
    expect(outside(said)).not.toMatch(/\b(I|I’\w+|me|my|mine)\b/);
    if (kind.told === 'scene') {
      expect(outside(said)).not.toMatch(/\b(we|our|ours|us)\b/i);
      expect(outside(said)).not.toMatch(/!/);
      // speech stands inside a telling: the narrator has a fair share of the words
      expect(count(outside(said)) / count(said)).toBeGreaterThan(0.2);
    }
  });

  it.each(LINES)('%s has none of the habits: %s', (_, key) => {
    const said = say(key);
    for (const [habit, pattern] of HABITS) expect(said, habit).not.toMatch(pattern);
    expect(said).not.toMatch(SECRETS);
    // speech is opened and closed
    expect(said.match(/“/g)?.length ?? 0).toBe(said.match(/”/g)?.length ?? 0);
  });

  it.each(LINES)('%s runs on in whole sentences: %s', (_, key, kind) => {
    // a file is kept in short entries, and people speak as they speak
    if (kind.told === 'record') return;
    for (const page of writtenPages([say(key)])) {
      const all = sentences(outside(page.join(' ')).replace(/“”[,.?]?/g, ''));
      const short = all.map((s) => count(s) <= 4);
      expect(short.some((s, i) => s && short[i + 1] && short[i + 2])).toBe(false);
      const first = all.map((s) => s.split(/\s+/)[0]);
      expect(
        first.some((w, i) => w === first[i + 1] && w === first[i + 2]),
        `three sentences begin alike: ${first.join(' / ')}`,
      ).toBe(false);
    }
  });
});

describe('the person in the picture', () => {
  it.each([...EVENTS, ...ACT_TWO_EVENTS, COURIER_EVENT].map((e) => e.id))(
    'is in the scene: %s',
    (id) => expect(say(`campaign.event.${id}.text`)).toMatch(NAME[EVENT_SPEAKER[id]!]),
  );

  it('is in every card, with the place over the words', { timeout: 60_000 }, () => {
    const cards = seenCards(at('done'));
    expect(cards.length).toBeGreaterThan(12);
    for (const card of cards) {
      expect(card.place, card.id).toBeTruthy();
      expect(card.place).not.toMatch(/^ui\./);
      expect(card.lines.join(' '), card.id).toMatch(NAME[card.speaker]);
      // the last chapter's end and the new one's beginning are read together
      expect(writtenPages(card.lines).length, card.id).toBeLessThanOrEqual(4);
      expect(count(card.lines.join(' ')), card.id).toBeLessThanOrEqual(270);
    }
    for (const who of STORY_CAST) expect(cards.some((c) => c.speaker === who)).toBe(true);
  });
});
