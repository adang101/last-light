/** The bell's sheet (M4h): what is waiting, and the recent toasts and reports, as `PickList` options. */
import { t } from '../../i18n';
import type { ColonyState } from '../../shared/colony';
import type { PickRow } from '../colony/PickList';
import type { SheetPage } from '../colony/ShipUi';
import { spanText } from '../squads/squadText';
import type { HistoryEntry, NoticeHistory } from './history';
import { waitingList, type NoticeTarget } from './model';

export interface NoticesHost {
  state(): ColonyState;
  nowMs(): number;
  history: NoticeHistory;
  go(target: NoticeTarget): void;
  reopen(entry: HistoryEntry): void;
  open(page: SheetPage): void;
}

export type NoticeTab = 'waiting' | 'recent';

export function noticeRows(host: NoticesHost, tab: NoticeTab): PickRow[] {
  if (tab === 'waiting')
    return waitingList(host.state(), host.nowMs()).map((n) => ({
      id: n.id,
      label: n.title,
      detail: n.detail,
      ...(n.answer ? { tag: t('ui.notices.answer'), tagWarn: true } : { dim: true }),
      onPick: () => host.go(n.target),
    }));
  const now = Math.floor(host.nowMs() / 60_000);
  return host.history.entries.map((e, i) => ({
    id: `history:${i}`,
    label:
      now - e.minute < 1
        ? t('ui.notices.now')
        : t('ui.notices.ago', { time: spanText(now - e.minute) }),
    detail: e.text,
    onPick: () => host.reopen(e),
  }));
}

export function noticesPage(host: NoticesHost, tab: NoticeTab = 'waiting'): SheetPage {
  const rows = () => noticeRows(host, tab);
  return {
    name: `notices:${tab}`,
    options: () => ({
      title: t('ui.notices.title'),
      rows: rows(),
      tabs: (['waiting', 'recent'] as const).map((id) => ({
        id,
        labelKey: `ui.notices.tab.${id}`,
      })),
      activeTab: tab,
      onTab: (id) => host.open(noticesPage(host, id as NoticeTab)),
      emptyText: t(tab === 'waiting' ? 'ui.notices.empty' : 'ui.notices.history_empty'),
    }),
    sig: () =>
      rows()
        .map((r) => `${r.id}|${r.label}|${r.detail}`)
        .join('\n'),
  };
}
