/** Dev helper: `MAPGEN_DUMP_DIR=/some/dir npx vitest run tests/mapgen/dump.test.ts` writes ASCII previews. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { generateMapReport } from '../../src/shared/mapgen/generate';
import type { MapPodDef } from '../../src/shared/battle';
import type { Blueprint } from '../../src/shared/mapgen/types';
import { TEST_DEPS } from './standins';

const dir = process.env.MAPGEN_DUMP_DIR;
const first = Number(process.env.MAPGEN_DUMP_FROM ?? 1);
const last = Number(process.env.MAPGEN_DUMP_TO ?? 6);

/** Terrain with overlays: streets `:`, dust `,`, turf `"`, LZ `_`, spawns `S`, pods `M`, sockets as letters. */
export function renderAscii(bp: Blueprint, map: { pods: readonly MapPodDef[] }): string {
  const g = bp.terrain.map((r, y) =>
    r.map((ch, x) => {
      if (ch !== '.') return ch;
      const s = bp.surfaces[y]?.[x];
      return s === '=' ? ':' : s === 'd' ? ',' : s === 'g' ? '"' : '.';
    }),
  );
  for (const p of bp.landingZone) (g[p.y] as string[])[p.x] = '_';
  for (const p of bp.soldierSpawns) (g[p.y] as string[])[p.x] = 'S';
  for (const s of bp.sockets)
    if (s.kind === 'poi') {
      const mark = (s.tags[0] ?? '?')[0]?.toUpperCase() ?? '?';
      (g[s.y] as string[])[s.x] = mark;
    }
  for (const pod of map.pods) for (const u of pod.units) (g[u.pos.y] as string[])[u.pos.x] = 'M';
  return g.map((r) => r.join('')).join('\n');
}

describe.skipIf(!dir)('mapgen dump', () => {
  it('writes ASCII previews', () => {
    mkdirSync(dir as string, { recursive: true });
    for (let seed = first; seed <= last; seed++) {
      const rep = generateMapReport(
        { seed, biome: 'outskirts', missionType: 'eliminate', difficulty: 1 },
        TEST_DEPS,
      );
      const head = [
        `seed ${seed} plot ${rep.plotId} attempts ${rep.map.gen.attempts} fallback ${rep.map.gen.fallback}`,
        ...rep.failures.map((f, i) => `fail ${i}: ${f.slice(0, 4).join(' | ')}`),
      ];
      const bp = rep.blueprint;
      if (!bp) {
        writeFileSync(`${dir}/ascii-${seed}.txt`, head.join('\n') + '\n');
        continue;
      }
      const parcels = bp.parcels.map(
        (p) => `${p.x},${p.y} ${p.w}x${p.h} ${p.parcelId} r${p.rotation}${p.mirrored ? 'm' : ''}`,
      );
      writeFileSync(
        `${dir}/ascii-${seed}.txt`,
        [...head, renderAscii(bp, rep.map), '', ...parcels].join('\n') + '\n',
      );
    }
  });
});
