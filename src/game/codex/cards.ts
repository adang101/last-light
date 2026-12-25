/**
 * The story cards a colony has already been shown (M4h: the Codex plays them again), rebuilt from the state with the
 * same words as `nextCard` / `nextActTwoCard`, in the order they came. Pure: nothing here reads or writes a memory.
 */
import { t } from '../../i18n';
import type { ColonyState } from '../../shared/colony';
import type { CardModel } from '../story/storyModel';
import { chapterCardKey, speakerName } from '../story/storyModel';
import { storyKeys } from '../story/art';
import type { ActTwoCard, StoryCast } from '../story/art';

const card = (
  id: string,
  art: string,
  speaker: StoryCast,
  kicker: string,
  title: string,
  lines: string[],
  more: Partial<CardModel> = {},
): CardModel => ({
  id,
  art,
  kind: 'chapter',
  speaker,
  kicker,
  title,
  lines: lines.filter(Boolean),
  goals: [],
  buttonKey: 'ui.story.back',
  ...more,
});

/** The chapter the story has got to, counted across both acts' phases. */
export function reached(state: ColonyState) {
  const c = state.campaign;
  const story = c.mode === 'story' && c.opening === undefined && c.phase !== 'prologue';
  const second = story && c.act >= 2;
  const done = c.phase === 'complete';
  return {
    story,
    second,
    /** Act I's chapter `n` has begun. */
    one: (n: number): boolean => story && (second || c.chapter >= n),
    hold: story && (second || c.phase === 'hold' || c.phase === 'boss' || done),
    boss: story && (second || c.phase === 'boss' || done),
    actOneDone: story && (second || done),
    /** Act II's chapter `n` has begun. */
    two: (n: number): boolean => second && (c.chapter >= n || done),
    convoy: second && (c.phase === 'convoy' || c.phase === 'plough' || done),
    plough: second && (c.phase === 'plough' || done),
    actTwoDone: second && done,
  };
}

export function seenCards(state: ColonyState): CardModel[] {
  const at = reached(state);
  if (!at.story) return [];
  const c = state.campaign;
  const out: CardModel[] = [];
  for (let n = 1; n <= 4; n++) {
    if (!at.one(n)) continue;
    const saved = c.choices.saved;
    const outro =
      n === 1
        ? t('campaign.prologue.done', { room: saved === undefined ? '' : t(`room.${saved}.name`) })
        : t(`campaign.chapter.${n - 1}.outro`);
    out.push(
      card(
        `chapter:${n}`,
        chapterCardKey(n),
        'wren',
        t('ui.story.card.chapter', { n }),
        t(`campaign.chapter.${n}.name`),
        [outro, t(`campaign.chapter.${n}.intro`)],
      ),
    );
  }
  if (c.flags.includes('hale_joined'))
    out.push(
      card(
        'hale',
        storyKeys.portrait('hale', 'stern'),
        'hale',
        t('ui.story.card.joins'),
        speakerName('hale'),
        [t('campaign.site.pod.win')],
        { kind: 'portrait' },
      ),
    );
  if (at.hold)
    out.push(
      card(
        'chapter:5',
        chapterCardKey(5),
        'okafor_reyes',
        t('ui.story.card.finale'),
        t('campaign.chapter.5.name'),
        [t('campaign.chapter.4.outro'), t('campaign.chapter.5.intro.hold')],
      ),
    );
  if (at.boss)
    out.push(
      card(
        'boss',
        chapterCardKey(5),
        'wren',
        t('ui.story.card.finale'),
        t('campaign.site.canyon_mouth.name'),
        [t('campaign.hold.won'), t('campaign.chapter.5.intro.boss')],
      ),
    );
  if (!at.second) return out;
  const two = (
    id: string,
    pic: ActTwoCard,
    speaker: StoryCast,
    kickerKey: string,
    title: string,
    lines: string[],
  ) =>
    card(`act2:${id}`, storyKeys.actTwoCard(pic), speaker, t(kickerKey), title, lines, { act: 2 });
  out.push(
    two('opening', 'opening', 'wren', 'ui.act2.card.act', t('campaign.act2.title'), [
      t('campaign.act2.start'),
    ]),
  );
  for (let n = 5; n <= 8; n++) {
    if (!at.two(n)) continue;
    out.push({
      ...two(
        `chapter:${n}`,
        `chapter${n}` as ActTwoCard,
        'wren',
        'ui.act2.card.act',
        t(`campaign.chapter.act2.${n}.name`),
        [
          n > 5 ? t(`campaign.chapter.act2.${n - 1}.outro`) : '',
          t(`campaign.chapter.act2.${n}.intro`),
        ],
      ),
      kicker: t('ui.story.card.chapter', { n }),
    });
  }
  if (c.flags.includes('first_drop'))
    out.push(
      two('drop', 'drop', 'hale', 'ui.act2.card.drop', t('ui.act2.card.drop_title'), [
        t('campaign.site.cinderfall.win'),
      ]),
    );
  if (c.act2?.boarding === 'active' || c.act2?.boarding === 'repelled')
    out.push(
      two(
        'boarding',
        'boarding',
        'okafor_reyes',
        'ui.act2.card.boarding',
        t('ui.act2.card.boarding_title'),
        [t('ui.act2.card.boarding_text')],
      ),
    );
  if (c.choices.wreck !== undefined)
    out.push(
      two('wreck', 'wreck', 'moreau', 'ui.act2.card.wreck', t('campaign.wreck.title'), [
        t('campaign.wreck.text'),
      ]),
    );
  if (at.convoy)
    out.push(
      two(
        'chapter:9',
        'chapter9',
        'okafor_reyes',
        'ui.story.card.finale',
        t('campaign.chapter.act2.9.name'),
        [t('campaign.chapter.act2.8.outro'), t('campaign.chapter.act2.9.intro.convoy')],
      ),
    );
  if (at.plough)
    out.push(
      two('plough', 'plough', 'wren', 'ui.story.card.finale', t('campaign.site.plough.name'), [
        t('campaign.chapter.act2.9.intro.plough'),
      ]),
    );
  return out;
}
