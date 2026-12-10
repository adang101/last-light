import {
  applyAction,
  computeShot,
  getAvailableActions,
  getCoverAgainst,
  getReachableTiles,
  previewShot,
} from '../../src/shared/battle';
import type { Action, BattleEvent, BattleState } from '../../src/shared/battle';

/** Next greedy player action, or null when nothing useful is left (caller should end the turn). */
export function nextBotAction(state: BattleState): Action | null {
  const soldiers = state.units.filter(
    (u) => u.team === 'player' && u.status === 'active' && u.ap > 0,
  );
  const enemies = state.units.filter((u) => u.team === 'enemy' && u.status !== 'dead');
  for (const s of soldiers) {
    const opts = getAvailableActions(state, s.id);
    const get = (t: string) => opts.find((o) => o.type === t && o.available);
    const revive = get('revive');
    if (revive) return { type: 'revive', unitId: s.id, targetId: revive.targets[0] as string };
    const heal = get('useItem');
    if (heal) {
      const target = heal.targets
        .map((id) => state.units.find((u) => u.id === id)!)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]!;
      if (target.status === 'downed' || target.hp / target.maxHp <= 0.5)
        return { type: 'useItem', unitId: s.id, item: 'medkit', targetId: target.id };
    }
    // Fight from the best tile: hit chance, plus cover against the enemies that are awake.
    const awake = enemies.filter((e) => state.pods.find((p) => p.id === e.podId)?.active);
    const coverScore = (p: { x: number; y: number }) =>
      awake.reduce((n, e) => {
        const c = getCoverAgainst(state.grid, p, e.pos).level;
        return n + (c === 'full' ? 12 : c === 'half' ? 6 : 0);
      }, 0);
    const standing = get('shoot');
    if (s.ap >= 2 && s.ammo !== 0) {
      let best: { score: number; to: { x: number; y: number } | null; target: string } | null =
        null;
      const tiles = [{ x: s.pos.x, y: s.pos.y, apCost: 0 }, ...getReachableTiles(state, s.id, 1)];
      for (const tile of tiles) {
        for (const e of enemies) {
          const p = computeShot(state, s, e, tile);
          if (!p.visible) continue;
          const score = p.hit + coverScore(tile) + (tile.apCost === 0 ? 3 : 0);
          if (!best || score > best.score) {
            best = { score, to: tile.apCost === 0 ? null : { x: tile.x, y: tile.y }, target: e.id };
          }
        }
      }
      if (best?.to) return { type: 'move', unitId: s.id, to: best.to };
      if (best) return { type: 'shoot', unitId: s.id, targetId: best.target };
    }
    if (standing) {
      const best = [...standing.targets].sort(
        (a, b) => (previewShot(state, s.id, b)?.hit ?? 0) - (previewShot(state, s.id, a)?.hit ?? 0),
      )[0] as string;
      return { type: 'shoot', unitId: s.id, targetId: best };
    }
    if (s.ammo !== null && s.ammo === 0 && get('reload')) return { type: 'reload', unitId: s.id };
    // Enemies awake but out of sight: hold a covered position on overwatch. Otherwise scout forward.
    if (awake.length > 0 && get('overwatch')) {
      const tiles = [{ x: s.pos.x, y: s.pos.y }, ...getReachableTiles(state, s.id, 1)];
      const spot = tiles.sort(
        (a, b) => coverScore(b) - coverScore(a) || a.y - b.y || a.x - b.x,
      )[0]!;
      if (spot.x !== s.pos.x || spot.y !== s.pos.y) return { type: 'move', unitId: s.id, to: spot };
      return { type: 'overwatch', unitId: s.id };
    }
    if (enemies.length > 0 && s.ap >= 1) {
      const nearest = (p: { x: number; y: number }) =>
        Math.min(...enemies.map((e) => (e.pos.x - p.x) ** 2 + (e.pos.y - p.y) ** 2));
      const here = nearest(s.pos);
      const tiles = getReachableTiles(state, s.id, 1);
      const best = tiles.sort(
        (a, b) =>
          nearest(a) - nearest(b) || coverScore(b) - coverScore(a) || a.y - b.y || a.x - b.x,
      )[0];
      if (best && nearest(best) < here)
        return { type: 'move', unitId: s.id, to: { x: best.x, y: best.y } };
    }
    if (get('hunker')) return { type: 'hunker', unitId: s.id };
  }
  return null;
}

/** Play a whole battle with the greedy bot; returns the final state and every event. */
export function playBotBattle(
  start: BattleState,
  maxTurns = 40,
): { state: BattleState; events: BattleEvent[]; actions: Action[] } {
  let state = start;
  const events: BattleEvent[] = [];
  const actions: Action[] = [];
  const step = (action: Action) => {
    const r = applyAction(state, action);
    if (!r.ok) throw new Error(`bot made illegal move ${JSON.stringify(action)}: ${r.error?.key}`);
    state = r.state;
    events.push(...r.events);
    actions.push(action);
  };
  while (state.outcome === 'ongoing' && state.turn <= maxTurns) {
    const a = nextBotAction(state);
    step(a ?? { type: 'endTurn' });
  }
  return { state, events, actions };
}
