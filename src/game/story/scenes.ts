/**
 * Whose scene a story text is, and where it is set. The story is narrated (docs/voice.md): beside the words stands the
 * portrait of the person whose eyes or whose work it is, and over them the place. A name goes there only when that
 * person speaks every word.
 */
import { t } from '../../i18n';
import type { StoryCast } from './art';

export interface Scene {
  speaker: StoryCast;
  place: string;
}

/** Who is in a chapter's opening scene, and where it is set. */
export const scene = (speaker: StoryCast, place: string): Scene => ({
  speaker,
  place: t(`ui.story.place.${place}`),
});
export const actOneScene = (n: number): Scene =>
  n === 3
    ? scene('moreau', 'bridge')
    : n === 4
      ? scene('takeda', 'bridge')
      : scene('okafor_reyes', n >= 5 ? 'landfall' : 'bridge');

/** Act II's moments, by the id of their card. */
export const actTwoScene = (id: string): Scene => {
  switch (id) {
    case 'chapter:6':
      return scene('moreau', 'bridge');
    case 'chapter:7':
      return scene('hale', 'bridge');
    case 'chapter:8':
      return scene('takeda', 'bridge');
    case 'chapter:9':
      return scene('okafor_reyes', 'landfall');
    case 'wreck':
      return scene('moreau', 'glass_flats');
    case 'plough':
      return scene('wren', 'silverrun');
    case 'drop':
    case 'boarding':
      return scene('okafor_reyes', 'bridge');
    default:
      return scene('wren', 'bridge');
  }
};

/** Where an event is set, where that is not aboard the Ember. */
const EVENT_PLACE: Readonly<Record<string, string>> = {
  ash_rain: 'landfall',
  dampener_hum: 'silverrun',
  watching_mote: 'silverrun',
};
/** Events are narrated: over the words stands the place, and the person is in the scene and in the picture. */
export const eventPlace = (id: string): string =>
  EVENT_PLACE[id] ? t(`ui.story.place.${EVENT_PLACE[id]}`) : t('campaign.event.title');
