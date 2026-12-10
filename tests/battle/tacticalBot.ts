/**
 * A "plays well" bot for balance measurement. It scores every (tile, final action) combination for
 * every soldier and plays the best one, re-planning after each action:
 *  - moves cover-to-cover and weighs the expected enemy fire at the destination (including flanks
 *    and pods the move would wake),
 *  - focus-fires, preferring kinetic damage on unshielded or shield-broken targets (strip and drop),
 *  - overwatches when it has no good shot, hunkers when badly exposed, reloads, medkits and revives.
 */
import {
  calculateDamage,
  computeShot,
  canSeeFrom,
  getAvailableActions,
  getReachableTiles,
  lineTiles,
} from '../../src/shared/battle';
import type { Action, BattleState, BattleUnit, Pos } from '../../src/shared/battle';

const SHOT_W = 4;
const W_EXPO = 0.6;
const THREAT: Record<string, number> = { mote: 0.8, skitter: 1, warden: 1.6 };
const key = (p: Pos) => `${p.x},${p.y}`;
const avg = (u: BattleUnit) => (u.weapon.damage[0] + u.weapon.damage[1]) / 2;

// ---- expected enemy fire at a tile, cached per pod layout ----
interface Exposure {
  open: number;
  hunker: number;
}
const exposureCache = new Map<string, Map<string, Exposure>>();

function podExposure(state: BattleState, podId: string, template: BattleUnit, t: Pos): Exposure {
  const pod = state.pods.find((p) => p.id === podId)!;
  const members = pod.unitIds
    .map((id) => state.units.find((u) => u.id === id)!)
    .filter((u) => u.status !== 'dead' && !u.fleeing);
  const sig =
    `${state.seed}|${state.turn}|${podId}|` +
    members.map((m) => `${m.pos.x},${m.pos.y}`).join(';') +
    `|${state.grid.tiles.map((r) => r.join('')).join('')}`;
  let perTile = exposureCache.get(sig);
  if (!perTile) {
    if (exposureCache.size > 400) exposureCache.clear();
    perTile = new Map();
    exposureCache.set(sig, perTile);
  }
  const k = key(t);
  const hit = perTile.get(k);
  if (hit) return hit;
  const proxy = { ...template, pos: t, hunkered: false };
  const proxyH = { ...proxy, hunkered: true };
  let open = 0;
  let hunker = 0;
  for (const m of members) {
    const places: Pos[] = [m.pos, ...enemyReach(state, m).map((r) => ({ x: r.x, y: r.y }))];
    let bo = 0;
    let bh = 0;
    for (const p of places) {
      const dx = p.x - t.x;
      const dy = p.y - t.y;
      if (dx * dx + dy * dy > 64) continue;
      const a = computeShot(state, m, proxy, p);
      if (!a.visible) continue;
      const dmg = Math.max(1, avg(m) * 0.75) * (1 + (0.5 * a.crit) / 100);
      bo = Math.max(bo, (a.hit / 100) * dmg);
      const h = computeShot(state, m, proxyH, p);
      bh = Math.max(bh, (h.hit / 100) * dmg);
    }
    open += bo;
    hunker += bh;
  }
  const out = { open, hunker };
  perTile.set(k, out);
  return out;
}

const reachCache = new Map<string, ReturnType<typeof getReachableTiles>>();
function enemyReach(state: BattleState, m: BattleUnit) {
  const k = `${state.seed}|${state.turn}|${m.id}|${m.pos.x},${m.pos.y}`;
  let r = reachCache.get(k);
  if (!r) {
    if (reachCache.size > 600) reachCache.clear();
    r = getReachableTiles(state, m.id, 1);
    reachCache.set(k, r);
  }
  return r;
}

/** Expected damage a soldier standing on `t` takes in the next enemy phase. */
function exposureAt(
  state: BattleState,
  template: BattleUnit,
  from: Pos,
  t: Pos,
): { open: number; hunker: number; woken: number } {
  let open = 0;
  let hunker = 0;
  let woken = 0;
  const path = lineTiles(from, t);
  for (const pod of state.pods) {
    if (!pod.active) {
      // Moving here would wake it if any member is in sight anywhere along the way.
      const wakes = pod.unitIds.some((id) => {
        const u = state.units.find((x) => x.id === id)!;
        return u.status !== 'dead' && path.some((p) => canSeeFrom(state, p, u.pos));
      });
      if (!wakes) continue;
      woken++;
    }
    const e = podExposure(state, pod.id, template, t);
    open += e.open;
    hunker += e.hunker;
  }
  return { open, hunker, woken };
}

// ---- shot value ----
function shotValue(state: BattleState, s: BattleUnit, e: BattleUnit, from: Pos): number {
  const p = computeShot(state, s, e, from);
  if (!p.visible) return -1;
  const roll = Math.round(avg(s));
  const d = calculateDamage({
    roll,
    crit: false,
    type: s.weapon.type,
    armor: e.armor,
    shield: e.shieldBroken > 0 ? 0 : e.shield,
  });
  const hit = p.hit / 100;
  const critMul = 1 + (0.5 * p.crit) / 100;
  const threat = THREAT[e.defId] ?? 1;
  const remaining = e.hp + (e.shieldBroken > 0 ? 0 : e.shield) * 0.5;
  const full = e.maxHp + e.maxShield * 0.5;
  let v = hit * (d.healthDamage * critMul * threat + d.shieldDamage * 0.3);
  if (d.healthDamage * critMul >= e.hp && d.shieldDamage >= (e.shieldBroken > 0 ? 0 : e.shield))
    v += hit * 5 * threat;
  v += hit * 2.5 * threat * (1 - remaining / full); // focus the wounded
  if (e.maxShield > 0 && (e.shield === 0 || e.shieldBroken > 0)) v += hit * 2 * threat; // strip and drop
  return v;
}

