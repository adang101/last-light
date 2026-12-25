/**
 * Parcel authoring. A parcel is an ASCII stamp in the map legend (src/data/maps/ascii.ts: `.` open, `h` half
 * cover, `F` full cover, `^` high ground, `~` hazard, `D` destructible) plus marker letters that become sockets
 * (the marker tile itself is open ground):
 *
 *   poi:   T terminal   C cache   R captive   P pylon   Y vehicle   X extraction   E defend   L landmark
 *          W wreck (a Kindling's cockpit: the black box)
 *   lz:    Z landing area
 *   pod:   1 interior   2 street   3 yard
 *   other: s scatter area (loose cover goes here in the dressing stage)
 *
 * Touching tiles of the same marker form one socket (their bounding box). `entrances` lists the sides that
 * have a walkable tile; the lint test checks that against the rows. Walk-in building footprints are given as
 * `[x, y, w, h]`: perimeter `F` is wall, `h` window, `.` doorway; inside, `F` is an inner wall (leave doorway
 * gaps), `h` a crate, everything else floor.
 */
import type { BuildingDef } from '../../../shared/battle/types';
import type {
  BiomeId,
  ParcelDef,
  ParcelKind,
  PoiTag,
  Side,
  SocketDef,
} from '../../../shared/mapgen/types';

const POI_MARKS: Record<string, PoiTag> = {
  T: 'terminal',
  C: 'cache',
  R: 'captive',
  P: 'pylon',
  Y: 'vehicle',
  X: 'extraction',
  E: 'defend',
  L: 'landmark',
  W: 'wreck',
};
const POD_MARKS: Record<string, string> = { '1': 'interior', '2': 'street', '3': 'yard' };

export interface ParcelSpec {
  id: string;
  kind: ParcelKind;
  rows: readonly string[];
  /** e.g. 'sw' for south and west. */
  entrances: string;
  /** Building footprints as [x, y, w, h]. */
  buildings?: readonly (readonly [number, number, number, number])[];
  surfaces?: readonly string[];
  weight?: number;
  biomes?: readonly BiomeId[];
  /** Zone classes the parcel fits (see ParcelDef.zones). */
  zones?: readonly string[];
  /** See ParcelDef.strict. */
  strict?: boolean;
  fixedOrientation?: boolean;
}

function parseSockets(rows: readonly string[]): { rows: string[]; sockets: SocketDef[] } {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const seen = Array.from({ length: h }, () => Array<boolean>(w).fill(false));
  const sockets: SocketDef[] = [];
  const clean = rows.map((r) => [...r]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y]?.[x] as string;
      const poi = POI_MARKS[ch];
      const pod = POD_MARKS[ch];
      if (!poi && !pod && ch !== 'Z' && ch !== 's') continue;
      if (seen[y]?.[x]) continue;
      // Flood the component of identical markers.
      let x0 = x;
      let y0 = y;
      let x1 = x;
      let y1 = y;
      const stack: [number, number][] = [[x, y]];
      (seen[y] as boolean[])[x] = true;
      while (stack.length > 0) {
        const [cx, cy] = stack.pop() as [number, number];
        x0 = Math.min(x0, cx);
        y0 = Math.min(y0, cy);
        x1 = Math.max(x1, cx);
        y1 = Math.max(y1, cy);
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny]?.[nx]) continue;
          if (rows[ny]?.[nx] !== ch) continue;
          (seen[ny] as boolean[])[nx] = true;
          stack.push([nx, ny]);
        }
      }
      const rect = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
      if (poi) sockets.push({ kind: 'poi', ...rect, tags: [poi] });
      else if (pod) sockets.push({ kind: 'pod', ...rect, tags: [pod] });
      else if (ch === 'Z') sockets.push({ kind: 'lz', ...rect, tags: [] });
      else sockets.push({ kind: 'scatter', ...rect, tags: [] });
    }
  }
  const marks = new Set([...Object.keys(POI_MARKS), ...Object.keys(POD_MARKS), 'Z', 's']);
  for (const line of clean)
    for (let i = 0; i < line.length; i++) if (marks.has(line[i] as string)) line[i] = '.';
  return { rows: clean.map((l) => l.join('')), sockets };
}

export function parcel(spec: ParcelSpec): ParcelDef {
  const { rows, sockets } = parseSockets(spec.rows);
  const buildings: BuildingDef[] = (spec.buildings ?? []).map(([x, y, w, h]) => ({ x, y, w, h }));
  return {
    id: spec.id,
    kind: spec.kind,
    biomes: spec.biomes ?? ['outskirts'],
    rows,
    ...(spec.surfaces ? { surfaces: spec.surfaces } : {}),
    ...(buildings.length > 0 ? { buildings } : {}),
    entrances: [...spec.entrances].filter((c): c is Side => 'nesw'.includes(c)),
    sockets,
    ...(spec.weight !== undefined ? { weight: spec.weight } : {}),
    ...(spec.zones ? { zones: spec.zones } : {}),
    ...(spec.strict ? { strict: true } : {}),
    ...(spec.fixedOrientation ? { fixedOrientation: true } : {}),
  };
}
