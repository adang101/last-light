/**
 * What the shuttle strip on the map says (pure): the countdown to the next run on the server clock, what the
 * run will carry (colonists down and up, and the cargo the settlements will send), and the last run. The
 * cargo preview repeats the run's own arithmetic (src/shared/eden/sim.ts `flyShuttle`): whole units above
 * the Rations reserve, limited by the room left in the ship's stores.
 */
import { EDEN_RATIONS_PER_COLONIST_HOUR, SHUTTLE_RESERVE_HOURS } from '../../data/eden/balance';
import { t } from '../../i18n';
import { RESOURCE_IDS, storageCap } from '../../shared/colony';
import type { ColonyEvent, ColonyState, ResourceId } from '../../shared/colony';
import { settlementPops } from '../../shared/eden/rules';
import { resourceName } from '../colony/colonyText';

export type ShuttleRun = Extract<ColonyEvent, { type: 'shuttle_run' }>;

const MS_PER_MINUTE = 60_000;
/** Resources the shuttle ships up (the rules ship these, in this order). */
const SHIPPED: readonly ResourceId[] = ['rations', 'alloys', 'data'];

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

/** Whole units each resource would reach the ship's stores if the shuttle flew now. */
export function shuttleCargo(state: ColonyState): Record<ResourceId, number> {
  const pops = settlementPops(state.colonists);
  const out = { rations: 0, alloys: 0, data: 0, cryo: 0 } as Record<ResourceId, number>;
  for (const settlement of state.eden.settlements) {
    for (const resource of SHIPPED) {
      const reserve =
        resource === 'rations'
          ? (pops.get(settlement.id) ?? 0) * SHUTTLE_RESERVE_HOURS * EDEN_RATIONS_PER_COLONIST_HOUR
          : 0;
      const whole = Math.floor(Math.max(0, settlement.stockpile[resource] - reserve));
      const space = Math.max(
        0,
        storageCap(state.rooms, resource) - state.resources[resource] - out[resource],
      );
      out[resource] += Math.min(whole, space);
    }
  }
  return out;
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

export interface StripModel {
  /** "Shuttle in 2h 59m", or "Shuttle departing" when a run is due. */
  countdown: string;
  due: boolean;
  /** "Down 2, up 1". */
  manifest: string;
  /** "Cargo up: 120 Alloys". */
  cargo: string;
  /** The last run's deliveries; null when none is logged. */
  last: string | null;
}

export function stripModel(state: ColonyState, nowMs: number, last: ShuttleRun | null): StripModel {
  const seconds = secondsToRun(state, nowMs);
  const cargo = resourceList(shuttleCargo(state));
  return {
    countdown:
      seconds > 0
        ? t('ui.eden.shuttle.next', { time: countdownText(seconds) })
        : t('ui.eden.shuttle.departing'),
    due: seconds === 0,
    manifest: t('ui.eden.shuttle.manifest', {
      down: state.eden.shuttle.down.length,
      up: state.eden.shuttle.up.length,
    }),
    cargo: cargo ? t('ui.eden.shuttle.cargo', { list: cargo }) : t('ui.eden.shuttle.cargo_none'),
    last: last
      ? t('ui.eden.shuttle.last', {
          list: resourceList(last.delivered) || t('ui.eden.shuttle.last_empty'),
          down: last.down.length,
          up: last.up.length,
        })
      : null,
  };
}
