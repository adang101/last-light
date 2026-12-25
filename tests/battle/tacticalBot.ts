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
  isConcealed,
  getAvailableActions,
  getReachableTiles,
  isExplored,
} from '../../src/shared/battle';
import { getKnownCoverEdges } from '../../src/shared/battle';
import type { Action, BattleState, BattleUnit, Pos } from '../../src/shared/battle';
import { awakeEnemies, fieldFrom, knownEnemies, squadFrontierField } from './knowledge';

const SHOT_W = 4;
// Exploration (nothing known to fight): pull toward the frontier and prefer ending a hop in cover.
const EXPLORE_W = 1.0;
const COHESION_W = 2.5;
const DASH_WHEN_EXPLORING = true;
/** Dashing blind gives up overwatch and cover; it must beat two hops by this much. */
const DASH_COST = 1.0;
/** Soldiers may stray this far from the squad's middle before cohesion pulls them back. */
const COHESION_SLACK = 6;
/** A known awake enemy this close (tiles) that is out of sight is hunted instead of exploring. */
const HUNT_RADIUS = 16;
const EXPLORE_COVER = 2.2;
/** Value of covering the squad with overwatch after a soldier's hop (bounding overwatch). */
const EXPLORE_OVERWATCH = 1.0;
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

/** The terrain as one string, built once per battle state (it is the same for every pod and tile). */
const terrainSig = new WeakMap<BattleState, number>();

function podExposure(state: BattleState, podId: string, template: BattleUnit, t: Pos): Exposure {
  const pod = state.pods.find((p) => p.id === podId)!;
  const members = pod.unitIds
    .map((id) => state.units.find((u) => u.id === id)!)
    .filter((u) => u.status !== 'dead' && !u.fleeing);
  let terrain = terrainSig.get(state);
  if (terrain === undefined) {
    let h = 0x811c9dc5;
    for (const row of state.grid.tiles)
      for (const tile of row) h = Math.imul(h ^ (tile.charCodeAt(0) + tile.length), 0x01000193);
    terrain = h >>> 0;
    terrainSig.set(state, terrain);
  }
  const sig =
    `${state.seed}|${state.turn}|${podId}|` +
    members.map((m) => `${m.pos.x},${m.pos.y}`).join(';') +
    `|${terrain}`;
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
  t: Pos,
): { open: number; hunker: number; woken: number } {
  let open = 0;
  let hunker = 0;
  const woken = 0;
  for (const pod of state.pods) {
    // Only pods the squad has found count: a sleeping pod it has not seen is unknown to it.
    if (!pod.active) continue;
    const e = podExposure(state, pod.id, template, t);
    open += e.open;
    hunker += e.hunker;
  }
  return { open, hunker, woken };
}

