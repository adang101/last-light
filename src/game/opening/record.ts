/**
 * A saved ship battle of the opening resumes with the setup it was begun with, while the colony replays its log with the
 * setup it has now. Where the two differ (an update in between, another copy of the colony) the report would be refused,
 * so the record is dropped and the fight starts afresh.
 */
import type { ShipBattleSetup } from '../../shared/shipbattle';

type Store = Pick<Storage, 'getItem' | 'removeItem'>;

export function dropStaleBattle(store: Store, key: string, setup: ShipBattleSetup): void {
  try {
    const saved = store.getItem(key);
    if (saved === null) return;
    const record = JSON.parse(saved) as { setup?: unknown } | null;
    if (JSON.stringify(record?.setup) !== JSON.stringify(setup)) store.removeItem(key);
  } catch {
    store.removeItem(key);
  }
}
