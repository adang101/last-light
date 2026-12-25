/**
 * The bell's short history (M4h): the toasts and away reports of one colony, on this device only, newest first and
 * bounded. A throwaway dev run (`?colonySpeed`) keeps it in memory.
 */
import type { ReportModel } from '../colony/reportText';
import type { Row } from '../colony/colonyText';
import type { AfterAction } from '../squads/afterAction';

export const HISTORY_LIMIT = 20;
export const historyKey = (slot: number): string => `lastlight.notices.${slot}`;

export interface HistoryEntry {
  text: string;
  minute: number;
  /** A toast's sheet, as it was worded then. */
  toast?: { missionId: string; tone: AfterAction['tone']; rows: Row[]; opens?: 'alert' };
  report?: ReportModel;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const isEntry = (x: unknown): x is HistoryEntry => {
  const e = x as Partial<HistoryEntry> | null;
  return !!e && typeof e.text === 'string' && typeof e.minute === 'number';
};

export class NoticeHistory {
  private list: HistoryEntry[] = [];

  constructor(
    private readonly slot: number,
    private readonly store: Store | null,
  ) {
    try {
      const raw: unknown = JSON.parse(store?.getItem(historyKey(slot)) ?? '[]');
      if (Array.isArray(raw)) this.list = raw.filter(isEntry).slice(0, HISTORY_LIMIT);
    } catch {
      /* an unreadable history starts again */
    }
  }

  get entries(): readonly HistoryEntry[] {
    return this.list;
  }

  private add(entry: HistoryEntry): void {
    this.list = [entry, ...this.list].slice(0, HISTORY_LIMIT);
    try {
      this.store?.setItem(historyKey(this.slot), JSON.stringify(this.list));
    } catch {
      /* private mode or a full store: the history lasts the session */
    }
  }

  toast(after: AfterAction, minute: number): void {
    this.add({
      text: after.toast,
      minute,
      toast: {
        missionId: after.missionId,
        tone: after.tone,
        rows: after.rows,
        ...(after.opens === 'alert' ? { opens: 'alert' as const } : {}),
      },
    });
  }

  report(text: string, report: ReportModel, minute: number): void {
    this.add({ text, minute, report });
  }
}
