/**
 * The battle player of the calls' winnability gate: the tactical bot, taught the mission's objective (as the others are)
 * and the pylon of a hard light, which it breaks once it has found it and nothing is in its sights.
 */
import {
  applyAction,
  canPerform,
  getReachableTiles,
  getVisibleEnemies,
  isExplored,
} from '../../src/shared/battle';
import type { Action, BattleState } from '../../src/shared/battle';
import { fieldFrom } from '../battle/knowledge';
import { withObjective } from '../battle/objectiveBot';
import { nextTacticalAction } from '../battle/tacticalBot';

const inner = withObjective(nextTacticalAction);

export function nextCallAction(state: BattleState): Action | null {
  const light = state.hardLight;
  const poi = light && !light.broken ? state.pois?.find((p) => p.id === light.poiId) : undefined;
  if (poi && isExplored(state, poi.pos.x, poi.pos.y)) {
    const soldiers = state.units.filter(
      (u) => u.team === 'player' && u.status === 'active' && u.ap > 0,
    );
    for (const u of soldiers) {
      const a = { type: 'interact', unitId: u.id, poiId: poi.id } as const;
      if (canPerform(state, a).ok) return a;
    }
    if (getVisibleEnemies(state).length === 0 && soldiers.length > 0) {
      const field = fieldFrom(state, [poi.pos]);
      const at = (p: { x: number; y: number }) => field[p.y]?.[p.x] ?? Infinity;
      const u = [...soldiers].sort((a, b) => at(a.pos) - at(b.pos))[0]!;
      const step = getReachableTiles(state, u.id, 1).sort((a, b) => at(a) - at(b))[0];
      if (step && at(step) < at(u.pos)) {
        return { type: 'move', unitId: u.id, to: { x: step.x, y: step.y } };
      }
    }
  }
  return inner(state);
}

export interface Fight {
  state: BattleState;
  turns: number;
}

/** Play a battle to its end (or to `cap` turns, which counts as not won). */
export function fight(start: BattleState, cap = 80): Fight {
  let state = start;
  let actions = 0;
  while (state.outcome === 'ongoing' && state.turn <= cap && actions < 4000) {
    const a = nextCallAction(state) ?? ({ type: 'endTurn' } as const);
    let r = applyAction(state, a);
    if (!r.ok) r = applyAction(state, { type: 'endTurn' });
    if (!r.ok) throw new Error(`stuck: ${r.error?.key}`);
    state = r.state;
    actions++;
  }
  return { state, turns: state.turn };
}