interface Candidate {
  score: number;
  action: Action;
}

export function nextTacticalAction(state: BattleState): Action | null {
  const soldiers = state.units.filter((u) => u.team === 'player' && u.status === 'active');
  const acting = soldiers.filter((s) => s.ap > 0);
  if (acting.length === 0) return null;
  const enemies = state.units.filter((u) => u.team === 'enemy' && u.status !== 'dead');
  const awakeEnemies = enemies.filter((e) => state.pods.find((p) => p.id === e.podId)?.active);
  const template = soldiers[0] as BattleUnit;
  const engaged = enemies.some((e) => soldiers.some((s) => canSeeFrom(state, s.pos, e.pos)));
  let best: Candidate | null = null;
  const consider = (score: number, action: Action) => {
    if (!best || score > best.score) best = { score, action };
  };

  for (const s of acting) {
    const opts = getAvailableActions(state, s.id);
    const get = (t: string) => opts.find((o) => o.type === t && o.available);

    const revive = get('revive');
    if (revive) {
      for (const id of revive.targets) {
        const bleed = state.units.find((u) => u.id === id)!.bleedTurns ?? 3;
        consider(60 + (4 - bleed) * 5, { type: 'revive', unitId: s.id, targetId: id });
      }
    }
    const kit = get('useItem');
    if (kit) {
      for (const id of kit.targets) {
        const t = state.units.find((u) => u.id === id)!;
        if (t.status === 'downed') {
          consider(55 + (4 - (t.bleedTurns ?? 3)) * 5, {
            type: 'useItem',
            unitId: s.id,
            item: 'medkit',
            targetId: id,
          });
        } else if (t.hp / t.maxHp <= 0.5) {
          consider(8 + (t.maxHp - t.hp) * 1.5, {
            type: 'useItem',
            unitId: s.id,
            item: 'medkit',
            targetId: id,
          });
        }
      }
    }

    const canShoot = s.ammo !== 0;
    const tiles: { pos: Pos; moved: boolean }[] = [{ pos: s.pos, moved: false }];
    if (s.ap >= 1) {
      for (const t of getReachableTiles(state, s.id, 1)) tiles.push({ pos: t, moved: true });
    }
    // nearest enemy pod member (for the advance term)
    const nearestEnemy = (p: Pos) =>
      enemies.length
        ? Math.min(...enemies.map((e) => Math.hypot(e.pos.x - p.x, e.pos.y - p.y)))
        : 0;
    const allies = soldiers.filter((a) => a.id !== s.id);

    for (const { pos, moved } of tiles) {
      const apAfter = s.ap - (moved ? 1 : 0);
      const ex = exposureAt(state, template, s.pos, pos);
      const wakeCost = ex.woken * (awakeEnemies.length > 0 ? 16 : 3);
      const danger = (e: number) => e + Math.max(0, e - s.hp * 0.6) * 1.5;
      // Positional terms.
      let positional = 0;
      if (!engaged) positional -= 0.9 * nearestEnemy(pos);
      if (allies.length) {
        const far = Math.min(...allies.map((a) => Math.hypot(a.pos.x - pos.x, a.pos.y - pos.y)));
        positional -= 1.2 * Math.max(0, far - 3);
      }
      const finish = (finalValue: number, exposure: number, first: Action | null, w = 1) => {
        const wExpo = engaged ? W_EXPO : W_EXPO * 0.4;
        const total = finalValue * w - wExpo * danger(exposure) + positional - wakeCost;
        const act: Action | null = moved ? { type: 'move', unitId: s.id, to: pos } : first;
        if (act) consider(total, act);
      };
      if (apAfter >= 1) {
        if (canShoot) {
          for (const e of enemies) {
            const v = shotValue(state, s, e, pos);
            if (v < 0) continue;
            finish(v + 0.4, ex.open, { type: 'shoot', unitId: s.id, targetId: e.id }, SHOT_W);
          }
        } else if (get('reload') && !moved) {
          consider(9 - 0.3 * danger(ex.open), { type: 'reload', unitId: s.id });
        }
        // Overwatch: worth more the more awake enemies could walk into view.
        const owValue = engaged ? 3 + Math.min(2, awakeEnemies.length * 0.4) : 0.8;
        if (canShoot) finish(owValue, ex.open, { type: 'overwatch', unitId: s.id });
        if (engaged) finish(0.8, ex.hunker, { type: 'hunker', unitId: s.id });
        if (moved && apAfter >= 1) {
          // moving then acting is covered above; nothing more to add
        }
      } else if (moved) {
        // Last AP spent on the move itself.
        consider(-W_EXPO * danger(ex.open) + positional - wakeCost - 0.5, {
          type: 'move',
          unitId: s.id,
          to: pos,
        });
      }
    }
    if (s.ammo !== null && s.ammo <= 1 && get('reload') && awakeEnemies.length === 0)
      consider(4, { type: 'reload', unitId: s.id });
  }
  return (best as Candidate | null)?.action ?? null;
}
