/**
 * What the shuttle strip on the map says (pure): the countdown to the next run on the server clock, what the
 * run will carry (colonists down and up, and the cargo the settlements will send), and the last run.
 */
import { REBUILD_ALLOYS, REBUILD_MINUTES, RUN_ORDERS } from '../../data/eden/shuttle';
import { COVERING_FIRE_MINUTES } from '../../data/vault/balance';
import { t } from '../../i18n';
import { RESOURCE_IDS } from '../../shared/colony';
import { isOnline } from '../../shared/aegis';
import type { ColonyEvent, ColonyState, ResourceId, RunOrder } from '../../shared/colony';
import { interceptionOdds, planShuttleRun } from '../../shared/eden/shuttle';
import type { InterceptionOdds, ShuttleNo } from '../../shared/eden/shuttle';
import { nextRunOf, nextRunOfSecond } from '../../shared/eden/generate';
import { shuttlePeriod } from '../../shared/kindlings/pilots';
import { resourceName } from '../colony/colonyText';
import { edenKeys } from './art';
import { coveringFireView } from '../../shared/vault/view';
import { spanText, riskText } from '../squads/squadText';

export type ShuttleRun = Extract<ColonyEvent, { type: 'shuttle_run' }>;

const MS_PER_MINUTE = 60_000;

/** Whole seconds until the next run (0 when it is due: the next tick flies it). `nowMs` is server time. */
export function secondsToRun(state: ColonyState, nowMs: number): number {
  const runMs = state.eden.shuttle.nextRun * MS_PER_MINUTE;
  return Math.max(0, Math.ceil((runMs - nowMs) / 1000));
}

/** "2h 59m", "4m 05s", "12s": the countdown text for whole seconds. */
export function countdownText(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return t('ui.eden.shuttle.countdown_hm', { h, m });
  if (m > 0) {
    return t('ui.eden.shuttle.countdown_ms', { m, s: String(s % 60).padStart(2, '0') });
  }
  return t('ui.eden.shuttle.countdown_s', { s });
}

/** Whole units each resource would reach the ship's stores if the shuttle flew now (the run's own plan). */
export function shuttleCargo(state: ColonyState): Record<ResourceId, number> {
  return planShuttleRun(state).delivered;
}

/** "120 Alloys, 40 Rations" for the resources above zero (empty string when none). */
export function resourceList(amounts: Partial<Record<ResourceId, number>>): string {
  return RESOURCE_IDS.filter((id) => (amounts[id] ?? 0) > 0)
    .map((id) => t('colony.report.made', { amount: amounts[id], resource: resourceName(id) }))
    .join(', ');
}

/** The latest run in an event log, or null. */
export function lastShuttleRun(events: readonly ColonyEvent[]): ShuttleRun | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.type === 'shuttle_run') return e;
  }
  return null;
}

/** One run order on the strip: what it is called, the chance it would give, what it costs, and whether it is chosen. */
export interface OrderOption {
  id: RunOrder;
  name: string;
  /** "18% · 30 A" (or "20% · free"): the interception chance this order gives the next run, and its Alloys. */
  detail: string;
  selected: boolean;
  /** The ship holds the Alloys to pay it at takeoff (the rules refuse an order that cannot be paid). */
  enabled: boolean;
  /** The Eden art key of its icon. */
  icon: string;
  /** Covering fire (M4c): what flying it costs the ship and whether it can go now, on a line of its own. */
  note?: string;
}

export interface StripModel {
  /** "Shuttle in 2h 59m", or "Shuttle departing" when a run is due. */
  countdown: string;
  due: boolean;
  /** "Down 2, up 1". */
  manifest: string;
  /** "Cargo up: 120 Alloys". */
  cargo: string;
  /** The whole strip on one line, for when a strike banner or a sheet is open: "Shuttle in 1h 53m · Down 0, up 0". */
  line: string;
  /** The last run's deliveries; null when none is logged. */
  last: string | null;
  /** The shuttle's own state: repairs under way, or shot down and waiting for a rebuild. Null when it is well. */
  status: string | null;
  /** A shuttle is shot down: the Bay button asks for the rebuild. */
  grounded: boolean;
  /** "Interception chance 20%. Alert 10%, passengers +5." */
  odds: string;
  /**
   * With two shuttles (M4f) the strip says one short line each, in place of the status and odds; the breakdown is on
   * the Shuttle Bay sheet. Null with one.
   */
  brief: string | null;
  /** The chosen order cannot be paid: the run flies Standard. */
  orderShort: string | null;
  orders: OrderOption[];
}

/** Whether new words can change the strip's geometry (a ticking countdown alone never does). */
export const stripNeedsLayout = (a: StripModel, b: StripModel): boolean =>
  a.manifest !== b.manifest ||
  a.cargo !== b.cargo ||
  a.last !== b.last ||
  a.status !== b.status ||
  a.odds !== b.odds ||
  a.brief !== b.brief ||
  a.orderShort !== b.orderShort ||
  orderSig(a) !== orderSig(b);

