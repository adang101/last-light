/** Which Codex entries have been read, on this device, per colony slot (M4h). */
export const codexReadKey = (slot: number): string => `lastlight.codex.read.${slot}`;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export class ReadMarks {
  private readonly seen = new Set<string>();

  constructor(
    private readonly slot: number,
    private readonly store: Store | null,
  ) {
    try {
      const raw: unknown = JSON.parse(store?.getItem(codexReadKey(slot)) ?? '[]');
      if (Array.isArray(raw)) for (const id of raw) if (typeof id === 'string') this.seen.add(id);
    } catch {
      /* unreadable: everything counts as new again */
    }
  }

  has(id: string): boolean {
    return this.seen.has(id);
  }

  mark(id: string): void {
    if (this.seen.has(id)) return;
    this.seen.add(id);
    try {
      this.store?.setItem(codexReadKey(this.slot), JSON.stringify([...this.seen]));
    } catch {
      /* private mode: the mark lasts the session */
    }
  }
}
