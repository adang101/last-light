/**
 * The M4g scripted battle player for the Plough: what a player who read the briefing does, from what that player can
 * know. It shoots only at parts the squad sees. Where the machine stands comes from the shared landmark knowledge
 * (`knownLandmarks`: the core only, the same the screens mark), never from the units themselves; how many legs are
 * down comes from the HUD's count. Its wounded come first. With no shot it closes on a leg it sees, else on the core.
 */
import {
  applyAction,
  computeShot,
  getReachableTiles,
  getVisibleEnemies,
  isShielded,
  isPlough,
  knownLandmarks,
} from '../../src/shared/battle';
import type { Action, BattleState, BattleUnit, Pos } from '../../src/shared/battle';
import { nextTacticalAction } from '../battle/tacticalBot';

const gap = (a: Pos, b: Pos): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export function nextPloughAction(state: BattleState): Action | null {
  const soldiers = state.units.filter((u) => u.team === 'player' && u.status === 'active');
  const mark = knownLandmarks(state)[0];
  if (!mark) return nextTacticalAction(state);
  const open = getVisibleEnemies(state).filter(
    (u) => isPlough(u) && u.status === 'active' && !isShielded(state, u),
  );
  const goal = open.find((u) => u.defId === 'plough_core') ?? open[0];
  const heading = goal?.pos ?? mark.pos;
  const legal = (a: Action): boolean => applyAction(state, a).ok;
  for (const s of soldiers) {
    if (s.ap <= 0) continue;
    // Healing and reviving, as the tactical bot would.
    for (const other of state.units) {
      if (other.team !== 'player') continue;
      if (other.status === 'downed') {
        const revive = { type: 'revive', unitId: s.id, targetId: other.id } as const;
        if (legal(revive)) return revive;
      }
      if (other.status === 'downed' || (other.status === 'active' && other.hp * 2 <= other.maxHp)) {
        const heal = { type: 'useItem', unitId: s.id, item: 'medkit', targetId: other.id } as const;
        if (legal(heal)) return heal;
      }
    }
    if (s.ammo === 0) {
      const reload = { type: 'reload', unitId: s.id } as const;
      if (legal(reload)) return reload;
    }
    const spread = (p: Pos) => soldiers.filter((o) => o.id !== s.id && gap(o.pos, p) <= 2).length;
    const shot = (from: Pos, t: BattleUnit) => computeShot(state, s, t, from);
    const targets = goal ? [goal, ...open.filter((u) => u !== goal)] : [];
    const here: Pos & { apCost?: number } = { x: s.pos.x, y: s.pos.y };
    const tiles = [here, ...(s.ap >= 2 ? getReachableTiles(state, s.id, 1) : [])];
    let best: { at: Pos; target: BattleUnit; score: number } | null = null;
    for (const at of tiles) {
      for (const target of targets) {
        const p = shot(at, target);
        if (!p.visible) continue;
        const score = p.hit + (target === goal ? 25 : 0) - 30 * spread(at);
        if (!best || score > best.score) best = { at, target, score };
      }
    }
    if (best) {
      if (best.at.x !== s.pos.x || best.at.y !== s.pos.y) {
        const move = { type: 'move', unitId: s.id, to: { x: best.at.x, y: best.at.y } } as const;
        if (legal(move)) return move;
      }
      const fire = { type: 'shoot', unitId: s.id, targetId: best.target.id } as const;
      if (legal(fire)) return fire;
    }
    // No shot from anywhere in reach: close on it.
    const walk = getReachableTiles(state, s.id, 1)
      .map((t) => ({ t, score: gap(t, heading) + 3 * spread(t) }))
      .sort((a, b) => a.score - b.score || a.t.y - b.t.y || a.t.x - b.t.x)[0];
    if (walk && walk.score < gap(s.pos, heading) + 3 * spread(s.pos)) {
      const move = { type: 'move', unitId: s.id, to: { x: walk.t.x, y: walk.t.y } } as const;
      if (legal(move)) return move;
    }
    for (const type of ['overwatch', 'hunker'] as const) {
      const a = { type, unitId: s.id } as const;
      if (legal(a)) return a;
    }
  }
  return null;
}