/** What a change in the order buttons looks like (their words and choice; the countdown never changes it). */
export const orderSig = (m: Pick<StripModel, 'orders'>): string =>
  m.orders.map((o) => `${o.id}|${o.detail}|${o.selected}|${o.enabled}|${o.note ?? ''}`).join(';');

/** "+5" or "\u22125" for a signed number of percentage points. */
const pts = (n: number): string => (n >= 0 ? `+${n}` : `\u2212${Math.abs(n)}`);

/** The parts that made an interception chance, the ones above zero or below it, in words. */
export function oddsParts(o: InterceptionOdds): string {
  const p = o.parts;
  const out: string[] = [t('ui.eden.shuttle.part.base', { n: p.base })];
  if (p.passengers) out.push(t('ui.eden.shuttle.part.passengers', { n: pts(p.passengers) }));
  if (p.vigil) out.push(t('ui.eden.shuttle.part.vigil', { n: pts(p.vigil) }));
  if (p.dark) out.push(t('ui.eden.shuttle.part.dark', { n: pts(p.dark) }));
  if (p.pad) out.push(t('ui.eden.shuttle.part.pad', { n: pts(p.pad) }));
  if (p.order) out.push(t('ui.eden.shuttle.part.order', { n: pts(p.order) }));
  if (p.chaff) out.push(t('ui.eden.shuttle.part.chaff', { n: pts(p.chaff) }));
  if (p.escort) out.push(t('ui.eden.shuttle.part.escort', { n: pts(p.escort) }));
  if (p.upgrades) out.push(t('ui.eden.shuttle.part.upgrades', { n: pts(p.upgrades) }));
  return out.join(', ');
}

/** One hull (the first, and the second once bought) with the minute it next leaves. */
export interface Hull {
  no: ShuttleNo;
  destroyed: boolean;
  readyAt: number;
  flyAt: number | null;
  nextRun: number;
}

export function hullsOf(state: ColonyState): Hull[] {
  const { shuttle } = state.eden;
  const out: Hull[] = [
    { ...shuttle, no: 1, nextRun: nextRunOf(shuttle, state.minute, shuttlePeriod(state)) },
  ];
  if (shuttle.second) {
    out.push({
      ...shuttle.second,
      no: 2,
      nextRun: nextRunOfSecond(shuttle.second, state.minute),
    });
  }
  return out;
}

/** The hull that flies the next run: the working one due first (the first when none is working). */
export function nextHull(state: ColonyState): ShuttleNo {
  const flying = hullsOf(state).filter((h) => !h.destroyed);
  return flying.sort((a, b) => a.nextRun - b.nextRun)[0]?.no ?? 1;
}

/** "Interception chance 20% (...)": one line for each working shuttle's own next run. */
export function oddsLines(state: ColonyState, carries: boolean): string[] {
  const all = hullsOf(state);
  const flying = all.filter((h) => !h.destroyed);
  return (flying.length > 0 ? flying : all.slice(0, 1)).map((h) => {
    const odds = interceptionOdds(state, h.nextRun, carries, undefined, h.no);
    const vars = { no: h.no, odds: riskText(odds.chance), parts: oddsParts(odds) };
    return t(all.length > 1 ? 'ui.eden.shuttle.odds_run' : 'ui.eden.shuttle.odds', vars);
  });
}

/** What ails a hull: shot down, under repair, or held back; null when it is well. */
export function hullStatus(
  state: ColonyState,
  hull: Hull,
  minute: number,
  lone: boolean,
): string | null {
  if (hull.destroyed) {
    return t(lone ? 'ui.eden.shuttle.grounded' : 'ui.eden.shuttle.lost', {
      no: hull.no,
      alloys: REBUILD_ALLOYS,
      span: spanText(REBUILD_MINUTES),
      have: Math.floor(state.resources.alloys),
    });
  }
  const held =
    hull.readyAt > minute
      ? t('ui.eden.shuttle.repair', { span: spanText(hull.readyAt - minute) })
      : hull.flyAt !== null && hull.flyAt > minute
        ? t('ui.eden.shuttle.late', { span: spanText(hull.flyAt - minute) })
        : null;
  if (held === null || !state.eden.shuttle.second) return held;
  return t('ui.eden.shuttle.numbered', { no: hull.no, status: held });
}

/** One line a shuttle for the narrow strip: the chance of its next run, or what keeps it on the ground. */
export function briefLines(state: ColonyState, carries: boolean, minute: number): string[] {
  return hullsOf(state).map((h) => {
    if (h.destroyed) return t('ui.eden.shuttle.brief_lost', { no: h.no });
    const { chance } = interceptionOdds(state, h.nextRun, carries, undefined, h.no);
    if (h.readyAt > minute) {
      const span = spanText(h.readyAt - minute);
      return t('ui.eden.shuttle.brief_repair', { no: h.no, chance, span });
    }
    if (h.flyAt !== null && h.flyAt > minute) {
      const span = spanText(h.flyAt - minute);
      return t('ui.eden.shuttle.brief_late', { no: h.no, chance, span });
    }
    return t('ui.eden.shuttle.brief', { no: h.no, chance });
  });
}

