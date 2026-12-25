/** Who says what (docs/voice.md): the person beside a portrait speaks for themselves, never about themselves. */
import { describe, expect, it } from 'vitest';
import { ACT_TWO_EVENTS, COURIER_EVENT } from '../../src/data/campaign/actTwo';
import { EVENTS } from '../../src/data/campaign/events';
import { ARCHETYPES } from '../../src/data/calls/archetypes';
import { STORY_CAST, type StoryCast } from '../../src/game/story/art';
import { EVENT_SPEAKER } from '../../src/game/story/storyModel';
import { t, tables } from '../../src/i18n';

/** How others name each of them; none of these belongs in their own mouth. */
const NAME: Readonly<Record<StoryCast, RegExp>> = {
  wren: /\bWren\b/,
  okafor_reyes: /\bOkafor-Reyes\b/,
  takeda: /\bTakeda\b/,
  moreau: /\bMoreau\b/,
  hale: /\bHale\b/,
};

const wren = Object.keys(tables.en).filter(
  (k) =>
    /^codex\.log\..*\.text$/.test(k) ||
    /^campaign\.chapter\.[1-4]\.(intro|outro)$/.test(k) || // 4's outro is Okafor-Reyes's
    /^campaign\.chapter\.act2\.[5-7]\.(intro|outro)$/.test(k),
);

const LINES: [StoryCast, string][] = [
  ...[...EVENTS, ...ACT_TWO_EVENTS, COURIER_EVENT].flatMap((e): [StoryCast, string][] => [
    [EVENT_SPEAKER[e.id]!, e.textKey],
    ...e.choices.map((_, i): [StoryCast, string] => [
      EVENT_SPEAKER[e.id]!,
      `campaign.event.${e.id}.result.${i}`,
    ]),
  ]),
  ...STORY_CAST.map((who): [StoryCast, string] => [who, `codex.person.${who}.text`]),
  ...wren.map((k): [StoryCast, string] => ['wren', k]),
  ...ARCHETYPES.flatMap((a) => a.openKeys).map((k): [StoryCast, string] => ['wren', k]),
  ['wren', 'campaign.act2.start'],
  ['wren', 'campaign.prologue.text'],
  ['wren', 'campaign.prologue.done'],
  ['wren', 'campaign.chapter.5.intro.boss'],
  ['wren', 'campaign.chapter.act2.8.intro'],
  ['wren', 'campaign.chapter.act2.9.intro.plough'],
  ['wren', 'ui.act2.card.sweep_text'],
  ['okafor_reyes', 'campaign.chapter.4.outro'],
  ['okafor_reyes', 'campaign.chapter.5.intro.hold'],
  ['okafor_reyes', 'campaign.chapter.act2.8.outro'],
  ['okafor_reyes', 'campaign.chapter.act2.9.intro.convoy'],
  ['okafor_reyes', 'ui.act2.card.boarding_text'],
  ['moreau', 'campaign.wreck.text'],
];

describe('a speaker', () => {
  it('has lines to say', () => {
    expect(LINES.length).toBeGreaterThan(120);
    for (const who of STORY_CAST) expect(LINES.some(([w]) => w === who)).toBe(true);
  });

  it.each(LINES)('%s does not talk about themselves in %s', (who, key) => {
    const said = t(key, { room: 'Quarters' });
    expect(said).not.toBe(key);
    expect(said).not.toMatch(NAME[who]);
  });
});
