/**
 * A hand-played battle from its spec, and the colony's result from the finished one. Shared by the client, which plays
 * it, and the server, which replays its action log: everything here is pure and deterministic. `src/game/battle/
 * missionBattle.ts` re-exports it.
 */
import { CLASSES, RANKS } from '../../data';
import { MAX_LOG_ACTIONS, MAX_LOG_BYTES } from '../../data/missions/balance';
import { seedFromString } from '../rng';
import { MAPGEN_REGISTRY } from '../../data/mapgen';
import { MISSIONS } from '../../data/mapgen/missions';
import { POD_TEMPLATES } from '../../data/mapgen/podTemplates';
import type { Pod as GarrisonPod } from '../../data/missions/garrison';
import type { BattleResult, BattleSoldierResult } from '../colony';
import type { BattleSpec } from '../missions';
import {
  applyAction,
  createBattle,
  defenseFortify,
  isWalkable,
  parseMap,
  stepNeighbors,
  survivorsSaved,
  type Action,
  type BattleEvent,
  type BattleState,
  type Grid,
  type MapDef,
  type MapPodDef,
  type Pos,
  type SquadMember,
} from '../battle';
import { ELITE_UNIT } from './plan';
import { generateMapReport } from '../mapgen/generate';
import { missionStage } from '../mapgen/mission';
import { podStage } from '../mapgen/pods';
import { applyDrop, applyOrbitalStrike, applySupportUnit, makeRoom } from '../battle/ground';
import {
  applyClock,
  applyHardLight,
  applyScattered,
  applyWalkOut,
  applyWave,
} from '../battle/twists';
import {
  TIER_HP_FROM,
  TIER_HP_MULT,
  TIER_LANCER_CLOAK_FROM,
  TIER_WARDEN_SHIELD,
  TIER_WARDEN_SHIELD_FROM,
} from '../../data/aegis/balance';

// ------------------------------------------------------------------------------------------------ mapping tables

/** Pods come out of the generator at its hardest difficulty so the map has the most pod positions to choose from. */
const GEN_DIFFICULTY = 5;
/** A pod's units stand within this many tiles of its leader (at most). */
const POD_RADIUS = 4;
/** No pod unit stands closer than this (Chebyshev) to the landing zone: the generator's rule. */
const MIN_LZ_DIST = 14;

// ------------------------------------------------------------------------------------------------ the map

let mapCache: { key: string; map: MapDef } | null = null;

// Everything a spec says can shape the map, and a server builds many players' battles in one process.
const mapKey = (spec: BattleSpec, night: boolean): string => JSON.stringify([spec, night]);

/**
 * The map of a mission battle: the generator's map for the battle seed, the hex's biome and the mission type at
 * the spec's size, with the garrison's pods (as battle enemies) put on the generator's pod positions. The same
 * spec always gives the same map. The result is cached (one entry), as the scene asks for it twice.
 */
export function buildMissionMap(spec: BattleSpec, night = false): MapDef {
  const key = mapKey(spec, night);
  if (mapCache?.key === key) return mapCache.map;
  const report = generateMapReport(
    {
      seed: spec.battleSeed,
      biome: spec.biome,
      missionType: spec.missionType,
      difficulty: GEN_DIFFICULTY,
      size: spec.mapSize,
      ...(spec.survivors !== undefined ? { survivors: spec.survivors } : {}),
      ...(spec.modifiers ? { modifiers: spec.modifiers } : {}),
    },
    {
      registry: MAPGEN_REGISTRY,
      missions: MISSIONS,
      podTemplates: POD_TEMPLATES,
      missionStage,
      podStage,
    },
  );
  const generated = report.map;
  // A courier and its escort are met early: they stand on the pod positions nearest the landing.
  const open = placeGarrison(generated, spec.pods, spec.call?.courier !== undefined);
  const ambush = spec.call?.ambush;
  const garrison = ambush ? [...open, placeAmbush(generated, open, ambush)] : open;
  const placed: MapDef = {
    ...generated,
    // Unique per mission and seed: the saved battle and the 3D bake cache are keyed by map id.
    id: `${generated.id}_${spec.missionType}_${spec.missionId}`,
    pods: garrison,
  };
  // A defense is fought behind what the hex has built: its turrets and walls, and the pods come to it.
  const map =
    spec.kind === 'defense'
      ? defenseFortify(placed, spec.defense ?? { turrets: 0, walls: 0 })
      : placed;
  const roomy = withSpawns(map, spec.squad.length);
  const lit: MapDef = night ? { ...roomy, id: `${roomy.id}_night`, mood: 'night' } : roomy;
  mapCache = { key, map: lit };
  return lit;
}

