/**
 * The Aegis's news as toasts and sheets (pure): a counterattack resolved, a Contested hex decided, a settlement lost,
 * a shuttle run intercepted (with its card), the shuttle lost or rebuilt, the Alert moving. Each becomes an
 * `AfterAction` (the toast line, its tone and the sheet a tap opens), so they ride the one toast and one sheet the
 * mission after-action uses: one sheet at a time, and the toast keeps clear of it.
 * Names are looked up in the state before as well as after: the fallen are gone from the state after.
 */
import { gesture } from '../ui/pointer';
import { getImprovementDef } from '../../data/eden/improvements';
import { REBUILD_ALLOYS, REBUILD_MINUTES } from '../../data/eden/shuttle';
import { t } from '../../i18n';
import type { ColonyEvent, ColonyState } from '../../shared/colony';
import type { Row } from '../colony/colonyText';
import { settlementNameAt } from '../colony/placeText';
import { edenKeys } from '../eden/art';
import type { AfterAction } from '../squads/afterAction';
import { nameOf, placeLabel, spanText, riskText } from '../squads/squadText';
import { contestedRows } from './garrisonText';

type Of<T extends ColonyEvent['type']> = Extract<ColonyEvent, { type: T }>;

const namesOf = (ids: readonly string[], ...states: ColonyState[]): string =>
  ids.map((id) => nameOf(id, ...states)).join(', ');

const tap = (line: string): string => `${line} ${gesture('ui.aegis.news.tap')}`;

function resolved(
  e: Of<'counterattack_resolved'>,
  state: ColonyState,
  before: ColonyState,
): AfterAction {
  const place = placeLabel(state, e.hex);
  const lost = e.result === 'contested';
  const rows: Row[] = [
    { kind: 'title', text: t('ui.aegis.news.defense_title', { place }) },
    { kind: 'sub', text: t(`ui.aegis.news.how_${e.how}`) },
    lost
      ? { kind: 'warn', text: t('ui.aegis.news.took') }
      : { kind: 'text', text: t('ui.aegis.news.beaten') },
    {
      kind: 'kv',
      text: t('ui.squads.result.injured'),
      value: e.injured.length > 0 ? namesOf(e.injured, state, before) : t('ui.squads.result.none'),
    },
    e.dead.length > 0
      ? {
          kind: 'warn',
          text: t('ui.squads.result.lost', { names: namesOf(e.dead, state, before) }),
        }
      : { kind: 'kv', text: t('ui.squads.result.lost_label'), value: t('ui.squads.result.none') },
  ];
  if (lost) rows.push(...contestedRows(state, e.hex, state.minute));
  return {
    missionId: e.attackId,
    toast: tap(
      t(`colony.event.counterattack_resolved.${e.result}`, {
        place,
        injured: e.injured.length,
        dead: e.dead.length,
      }),
    ),
    tone: e.dead.length > 0 ? 'bad' : lost ? 'warn' : 'ok',
    rows,
  };
}

function contestEnded(e: Of<'hex_contest_ended'>, state: ColonyState): AfterAction {
  const place = placeLabel(state, e.hex);
  const line = t(`colony.event.hex_contest_ended.${e.held ? 'held' : 'lost'}`, { place });
  const rows: Row[] = [
    { kind: 'title', text: place },
    { kind: e.held ? 'text' : 'warn', text: line },
  ];
  if (!e.held && e.improvement !== undefined) {
    rows.push({
      kind: 'dim',
      text: t('ui.aegis.news.improvement_lost', {
        improvement: t(getImprovementDef(e.improvement).nameKey),
      }),
    });
  }
  return { missionId: `contest:${e.hex}`, toast: tap(line), tone: e.held ? 'ok' : 'bad', rows };
}

function settlementLost(e: Of<'settlement_lost'>): AfterAction {
  const line = t('colony.event.settlement_lost', {
    settlement: settlementNameAt(e.ordinal),
    count: e.colonists,
  });
  return {
    missionId: `lost:${e.settlementId}`,
    toast: tap(line),
    tone: 'bad',
    rows: [
      { kind: 'title', text: settlementNameAt(e.ordinal) },
      { kind: 'warn', text: line },
      { kind: 'dim', text: t('ui.aegis.news.lost_hint') },
    ],
  };
}

