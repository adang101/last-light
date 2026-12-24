/**
 * Mission layer (bible: "Mission layer"): picks the `poi` sockets a mission type needs, checks them
 * against walking distance from the landing zone, writes `bp.pois` and `bp.mission`.
 *
 * Rules:
 *  - a requirement's candidates are unused `poi` sockets carrying its tag, with a standable, reachable tile;
 *  - walking distance (BFS steps over walkable terrain from the nearest LZ tile) must fall inside the
 *    requirement's `minDistFromLz`..`maxDistFromLz` band;
 *  - a requirement with `guards` also needs that many usable `pod` sockets (standable, out of the LZ's
 *    sight) within `guardRadius` of the POI, so the pod stage can always guard it;
 *  - when a requirement asks for distance ("deep in the map") the pick comes from the farther half of the
 *    candidates; several POIs of one mission stay at least POI_SPACING tiles apart when they can;
 *  - `atLz` requirements (extraction at the dropship) are placed on the landing zone itself.
 * Failure throws a `StageError('mission', ...)` and logs the reason in `bp.log`; the orchestrator retries
 * the whole map with the next sub-seed.
 */
import { Rng } from '../rng';
import type { Pos } from '../battle';
import type { Blueprint, MissionTypeDef, PlacedSocket, Poi, PoiRequirement } from './types';
import {
  StageError,
  blueprintGrid,
  euclid,
  isStandable,
  lzSightMask,
  walkDistances,
} from './stage-util';

export { StageError } from './stage-util';

/** POIs of one mission keep at least this many tiles apart (Euclidean) where candidates allow. */
export const POI_SPACING = 10;
const DEFAULT_GUARD_RADIUS = 8;
/** Survivors stand within this many tiles of the wreck's black box. */
const NEAR_RADIUS = 4;
/** Used when a requirement gives no walking-distance cap. */
const POI_CLEARANCE_FROM_LZ = 6;

interface Candidate {
  socket: PlacedSocket;
  pos: Pos;
  area: Pos[];
  dist: number;
}