/**
 * A spawn tile for every soldier. A generated map offers up to eight, but a garrison with a drop team (or a squad with
 * reinforcements) can be more: the extra ones stand on the open tiles nearest the spawns by the walk, the landing
 * zone's first.
 */
export function withSpawns(map: MapDef, count: number): MapDef {
  const have = map.soldierSpawns;
  const start = have[0];
  if (count <= have.length || !start) return map;
  const grid = parseMap(map);
  const taken = new Set<string>(have.map(posKey));
  for (const p of map.turrets ?? []) taken.add(posKey(p));
  for (const pod of map.pods) for (const u of pod.units) taken.add(posKey(u.pos));
  const inZone = new Set((map.landingZone ?? []).map(posKey));
  const reach: Pos[] = [start];
  const seen = new Set<string>([posKey(start)]);
  for (let i = 0; i < reach.length && reach.length < count * 8; i++) {
    for (const p of stepNeighbors(grid, reach[i] as Pos, (q) => isWalkable(grid, q))) {
      if (seen.has(posKey(p))) continue;
      seen.add(posKey(p));
      reach.push(p);
    }
  }
  const free = reach.filter((p) => !taken.has(posKey(p)));
  const ordered = [
    ...free.filter((p) => inZone.has(posKey(p))),
    ...free.filter((p) => !inZone.has(posKey(p))),
  ];
  return { ...map, soldierSpawns: [...have, ...ordered.slice(0, count - have.length)] };
}

/**
 * Put the garrison's pods on the generated pod positions. Guard pods (those of the objective) take the strongest
 * pods, the rest go weakest-first by distance from the landing zone (the generator lists pods nearest first), the
 * way the pod stage does. Fewer garrison pods than positions: guards stay, the others are spread evenly across the
 * remaining positions. More pods than positions: the extra pods' units join the nearest pods.
 */
