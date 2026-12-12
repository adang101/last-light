/**
 * Pod stage (bible: "Enemy groups"): spends a difficulty budget on pod templates and places them on
 * `pod` sockets, writing `bp.pods`.
 *
 * Rules:
 *  - budget = (BASE_BUDGET + BUDGET_PER_DIFFICULTY x (difficulty - 1), eased at d1 and d2) x map area factor x mission
 *    `budgetScale`; the pod count follows the budget, clamped to the mission's min/max (5 to 8: bible);
 *    templates are drawn by weight from those allowed at the difficulty, spreading the budget evenly;
 *  - no pod unit may see (or be seen from) any landing-zone tile, and every unit stands >= MIN_LZ_DIST
 *    tiles from the LZ, on standable, reachable, non-overlapping tiles (not on POI tiles);
 *  - leaders are placed so each new pod sits ~12-20 tiles from its neighbours, never closer than
 *    HARD_MIN_SPACING (guards of one POI may sit closer: GUARD_SPACING); a refinement pass then moves
 *    free pods to sockets that bring nearest-neighbour spacing into the band;
 *  - every guarded POI gets `guards` pods within `guardRadius` (all units inside it), and they get the
 *    strongest templates; the remaining pods are assigned by LZ walking distance, weakest nearest;
 *  - a share of the unguarded pods (not the weakest) patrol 2-3 waypoints along walkable routes between
 *    POI/landmark sockets and spare pod sockets; the rest are dormant.
 * Pure and deterministic in (blueprint, seed, templates). Failure throws `StageError('pods', ...)`.
 */
import { Rng } from '../rng';
import type { MapPodDef, Pos } from '../battle';
import { stepNeighbors } from '../battle';
import type { Blueprint, PlacedSocket, PodTemplate } from './types';
import {
  StageError,
  blueprintGrid,
  euclid,
  isStandable,
  lzSightMask,
  walkDistances,
} from './stage-util';

export const BASE_BUDGET = 28;
export const BUDGET_PER_DIFFICULTY = 6;
/**
 * Budgets of the first difficulties (before the area factor and mission scale). The tactical bot wins a
 * generated map at the linear curve's d1 and d2 budgets (28, 34) only 6% to 20% of the time, so the
 * early steps are shaved: d1 is the easiest, d2 a bit harder, and d3 onwards follow the linear curve.
 */
const EARLY_BUDGET: readonly number[] = [BASE_BUDGET - 6, BASE_BUDGET - 3];
/** Reference map area (the 56x56 skirmish) for the budget's area factor. */
const REFERENCE_AREA = 56 * 56;
export const MIN_LZ_DIST = 14;
export const HARD_MIN_SPACING = 10;
export const IDEAL_SPACING = { min: 12, max: 20 } as const;
const GUARD_SPACING = 5;
const REFINE_SWEEPS = 5;
const MAX_UNITS = 5;
const DEFAULT_MIN_PODS = 5;
const DEFAULT_MAX_PODS = 8;
/** Budget per pod the pod count aims for (a random point in this range per map). */
const TARGET_POD_COST = { min: 5.5, max: 7.5 } as const;
const DEFAULT_PATROL_SHARE = 0.25;

interface Anchor {
  socket: PlacedSocket;
  pos: Pos;
  lzDist: number;
}

interface Chosen {
  anchor: Anchor;
  /** Standing tiles, leader first. */
  slots: Pos[];
  guard?: { poiId: string; radius: number; pos: Pos };
}

export function podBudget(bp: Blueprint, scale = 1): number {
  const d = Math.max(1, bp.params.difficulty);
  const area = Math.min(1.5, Math.max(0.5, (bp.width * bp.height) / REFERENCE_AREA));
  const base = EARLY_BUDGET[d - 1] ?? BASE_BUDGET + BUDGET_PER_DIFFICULTY * (d - 1);
  return Math.round(base * area * scale);
}

