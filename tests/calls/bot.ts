/**
 * The battle player of the calls' winnability gate: the tactical bot, taught the mission's objective (as the others are)
 * and the pylon of a hard light, which it breaks once it has found it and nothing is in its sights.
 */
import {
  applyAction,
  canPerform,
  getAvailableActions,
  getReachableTiles,
  getVisibleEnemies,
  isExplored,
  objectivePhase,
} from '../../src/shared/battle';
import type { Action, BattleState } from '../../src/shared/battle';
import { fieldFrom } from '../battle/knowledge';
import { withObjective } from '../battle/objectiveBot';
import { nextTacticalAction } from '../battle/tacticalBot';

type Player = (state: BattleState) => Action | null;

export const nextCallAction: Player = callPlayer(withObjective(nextTacticalAction));

/** What a call asks beyond the fight (the pylon, the people), taught to any battle player. */
export function callPlayer(inner: Player): Player {
  return (state) => next(state, inner);
}

function next(state: BattleState, inner: Player): Action | null {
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
  return escort(state, inner) ?? inner(state);
}

/**
 * A player who cares about the people: fetches any still waiting once the objective is done (or as soon as their camp
 * is in the explored ground and nothing is in sight), and holds the way out until everybody has walked into it.
 */
function escort(state: BattleState, inner: Player): Action | null {
  const left = (state.survivors ?? []).filter((s) => s.status !== 'out');
  if (left.length === 0) return null;
  const soldiers = state.units.filter(
    (u) => u.team === 'player' && u.status === 'active' && u.ap > 0,
  );
  const fighting = soldiers.some((u) =>
    getAvailableActions(state, u.id).some((o) => o.type === 'shoot' && o.available),
  );
  if (fighting) return null;
  const done = objectivePhase(state) !== 'interact';
  const waiting = left.find(
    (s) => s.status === 'waiting' && (done || isExplored(state, s.pos.x, s.pos.y)),
  );
  if (waiting && getVisibleEnemies(state).length === 0 && soldiers.length > 0) {
    const field = fieldFrom(state, [waiting.pos]);
    const at = (p: { x: number; y: number }) => field[p.y]?.[p.x] ?? Infinity;
    const u = [...soldiers].sort((a, b) => at(a.pos) - at(b.pos))[0]!;
    const step = getReachableTiles(state, u.id, 1).sort((a, b) => at(a) - at(b))[0];
    if (step && at(step) < at(u.pos)) {
      return { type: 'move', unitId: u.id, to: { x: step.x, y: step.y } };
    }
  }
  // Nobody leaves while somebody is still on the way: whoever would, covers the zone instead.
  const next = inner(state);
  if (next?.type !== 'evac') return null;
  const unit = next.unitId;
  for (const type of ['overwatch', 'hunker'] as const) {
    if (canPerform(state, { type, unitId: unit }).ok) return { type, unitId: unit };
  }
  return { type: 'endTurn' };
}

export interface Fight {
  state: BattleState;
  turns: number;
}

/** Play a battle to its end (or to `cap` turns, which counts as not won). */
export function fight(start: BattleState, cap = 80, player: Player = nextCallAction): Fight {
  let state = start;
  let actions = 0;
  while (state.outcome === 'ongoing' && state.turn <= cap && actions < 4000) {
    const a = player(state) ?? ({ type: 'endTurn' } as const);
    let r = applyAction(state, a);
    if (!r.ok) r = applyAction(state, { type: 'endTurn' });
    if (!r.ok) throw new Error(`stuck: ${r.error?.key}`);
    state = r.state;
    actions++;
  }
  return { state, turns: state.turn };
}