export function placeGarrison(
  map: MapDef,
  garrison: readonly GarrisonPod[],
  near = false,
): MapPodDef[] {
  const grid = parseMap(map);
  const lz = map.landingZone ?? map.soldierSpawns;
  const taken = new Set<string>();
  for (const pod of map.pods) for (const u of pod.units) taken.add(posKey(u.pos));
  for (const p of map.soldierSpawns) taken.add(posKey(p));
  for (const p of lz) taken.add(posKey(p));
  const value = (p: GarrisonPod) => p.reduce((n, id) => n + (UNIT_VALUE[id] ?? 0), 0);
  const strongest = [...garrison].sort((a, b) => value(b) - value(a));
  const guards = map.pods.filter((p) => p.guard);
  const rest = map.pods.filter((p) => !p.guard);

  const wantGuards = Math.min(guards.length, strongest.length);
  const keptGuards = guards.slice(0, wantGuards);
  const roomForRest = Math.max(0, Math.min(rest.length, strongest.length - wantGuards));
  // (The generator lists pods nearest the landing zone first.)
  const keptRest = near ? rest.slice(0, roomForRest) : spread(rest, roomForRest);
  const chosen = [...keptGuards, ...keptRest];
  if (chosen.length === 0 && map.pods[0]) chosen.push(map.pods[0]);

  // Guards get the strongest pods; the rest the next ones, the weakest nearest the landing zone.
  const forGuards = strongest.slice(0, keptGuards.length);
  const forRest = strongest.slice(keptGuards.length, keptGuards.length + keptRest.length).reverse();
  const spill = strongest.slice(keptGuards.length + keptRest.length);
  const assigned: { def: MapPodDef; units: string[] }[] = [
    ...keptGuards.map((def, i) => ({ def, units: [...(forGuards[i] ?? [])] })),
    ...keptRest.map((def, i) => ({ def, units: [...(forRest[i] ?? [])] })),
  ];
  // Pods that did not get a position of their own join the nearest ones, a unit at a time.
  for (const pod of spill) {
    const host = assigned[assigned.length - 1 - (spill.indexOf(pod) % assigned.length)];
    if (host) host.units.push(...pod);
  }

  const out: MapPodDef[] = assigned.map((a, i) => {
    const leader = a.def.units[0]?.pos ?? map.soldierSpawns[0] ?? { x: 0, y: 0 };
    const stand: Pos[] = a.def.units.map((u) => ({ ...u.pos }));
    for (const p of stand) taken.add(posKey(p));
    while (stand.length < a.units.length) {
      const next = freeTileNear(grid, leader, taken, lz);
      if (!next) break;
      taken.add(posKey(next));
      stand.push(next);
    }
    const units = a.units.slice(0, stand.length).map((id, k) => ({
      defId: id,
      pos: { ...(stand[k] as Pos) },
      ...(k === 0 ? { leader: true } : {}),
    }));
    return {
      id: `pod${i + 1}`,
      units,
      ...(a.def.patrol ? { patrol: a.def.patrol.map((p) => ({ ...p })) } : {}),
      ...(a.def.guard ? { guard: { ...a.def.guard } } : {}),
    };
  });
  return out;
}

/** A false call's bait: the pod lying in wait. No intel knows of it. */
export const AMBUSH_POD = 'ambush';

/**
 * The bait's pod, after the garrison is placed (so nothing of the garrison moves for it): on the generator's unused pod
 * position nearest the pods that hold the map, else on open ground beside the last of them.
 */
export function placeAmbush(
  map: MapDef,
  placed: readonly MapPodDef[],
  ids: GarrisonPod,
): MapPodDef {
  const grid = parseMap(map);
  const lz = map.landingZone ?? map.soldierSpawns;
  const taken = new Set<string>(map.soldierSpawns.map(posKey));
  for (const p of lz) taken.add(posKey(p));
  for (const pod of placed) for (const u of pod.units) taken.add(posKey(u.pos));
  const leaders = placed.map((p) => p.units[0]!.pos);
  const mid = {
    x: leaders.reduce((n, p) => n + p.x, 0) / leaders.length,
    y: leaders.reduce((n, p) => n + p.y, 0) / leaders.length,
  };
  const gap = (p: Pos): number => (p.x - mid.x) ** 2 + (p.y - mid.y) ** 2;
  const unused = map.pods
    .flatMap((p) => (p.units[0] && !taken.has(posKey(p.units[0].pos)) ? [p.units[0].pos] : []))
    .sort((a, b) => gap(a) - gap(b) || a.y - b.y || a.x - b.x);
  const at = unused[0] ?? freeTileNear(grid, leaders[leaders.length - 1]!, taken, lz)!;
  const stand: Pos[] = [{ ...at }];
  taken.add(posKey(at));
  while (stand.length < ids.length) {
    const next = freeTileNear(grid, at, taken, lz);
    if (!next) break;
    taken.add(posKey(next));
    stand.push(next);
  }
  return {
    id: AMBUSH_POD,
    units: stand.map((p, k) => ({
      defId: ids[k]!,
      pos: { ...p },
      ...(k === 0 ? { leader: true } : {}),
    })),
  };
}

