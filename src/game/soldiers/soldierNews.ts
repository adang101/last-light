/** Which event the colony's one toast says (pure): a finished craft, a hull upgrade or a promotion beats later noise. */
import type { ColonyEvent } from '../../shared/colony';

const SOLDIER_NEWS: ReadonlySet<ColonyEvent['type']> = new Set([
  'craft_done',
  'hull_upgraded',
  'soldier_promoted',
]);

/** The last soldier event of a batch (a promotion comes with other events and must not be shadowed), if any. */
export function soldierNews(events: readonly ColonyEvent[]): ColonyEvent | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (SOLDIER_NEWS.has(e.type)) return e;
  }
  return undefined;
}

/** The toast event for a batch: soldier news first, else the ordinary pick. */
export const preferSoldier = (
  events: readonly ColonyEvent[],
  ordinary: ColonyEvent | undefined,
): ColonyEvent | undefined => soldierNews(events) ?? ordinary;
