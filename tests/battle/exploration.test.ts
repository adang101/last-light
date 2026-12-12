import { describe, expect, it } from 'vitest';
import { M1_SKIRMISH } from '../../src/data';
import {
  POD_NOISE_RADIUS,
  allPodsRevealed,
  applyAction,
  createBattle,
  deserializeBattle,
  exploredCount,
  getCoverAgainst,
  getExploredTiles,
  getKnownCoverEdges,
  getReachableTiles,
  getVisibleTiles,
  isExplored,
  knownEnemyCount,
  knownGrid,
  knownTile,
  serializeBattle,
} from '../../src/shared/battle';
import type { BattleState, MapDef, Pos } from '../../src/shared/battle';
import { act, eventsOfType, rowsWith, scenario, unit } from './helpers';

const wall = (y: number, from = 0, to = 9) =>
  Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [`${from + i},${y}`, 'F']));

describe('explored tiles', () => {
  it('start as the landing zone plus what the squad sees, and the rest is unexplored', () => {
    const s = createBattle({ seed: 1, map: M1_SKIRMISH });
    for (const p of M1_SKIRMISH.landingZone!) expect(isExplored(s, p.x, p.y)).toBe(true);
    expect(isExplored(s, 20, 3)).toBe(false);
    expect(isExplored(s, 12, 10)).toBe(false);
    const n = exploredCount(s);
    expect(n).toBeGreaterThan(40);
    expect(n).toBeLessThan(56 * 56 * 0.3);
    // Every tile currently visible is explored.
    const vis = getVisibleTiles(s);
    const exp = getExploredTiles(s);
    vis.forEach((row, y) => row.forEach((v, x) => v && expect(exp[y]?.[x]).toBe(true)));
  });

  it('grows as soldiers move and never shrinks when they leave', () => {
    // Narrow the view: a tall wall hides the top of the board from the start tile.
    const s = scenario({
      rows: rowsWith({ ...wall(6, 0, 7) }),
      soldiers: [{ classId: 'rifleman', pos: { x: 1, y: 9 } }],
      enemies: [{ defId: 'mote', pos: { x: 9, y: 0 }, active: true }],
    });
    const before = exploredCount(s);
    const hiddenTile = { x: 3, y: 3 };
    expect(isExplored(s, hiddenTile.x, hiddenTile.y)).toBe(false);
    const r = act(s, { type: 'dash', unitId: 's1', to: { x: 9, y: 6 } });
    expect(exploredCount(r.state)).toBeGreaterThan(before);
    // Everything explored before is still explored.
    getExploredTiles(s).forEach((row, y) =>
      row.forEach((e, x) => e && expect(isExplored(r.state, x, y)).toBe(true)),
    );
    // Walking back does not lose anything.
    const back = act(act(r.state, { type: 'endTurn' }).state, {
      type: 'dash',
      unitId: 's1',
      to: { x: 1, y: 9 },
    });
    expect(exploredCount(back.state)).toBeGreaterThanOrEqual(exploredCount(r.state));
  });

  it('survives a JSON round trip exactly', () => {
    let s = createBattle({ seed: 3, map: M1_SKIRMISH });
    const to = getReachableTiles(s, 's1', 1).sort((a, b) => a.y - b.y)[0] as Pos;
    s = act(s, { type: 'move', unitId: 's1', to: { x: to.x, y: to.y } }).state;
    expect(deserializeBattle(serializeBattle(s))).toStrictEqual(s);
    expect(s.version).toBe(3);
  });

  it('discards old (v1 and v2) saves', () => {
    const old = { ...createBattle({ seed: 1, map: M1_SKIRMISH }), version: 1 };
    expect(() => deserializeBattle(JSON.stringify(old))).toThrow(/version/);
    const v2 = { ...createBattle({ seed: 1, map: M1_SKIRMISH }), version: 2 };
    expect(() => deserializeBattle(JSON.stringify(v2))).toThrow(/version/);
  });
});

describe('no-leak helpers', () => {
  it('knownTile / knownGrid blank out unexplored terrain', () => {
    const s = createBattle({ seed: 1, map: M1_SKIRMISH });
    expect(knownTile(s, { x: 20, y: 3 })).toBeNull();
    expect(knownTile(s, M1_SKIRMISH.soldierSpawns[0] as Pos)).toBe('open');
    const known = knownGrid(s);
    let nulls = 0;
    known.forEach((row, y) =>
      row.forEach((t, x) => {
        if (t === null) nulls++;
        else expect(t).toBe(s.grid.tiles[y]?.[x]);
      }),
    );
    expect(nulls).toBeGreaterThan(56 * 56 * 0.6);
  });

  it('known cover edges never reveal cover on unexplored neighbours', () => {
    const s = createBattle({ seed: 1, map: M1_SKIRMISH });
    // A tile on the unexplored side of a known wall: no edges at all.
    expect(Object.values(getKnownCoverEdges(s, { x: 20, y: 3 }))).toEqual([
      'none',
      'none',
      'none',
      'none',
    ]);
    // A tile at the edge of what is explored: only explored neighbours count.
    const exp = getExploredTiles(s);
    for (let y = 0; y < 56; y++) {
      for (let x = 0; x < 56; x++) {
        const edges = getKnownCoverEdges(s, { x, y });
        const nb: Record<string, Pos> = {
          n: { x, y: y - 1 },
          e: { x: x + 1, y },
          s: { x, y: y + 1 },
          w: { x: x - 1, y },
        };
        for (const [d, level] of Object.entries(edges)) {
          if (level !== 'none') expect(exp[nb[d]!.y]?.[nb[d]!.x]).toBe(true);
        }
      }
    }
  });

  it('the enemy count stays unknown until every pod has been revealed', () => {
    let s = createBattle({ seed: 1, map: M1_SKIRMISH });
    expect(allPodsRevealed(s)).toBe(false);
    expect(knownEnemyCount(s)).toBeNull();
    s = structuredClone(s);
    for (const p of s.pods) p.revealed = true;
    expect(knownEnemyCount(s)).toBe(s.units.filter((u) => u.team === 'enemy').length);
  });
});

