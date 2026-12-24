/** Beginning a chapter of either act: its unlocks, its sites on the map and its event timer. */
import { ACT_TWO_SITES } from '../../data/campaign/actTwo';
import { EVENT_FIRST_MINUTES } from '../../data/campaign/balance';
import { SITES, getChapter } from '../../data/campaign/chapters';
import type { ColonyEvent, ColonyState, StoryEventKind } from '../colony/types';
import { edenIndex } from '../eden/rules';
import { unlockRoom } from '../vault/selectors';
import { actTwoChapterId } from '../../data/campaign/actTwo';

export const story = (
  events: ColonyEvent[],
  minute: number,
  what: StoryEventKind,
  id?: string,
  n?: number,
): void => {
  events.push({
    type: 'story',
    minute,
    what,
    ...(id !== undefined ? { id } : {}),
    ...(n !== undefined ? { n } : {}),
  });
};

/** A chapter as the report names it: Act II's chapters are keyed apart from Act I's. */
export const chapterId = (act: number, n: number): string =>
  act >= 2 ? actTwoChapterId(n) : String(n);

/** Show the hex of every site this chapter opens (the finale's sites open with the finale). */
export function revealSites(s: ColonyState, chapter: number): void {
  const index = edenIndex(s.eden);
  for (const def of s.campaign.act >= 2 ? ACT_TWO_SITES : SITES) {
    if (def.chapter !== chapter) continue;
    const key = s.campaign.sites[def.id];
    const h = key === undefined ? undefined : index.get(key);
    if (h) h.revealed = true;
  }
}

export function startChapter(s: ColonyState, n: number, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  c.chapter = n;
  c.phase = 'chapter';
  c.done = [];
  c.chapterStartedAt = now;
  for (const id of getChapter(n, c.act)?.unlocks ?? []) {
    if (!c.unlocks.includes(id)) c.unlocks.push(id);
    if (id === 'shield_array' || id === 'sensor_suite' || id === 'point_defense') unlockRoom(s, id);
  }
  revealSites(s, n);
  if (n === 1) c.events.nextAt = now + EVENT_FIRST_MINUTES;
  // The first Skiff is kept for chapter 7: until it has come and been beaten, no counterattack boards (M4g).
  if (c.act2 && n === 7 && c.act2.boarding === 'none') c.act2.boarding = 'pending';
  story(events, now, 'chapter_started', chapterId(c.act, n));
}
