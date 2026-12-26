/**
 * The story cards a colony has already been shown (M4h: the Codex plays them again), rebuilt from the state with the
 * same words as `nextCard` / `nextActTwoCard`, in the order they came. Pure: nothing here reads or writes a memory.
 */
import { t } from '../../i18n';
import type { ColonyState } from '../../shared/colony';
import type { CardModel } from '../story/storyModel';
import { actTwoText } from '../story/actTwoModel';
import { chapterCardKey, speakerName } from '../story/storyModel';
import { actOneScene, actTwoScene, scene as sceneAt, type Scene } from '../story/scenes';
import { storyKeys } from '../story/art';
import type { ActTwoCard } from '../story/art';

const card = (
  id: string,
  art: string,
  scene: Scene,
  kicker: string,
  title: string,
  lines: string[],
  more: Partial<CardModel> = {},
): CardModel => ({
  id,
  art,
  kind: 'chapter',
  ...scene,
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
        actOneScene(n),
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
        sceneAt('hale', 'shuttle_bay'),
        t('ui.story.card.joins'),
        speakerName('hale'),
        [t('campaign.hale.arrival')],
        { kind: 'portrait' },
      ),
    );
  if (at.hold)
    out.push(
      card(
        'chapter:5',
        chapterCardKey(5),
        actOneScene(5),
        t('ui.story.card.finale'),
        t('campaign.chapter.5.name'),
        [t('campaign.chapter.4.outro'), t('campaign.chapter.5.intro.hold')],
      ),
    );
  if (at.boss)
    out.push(
      card(
        'boss',
        storyKeys.chapter('boss'),
        actOneScene(5),
        t('ui.story.card.finale'),
        t('campaign.site.canyon_mouth.name'),
        [t('campaign.hold.won.card'), t('campaign.chapter.5.intro.boss')],
      ),
    );
  if (!at.second) return out;
  const two = (id: string, pic: ActTwoCard, kickerKey: string, title: string, lines: string[]) =>
    card(`act2:${id}`, storyKeys.actTwoCard(pic), actTwoScene(id), t(kickerKey), title, lines, {
      act: 2,
    });
  out.push(
    two('opening', 'opening', 'ui.act2.card.act', t('campaign.act2.title'), [
      t('campaign.act2.start'),
    ]),
  );
  for (let n = 5; n <= 8; n++) {
    if (!at.two(n)) continue;
    out.push({
      ...two(
        `chapter:${n}`,
        `chapter${n}` as ActTwoCard,
        'ui.act2.card.act',
        t(`campaign.chapter.act2.${n}.name`),
        [n > 5 ? actTwoText(state, n - 1, 'outro') : '', actTwoText(state, n, 'intro')],
      ),
      kicker: t('ui.story.card.chapter', { n }),
    });
  }
  if (c.flags.includes('first_drop'))
    out.push(
      two('drop', 'drop', 'ui.act2.card.drop', t('ui.act2.card.drop_title'), [
        t('ui.act2.card.drop_text'),
      ]),
    );
  if (c.act2?.boarding === 'active' || c.act2?.boarding === 'repelled')
    out.push(
      two('boarding', 'boarding', 'ui.act2.card.boarding', t('ui.act2.card.boarding_title'), [
        t('ui.act2.card.boarding_text'),
      ]),
    );
  if (c.choices.wreck !== undefined)
    out.push(
      two('wreck', 'wreck', 'ui.act2.card.wreck', t('campaign.wreck.title'), [
        t('campaign.wreck.text'),
      ]),
    );
  if (at.convoy)
    out.push(
      two('chapter:9', 'chapter9', 'ui.story.card.finale', t('campaign.chapter.act2.9.name'), [
        t('campaign.chapter.act2.8.outro'),
        t('campaign.chapter.act2.9.intro.convoy'),
      ]),
    );
  if (at.plough)
    out.push(
      two('plough', 'plough', 'ui.story.card.finale', t('campaign.site.plough.name'), [
        t('campaign.chapter.act2.9.intro.plough'),
      ]),
    );
  return out;
}
