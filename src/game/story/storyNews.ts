/**
 * The story's news as toasts (pure): an objective met, a story mission won, a wave on the Landfall Base, the night won
 * or lost, the wake's sleepers, Hale wounded, Kel-Vas found. Each becomes an `AfterAction` (the toast line and the rows
 * its sheet shows) so it rides the one toast and one sheet the missions and the Aegis already use. The report's own
 * lines (`colony.report.story.*`) are the words, so the log, the report and the toast never disagree.
 */
import { t } from '../../i18n';
import { sheetRows } from './pages';
import type { ColonyEvent } from '../../shared/colony';
import { storyVars } from '../colony/storyText';
import type { AfterAction } from '../squads/afterAction';
import type { Tone } from '../squads/rosterText';

type Story = Extract<ColonyEvent, { type: 'story' }>;

/** How much each beat matters when several land in one batch (the heaviest, the latest among equals, gets the toast). */
const WEIGHT: Partial<Record<Story['what'], number>> = {
  act_complete: 9,
  hold_won: 8,
  hold_failed: 8,
  boss_open: 7,
  story_won: 6,
  hale_wounded: 5,
  hold_wave: 4,
  hold_started: 4,
  pod_rescued: 3,
  wake_arrived: 3,
  hold_sacrifice: 3,
  hold_ready: 3,
  objective_done: 2,
  event_started: 2,
};

const TONE: Partial<Record<Story['what'], Tone>> = {
  hold_failed: 'bad',
  hale_wounded: 'warn',
  hold_wave: 'warn',
  hold_ready: 'warn',
  boss_open: 'warn',
  event_started: 'warn',
};

/** The toast and sheet for one story beat; null for beats the cards and chips already carry. */
export function storyNews(e: Story): AfterAction | null {
  if ((WEIGHT[e.what] ?? 0) === 0) return null;
  const vars = storyVars(e);
  const text = t(`colony.report.story.${e.what}`, vars);
  const rows: AfterAction['rows'] = [
    { kind: 'title', text: t('ui.story.news.title') },
    { kind: 'text', text },
  ];
  if (e.what === 'story_won' && e.id) rows.push(...sheetRows(t(`campaign.site.${e.id}.win`)));
  return {
    missionId: `story:${e.what}:${e.id ?? ''}:${e.minute}`,
    toast: text,
    tone: TONE[e.what] ?? 'ok',
    rows,
  };
}

/** The one story beat of a batch of events that earns a toast, or null. */
export function topStoryNews(events: readonly ColonyEvent[]): AfterAction | null {
  let best: { e: Story; w: number } | null = null;
  for (const e of events) {
    if (e.type !== 'story') continue;
    const w = WEIGHT[e.what] ?? 0;
    if (w === 0) continue;
    if (!best || w >= best.w) best = { e, w };
  }
  return best ? storyNews(best.e) : null;
}
