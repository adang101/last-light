import { Rng } from '../../src/shared/rng';
import type { Blueprint, PlacedSocket } from '../../src/shared/mapgen/types';

/**
 * A hand-built 56x56 blueprint: open ground with seeded wall blocks, a 4x3 landing zone in the south-west
 * corner, and a grid of 8x8 cells each holding a 3x3 `pod` socket. Every third cell also has a `poi`
 * socket (terminal / cache / landmark in turn). `opts` lets tests starve the blueprint of sockets.
 */
export function makeBlueprint(
  seed: number,
  opts: { difficulty?: number; poiTags?: readonly string[]; podSockets?: boolean } = {},
): Blueprint {
  const rng = new Rng(seed);
  const W = 56;
  const H = 56;
  const terrain: string[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => '.'));
  // Wall blocks (buildings) and loose cover, kept away from the landing pocket.
  for (let i = 0; i < 26; i++) {
    const w = rng.int(3, 8);
    const h = rng.int(3, 7);
    const x0 = rng.int(0, W - w - 1);
    const y0 = rng.int(0, H - h - 1);
    if (x0 < 12 && y0 > H - 14) continue;
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        const edge = y === y0 || y === y0 + h - 1 || x === x0 || x === x0 + w - 1;
        // Doorway in the middle of each side.
        const door =
          (x === x0 + (w >> 1) && (y === y0 || y === y0 + h - 1)) ||
          (y === y0 + (h >> 1) && (x === x0 || x === x0 + w - 1));
        (terrain[y] as string[])[x] = edge && !door ? 'F' : '.';
      }
  }
  for (let i = 0; i < 90; i++) {
    const x = rng.int(0, W - 1);
    const y = rng.int(0, H - 1);
    if (x < 10 && y > H - 12) continue;
    (terrain[y] as string[])[x] = rng.chance(50) ? 'h' : 'F';
  }
  // Clear the landing pocket and a lane out of it.
  const landingZone = [];
  for (let y = H - 6; y <= H - 4; y++) for (let x = 2; x <= 5; x++) landingZone.push({ x, y });
  for (let y = H - 9; y < H; y++) for (let x = 0; x < 12; x++) (terrain[y] as string[])[x] = '.';
  const sockets: PlacedSocket[] = [];
  const poiTags = opts.poiTags ?? ['terminal', 'cache', 'landmark'];
  let n = 0;
  for (let cy = 0; cy < 7; cy++) {
    for (let cx = 0; cx < 7; cx++) {
      const id = `c${cx}_${cy}`;
      if (opts.podSockets !== false)
        sockets.push({
          id: `${id}_pod`,
          kind: 'pod',
          x: cx * 8 + 2,
          y: cy * 8 + 2,
          w: 3,
          h: 3,
          tags: ['street'],
          parcelId: id,
        });
      if (n++ % 3 === 0 && poiTags.length > 0)
        sockets.push({
          id: `${id}_poi`,
          kind: 'poi',
          x: cx * 8 + 5,
          y: cy * 8 + 5,
          w: 2,
          h: 2,
          tags: [poiTags[((n / 3) % poiTags.length) | 0] as string],
          parcelId: id,
        });
    }
  }
  return {
    params: { seed, biome: 'test', missionType: 'hack_relay', difficulty: opts.difficulty ?? 1 },
    width: W,
    height: H,
    terrain,
    surfaces: terrain.map((r) => r.map(() => '.')),
    buildings: [],
    zones: [],
    parcels: [],
    sockets,
    landingZone,
    soldierSpawns: landingZone.slice(0, 4),
    pois: [],
    pods: [],
    mood: 'day',
    log: [],
  };
}