const UNIT_VALUE: Readonly<Record<string, number>> = {
  mote: 8,
  skitter: 10,
  sentry: 18,
  warden: 20,
  stalker: 22,
  skiff: 35,
  colossus: 22.5,
  walker: 50,
  hierarch: 60,
  kel_vas: 100,
  plough_core: 120,
  plough_leg: 30,
};

const posKey = (p: Pos): string => `${p.x},${p.y}`;

/** `n` of the items, evenly spread over the list (the first and the last included when n >= 2). */
function spread<T>(items: readonly T[], n: number): T[] {
  if (n >= items.length) return [...items];
  if (n <= 0) return [];
  if (n === 1) return [items[0] as T];
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(items[Math.round((i * (items.length - 1)) / (n - 1))] as T);
  return out;
}

/** The nearest open, standable tile to `from` that nothing stands on and that is far from the landing zone. */
function freeTileNear(
  grid: Grid,
  from: Pos,
  taken: ReadonlySet<string>,
  lz: readonly Pos[],
): Pos | null {
  for (let r = 1; r <= POD_RADIUS + 3; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const p = { x: from.x + dx, y: from.y + dy };
        if (!grid.tiles[p.y]?.[p.x] || !isWalkable(grid, p) || taken.has(posKey(p))) continue;
        if (lz.some((l) => Math.max(Math.abs(l.x - p.x), Math.abs(l.y - p.y)) < MIN_LZ_DIST))
          continue;
        return p;
      }
    }
  }
  return null;
}

// ------------------------------------------------------------------------------------------------ the squad

/** What the battle needs to know about each soldier beyond the spec (their names are text, not rules). */
export type SquadNames = Readonly<Record<string, string>>;

/** The battle's squad: real soldiers with their class (or the close one the battle has), name and weapon. */
export function squadFromSpec(spec: BattleSpec, names: SquadNames): SquadMember[] {
  return spec.squad.map((s) => {
    return {
      id: s.id,
      callsign: names[s.id] ?? s.id,
      classId: s.classId,
      rank: RANKS.findIndex((r) => r.id === s.rank) + 1,
      weaponMark: s.weaponMark,
      armorMark: s.armorMark,
      ...(s.picks ? { picks: s.picks } : {}),
      ...(s.weaponId ? { weaponId: s.weaponId } : {}),
      ...(s.attachments ? { attachments: s.attachments } : {}),
      ...(s.utility ? { utility: s.utility } : {}),
    };
  });
}

/**
 * The escalation table's per-tier rows on the Aegis's units at the battle's start: Sentinels +2 shield from tier 2,
 * Lancers cloaked from tier 3, all units +20% HP at tier 5 (the boss keeps his own numbers).
 */
export function applyAlertTier(state: BattleState, tier: number): void {
  for (const u of state.units) {
    if (u.team !== 'enemy' || u.boss) continue;
    if (u.defId === 'warden' && tier >= TIER_WARDEN_SHIELD_FROM) {
      u.shield += TIER_WARDEN_SHIELD;
      u.maxShield += TIER_WARDEN_SHIELD;
    }
    if (u.defId === 'sentry' && tier >= TIER_LANCER_CLOAK_FROM) u.cloaked = true;
    if (tier >= TIER_HP_FROM) {
      u.maxHp = Math.ceil(u.maxHp * TIER_HP_MULT);
      u.hp = u.maxHp;
    }
  }
}

/** A call's twist on the battle (M4k). */
function applyCall(state: BattleState, spec: BattleSpec): void {
  const c = spec.call;
  if (!c) return;
  if (c.objectiveKey && state.mission) state.mission.objectiveKey = c.objectiveKey;
  if (c.twist === 'scattered') applyScattered(state);
  if (c.twist === 'no_dropship') applyWalkOut(state);
  if (c.hardLight !== undefined) applyHardLight(state, c.hardLight);
  if (c.wave) applyWave(state, c.wave.turn, c.wave.units);
  if (c.turnLimit !== undefined) applyClock(state, c.turnLimit);
  if (c.twist === 'scattered') makeRoom(state, []);
  const runner = c.courier && state.units.find((u) => u.team === 'enemy' && u.defId === c.courier);
  if (runner) state.courierId = runner.id;
}

