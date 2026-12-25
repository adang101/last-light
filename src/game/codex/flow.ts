/**
 * The bell and the Codex in the colony (M4h): builds their sheets on the Ship sheet's list, keeps the history of
 * toasts and reports, and follows an entry to the thing itself. The scene supplies the places to go.
 */
import { t } from '../../i18n';
import type { ColonyState } from '../../shared/colony';
import type { ReportModel } from '../colony/reportText';
import type { ShipUi } from '../colony/ShipUi';
import { TIPS_SEEN_KEY, type TipId } from '../colony/tips';
import { NoticeHistory, type HistoryEntry } from '../notices/history';
import { answerCount, waitingList, type NoticeTarget } from '../notices/model';
import { noticesPage, type NoticesHost } from '../notices/pages';
import type { AfterAction } from '../squads/afterAction';
import type { CardModel } from '../story/storyModel';
import { codexRoot, type CodexHost } from './pages';
import { ReadMarks } from './read';

export interface FlowHost {
  scene: Phaser.Scene;
  state(): ColonyState;
  nowMs(): number;
  slot: number;
  /** Device storage; null for a throwaway run. */
  store: Storage | null;
  ship(): ShipUi;
  /** Close every other sheet. */
  closeOthers(): void;
  go(target: NoticeTarget): void;
  openSheet(after: AfterAction): void;
  openReport(model: ReportModel): void;
  replay(card: CardModel, after: () => void): void;
  changed(): void;
}

/** The tips this device has shown, as `TipEngine` keeps them. */
export function tipsSeen(store: Pick<Storage, 'getItem'> | null): (id: TipId) => boolean {
  return (id) => {
    try {
      const list: unknown = JSON.parse(store?.getItem(TIPS_SEEN_KEY) ?? '[]');
      return Array.isArray(list) && list.includes(id);
    } catch {
      return false;
    }
  };
}

export class CodexFlow {
  readonly history: NoticeHistory;
  private readonly marks: ReadMarks;

  constructor(private readonly host: FlowHost) {
    this.history = new NoticeHistory(host.slot, host.store);
    this.marks = new ReadMarks(host.slot, host.store);
    host.ship().onCodex = () => this.openCodex();
  }

  /** The count on the bell. */
  count(): number {
    return answerCount(waitingList(this.host.state(), this.host.nowMs()));
  }

  toast(after: AfterAction): void {
    this.history.toast(after, this.minute());
  }

  report(model: ReportModel): void {
    const minute = this.minute();
    this.history.report(t('ui.notices.away', { time: model.away }), model, minute);
  }

  private minute(): number {
    return Math.floor(this.host.nowMs() / 60_000);
  }

  openNotices(): void {
    this.host.closeOthers();
    this.host.ship().openPage(noticesPage(this.noticesHost()));
    this.host.changed();
  }

  openCodex(): void {
    this.host.closeOthers();
    this.host.ship().openPage(codexRoot(this.codexHost()));
    this.host.changed();
  }

  private noticesHost(): NoticesHost {
    return {
      state: () => this.host.state(),
      nowMs: () => this.host.nowMs(),
      history: this.history,
      go: (target) => this.host.go(target),
      reopen: (e) => this.reopen(e),
      open: (page) => this.host.ship().openPage(page),
    };
  }

  private reopen(e: HistoryEntry): void {
    if (e.report) this.host.openReport(e.report);
    else if (e.toast) {
      const { opens, rows, tone, missionId } = e.toast;
      this.host.openSheet({
        missionId,
        tone,
        rows,
        toast: e.text,
        ...(opens ? { opens } : {}),
      });
    }
    this.host.changed();
  }

  private codexHost(): CodexHost {
    return {
      scene: this.host.scene,
      state: () => this.host.state(),
      context: { tipSeen: tipsSeen(this.host.store) },
      marks: this.marks,
      open: (page) => this.host.ship().openPage(page),
      openKindlings: () => this.host.ship().openStatus('kindlings'),
      replay: (card, after) => {
        this.host.ship().close();
        this.host.replay(card, after);
      },
    };
  }
}
