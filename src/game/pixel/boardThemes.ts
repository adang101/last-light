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
import type { ArchetypeId } from '../../data/calls';
import type { Pos, TileType } from '../../shared/battle';
import type { Rotation } from '../battle/iso';
import { HANGAR_SITES } from '../../data/maps/hangar_deck';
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

/**
 * The hangar deck (src/data/maps/hangar_deck.ts): every tile is the ship's own. The outer door and its hole on the back row,
 * the ship's side along the west, K-01 and K-02 a tile at a time, the loader, and crates for the rest.
 */
export function hangarTheme(): BoardTheme {
  const S = HANGAR_SITES;
  const SEGS = ['tail', 'mid', 'nose'] as const;
  return {
    surface: (x, y) => {
      const burnt = Math.hypot(x - S.scorch.x, y - S.scorch.y) + tileHash(x, y, 35) < S.scorch.r;
      const boat = S.boats.some((b) => {
        const [ex, ey] = b.along === 'x' ? [b.x + 2, b.y] : [b.x, b.y + 2];
        return x >= b.x - 1 && x <= ex + 1 && y >= b.y - 1 && y <= ey + 1;
      });
      if (burnt || (boat && tileHash(x, y, 36) > 0.25)) return 'deck_burnt';
      if ((S.rails as readonly number[]).includes(x)) return 'deck_rail';
      return x === 6 ? 'deck_walk' : 'deck_plate';
    },
    piece: (type, x, y, rot) => {
      if (type === 'destructible') return prop('hangar_gas', rot, alongOf(x, y));
      if (type === 'full') {
        if (y === S.hole.y) {
          if (x === S.hole.x0 - 1) return prop('hangar_cut_l', rot);
          if (x === S.hole.x1 + 1) return prop('hangar_cut_r', rot);
          return prop(
            x >= S.door.x0 ? 'hangar_door' : x % 4 === 2 ? 'hangar_wall_lamp' : 'hangar_wall',
            rot,
          );
        }
        if (x === 0) return prop(y % 4 === 2 ? 'hangar_wall_lamp' : 'hangar_wall', rot, true);
        if (x === S.loader.x && y === S.loader.y) return prop('loader', rot);
        for (const b of S.boats) {
          const i = b.along === 'x' ? x - b.x : y - b.y;
          if ((b.along === 'x' ? y !== b.y : x !== b.x) || i < 0 || i > 2) continue;
          const seg = SEGS[i] as (typeof SEGS)[number];
          return prop(seg === 'mid' ? `boat_mid${b.n}` : `boat_${seg}`, rot, b.along === 'y');
        }
        return prop('hangar_stack', rot, alongOf(x, y));
      }
      if (type === 'half') {
        if (x === S.loader.x - 1 && y === S.loader.y) return prop('loader_fork', rot);
        return prop(
          tileHash(x, y, 37) > 0.66 ? 'hangar_drums' : 'hangar_crate',
          rot,
          alongOf(x, y),
        );
      }
      return null;
    },
  };
}

/** How far from the hull the furrow and the wreck's cover reach (tiles). */
const SITE_REACH = 8;

/** The hull of a crash site: the full-cover tiles joined to its socket `wreck` (keys `y * 4096 + x`). */
function hullTiles(tiles: readonly (readonly TileType[])[], wreck: Pos): Set<number> {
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
  return hull;
}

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
  const hull = hullTiles(tiles, wreck);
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

/**
 * M4k: the pieces of a call from Eden, drawn by the screens like the ground war's (from the `calls` set, boardCall.ts).
 * `listening_core` stands on the Sabotage parcel's 2x2 socket: draw it at the socket's centre.
 *   hard_light       the twist's pylon, on its tile (`pois` id `hardlight1`); `spent` once it is broken
 *   call_pod         the lifeboat, on the crash-site parcel's `wreck` socket; `spent` with everyone out
 *   call_drone       the fallen recon drone; `spent` with its core pulled
 *   call_cache       the Precursor store, on the `terminal` socket; `spent` emptied
 *   listening_core   the new ear, in place of the pylon core on the `pylon` socket; `spent` after the charge
 *   call_carrier     one carrier of a supply column under its load; `spent` broken open
 *   call_console     the sleeping patrol's console, on the `terminal` socket; `spent` wiped
 *   walk_out         the edge a squad with no dropship leaves by, on the extraction area
 */