export function podStage(bp: Blueprint, seed: number, templates: readonly PodTemplate[]): void {
  const fail = (msg: string): never => {
    bp.log.push(`pods: ${msg}`);
    throw new StageError('pods', msg);
  };
  const rng = new Rng(seed);
  const grid = blueprintGrid(bp);
  const lzDist = walkDistances(grid, bp.landingZone);
  const sight = lzSightMask(grid, bp.landingZone);
  const rules = bp.mission?.pods ?? {};
  const guarded = bp.pois.filter((p) => (p.guards ?? 0) > 0);
  const guardCount = guarded.reduce((n, p) => n + (p.guards ?? 0), 0);

  // ---- 1. Which templates (budget) ----
  const d = Math.max(1, bp.params.difficulty);
  const pool = templates.filter(
    (t) => t.minDifficulty <= d && (t.maxDifficulty === undefined || d <= t.maxDifficulty),
  );
  if (pool.length === 0) fail(`no pod template is allowed at difficulty ${d}`);
  const maxPods = Math.max(rules.maxPods ?? DEFAULT_MAX_PODS, guardCount);
  const minPods = Math.max(rules.minPods ?? DEFAULT_MIN_PODS, guardCount);
  const budget = podBudget(bp, rules.budgetScale ?? 1);
  const cheapest = [...pool].sort(
    (a, b) => a.cost - b.cost || a.id.localeCompare(b.id),
  )[0] as PodTemplate;
  // The pod count follows the budget (about one pod per TARGET_POD_COST), clamped to the mission's range;
  // difficulty then grows pod strength, not pod number. The budget is spread over the pods: each draw
  // favours templates near its fair share of what is left, so the last pod soaks up the remainder.
  const podCount = Math.min(
    maxPods,
    Math.max(
      minPods,
      Math.round(
        budget / (TARGET_POD_COST.min + rng.next() * (TARGET_POD_COST.max - TARGET_POD_COST.min)),
      ),
    ),
  );
  let picked: PodTemplate[] = [];
  let left = budget;
  for (let slot = 0; slot < podCount; slot++) {
    const slotsAfter = podCount - slot - 1;
    const ceiling = left - cheapest.cost * slotsAfter;
    const affordable = pool.filter((t) => t.cost <= ceiling);
    if (affordable.length === 0) {
      picked.push(cheapest);
      left -= cheapest.cost;
      continue;
    }
    const fair = left / (slotsAfter + 1);
    const w = (t: PodTemplate) => (t.weight ?? 1) * Math.exp(-Math.abs(t.cost - fair) / 2.5);
    const total = affordable.reduce((a, t) => a + w(t), 0);
    let r = rng.next() * total;
    let choice = affordable[affordable.length - 1] as PodTemplate;
    for (const t of affordable) {
      r -= w(t);
      if (r < 0) {
        choice = t;
        break;
      }
    }
    picked.push(choice);
    left -= choice.cost;
  }
  const maxUnits = Math.min(MAX_UNITS, Math.max(...picked.map((t) => t.units.length)));

  // ---- 2. Where: candidate anchors ----
  const reserved = new Set<string>();
  const key = (p: Pos) => `${p.x},${p.y}`;
  for (const p of bp.landingZone) reserved.add(key(p));
  for (const p of bp.soldierSpawns) reserved.add(key(p));
  for (const poi of bp.pois) {
    reserved.add(key(poi.pos));
    if (poi.tag !== 'extraction') for (const a of poi.area) reserved.add(key(a));
  }
  const lzDistEuclid = (p: Pos) => Math.min(...bp.landingZone.map((l) => euclid(l, p)));
  const usable = (p: Pos) =>
    isStandable(grid, p) &&
    Number.isFinite(lzDist[p.y]?.[p.x]) &&
    !sight[p.y]?.[p.x] &&
    !reserved.has(key(p)) &&
    lzDistEuclid(p) >= MIN_LZ_DIST;

  const socketTiles = (s: PlacedSocket): Pos[] => {
    const cx = s.x + (s.w - 1) / 2;
    const cy = s.y + (s.h - 1) / 2;
    const out: Pos[] = [];
    for (let y = s.y; y < s.y + s.h; y++)
      for (let x = s.x; x < s.x + s.w; x++)
        if (x >= 0 && y >= 0 && x < bp.width && y < bp.height) out.push({ x, y });
    return out.sort(
      (a, b) =>
        Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy) || a.y - b.y || a.x - b.x,
    );
  };

  /** Standing tiles around `from` (leader on `from`): nearest first, ties shuffled, up to `n`. */
  const gatherSlots = (
    from: Pos,
    n: number,
    ok: (p: Pos) => boolean,
    taken: Set<string>,
  ): Pos[] => {
    if (!ok(from) || taken.has(key(from))) return [];
    const depth = new Map<string, number>([[key(from), 0]]);
    const order: { p: Pos; d: number; r: number }[] = [];
    const queue: Pos[] = [from];
    for (let i = 0; i < queue.length; i++) {
      const cur = queue[i] as Pos;
      const dc = depth.get(key(cur)) as number;
      if (dc >= 3) continue;
      for (const nb of stepNeighbors(grid, cur)) {
        if (depth.has(key(nb))) continue;
        depth.set(key(nb), dc + 1);
        queue.push(nb);
        if (ok(nb) && !taken.has(key(nb))) order.push({ p: nb, d: dc + 1, r: rng.next() });
      }
    }
    order.sort((a, b) => a.d - b.d || a.r - b.r);
    return [from, ...order.slice(0, n - 1).map((o) => o.p)];
  };

  const podSockets = bp.sockets.filter((s) => s.kind === 'pod' && !s.usedBy);
  const anchors: Anchor[] = [];
  for (const s of podSockets) {
    const pos = socketTiles(s).find(usable);
    if (pos) anchors.push({ socket: s, pos, lzDist: lzDist[pos.y]?.[pos.x] as number });
  }
  anchors.sort((a, b) => a.socket.id.localeCompare(b.socket.id));

  // ---- 3. Choose anchors: guards first, then a chain at ~16 tiles spacing ----
  const chosen: Chosen[] = [];
  const taken = new Set<string>();
  const tryCommit = (a: Anchor, ok: (p: Pos) => boolean, guard?: Chosen['guard']): boolean => {
    const slots = gatherSlots(a.pos, maxUnits, ok, taken);
    if (slots.length < maxUnits) return false;
    for (const s of slots) taken.add(key(s));
    chosen.push({ anchor: a, slots, ...(guard ? { guard } : {}) });
    return true;
  };
  const spacingOk = (a: Anchor, minD: number) =>
    chosen.every((c) => euclid(c.anchor.pos, a.pos) >= minD);

  for (const poi of guarded) {
    const radius = poi.guardRadius ?? 8;
    const inRadius = (p: Pos) => usable(p) && euclid(p, poi.pos) <= radius;
    for (let g = 0; g < (poi.guards ?? 0); g++) {
      const near = anchors
        .filter(
          (a) =>
            !chosen.some((c) => c.anchor === a) &&
            euclid(a.pos, poi.pos) <= radius &&
            chosen.every(
              (c) =>
                euclid(c.anchor.pos, a.pos) >=
                (c.guard?.poiId === poi.id ? GUARD_SPACING : HARD_MIN_SPACING),
            ),
        )
        .map((a) => ({
          a,
          score:
            -Math.abs(euclid(a.pos, poi.pos) - radius * 0.55) +
            (a.socket.tags.includes('objective') ? 2 : 0) +
            rng.next() * 2,
        }))
        .sort((x, y) => y.score - x.score);
      const hit = near.find((c) =>
        tryCommit(c.a, inRadius, { poiId: poi.id, radius, pos: poi.pos }),
      );
      if (!hit)
        fail(
          `no pod socket can guard ${poi.id} (${near.length} candidates within ${radius} tiles)`,
        );
    }
  }

  const free = (a: Anchor) => !chosen.some((c) => c.anchor === a);
  const wanted = picked.length;
  while (chosen.length < wanted) {
    const cands = anchors.filter((a) => free(a) && spacingOk(a, HARD_MIN_SPACING));
    if (cands.length === 0) break;
    const scored = cands
      .map((a) => {
        let score: number;
        if (chosen.length === 0) score = -Math.abs(a.lzDist - 24);
        else {
          const nd = Math.min(...chosen.map((c) => euclid(c.anchor.pos, a.pos)));
          score =
            nd < IDEAL_SPACING.min
              ? -(IDEAL_SPACING.min - nd) * 3
              : nd > IDEAL_SPACING.max
                ? -(nd - IDEAL_SPACING.max) * 1.5
                : 0;
          score += a.lzDist * 0.05;
        }
        return { a, score: score + rng.next() * 3 };
      })
      .sort((x, y) => y.score - x.score);
    const hit = scored.find((c) => tryCommit(c.a, usable));
    if (!hit) break;
  }
  // Refinement: move free pods to other sockets while that brings the nearest-neighbour leader spacings
  // closer to the ideal band (guards stay put; two guards of one POI do not count against each other).
  const spacingPenalty = (): number => {
    let sum = 0;
    for (const c of chosen) {
      let nd = Infinity;
      for (const o of chosen)
        if (o !== c && !(c.guard && o.guard && c.guard.poiId === o.guard.poiId))
          nd = Math.min(nd, euclid(c.anchor.pos, o.anchor.pos));
      if (nd === Infinity) continue;
      sum +=
        nd < IDEAL_SPACING.min ? (IDEAL_SPACING.min - nd) * 2 : Math.max(0, nd - IDEAL_SPACING.max);
    }
    return sum;
  };
  for (let sweep = 0; sweep < REFINE_SWEEPS; sweep++) {
    let moved = false;
    for (const c of rng.shuffle(chosen.filter((x) => !x.guard))) {
      const current = spacingPenalty();
      const old = c.anchor;
      const oldSlots = c.slots;
      for (const s of oldSlots) taken.delete(key(s));
      const options = anchors
        .filter(
          (a) =>
            a !== old &&
            free(a) &&
            chosen.every((o) => o === c || euclid(o.anchor.pos, a.pos) >= HARD_MIN_SPACING),
        )
        .map((a) => {
          c.anchor = a;
          const pen = spacingPenalty();
          c.anchor = old;
          return { a, pen };
        })
        .filter((o) => o.pen < current - 0.01)
        .sort((x, y) => x.pen - y.pen);
      let done = false;
      for (const o of options) {
        const slots = gatherSlots(o.a.pos, maxUnits, usable, taken);
        if (slots.length < maxUnits) continue;
        c.anchor = o.a;
        c.slots = slots;
        for (const s of slots) taken.add(key(s));
        done = true;
        moved = true;
        break;
      }
      if (!done) for (const s of oldSlots) taken.add(key(s));
    }
    if (!moved) break;
  }
  if (chosen.length < Math.min(minPods, wanted))
    fail(
      `only ${chosen.length} of ${minPods} pods fit (${anchors.length} usable pod sockets, ` +
        `${podSockets.length} pod sockets)`,
    );
  // Fewer spots than templates: drop the cheapest templates (the budget stays mostly spent on strength).
  picked.sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));
  if (picked.length > chosen.length) picked = picked.slice(picked.length - chosen.length);

  // ---- 4. Assign templates: guards the strongest, then weakest nearest the LZ ----
  const guards = chosen.filter((c) => c.guard);
  const rest = chosen
    .filter((c) => !c.guard)
    .sort(
      (a, b) =>
        a.anchor.lzDist - b.anchor.lzDist || a.anchor.socket.id.localeCompare(b.anchor.socket.id),
    );
  const strongest = [...picked].reverse();
  const assignment = new Map<Chosen, PodTemplate>();
  guards.forEach((c, i) => assignment.set(c, strongest[i] as PodTemplate));
  const remaining = picked.slice(0, picked.length - guards.length);
  rest.forEach((c, i) => assignment.set(c, remaining[i] as PodTemplate));

  // ---- 5. Patrols ----
  const patrolShare = rules.patrolShare ?? DEFAULT_PATROL_SHARE;
  const eligible = rest.slice(1); // the weakest, nearest pod stays put
  const patrolling = new Set<Chosen>(
    rng
      .shuffle(eligible)
      .slice(0, Math.min(eligible.length, Math.round(patrolShare * chosen.length))),
  );
  const waypointPool: Pos[] = [];
  for (const s of bp.sockets) {
    if (s.kind !== 'poi') continue;
    const p = socketTiles(s).find(usable);
    if (p) waypointPool.push(p);
  }
  for (const a of anchors) if (free(a)) waypointPool.push(a.pos);

  const patrolFor = (c: Chosen): Pos[] | null => {
    const start = c.anchor.pos;
    const field = walkDistances(grid, [start]);
    const reach = (p: Pos, lo: number, hi: number) => {
      const w = field[p.y]?.[p.x] as number;
      return w >= lo && w <= hi;
    };
    const first = rng.shuffle(waypointPool.filter((p) => reach(p, 8, 26)));
    const a = first[0];
    if (!a) return null;
    const out = [start, a];
    const back = walkDistances(grid, [a]);
    const second = rng.shuffle(
      waypointPool.filter((p) => reach(p, 8, 26) && (back[p.y]?.[p.x] as number) >= 8),
    )[0];
    if (second && rng.chance(50)) out.push(second);
    return out;
  };

  // ---- 6. Output ----
  const order = [...chosen].sort(
    (a, b) =>
      a.anchor.lzDist - b.anchor.lzDist || a.anchor.socket.id.localeCompare(b.anchor.socket.id),
  );
  const pods: MapPodDef[] = [];
  order.forEach((c, i) => {
    const tpl = assignment.get(c) as PodTemplate;
    const id = `pod${i + 1}`;
    const patrol = patrolling.has(c) ? patrolFor(c) : null;
    pods.push({
      id,
      units: tpl.units.map((defId, k) => ({
        defId,
        pos: { ...(c.slots[k] as Pos) },
        ...(k === 0 ? { leader: true } : {}),
      })),
      ...(patrol ? { patrol: patrol.map((p) => ({ ...p })) } : {}),
      ...(c.guard ? { guard: { poiId: c.guard.poiId, radius: c.guard.radius } } : {}),
    });
    c.anchor.socket.usedBy = id;
  });
  bp.pods = pods;
  bp.log.push(
    `pods: ${pods.length} pods, budget ${budget}, ` +
      `${pods.filter((p) => p.patrol).length} patrolling, ${guards.length} guarding`,
  );
}