/** The three run orders for the run that will fly next, each with the chance it would give. */
export function orderOptions(state: ColonyState, minute: number, carries: boolean): OrderOption[] {
  const which = nextHull(state);
  const chosen = state.eden.shuttle.order;
  const options = (['standard', 'burn', 'chaff'] as const).map((id): OrderOption => {
    const def = RUN_ORDERS[id];
    const chance = interceptionOdds(state, minute, carries, id, which).chance;
    const standard = interceptionOdds(state, minute, carries, 'standard', which).chance;
    // At the lowest Alert the 2% floor eats the whole reduction: such an order buys nothing, so it is not offered.
    const noGain = id !== 'standard' && chance >= standard;
    return {
      id,
      name: t(`ui.eden.order.${id}`),
      detail: noGain
        ? t('ui.eden.order.no_gain')
        : def.cost > 0
          ? t('ui.eden.order.detail', { odds: riskText(chance), cost: def.cost })
          : t('ui.eden.order.free', { odds: riskText(chance) }),
      selected: chosen === id,
      enabled: !noGain && state.resources.alloys >= def.cost,
      icon: edenKeys.runOrder(id),
    };
  });
  return [...options, ...coveringOption(state, minute, carries, which)];
}

/** Covering fire (M4c): offered once a Point Defense room is built; it is chosen like any order but needs a staffed room. */
function coveringOption(
  state: ColonyState,
  minute: number,
  carries: boolean,
  which: ShuttleNo,
): OrderOption[] {
  if (!state.rooms.some((r) => r.type === 'point_defense' && !r.construction)) return [];
  const view = coveringFireView(state);
  const chance = interceptionOdds(state, minute, carries, 'covering', which).chance;
  const chosen = state.eden.shuttle.order === 'covering';
  const note =
    view.cooldownUntil !== null
      ? t('ui.eden.covering.cooling', { span: spanText(view.cooldownUntil - state.minute) })
      : view.ready
        ? t('ui.eden.covering.ready', { n: COVERING_FIRE_MINUTES })
        : t('ui.eden.covering.needs');
  return [
    {
      id: 'covering',
      name: t('ui.eden.order.covering'),
      detail: t('ui.eden.order.free', { odds: riskText(chance) }),
      selected: chosen,
      enabled: view.ready,
      icon: edenKeys.runOrder('covering'),
      note,
    },
  ];
}

export function stripModel(state: ColonyState, nowMs: number, last: ShuttleRun | null): StripModel {
  const seconds = secondsToRun(state, nowMs);
  const cargo = resourceList(shuttleCargo(state));
  const shuttle = state.eden.shuttle;
  const minute = Math.floor(nowMs / MS_PER_MINUTE);
  const carries = shuttle.up.length + shuttle.down.length > 0;
  const hulls = hullsOf(state);
  const lost = hulls.filter((h) => h.destroyed).length;
  const allDown = lost === hulls.length;
  const ails = hulls.flatMap((h) => hullStatus(state, h, minute, allDown) ?? []);
  // With every hull down, one line says so (the rebuild brings them back one at a time).
  const status = (allDown ? ails.slice(0, 1) : ails).join('\n') || null;
  const short =
    shuttle.order !== 'standard' && state.resources.alloys < RUN_ORDERS[shuttle.order].cost;
  const countdown = allDown
    ? t('ui.eden.shuttle.down')
    : seconds > 0
      ? t('ui.eden.shuttle.next', { time: countdownText(seconds) })
      : t('ui.eden.shuttle.departing');
  const manifest = t('ui.eden.shuttle.manifest', {
    down: state.eden.shuttle.down.length,
    up: state.eden.shuttle.up.length,
  });
  return {
    countdown,
    line: allDown
      ? t('ui.eden.shuttle.line_down', { countdown })
      : t('ui.eden.shuttle.line', { countdown, manifest }),
    due: seconds === 0 && !allDown,
    status,
    grounded: lost > 0,
    odds: oddsLines(state, carries).join('\n'),
    brief: hulls.length > 1 ? briefLines(state, carries, minute).join('\n') : null,
    orderShort: short
      ? t('ui.eden.shuttle.order_short', { order: t(`ui.eden.order.${shuttle.order}`) })
      : shuttle.order !== 'standard' && !isOnline(state.aegis, shuttle.nextRun)
        ? t('ui.eden.shuttle.order_away', { order: t(`ui.eden.order.${shuttle.order}`) })
        : null,
    orders: orderOptions(state, shuttle.nextRun, carries),
    manifest,
    cargo: cargo ? t('ui.eden.shuttle.cargo', { list: cargo }) : t('ui.eden.shuttle.cargo_none'),
    last: last
      ? t('ui.eden.shuttle.last', {
          list: resourceList(last.delivered) || t('ui.eden.shuttle.last_empty'),
          down: last.down.length,
          up: last.up.length,
        }) + (last.outcome ? ` ${t(`ui.eden.shuttle.hit.${last.outcome}`)}` : '')
      : null,
  };
}
