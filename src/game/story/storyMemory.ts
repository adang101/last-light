/**
 * What the player has already read of the story (the prologue, each chapter card, Hale's arrival, the ending), kept on
 * this device per colony slot so a card shows once. A throwaway dev run (`?colonySpeed`) keeps it in memory only.
 */
type Store = Pick<Storage, 'getItem' | 'setItem'>;

const key = (slot: number): string => `lastlight.story.seen.${slot}`;
/** Set once any colony's ending has been seen, so the title can offer to replay it. */
export const ENDING_SEEN_KEY = 'lastlight.story.ending';

export interface StoryMemory {
  has(id: string): boolean;
  mark(id: string): void;
  clear(): void;
}

function read(store: Store, slot: number): Set<string> {
  try {
    const raw = store.getItem(key(slot));
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [],
    );
  } catch {
    return new Set();
  }
}

/** Memory in a slot's storage, or (with `store` null) in memory only. */
export function storyMemory(slot: number, store: Store | null): StoryMemory {
  const seen = store ? read(store, slot) : new Set<string>();
  const save = (): void => {
    if (!store) return;
    try {
      store.setItem(key(slot), JSON.stringify([...seen]));
      if (seen.has('ending')) store.setItem(ENDING_SEEN_KEY, '1');
    } catch {
      // private mode: the card may show again next time
    }
  };
  return {
    has: (id) => seen.has(id),
    mark: (id) => {
      if (seen.has(id)) return;
      seen.add(id);
      save();
    },
    clear: () => {
      seen.clear();
      save();
    },
  };
}

/** Has any colony's Act I ending been seen on this device (the title's "Replay ending")? */
export function endingSeen(store: Pick<Storage, 'getItem'> = localStorage): boolean {
  try {
    return store.getItem(ENDING_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}