describe('pod activation', () => {
  it('a soldier seeing a pod wakes it, and the move stops at the sighting', () => {
    const s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 9 } }],
      enemies: [{ defId: 'warden', pos: { x: 5, y: 0 }, active: false }],
    });
    const r = act(s, { type: 'dash', unitId: 's1', to: { x: 5, y: 4 } });
    // Dashing north: the warden comes into view one step in, so the soldier halts there.
    expect(unit(r.state, 's1').pos).toEqual({ x: 5, y: 8 });
    const woke = eventsOfType(r.events, 'pod_activated');
    expect(woke).toHaveLength(1);
    expect(woke[0]?.cause).toBe('sight');
    expect(r.state.pods[0]?.active).toBe(true);
    expect(r.state.pods[0]?.revealed).toBe(true);
  });

  it('a pod that sees a soldier wakes even if the soldier cannot see it (cover hugging)', () => {
    // Vision is symmetric here, so sight from either side is the same event.
    const s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 9 } }],
      enemies: [{ defId: 'mote', pos: { x: 5, y: 1 }, active: false }],
    });
    const r = act(s, { type: 'move', unitId: 's1', to: { x: 5, y: 7 } });
    expect(eventsOfType(r.events, 'pod_activated')[0]?.cause).toBe('sight');
  });

  it('a patrol walking into a soldier wakes with cause "seen"', () => {
    const map = patrolMap();
    let s = createBattle({ seed: 1, map });
    // Soldiers stand at the end of the patrol lane in plain view of its first step.
    let woke = false;
    for (let i = 0; i < 6 && !woke; i++) {
      const r = applyAction(s, { type: 'endTurn' });
      s = r.state;
      woke = eventsOfType(r.events, 'pod_activated').some((e) => e.cause === 'seen');
    }
    expect(woke).toBe(true);
  });

  it('a shot within the noise radius wakes sleeping pods behind walls; farther ones stay asleep', () => {
    const s = scenario({
      rows: rowsWith(wall(3)),
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 5 } }],
      enemies: [
        { defId: 'mote', pos: { x: 5, y: 8 }, active: true }, // the target
        { defId: 'warden', pos: { x: 5, y: 1 }, active: false }, // 4 tiles away, behind the wall
        { defId: 'warden', pos: { x: 9, y: 0 }, active: false }, // 6.4 tiles away
      ],
    });
    expect(POD_NOISE_RADIUS).toBeLessThan(6.4);
    expect(POD_NOISE_RADIUS).toBeGreaterThanOrEqual(4);
    const r = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
    const woke = eventsOfType(r.events, 'pod_activated');
    expect(woke.map((w) => [w.podId, w.cause])).toEqual([['p2', 'noise']]);
    expect(r.state.pods[2]?.active).toBe(false);
  });

  it('dormant pods never act while unaware', () => {
    let s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 0, y: 9 } }],
      enemies: [{ defId: 'warden', pos: { x: 9, y: 0 }, active: false }],
    });
    for (let i = 0; i < 4; i++) {
      const r = act(s, { type: 'endTurn' });
      expect(r.events.filter((e) => e.type === 'moved' || e.type === 'shot')).toEqual([]);
      s = r.state;
    }
    expect(unit(s, 'e1').pos).toEqual({ x: 9, y: 0 });
  });
});

