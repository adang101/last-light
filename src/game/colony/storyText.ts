import { t } from '../../i18n';

/** What a story beat names: a chapter, a goal, a site, an event or a choice (for the report's and the log's line). */
export function storyVars(e: { what: string; id?: string; n?: number }): {
  name: string;
  n: number;
} {
  const id = e.id ?? '';
  let name = '';
  switch (e.what) {
    case 'chapter_started':
    case 'chapter_done':
      name = t(`campaign.chapter.${id}.name`);
      break;
    case 'objective_done':
      name = t(`campaign.goal.${id}`);
      break;
    case 'story_won':
      name = t(`campaign.site.${id}.name`);
      break;
    case 'event_started':
    case 'event_answered':
      name = t(`campaign.event.${id}.title`);
      break;
    case 'prologue_done':
      name = id === '' ? '' : t(`room.${id}.name`);
      break;
    case 'wreck_chosen':
      name = t(`campaign.wreck.${id}`);
      break;
    case 'convoy_started':
      name = t(`campaign.convoy.${id}`);
      break;
    case 'wake_chosen':
      name = t(`campaign.wake.${id}`);
      break;
    case 'hold_sacrifice':
      name = t(`campaign.hold.sacrifice.${id}`);
      break;
    default:
      break;
  }
  return { name, n: e.n ?? 0 };
}
