/**
 * P7 board themes: what a map whose look is not just its biome lays over the biome's board (board.ts `PixelBoard`
 * takes one): the Kindling crash site (a Kindling recovery map's wreck parcel, src/data/mapgen/parcels/crashsite.ts)
 * and the Anvil range (src/data/maps/anvil_range.ts). A theme picks surfaces and pieces for the tiles it claims and
 * leaves the rest to the biome; its frames live in the `wreck` and `range` sets (`setsForTheme`, tileAtlas.ts).
 *
 * The crash site claims the hull (the full-cover tiles joined to the wreck's cockpit socket: a run of broken hull, one
 * tile torn open, the band behind the nose), the half cover round it (the sheared wing, debris, the engine pod thrown
 * clearest) and the scorched furrow. The objective sprites (the cockpit with the black box, the cargo crate, the
 * survivors' camp and the survivors themselves) are drawn by the screens on the map's sockets: `crashSiteSprite`.
 * The range claims every tile: gravel floor with painted target lanes, hazard barriers, blast walls and pop-up targets.
 * DOM-free and deterministic.
 */
import type { Pos, TileType } from '../../shared/battle';
import type { Rotation } from '../battle/iso';
import { alongOf, tileHash } from '../art3d/shared';
import type { PieceRef } from './board';
import { rotateMask, runVariants } from './boardProps';
import type { SurfaceTex } from './ground';

export interface BoardTheme {
  /** The surface of a tile, or null to leave it to the biome. */
  surface?(x: number, y: number): SurfaceTex | null;
  /** The piece on a cover tile, or null to leave it to the biome. */
  piece?(type: TileType, x: number, y: number, rot: Rotation): PieceRef | null;
}

const prop = (k: string, rot: Rotation, along = false): PieceRef => ({
  frame: `p:${k}:${(rot + (along ? 1 : 0)) % 4}`,
});

/** The Anvil range: every tile on the range floor, a target lane every 5 rows, range cover in place of the biome's. */
export function rangeTheme(): BoardTheme {
  return {
    surface: (_x, y) => (y % 5 === 2 ? 'range_lane' : 'range_floor'),
    piece: (type, x, y, rot) => {
      if (type === 'half') return prop('range_barrier', rot, alongOf(x, y));
      if (type === 'full') return prop('range_wall', rot, alongOf(x, y));
      if (type === 'destructible') return prop('range_target', rot);
      return null;
    },
  };
}

/** How far from the hull the furrow and the wreck's cover reach (tiles). */
const SITE_REACH = 8;

/**
 * The crash site round the wreck's cockpit socket `wreck`. `tiles` is the map's grid; `overlay` its surface overlay
 * (the parcel marks the furrow with its biome's mark, `d` or `x`), if the map has one.
 */
