/**
 * Dev helper: `MAPGEN_DUMP_DIR=/some/dir npx vitest run tests/mapgen/dump.test.ts` writes ASCII previews.
 * Env: MAPGEN_DUMP_FROM / MAPGEN_DUMP_TO (seed range), MAPGEN_DUMP_BIOME (default outskirts, named in the
 * file), MAPGEN_DUMP_MISSION (default eliminate), MAPGEN_DUMP_PLOT (force a plot id).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { generateMapReport } from '../../src/shared/mapgen/generate';
import type { MapPodDef } from '../../src/shared/battle';
import type { Blueprint } from '../../src/shared/mapgen/types';
import { MAPGEN_REGISTRY } from '../../src/data/mapgen';
import { MISSIONS } from '../../src/data/mapgen/missions';
import { POD_TEMPLATES } from '../../src/data/mapgen/podTemplates';
import { missionStage } from '../../src/shared/mapgen/mission';
import { podStage } from '../../src/shared/mapgen/pods';

const dir = process.env.MAPGEN_DUMP_DIR;
const first = Number(process.env.MAPGEN_DUMP_FROM ?? 1);
const last = Number(process.env.MAPGEN_DUMP_TO ?? 6);
const biome = process.env.MAPGEN_DUMP_BIOME ?? 'outskirts';
const mission = process.env.MAPGEN_DUMP_MISSION ?? 'eliminate';
const plotId = process.env.MAPGEN_DUMP_PLOT;
const prefix = process.env.MAPGEN_DUMP_BIOME ? `ascii-${biome}` : 'ascii';

/** Terrain with overlays: streets `:`, dust `,`, turf `"`, rock `;`, crops `|`, glass `*`, paved `:`, LZ `_`, spawns `S`, pods `M`, sockets as letters. */
export function renderAscii(bp: Blueprint, map: { pods: readonly MapPodDef[] }): string {
  const g = bp.terrain.map((r, y) =>
    r.map((ch, x) => {
      if (ch !== '.') return ch;
      const s = bp.surfaces[y]?.[x];
      return s === '='
        ? ':'
        : s === 'd'
          ? ','
          : s === 'g'
            ? '"'
            : s === 'r'
              ? ';'
              : s === 'f'
                ? '|'
                : s === 'x'
                  ? '*'
                  : s === 'p'
                    ? ':'
                    : '.';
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
        { seed, biome, missionType: mission, difficulty: 1 },
        {
          registry: MAPGEN_REGISTRY,
          missions: MISSIONS,
          podTemplates: POD_TEMPLATES,
          missionStage,
          podStage,
          ...(plotId ? { plotId } : {}),
        },
      );
      const head = [
        `biome ${biome} mission ${mission}`,
        `seed ${seed} plot ${rep.plotId} attempts ${rep.map.gen.attempts} fallback ${rep.map.gen.fallback}`,
        ...rep.failures.map((f, i) => `fail ${i}: ${f.slice(0, 4).join(' | ')}`),
      ];
      const bp = rep.blueprint;
      if (!bp) {
        writeFileSync(`${dir}/${prefix}-${seed}.txt`, head.join('\n') + '\n');
        continue;
      }
      const parcels = bp.parcels.map(
        (p) => `${p.x},${p.y} ${p.w}x${p.h} ${p.parcelId} r${p.rotation}${p.mirrored ? 'm' : ''}`,
      );
      writeFileSync(
        `${dir}/${prefix}-${seed}.txt`,
        [...head, renderAscii(bp, rep.map), '', ...parcels].join('\n') + '\n',
      );
    }
  });
});
