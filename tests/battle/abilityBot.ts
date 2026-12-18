/**
 * Teaches a bot the abilities: before the wrapped bot acts, each soldier with something worth using uses it. Simple
 * rules, no lookahead (a player's first-pass habits): buff before the shot, mark the big target, strip shields, raise the
 * dome and the turrets when enemies are awake, stand the downed up from afar.
 */
import {
  availableAbilities,
  canPerform,
  chebyshev,
  getShootTargets,
  isWalkable,
  livingEnemies,
} from '../../src/shared/battle';
import type { Action, BattleState, BattleUnit, Pos } from '../../src/shared/battle';
import { awakeEnemies } from './knowledge';
import { computeShot } from '../../src/shared/battle';

const ring = (p: Pos, r: number): Pos[] => {
  const out: Pos[] = [];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++)
      if (dx !== 0 || dy !== 0) out.push({ x: p.x + dx, y: p.y + dy });
  return out;
};

export function abilityAction(state: BattleState, s: BattleUnit): Action | null {
  if (!s.abilities || s.ap <= 0 || s.status !== 'active') return null;
  const opts = availableAbilities(state, s.id).filter((o) => o.available);
  const has = (id: string) => opts.find((o) => o.abilityId === id);
  const act = (id: string, extra: { targetId?: string; to?: Pos } = {}): Action | null => {
    const a: Action = { type: 'ability', unitId: s.id, abilityId: id, ...extra };
    return canPerform(state, a).ok ? a : null;
  };
  const targets = getShootTargets(state, s.id);
  const awake = awakeEnemies(state);
  const near = awake.filter((e) => chebyshev(e.pos, s.pos) <= 9);
  const downed = state.units.find((u) => u.team === 'player' && u.status === 'downed');
  const hurt = state.units.filter(
    (u) => u.team === 'player' && u.status === 'active' && u.hp < u.maxHp,
  );
  if (downed && has('remote_revive')) {
    const o = has('remote_revive')!;
    if (o.targets.includes(downed.id)) return act('remote_revive', { targetId: downed.id });
  }
  for (const u of state.units) {
    if (u.team === 'player' && u.panicked && has('rally') && has('rally')!.targets.includes(u.id)) {
      return act('rally', { targetId: u.id });
    }
  }
  if (near.length >= 1) {
    if (has('coordinated_fire') && targets.length > 0) return act('coordinated_fire');
    if (has('fall_back') && hurt.length >= 2) return act('fall_back');
    if (has('shield_dome') && s.ap >= 1) {
      // The 3x3 that covers the most soldiers (the Heavy's own tile included).
      const squad = state.units.filter((u) => u.team === 'player' && u.status === 'active');
      let best: Pos | null = null;
      let bestN = 0;
      for (const p of [s.pos, ...ring(s.pos, 2)]) {
        const n = squad.filter((u) => chebyshev(u.pos, p) <= 1).length;
        if (
          n > bestN &&
          canPerform(state, { type: 'ability', unitId: s.id, abilityId: 'shield_dome', to: p }).ok
        ) {
          best = p;
          bestN = n;
        }
      }
      if (best && bestN >= 2) return act('shield_dome', { to: best });
    }
    for (const id of ['field_turret', 'fabricate_turrets']) {
      if (!has(id)) continue;
      const t = ring(s.pos, 2).find(
        (p) =>
          isWalkable(state.grid, p) &&
          canPerform(state, { type: 'ability', unitId: s.id, abilityId: id, to: p }).ok,
      );
      if (t) return act(id, { to: t });
    }
  }
  if (
    has('scan') &&
    livingEnemies(state).some((e) => e.cloaked && chebyshev(e.pos, s.pos) <= 6 && !e.revealed)
  ) {
    return act('scan');
  }
  if (targets.length === 0) {
    return null;
  }
  const biggest = [...targets].sort((a, b) => b.hp + b.shield - (a.hp + a.shield))[0] as BattleUnit;
  const shielded = targets.find((e) => e.shield > 0 && has('shield_break')?.targets.includes(e.id));
  if (shielded) return act('shield_break', { targetId: shielded.id });
  const hit = computeShot(state, s, biggest).hit;
  // Certain hit when the odds are poor, a heavy blow when they are good.
  if (has('hail_of_bullets') && hit < 70 && has('hail_of_bullets')!.targets.includes(biggest.id)) {
    return act('hail_of_bullets', { targetId: biggest.id });
  }
  if (has('deadeye') && hit >= 75 && s.ap >= 2) return act('deadeye');
  if (s.ap >= 2) {
    if (has('steady_aim')) return act('steady_aim');
    if (has('suppress') && has('suppress')!.targets.includes(biggest.id)) {
      return act('suppress', { targetId: biggest.id });
    }
    if (has('suppressing_cone') && targets.length >= 2) {
      return act('suppressing_cone', { targetId: biggest.id });
    }
    if (has('stim')) {
      const o = has('stim')!;
      const ally = o.targets.find((id) => id !== s.id);
      if (ally) return act('stim', { targetId: ally });
    }
  }
  for (const id of ['ghost_strike']) {
    if (has(id) && has(id)!.targets.includes(biggest.id)) return act(id, { targetId: biggest.id });
  }
  return null;
}

/** Wrap a bot: soldiers use their abilities first. */
export function withAbilities(inner: (state: BattleState) => Action | null) {
  return (state: BattleState): Action | null => {
    for (const s of state.units) {
      if (s.team !== 'player' || s.status !== 'active') continue;
      const a = abilityAction(state, s);
      if (a) return a;
    }
    return inner(state);
  };
}