/**
 * The battle a spec describes, at turn 1. Soldiers carry their gear (marks, attachments and utility), a wounded soldier starts the battle at half health, rounded up, and High trust adds its aim and Will. Rank gives the abilities of the rank (and counts in the odds and the XP).
 */
export function buildMissionBattle(spec: BattleSpec, names: SquadNames): BattleState {
  const map = buildMissionMap(spec);
  const state = createBattle({ seed: spec.battleSeed, map, squad: squadFromSpec(spec, names) });
  applyAlertTier(state, spec.alertTier ?? 1);
  // The ground war (M4e): the drop's landing (which moves the squad), then the support unit beside them.
  if (spec.drop) applyDrop(state);
  // A Storm grounds the recon drone (no air support).
  const grounded = spec.supportId === 'drone' && spec.modifiers?.includes('storm') === true;
  if (!grounded) applySupportUnit(state, spec.supportId);
  if (spec.strike) applyOrbitalStrike(state);
  // Ten soldiers and their guns can pack one of them in: a drop has left the landing zone, so it has no say there.
  makeRoom(state, spec.drop ? [] : map.landingZone);
  applyCall(state, spec);
  for (const s of spec.squad) {
    const unit = state.units.find((u) => u.id === s.id);
    if (!unit) continue;
    const cls = CLASSES.find((c) => c.id === s.classId);
    if (cls) unit.nameKey = cls.nameKey; // an Engineer is shown as an Engineer
    if (spec.cinders?.includes(s.id)) unit.cinder = true;
    if (s.wounded) unit.hp = Math.max(1, Math.ceil(unit.maxHp / 2));
    // High trust (M4a): Okafor-Reyes's aim and Hale's Will; `bonuses` is absent from battles saved before v5
    unit.aim += spec.bonuses?.aim ?? 0;
    unit.will += spec.bonuses?.will ?? 0;
  }
  if (spec.boss) {
    for (const u of state.units) {
      if (u.boss) u.weapon = { ...u.weapon, damage: [...spec.boss.damage] };
    }
    state.bossMotes = spec.boss.motes;
  }
  if (spec.elite) {
    for (const u of state.units) {
      if (u.defId === ELITE_UNIT) u.weapon = { ...u.weapon, damage: [...spec.elite.damage] };
    }
  }
  // Node Hacking (M4a research): a hack takes 1 turn instead of 2.
  if (state.mission && spec.bonuses?.hackTurns !== undefined) {
    state.mission.hackTurns = spec.bonuses.hackTurns;
  }
  return state;
}

// ------------------------------------------------------------------------------------------------ the result

/** Each soldier's kills, counted by replaying the action log from the first turn (so a reload keeps them). */
export function killsFromLog(initial: BattleState, log: readonly Action[]): Record<string, number> {
  const kills: Record<string, number> = {};
  const enemyIds = new Set(initial.units.filter((u) => u.team === 'enemy').map((u) => u.id));
  let state = initial;
  for (const action of log) {
    const res = applyAction(state, action);
    if (!res.ok) break;
    state = res.state;
    creditKills(res.events, kills, enemyIds);
  }
  return kills;
}

/**
 * Credit the kills of one action's events. A shot's kill goes to the shooter. A mote's burst kills credit whoever
 * killed the mote (a chain of bursts credits the first killer). A hazard death is not credited: the log does not say
 * who put the unit there, so it counts for no soldier (the garrison cap on the server still bounds the total).
 */