export function missionStage(bp: Blueprint, seed: number, def: MissionTypeDef): void {
  const fail = (msg: string): never => {
    const full = `mission ${def.id}: ${msg}`;
    bp.log.push(full);
    throw new StageError('mission', full);
  };
  const rng = new Rng(seed);
  const grid = blueprintGrid(bp);
  if (bp.landingZone.length === 0) fail('the blueprint has no landing zone');
  const dist = walkDistances(grid, bp.landingZone);
  const sight = lzSightMask(grid, bp.landingZone);
  // A retry on the same blueprint starts clean.
  for (const s of bp.sockets) if (bp.pois.some((p) => p.id === s.usedBy)) delete s.usedBy;
  const pois: Poi[] = [];
  const taken = new Set<string>();

  const guardSocketsNear = (pos: Pos, radius: number): number =>
    bp.sockets.filter((s) => {
      if (s.kind !== 'pod' || s.usedBy) return false;
      const c = socketTiles(s).find(
        (p) => isStandable(grid, p) && Number.isFinite(dist[p.y]?.[p.x]) && !sight[p.y]?.[p.x],
      );
      return !!c && euclid(c, pos) <= radius;
    }).length;

  function socketTiles(s: PlacedSocket): Pos[] {
    const cx = s.x + (s.w - 1) / 2;
    const cy = s.y + (s.h - 1) / 2;
    const out: Pos[] = [];
    for (let y = s.y; y < s.y + s.h; y++)
      for (let x = s.x; x < s.x + s.w; x++)
        if (x >= 0 && y >= 0 && x < bp.width && y < bp.height) out.push({ x, y });
    // Nearest the centre first (ties in reading order) so the anchor sits in the middle of the socket.
    return out.sort(
      (a, b) =>
        Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy) || a.y - b.y || a.x - b.x,
    );
  }

  function lzPoi(req: PoiRequirement, n: number): Poi {
    const lz = [...bp.landingZone];
    const cx = lz.reduce((a, p) => a + p.x, 0) / lz.length;
    const cy = lz.reduce((a, p) => a + p.y, 0) / lz.length;
    const pos = [...lz].sort(
      (a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy),
    )[0] as Pos;
    return {
      id: `${req.tag}${n}`,
      tag: req.tag,
      pos: { ...pos },
      area: lz.map((p) => ({ ...p })),
      socketId: 'lz',
      labelKey: `poi.${req.tag}`,
    };
  }

  /** `near` requirements (survivors): open ground close to a POI already placed, never on another POI's tiles. */
  function nearPoi(req: PoiRequirement, n: number): Poi {
    const anchor = pois.find((p) => p.tag === req.near);
    if (!anchor) return fail(`no '${req.near}' POI to place '${req.tag}' beside`);
    const used = new Set(pois.flatMap((p) => [p.pos, ...p.area]).map((p) => `${p.x},${p.y}`));
    const around: Pos[] = [];
    for (let y = anchor.pos.y - NEAR_RADIUS; y <= anchor.pos.y + NEAR_RADIUS; y++)
      for (let x = anchor.pos.x - NEAR_RADIUS; x <= anchor.pos.x + NEAR_RADIUS; x++) {
        const p = { x, y };
        if (euclid(p, anchor.pos) > NEAR_RADIUS || used.has(`${x},${y}`)) continue;
        if (isStandable(grid, p) && Number.isFinite(dist[y]?.[x])) around.push(p);
      }
    around.sort((a, b) => a.y - b.y || a.x - b.x);
    if (around.length === 0) return fail(`no open tile for '${req.tag}' beside '${req.near}'`);
    const pos = rng.pick(around);
    return {
      id: `${req.tag}${n}`,
      tag: req.tag,
      pos,
      area: [{ ...pos }],
      socketId: 'near',
      labelKey: `poi.${req.tag}`,
    };
  }

  for (const req of def.poisFor?.(bp.params) ?? def.pois) {
    for (let n = 1; n <= req.count; n++) {
      if (req.atLz) {
        pois.push(lzPoi(req, n));
        continue;
      }
      if (req.near) {
        pois.push(nearPoi(req, n));
        continue;
      }
      const radius = req.guardRadius ?? DEFAULT_GUARD_RADIUS;
      const stats = { sockets: 0, standable: 0, band: 0, guarded: 0 };
      const all: Candidate[] = [];
      for (const s of bp.sockets) {
        if (s.kind !== 'poi' || s.usedBy || taken.has(s.id) || !s.tags.includes(req.tag)) continue;
        stats.sockets++;
        const tiles = socketTiles(s).filter(
          (p) => isStandable(grid, p) && Number.isFinite(dist[p.y]?.[p.x]),
        );
        const pos = tiles[0];
        if (!pos) continue;
        stats.standable++;
        const d = dist[pos.y]?.[pos.x] as number;
        const lo = req.minDistFromLz ?? POI_CLEARANCE_FROM_LZ;
        if (d < lo || d > (req.maxDistFromLz ?? Infinity)) continue;
        stats.band++;
        if (req.guards && guardSocketsNear(pos, radius) < req.guards) continue;
        stats.guarded++;
        const area = tiles.filter(
          (p) => Math.max(Math.abs(p.x - pos.x), Math.abs(p.y - pos.y)) <= 2,
        );
        all.push({ socket: s, pos, area, dist: d });
      }
      if (all.length === 0) {
        const band = `${req.minDistFromLz ?? POI_CLEARANCE_FROM_LZ}..${req.maxDistFromLz ?? 'any'}`;
        fail(
          `no '${req.tag}' socket fits (#${n}: ${stats.sockets} sockets, ${stats.standable} reachable, ` +
            `${stats.band} within ${band} tiles of the LZ, ${stats.guarded} with ${req.guards ?? 0} ` +
            `guard socket(s) within ${radius})`,
        );
      }
      let cands = all.filter((c) => pois.every((p) => euclid(p.pos, c.pos) >= POI_SPACING));
      if (cands.length === 0) cands = all;
      if (req.minDistFromLz !== undefined && cands.length > 2) {
        cands = [...cands].sort(
          (a, b) => b.dist - a.dist || a.socket.id.localeCompare(b.socket.id),
        );
        cands = cands.slice(0, Math.ceil(cands.length / 2));
      } else {
        cands = [...cands].sort((a, b) => a.socket.id.localeCompare(b.socket.id));
      }
      const pick = rng.pick(cands);
      taken.add(pick.socket.id);
      pois.push({
        id: `${req.tag}${n}`,
        tag: req.tag,
        pos: pick.pos,
        area: pick.area,
        socketId: pick.socket.id,
        ...(req.guards ? { guards: req.guards, guardRadius: radius } : {}),
        labelKey: `poi.${req.tag}`,
      });
    }
  }

  for (const p of pois) {
    const s = bp.sockets.find((q) => q.id === p.socketId);
    if (s) s.usedBy = p.id;
  }
  bp.pois = pois;
  bp.mission = {
    type: def.id,
    objective: def.objective(pois),
    objectiveKey: def.objectiveKey,
    ...(def.turnLimit !== undefined ? { turnLimit: def.turnLimit } : {}),
    ...(def.pods ? { pods: def.pods } : {}),
    ...(def.reinforce ? { reinforce: { ...def.reinforce } } : {}),
  };
}

/**
 * Where a reinforcement wave drops: open tiles at the far edge of the map (within `EDGE_BAND` of it), farthest from the
 * landing zone first, spread at least 2 tiles apart, none that a pod, a POI or the landing zone uses. Run on the dressed
 * blueprint so no scatter cover lands on a drop tile.
 */
export const EDGE_BAND = 3;
export function reinforcementSpawns(bp: Blueprint, count: number): Pos[] {
  const grid = blueprintGrid(bp);
  const dist = walkDistances(grid, bp.landingZone);
  const taken = new Set<string>();
  for (const p of bp.landingZone) taken.add(`${p.x},${p.y}`);
  for (const p of bp.soldierSpawns) taken.add(`${p.x},${p.y}`);
  for (const poi of bp.pois) for (const p of [poi.pos, ...poi.area]) taken.add(`${p.x},${p.y}`);
  for (const pod of bp.pods) for (const u of pod.units) taken.add(`${u.pos.x},${u.pos.y}`);
  const cands: { p: Pos; d: number }[] = [];
  for (let y = 0; y < bp.height; y++)
    for (let x = 0; x < bp.width; x++) {
      const onEdge = Math.min(x, y, bp.width - 1 - x, bp.height - 1 - y) < EDGE_BAND;
      const p = { x, y };
      const d = dist[y]?.[x];
      if (!onEdge || d === undefined || !Number.isFinite(d) || !isStandable(grid, p)) continue;
      if (taken.has(`${x},${y}`)) continue;
      cands.push({ p, d });
    }
  cands.sort((a, b) => b.d - a.d || a.p.y - b.p.y || a.p.x - b.p.x);
  const out: Pos[] = [];
  for (const c of cands) {
    if (out.every((q) => euclid(q, c.p) >= 2)) out.push(c.p);
    if (out.length >= count) break;
  }
  return out;
}