describe('scamper on reveal', () => {
  it('a woken pod moves to better cover instead of shooting that turn', () => {
    const s = scenario({
      rows: rowsWith({ '3,2': 'F', '7,2': 'F' }),
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 9 } }],
      enemies: [{ defId: 'warden', pos: { x: 5, y: 0 }, active: false }],
    });
    const soldierAfter = { x: 5, y: 8 };
    const r = act(s, { type: 'move', unitId: 's1', to: soldierAfter });
    const moves = eventsOfType(r.events, 'moved').filter((m) => m.unitId === 'e1');
    expect(moves).toHaveLength(1);
    expect(moves[0]?.scamper).toBe(true);
    expect(eventsOfType(r.events, 'shot')).toEqual([]);
    const w = unit(r.state, 'e1');
    expect(w.pos).not.toEqual({ x: 5, y: 0 });
    expect(getCoverAgainst(r.state.grid, w.pos, soldierAfter).level).toBe('full');
    // Order: the reveal comes before its scamper.
    const types = r.events.map((e) => e.type);
    expect(types.indexOf('pod_activated')).toBeLessThan(types.lastIndexOf('moved'));
  });

  it('scamper is free: the soldier keeps its other AP and the pod still acts next enemy phase', () => {
    const s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 9 } }],
      enemies: [{ defId: 'warden', pos: { x: 5, y: 0 }, active: false }],
    });
    const r = act(s, { type: 'move', unitId: 's1', to: { x: 5, y: 8 } });
    expect(unit(r.state, 's1').ap).toBe(1);
    const e = act(r.state, { type: 'endTurn' });
    expect(eventsOfType(e.events, 'moved').some((m) => m.unitId === 'e1' && !m.scamper)).toBe(true);
  });

  it('a pod woken during the enemy phase (patrol sees us) scampers and does not shoot that turn', () => {
    const map = patrolMap();
    let s = createBattle({ seed: 2, map });
    for (let i = 0; i < 8; i++) {
      const r = applyAction(s, { type: 'endTurn' });
      s = r.state;
      const woke = eventsOfType(r.events, 'pod_activated').find((e) => e.cause === 'seen');
      if (woke) {
        const phaseShots = r.events.slice(r.events.findIndex((e) => e.type === 'pod_activated'));
        expect(phaseShots.filter((e) => e.type === 'shot' && e.attackerId.startsWith('e'))).toEqual(
          [],
        );
        return;
      }
    }
    throw new Error('patrol never saw the squad');
  });
});

describe('patrols', () => {
  const trace = (seed: number, turns: number) => {
    let s = createBattle({ seed, map: patrolMap(true) });
    const out: string[] = [];
    for (let i = 0; i < turns; i++) {
      s = applyAction(s, { type: 'endTurn' }).state;
      out.push(
        s.units
          .filter((u) => u.team === 'enemy')
          .map((u) => `${u.pos.x},${u.pos.y}`)
          .join(' '),
      );
    }
    return { s, out };
  };

  it('are deterministic and independent of the seed', () => {
    const a = trace(1, 14);
    const b = trace(1, 14);
    const c = trace(99, 14);
    expect(a.out).toEqual(b.out);
    expect(a.out).toEqual(c.out);
    expect(a.s).toEqual(b.s);
  });

  it('walk the waypoint loop while unaware, in formation, and stay unaware if nobody is near', () => {
    const { s, out } = trace(1, 20);
    expect(new Set(out).size).toBeGreaterThan(2); // it keeps moving
    expect(s.pods[0]?.active).toBe(false);
    const wp = patrolMap(true).pods[0]!.patrol!;
    const visited = new Set<string>();
    let state = createBattle({ seed: 1, map: patrolMap(true) });
    for (let i = 0; i < 30; i++) {
      state = applyAction(state, { type: 'endTurn' }).state;
      const leader = state.units.find(
        (u) => u.id === state.pods[0]?.leaderId,
      ) as BattleState['units'][0];
      for (const w of wp)
        if (leader.pos.x === w.x && leader.pos.y === w.y) visited.add(`${w.x},${w.y}`);
    }
    expect(visited.size).toBe(wp.length);
    // Followers stay near the leader.
    const [l, f] = state.units.filter((u) => u.team === 'enemy');
    expect(
      Math.max(Math.abs(l!.pos.x - f!.pos.x), Math.abs(l!.pos.y - f!.pos.y)),
    ).toBeLessThanOrEqual(3);
  });
});

/** A 20x8 lane with a Warden + Skitter patrol along it. `far` keeps the squad out of its way. */
function patrolMap(far = false): MapDef {
  const rows = Array.from({ length: 8 }, () => '.'.repeat(20));
  return {
    id: 'patrol_test',
    nameKey: 'map.m1_skirmish.name',
    width: 20,
    height: 8,
    rows,
    soldierSpawns: far
      ? [
          { x: 0, y: 7 },
          { x: 1, y: 7 },
          { x: 2, y: 7 },
          { x: 3, y: 7 },
        ]
      : [
          { x: 10, y: 4 },
          { x: 11, y: 4 },
          { x: 10, y: 5 },
          { x: 11, y: 5 },
        ],
    landingZone: [],
    pods: [
      {
        id: 'patrol',
        units: [
          { defId: 'warden', pos: { x: 19, y: 0 }, leader: true },
          { defId: 'skitter', pos: { x: 18, y: 0 } },
        ],
        patrol: far
          ? [
              { x: 16, y: 0 },
              { x: 16, y: 3 },
              { x: 19, y: 3 },
              { x: 19, y: 0 },
            ]
          : [
              { x: 12, y: 0 },
              { x: 19, y: 0 },
            ],
      },
    ],
  };
}