/** Unseen tiles around `p` (sampled): how much new ground standing there would open. */
export function fog(state: BattleState, p: Pos): number {
  let n = 0;
  for (let dy = -8; dy <= 8; dy += 2) {
    for (let dx = -8; dx <= 8; dx += 2) {
      const x = p.x + dx;
      const y = p.y + dy;
      if (x < 0 || y < 0 || x >= state.grid.width || y >= state.grid.height) continue;
      if (dx * dx + dy * dy <= 64 && !isExplored(state, x, y)) n++;
    }
  }
  return n;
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

/** What a more careful player does differently; the plain bot (all off) is kept for the older gates. */
export interface Habits {
  /** Never dash onto ground that would open new fog (a dash leaves no action for what it finds). */
  noBlindDash?: boolean;
  /** Tiles a soldier may stray from the squad before being pulled back. */
  slack?: number;
  /** While a pod is up, stay out of the fog: the price of each unseen tile a move would open. */
  fogCost?: number;
  /** How much the expected enemy fire at a tile weighs. */
  fireWeight?: number;
  /** In a fight, a soldier with nothing to shoot from anywhere it can walk closes up (the price of each tile short). */
  closeUp?: number;
}

export function nextTacticalAction(state: BattleState, habits: Habits = {}): Action | null {
  const slack = habits.slack ?? COHESION_SLACK;
  const fire = habits.fireWeight ?? W_EXPO;
  const soldiers = state.units.filter((u) => u.team === 'player' && u.status === 'active');
  const acting = soldiers.filter((s) => s.ap > 0);
  if (acting.length === 0) return null;
  const enemies = knownEnemies(state);
  const awake = awakeEnemies(state);
  let frontier: number[][] | null = null;
  let huntField: number[][] | null = null;
  const frontierAt = (p: Pos) => {
    frontier ??= squadFrontierField(state);
    return (frontier[p.y] as number[])[p.x] as number;
  };
  const coverAt = (p: Pos) => {
    const e = Object.values(getKnownCoverEdges(state, p));
    return e.includes('full') ? 1 : e.includes('half') ? 0.6 : 0;
  };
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
    // Walking distance (around walls) to the nearest awake enemy.
    huntField ??= fieldFrom(
      state,
      awake.map((e) => e.pos),
    );
    const nearestEnemy = (p: Pos) => (huntField as number[][])[p.y]![p.x] as number;
    const hunting = awake.length > 0 && nearestEnemy(s.pos) <= HUNT_RADIUS;
    const allies = soldiers.filter((a) => a.id !== s.id);
    // Walking distance (around walls, so a soldier in a side room is pulled out of it) to the allies' middle.
    let cohesionField: number[][] | null = null;
    const cohesionDist = (p: Pos) => {
      if (!cohesionField) {
        const mx = allies.reduce((n, a) => n + a.pos.x, 0) / allies.length;
        const my = allies.reduce((n, a) => n + a.pos.y, 0) / allies.length;
        const mid = allies.reduce((a, b) =>
          Math.hypot(a.pos.x - mx, a.pos.y - my) <= Math.hypot(b.pos.x - mx, b.pos.y - my) ? a : b,
        );
        cohesionField = fieldFrom(state, [mid.pos]);
      }
      return (cohesionField[p.y] as number[])[p.x] as number;
    };

    const noShot =
      !!habits.closeUp &&
      engaged &&
      !tiles.some((t) => enemies.some((e) => shotValue(state, s, e, t.pos) >= 0));
    for (const { pos, moved } of tiles) {
      const apAfter = s.ap - (moved ? 1 : 0);
      const ex = exposureAt(state, template, pos);
      const wakeCost = ex.woken * (awake.length > 0 ? 16 : 3);
      const danger = (e: number) => e + Math.max(0, e - s.hp * 0.6) * 1.5;
      // Positional terms.
      let positional = 0;
      if (!engaged) {
        if (hunting) positional -= EXPLORE_W * nearestEnemy(pos);
        else positional -= EXPLORE_W * frontierAt(pos);
        // Creep cover to cover, bounding forward one hop at a time.
        positional += EXPLORE_COVER * coverAt(pos);
      }
      if (noShot) positional -= (habits.closeUp as number) * Math.max(0, nearestEnemy(pos) - 6);
      if (allies.length) positional -= COHESION_W * Math.max(0, cohesionDist(pos) - slack);
      if (habits.fogCost && moved && awake.length > 0)
        positional -= habits.fogCost * Math.max(0, fog(state, pos) - fog(state, s.pos));
      const finish = (finalValue: number, exposure: number, first: Action | null, w = 1) => {
        const wExpo = engaged ? fire : fire * 0.4;
        const total = finalValue * w - wExpo * danger(exposure) + positional - wakeCost;
        const act: Action | null = moved ? { type: 'move', unitId: s.id, to: pos } : first;
        if (act) consider(total, act);
      };
      if (apAfter >= 1) {
        if (canShoot) {
          for (const e of enemies) {
            if (isConcealed(state, e)) continue;
            const v = shotValue(state, s, e, pos);
            if (v < 0) continue;
            finish(v + 0.4, ex.open, { type: 'shoot', unitId: s.id, targetId: e.id }, SHOT_W);
          }
        } else if (get('reload') && !moved) {
          consider(9 - 0.3 * danger(ex.open), { type: 'reload', unitId: s.id });
        }
        // Overwatch: worth more the more awake enemies could walk into view.
        const owValue = engaged
          ? 3 + Math.min(2, awake.length * 0.4)
          : !hunting && s.ap === 1
            ? EXPLORE_OVERWATCH
            : 0.8;
        if (canShoot) finish(owValue, ex.open, { type: 'overwatch', unitId: s.id });
        if (engaged) finish(0.8, ex.hunker, { type: 'hunker', unitId: s.id });
        if (moved && apAfter >= 1) {
          // moving then acting is covered above; nothing more to add
        }
      } else if (moved) {
        // Last AP spent on the move itself.
        consider(-fire * danger(ex.open) + positional - wakeCost - 0.5, {
          type: 'move',
          unitId: s.id,
          to: pos,
        });
      }
    }
    // Nothing known nearby: cross open ground quickly with a dash (the squad stays together).
    if (!engaged && s.ap >= 2) {
      const hunting2 = awake.length > 0;
      if (!hunting2 && DASH_WHEN_EXPLORING) {
        for (const t of getReachableTiles(state, s.id, 2)) {
          if (t.apCost !== 2 || (habits.noBlindDash && fog(state, t) > 0)) continue;
          const score =
            -EXPLORE_W * frontierAt(t) +
            EXPLORE_COVER * coverAt(t) -
            (allies.length ? COHESION_W * Math.max(0, cohesionDist(t) - slack) : 0) -
            DASH_COST;
          consider(score, { type: 'dash', unitId: s.id, to: { x: t.x, y: t.y } });
        }
      }
    }
    if (s.ammo !== null && s.ammo <= 1 && get('reload') && awake.length === 0)
      consider(4, { type: 'reload', unitId: s.id });
  }
  return (best as Candidate | null)?.action ?? null;
}
