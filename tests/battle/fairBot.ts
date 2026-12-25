/**
 * The "competent, not expert" test player of the hand-played balance: the tactical bot (which knows only what a player
 * at the screen knows: explored ground and the pods it has found), with the habits it lacked.
 *
 *  - It does not dash into ground it has not seen: the last action is left for what it finds there.
 *  - While a pod is up it does not push into the fog, so as not to wake a second one.
 *  - It keeps together, and falls back from fire that could take a soldier down.
 *  - It uses its class abilities, and walks in on a cloaked boss to see it.
 */
import {
  canPerform,
  canSeeFrom,
  CLOAK_SIGHT_RANGE,
  getReachableTiles,
  getVisibleEnemies,
} from '../../src/shared/battle';
import type { Action, BattleState, Pos } from '../../src/shared/battle';
import { abilityAction } from './abilityBot';
import { fieldFrom, knownEnemies } from './knowledge';
import { withObjective } from './objectiveBot';
import { fog, nextTacticalAction } from './tacticalBot';
import type { Habits } from './tacticalBot';

export const FAIR_HABITS: Habits = { noBlindDash: true, closeUp: 1 };

/**
 * The abilities it uses: those that measured no worse than plain fire in the calls' fights. (The older ability habits,
 * buffing before every shot and building turrets on sight, lose the calls' player about 14 points.)
 */
const USED: ReadonlySet<string> = new Set([
  'remote_revive',
  'rally',
  'shield_break',
  'hail_of_bullets',
  'shield_dome',
  'scan',
]);

type Player = (state: BattleState) => Action | null;

/** Turns without a shot after which the player stops waiting and goes to find them. */
const PATIENCE = 3;

export function createFairPlayer(habits: Habits = FAIR_HABITS): Player {
  const seen = new Map<string, { pos: Pos; turn: number }>();
  let lastShot = 1;
  let ammo = '';
  return (real) => {
    const now = real.units.map((u) => (u.team === 'player' ? (u.ammo ?? 0) : 0)).join();
    if (ammo && now !== ammo) lastShot = real.turn;
    ammo = now;
    const state = believed(real, seen);
    const bold = real.turn - lastShot > PATIENCE;
    const mine = bold ? { ...habits, fireWeight: 0.1, fogCost: 0 } : habits;
    const inner = withObjective((s) => nextTacticalAction(s, mine));
    for (const s of state.units) {
      if (s.team !== 'player' || s.status !== 'active') continue;
      const a = abilityAction(state, s);
      if (a?.type === 'ability' && USED.has(a.abilityId) && canPerform(real, a).ok) return a;
    }
    const a = unveil(state) ?? careful(state, inner(state), habits);
    return a && canPerform(real, a).ok ? a : null;
  };
}

/**
 * The battle as the player knows it: an enemy in sight stands where it is, one lost from sight where it was last seen
 * (for a few turns, or until somebody looks there), and one never found is not there at all.
 */
function believed(real: BattleState, seen: Map<string, { pos: Pos; turn: number }>): BattleState {
  const visible = new Set(getVisibleEnemies(real).map((e) => e.id));
  const soldiers = real.units.filter((u) => u.team === 'player' && u.status === 'active');
  const units = real.units.map((u) => {
    if (u.team !== 'enemy' || u.status === 'dead') return u;
    if (visible.has(u.id)) {
      seen.set(u.id, { pos: { ...u.pos }, turn: real.turn });
      return u;
    }
    const m = seen.get(u.id);
    const gone =
      !m ||
      (!u.boss &&
        (real.turn - m.turn > MEMORY ||
          (real.turn > m.turn && soldiers.some((s) => canSeeFrom(real, s.pos, m.pos)))));
    // (Gone from belief only: the fight itself is played on the real state.)
    return gone ? { ...u, status: 'dead' as const } : { ...u, pos: m.pos };
  });
  return { ...real, units };
}

const MEMORY = 4;

/** A dash into the fog (the walk to an objective takes them) becomes one move in its direction. */
function careful(state: BattleState, a: Action | null, habits: Habits): Action | null {
  if (!habits.noBlindDash || a?.type !== 'dash' || fog(state, a.to) === 0) return a;
  const field = fieldFrom(state, [a.to]);
  const at = (p: Pos) => field[p.y]?.[p.x] ?? Infinity;
  const step = getReachableTiles(state, a.unitId, 1).sort((x, y) => at(x) - at(y))[0];
  return step ? { type: 'move', unitId: a.unitId, to: { x: step.x, y: step.y } } : a;
}

/** A cloaked boss is seen from three tiles: when nothing else is in the open, close on where it stood. */
function unveil(state: BattleState): Action | null {
  const known = knownEnemies(state);
  const boss = known.find((e) => e.boss && e.cloaked);
  if (!boss || known.some((e) => !e.boss)) return null;
  const soldiers = state.units.filter((u) => u.team === 'player' && u.status === 'active');
  if (soldiers.some((s) => Math.hypot(s.pos.x - boss.pos.x, s.pos.y - boss.pos.y) <= 2))
    return null;
  const field = fieldFrom(state, [boss.pos]);
  const at = (p: Pos) => field[p.y]?.[p.x] ?? Infinity;
  for (const s of soldiers) {
    if (s.ap < 2 || at(s.pos) <= CLOAK_SIGHT_RANGE - 1) continue;
    const step = getReachableTiles(state, s.id, 1).sort((x, y) => at(x) - at(y))[0];
    if (step && at(step) < at(s.pos))
      return { type: 'move', unitId: s.id, to: { x: step.x, y: step.y } };
  }
  return null;
}