function intercepted(
  e: Of<'shuttle_intercepted'>,
  state: ColonyState,
  before: ColonyState,
): AfterAction {
  const line = t(`colony.event.shuttle_intercepted.${e.outcome}`, {
    amount: Math.round(e.cargoLost * 100),
    injured: e.injured.length,
    dead: e.dead.length,
  });
  const rows: Row[] = [
    { kind: 'title', text: t(`ui.eden.card.title.${e.outcome}`) },
    { kind: 'card', text: '', art: { key: edenKeys.intercept(e.outcome) } },
    { kind: 'text', text: line },
    { kind: 'kv', text: t('ui.eden.card.chance'), value: riskText(e.chance) },
  ];
  if (e.outcome === 'damaged') {
    rows.push({ kind: 'dim', text: t('ui.eden.card.damaged_note') });
  } else if (e.outcome === 'shot_down') {
    rows.push({
      kind: 'warn',
      text: t('ui.eden.card.down_note', {
        alloys: REBUILD_ALLOYS,
        span: spanText(REBUILD_MINUTES),
      }),
    });
  }
  if (e.injured.length > 0) {
    rows.push({
      kind: 'kv',
      text: t('ui.squads.result.injured'),
      value: namesOf(e.injured, state, before),
    });
    rows.push({ kind: 'dim', text: t('ui.eden.card.injured_note') });
  }
  if (e.dead.length > 0) {
    rows.push({
      kind: 'warn',
      text: t('ui.squads.result.lost', { names: namesOf(e.dead, state, before) }),
    });
  }
  return {
    missionId: `run:${e.minute}`,
    toast: tap(line),
    tone: e.outcome === 'evaded' ? 'ok' : e.outcome === 'damaged' ? 'warn' : 'bad',
    rows,
  };
}

/** The toast and sheet of one event, or null for events with nothing of their own to say. */
export function aegisNews(
  e: ColonyEvent,
  state: ColonyState,
  before: ColonyState,
): AfterAction | null {
  switch (e.type) {
    case 'counterattack_resolved':
      return resolved(e, state, before);
    case 'hex_contest_ended':
      return contestEnded(e, state);
    case 'settlement_lost':
      return settlementLost(e);
    case 'shuttle_intercepted':
      return intercepted(e, state, before);
    case 'shuttle_grounded':
      return {
        missionId: `grounded:${e.minute}`,
        toast: t('colony.event.shuttle_grounded'),
        tone: 'bad',
        rows: [
          { kind: 'title', text: t('ui.eden.card.title.shot_down') },
          { kind: 'warn', text: t('colony.event.shuttle_grounded') },
        ],
      };
    case 'shuttle_rebuilt':
      return {
        missionId: `rebuilt:${e.minute}`,
        toast: t('colony.event.shuttle_rebuilt'),
        tone: 'ok',
        rows: [
          { kind: 'title', text: t('ui.eden.bay.title') },
          { kind: 'text', text: t('colony.event.shuttle_rebuilt') },
        ],
      };
    case 'alert_changed':
      return {
        missionId: `alert:${e.minute}`,
        toast: tap(
          t('colony.event.alert_changed', {
            tierName: t(`aegis.tier.${e.to}`),
            tier: e.to,
            value: e.footprint,
          }),
        ),
        tone: e.to > e.from ? 'warn' : 'ok',
        rows: [],
        opens: 'alert',
      };
    default:
      return null;
  }
}

/** How much a piece of news matters when several come in one tick: the weightier one gets the toast. */
const WEIGHT: Partial<Record<ColonyEvent['type'], number>> = {
  settlement_lost: 6,
  shuttle_intercepted: 5,
  counterattack_resolved: 5,
  hex_contest_ended: 4,
  shuttle_grounded: 2,
  shuttle_rebuilt: 2,
  alert_changed: 1,
};

/** The one piece of news a batch of events earns a toast: the heaviest, the latest among equals. */
export function topNews(
  events: readonly ColonyEvent[],
  state: ColonyState,
  before: ColonyState,
): { after: AfterAction; open: boolean } | null {
  let best: { e: ColonyEvent; w: number } | null = null;
  const shotDown = events.some(
    (e) => e.type === 'shuttle_intercepted' && e.outcome === 'shot_down',
  );
  for (const e of events) {
    const w = WEIGHT[e.type] ?? 0;
    if (w === 0) continue;
    if (e.type === 'shuttle_grounded' && shotDown) continue; // the card already says it
    if (!best || w >= best.w) best = { e, w };
  }
  if (!best) return null;
  const after = aegisNews(best.e, state, before);
  if (!after) return null;
  // the card and a strike's report open their sheet when nothing else is open; the rest only toast
  const open = best.e.type === 'shuttle_intercepted' || best.e.type === 'counterattack_resolved';
  return { after, open };
}