export function creditKills(
  events: readonly BattleEvent[],
  kills: Record<string, number>,
  enemyIds: ReadonlySet<string>,
): void {
  let shooter: { attackerId: string; targetId: string } | null = null;
  /** Who is behind each enemy's death so far (for the bursts that follow it). */
  const killer = new Map<string, string>();
  /** Whose burst is going off: the killer of the mote that burst. */
  let burstOf: string | null = null;
  const give = (unitId: string, to: string): void => {
    killer.set(unitId, to);
    kills[to] = (kills[to] ?? 0) + 1;
  };
  for (const e of events) {
    if (e.type === 'shot') {
      shooter = { attackerId: e.attackerId, targetId: e.targetId };
    } else if (e.type === 'burst') {
      burstOf = killer.get(e.unitId) ?? null;
    } else if (e.type === 'unit_died' && enemyIds.has(e.unitId)) {
      if (e.cause === 'damage' && shooter && shooter.targetId === e.unitId) {
        give(e.unitId, shooter.attackerId);
      } else if (e.cause === 'burst' && burstOf) {
        give(e.unitId, burstOf);
      }
    }
  }
}

/** A fingerprint of where a battle ended: the client's and the server's replay must agree on it. */
export const battleDigest = (state: BattleState): string =>
  String(
    seedFromString(
      JSON.stringify([
        state.outcome,
        state.turn,
        state.rngState,
        state.units.map((u) => [u.id, u.status, u.hp, u.pos.x, u.pos.y]),
      ]),
    ),
  );

/**
 * The colony's result of a finished battle.
 *
 *  - Outcome: victory is a success; an aborted battle (the squad pulled out through the evac zone without the
 *    objective) is a partial success when it beat at least half the garrison and a failure otherwise; a defeat is a
 *    failure.
 *  - A soldier who evacuated, or stood at the end, is alive. A soldier who was killed is dead. A soldier who was
 *    downed (not yet bled out) when the battle ended is saved when the battle was won and lost otherwise (left behind).
 *  - Wounded: ended at half HP or less, went down, or started wounded and was not healed past half.
 *  - Kills are the enemy units each soldier killed, counted from the action log.
 */
export function battleResultFrom(
  state: BattleState,
  spec: Pick<BattleSpec, 'battleSeed' | 'squad' | 'bonusTurns'>,
  kills: Readonly<Record<string, number>>,
): BattleResult {
  const won = state.outcome === 'victory';
  const enemies = state.units.filter((u) => u.team === 'enemy');
  const down = enemies.filter((u) => u.status === 'dead').length;
  const outcome: BattleResult['outcome'] = won
    ? 'success'
    : state.outcome === 'aborted' && enemies.length > 0 && down * 2 >= enemies.length
      ? 'partial'
      : 'failure';
  const soldiers: BattleSoldierResult[] = spec.squad.map((s) => {
    const u = state.units.find((x) => x.id === s.id);
    if (!u) return { id: s.id, hp: 0, maxHp: 1, wounded: false, dead: true, kills: 0 };
    const dead = u.status === 'dead' || (u.status === 'downed' && !won);
    const hp = dead ? 0 : u.status === 'downed' ? 1 : u.hp;
    return {
      id: s.id,
      hp,
      maxHp: u.maxHp,
      wounded:
        !dead &&
        (u.status === 'downed' || hp * 2 <= u.maxHp || (s.wounded && hp <= Math.ceil(u.maxHp / 2))),
      dead,
      kills: kills[s.id] ?? 0,
    };
  });
  const log = state.actionLog.map((l) => l.action);
  const fits = log.length <= MAX_LOG_ACTIONS && JSON.stringify(log).length <= MAX_LOG_BYTES;
  return {
    // The server replays this and takes its own result (see `verify.ts`).
    ...(fits ? { log, digest: battleDigest(state) } : {}),
    battleSeed: spec.battleSeed,
    outcome,
    soldiers,
    ...(state.survivors ? { survivors: survivorsSaved(state) } : {}),
    ...(spec.bonusTurns !== undefined ? { beatClock: won && state.turn <= spec.bonusTurns } : {}),
  };
}
