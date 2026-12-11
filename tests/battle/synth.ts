import { Rng } from '../../src/shared/rng';
import type { MapDef, MapPodDef, Pos } from '../../src/shared/battle';

/** Deterministic synthetic map for performance tests: scattered cover, open lanes, many pods. */
export function synthMap(size: number, pods: number, seed = 7): MapDef {
  const rng = new Rng(seed);
  const rows: string[] = [];
  for (let y = 0; y < size; y++) {
    let row = '';
    for (let x = 0; x < size; x++) {
      const n = rng.int(1, 100);
      row += n <= 6 ? 'F' : n <= 14 ? 'h' : n <= 17 ? '^' : n <= 19 ? '~' : '.';
    }
    rows.push(row);
  }
  // Keep the spawn corner and every pod tile open.
  const open = (x: number, y: number) => {
    const r = [...(rows[y] as string)];
    r[x] = '.';
    rows[y] = r.join('');
  };
  const spawns: Pos[] = [0, 1, 2, 3].map((i) => ({ x: 1 + i, y: size - 2 }));
  for (const s of spawns) open(s.x, s.y);
  const defs: MapPodDef[] = [];
  const kinds = ['mote', 'skitter', 'warden'];
  for (let i = 0; i < pods; i++) {
    const cx = 4 + ((i * 11) % (size - 8));
    const cy = 3 + ((i * 7) % (size - 14));
    const units = [0, 1, 2].map((k) => {
      const pos = { x: cx + k, y: cy };
      open(pos.x, pos.y);
      return { defId: kinds[(i + k) % 3] as string, pos };
    });
    defs.push({ id: `pod${i}`, units });
  }
  return {
    id: `synth${size}`,
    nameKey: 'map.m1_skirmish.name',
    width: size,
    height: size,
    rows,
    soldierSpawns: spawns,
    landingZone: spawns,
    pods: defs,
  };
}
