/** The shuttle hook (bible: "The shuttle run"). Interception is M3d: today every run is clear. */
import type { ColonyState } from '../colony/types';

/** How a run went. Only 'clear' exists until M3d adds interception rolls (evaded, damaged, shot down). */
export type RunOutcome = 'clear';

/**
 * Roll one shuttle run. Pure and deterministic: M3d will derive its dice from the seed and the run's minute
 * (never from `state.rngState`, which belongs to the ship). Today the shuttle always gets through.
 */
export function rollRun(state: Readonly<ColonyState>, minute: number): RunOutcome {
  void [state, minute]; // M3d reads the run's minute and the Eden state; today they change nothing
  return 'clear';
}