export function crashSiteTheme(
  tiles: readonly (readonly TileType[])[],
  wreck: Pos,
  overlay?: readonly string[] | null,
): BoardTheme {
  const at = (x: number, y: number): TileType | null => tiles[y]?.[x] ?? null;
  const key = (x: number, y: number): number => y * 4096 + x;
  // the hull: full tiles joined to the cockpit socket
  const hull = new Set<number>();
  const todo: Pos[] = [];
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const)
    if (at(wreck.x + dx, wreck.y + dy) === 'full') todo.push({ x: wreck.x + dx, y: wreck.y + dy });
  while (todo.length) {
    const p = todo.pop() as Pos;
    if (hull.has(key(p.x, p.y)) || at(p.x, p.y) !== 'full') continue;
    if (Math.max(Math.abs(p.x - wreck.x), Math.abs(p.y - wreck.y)) > SITE_REACH) continue;
    hull.add(key(p.x, p.y));
    todo.push(
      { x: p.x + 1, y: p.y },
      { x: p.x - 1, y: p.y },
      { x: p.x, y: p.y + 1 },
      { x: p.x, y: p.y - 1 },
    );
  }
  const isHull = (x: number, y: number): boolean => hull.has(key(x, y));
  const cells = [...hull].map((k) => ({ x: k % 4096, y: Math.floor(k / 4096) }));
  const near = (x: number, y: number, r: number): boolean =>
    cells.some((c) => Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) <= r);
  // the tear: the hull tile with a free side farthest from the cockpit; the band: the hull tiles touching the cockpit
  const freeSides = (x: number, y: number): number =>
    [!isHull(x, y - 1), !isHull(x + 1, y), !isHull(x, y + 1), !isHull(x - 1, y)].filter(Boolean)
      .length;
  const dist = (c: Pos): number => Math.abs(c.x - wreck.x) + Math.abs(c.y - wreck.y);
  const tear = cells
    .filter((c) => freeSides(c.x, c.y) > 0)
    .sort((a, b) => dist(b) - dist(a) || a.y - b.y || a.x - b.x)[0];
  // the engine pod: the half-cover tile of the site farthest from the cockpit
  const halves: Pos[] = [];
  for (let y = wreck.y - SITE_REACH; y <= wreck.y + SITE_REACH; y++)
    for (let x = wreck.x - SITE_REACH; x <= wreck.x + SITE_REACH; x++)
      if (at(x, y) === 'half' && near(x, y, 3)) halves.push({ x, y });
  const pod = halves.sort((a, b) => dist(b) - dist(a) || a.y - b.y || a.x - b.x)[0];
  return {
    surface: (x, y) => {
      if (!cells.length) return null;
      const mark = overlay?.[y]?.[x];
      if (mark === 'd' || mark === 'x') return near(x, y, SITE_REACH) ? 'scorch' : null;
      return isHull(x, y) || (near(x, y, 1) && tileHash(x, y, 31) > 0.35) ? 'scorch' : null;
    },
    piece: (type, x, y, rot) => {
      if (type === 'full' && isHull(x, y)) {
        const mask =
          (isHull(x, y - 1) ? 1 : 0) |
          (isHull(x + 1, y) ? 2 : 0) |
          (isHull(x, y + 1) ? 4 : 0) |
          (isHull(x - 1, y) ? 8 : 0);
        const touching = Math.max(Math.abs(x - wreck.x), Math.abs(y - wreck.y)) <= 1;
        const v = tear && tear.x === x && tear.y === y ? 1 : touching ? 2 : 0;
        return { frame: `r:wreck_hull:${rotateMask(mask, rot)}:${v % runVariants('wreck_hull')}` };
      }
      if (type === 'half' && near(x, y, 3)) {
        if (pod && pod.x === x && pod.y === y) return prop('wreck_pod', rot);
        return prop(tileHash(x, y, 33) > 0.5 ? 'wreck_wing' : 'wreck_debris', rot, alongOf(x, y));
      }
      return null;
    },
  };
}

export type CrashSiteSprite = 'cockpit' | 'cargo' | 'camp' | 'survivor' | 'survivor_wave';

/** The frame of a crash site's objective sprite at camera rotation `rot` (drawn on its socket's tile, like a prop). */
export function crashSiteSprite(s: CrashSiteSprite, rot: Rotation): string {
  const k =
    s === 'cockpit'
      ? 'wreck_cockpit'
      : s === 'cargo'
        ? 'cargo_crate'
        : s === 'camp'
          ? 'survivor_camp'
          : s;
  return `p:${k}:${rot % 4}`;
}

/**
 * M4e: the ground war's sprites, drawn by the screens like the crash site's (on a tile, at camera rotation `rot`, from
 * the `war` set). A Sabotage core and the Rescue pen stand on 2x2 sockets: draw them at the socket's centre.
 *   pod_fall (frame 0..2), pod_impact (frame 0..2), pod_landed, pod_open   a Cinder's drop pod coming down on its tile
 *   foundry_core, pylon_core (+ `spent`)                                   the Sabotage target, before and after
 *   charge (frame 0..1, blinking)                                          the charge planted on it (1 AP)
 *   holding_pen (+ `open`), captive, captive_free                          the Rescue pen and the crew held in it
 */
export type GroundWarSprite =
  | 'pod_fall'
  | 'pod_impact'
  | 'pod_landed'
  | 'pod_open'
  | 'foundry_core'
  | 'pylon_core'
  | 'charge'
  | 'holding_pen'
  | 'captive'
  | 'captive_free';

/** Frames of the animated ground-war sprites. */
export const GROUND_WAR_FRAMES: Readonly<Partial<Record<GroundWarSprite, number>>> = {
  pod_fall: 3,
  pod_impact: 3,
  charge: 2,
};

/** The frame of a ground-war sprite: `spent` the core destroyed (or the pen opened), `frame` for the animated ones. */
export function groundWarSprite(
  s: GroundWarSprite,
  rot: Rotation,
  o: { spent?: boolean; frame?: number } = {},
): string {
  const n = GROUND_WAR_FRAMES[s];
  let k: string = s;
  if (n) k = `${s}${(((o.frame ?? 0) % n) + n) % n}`;
  else if (o.spent && (s === 'foundry_core' || s === 'pylon_core')) k = `${s}_spent`;
  else if (o.spent && s === 'holding_pen') k = 'holding_pen_open';
  return `p:${k}:${rot % 4}`;
}
