/**
 * Teaches a bot the interact / extract objective. Like a player it only acts on what it knows:
 *  - the terminal is unknown until its tile has been explored (until then the inner bot explores and fights);
 *  - once known and nothing is in sight to fight, the squad walks to it and a soldier next to it hacks it;
 *  - after the hack the squad walks home to the evac zone and each soldier evacuates (the inner bot still
 *    handles any fight).
 */
import {
  evacZone,
  getAvailableActions,
  getReachableTiles,
  interactPoi,
  needsHack,
  isExplored,
  objectivePhase,
} from '../../src/shared/battle';
import type { Action, BattleState, Pos } from '../../src/shared/battle';
import { fieldFrom, knownEnemies } from './knowledge';

type Bot = (state: BattleState) => Action | null;

export function withObjective(inner: Bot): Bot {
  return (state) => {
    const phase = objectivePhase(state);
    if (phase === 'eliminate' || phase === 'clear') return inner(state);
    const soldiers = state.units.filter(
      (u) => u.team === 'player' && u.status === 'active' && u.ap > 0,
    );
    if (phase === 'interact') {
      const poi = interactPoi(state);
      if (!poi) return inner(state);
      for (const s of soldiers) {
        if (getAvailableActions(state, s.id).find((o) => o.type === 'interact' && o.available))
          return { type: 'interact', unitId: s.id, poiId: poi.id };
      }
      if (!isExplored(state, poi.pos.x, poi.pos.y)) return inner(state);
      if (hasTargets(state)) return inner(state);
      // A node console is hacked by an Engineer: only the Engineers walk to it.
      const walkers = needsHack(state)
        ? soldiers.filter((u) => u.classId === 'engineer')
        : soldiers;
      return (
        walk(
          state,
          walkers,
          [poi.pos],
          (p) => Math.max(Math.abs(p.x - poi.pos.x), Math.abs(p.y - poi.pos.y)) <= 1,
        ) ?? inner(state)
      );
    }
    // extract: evacuate whoever stands in the zone, walk the rest home
    const zone = evacZone(state);
    if (!zone) return inner(state);
    if (hasTargets(state)) return inner(state);
    for (const s of soldiers) {
      if (getAvailableActions(state, s.id).find((o) => o.type === 'evac' && o.available))
        return { type: 'evac', unitId: s.id };
    }
    return (
      walk(state, soldiers, [...zone.area], (p: Pos) =>
        zone.area.some((a) => a.x === p.x && a.y === p.y),
      ) ?? inner(state)
    );
  };
}

/** A known enemy some soldier could shoot right now: fight that first. */
function hasTargets(state: BattleState): boolean {
  if (knownEnemies(state).length === 0) return false;
  return state.units.some(
    (s) =>
      s.team === 'player' &&
      s.status === 'active' &&
      s.ap > 0 &&
      getAvailableActions(state, s.id).some((o) => o.type === 'shoot' && o.available),
  );
}

function walk(
  state: BattleState,
  soldiers: BattleState['units'],
  goals: Pos[],
  arrived: (p: Pos) => boolean,
): Action | null {
  const field = fieldFrom(state, goals);
  const at = (p: Pos) => (field[p.y] as number[])[p.x] as number;
  for (const s of soldiers) {
    if (arrived(s.pos)) continue;
    const here = at(s.pos);
    const best = getReachableTiles(state, s.id, s.ap >= 2 ? 2 : 1).sort(
      (a, b) => at(a) - at(b) || a.y - b.y || a.x - b.x,
    )[0];
    if (best && at(best) < here)
      return {
        type: best.apCost === 2 ? 'dash' : 'move',
        unitId: s.id,
        to: { x: best.x, y: best.y },
      };
  }
  return null;
}