export type CallSprite =
  | 'hard_light'
  | 'call_pod'
  | 'call_drone'
  | 'call_cache'
  | 'listening_core'
  | 'call_carrier'
  | 'call_console'
  | 'walk_out';

/** Frames of the call pieces that pulse (~600 ms each; reduced motion keeps frame 0). */
export const CALL_SPRITE_FRAMES: Readonly<Partial<Record<CallSprite, number>>> = {
  hard_light: 2,
  call_pod: 2,
  call_drone: 2,
  call_cache: 2,
  listening_core: 2,
  call_console: 2,
};

/** The frame of a call's piece at camera rotation `rot`; `spent` once its part in the battle is done. */
export function callSprite(
  s: CallSprite,
  rot: Rotation,
  o: { spent?: boolean; frame?: number } = {},
): string {
  const n = CALL_SPRITE_FRAMES[s];
  const k =
    s === 'walk_out' ? s : o.spent ? `${s}_spent` : n ? `${s}${(((o.frame ?? 0) % n) + n) % n}` : s;
  return `p:${k}:${rot % 4}`;
}

/** The archetypes whose map changes some of its cover, and how many cover tiles nearest the focus change. */
const CALL_COVER: Readonly<
  Partial<Record<ArchetypeId, { half?: readonly string[]; full?: readonly string[] }>>
> = {
  supply_column: { half: ['call_carrier', 'call_carrier', 'call_carrier_spent'] },
  downed_drone: { half: ['call_drone0'] },
  storm_salvage: {
    half: ['call_salvage_b', 'call_salvage_b'],
    full: ['call_salvage', 'call_salvage'],
  },
};

/**
 * What a call lays over its biome's board. `focus` is the tile the call is about: the `wreck` socket for `pod_beacon`,
 * else where its first pod stands. Only looks change: every tile keeps its cover.
 *
 * - `pod_beacon`: the crash-site parcel with the ship's hull drawn as earth thrown up round a lifeboat, on scorched
 *   ground (draw `callSprite('call_pod')` on the socket, not the cockpit).
 * - `supply_column`, `downed_drone`, `storm_salvage`: the cover tiles nearest the focus become the carriers, the drone,
 *   the bared hull.
 * - the rest have their own sockets and need no cover changed: null.
 */
export function callSiteTheme(
  id: ArchetypeId,
  tiles: readonly (readonly TileType[])[],
  focus: Pos,
): BoardTheme | null {
  const key = (x: number, y: number): number => y * 4096 + x;
  if (id === 'pod_beacon') {
    const hull = hullTiles(tiles, focus);
    const near = (x: number, y: number, r: number): boolean =>
      [...hull].some(
        (k) => Math.max(Math.abs((k % 4096) - x), Math.abs(Math.floor(k / 4096) - y)) <= r,
      );
    return {
      surface: (x, y) =>
        (x === focus.x && y === focus.y) ||
        hull.has(key(x, y)) ||
        (near(x, y, 1) && tileHash(x, y, 31) > 0.35)
          ? 'scorch'
          : null,
      piece: (type, x, y, rot) => {
        if (type === 'full' && hull.has(key(x, y))) return prop('call_berm', rot, alongOf(x, y));
        if (type === 'half' && near(x, y, 3)) return prop('call_berm_low', rot, alongOf(x, y));
        return null;
      },
    };
  }
  const cover = CALL_COVER[id];
  if (!cover) return null;
  const pieces = new Map<number, string>();
  for (const type of ['half', 'full'] as const) {
    const names = cover[type] ?? [];
    const found: Pos[] = [];
    tiles.forEach((row, y) => row.forEach((t, x) => t === type && found.push({ x, y })));
    const d = (p: Pos): number => Math.abs(p.x - focus.x) + Math.abs(p.y - focus.y);
    found.sort((a, b) => d(a) - d(b) || a.y - b.y || a.x - b.x);
    names.forEach((n, i) => {
      const p = found[i];
      if (p) pieces.set(key(p.x, p.y), n);
    });
  }
  return {
    piece: (_type, x, y, rot) => {
      const k = pieces.get(key(x, y));
      return k ? prop(k, rot) : null;
    },
  };
}
