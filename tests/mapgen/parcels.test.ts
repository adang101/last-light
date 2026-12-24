import { describe, expect, it, vi } from 'vitest';
import { PARCELS, PLOTS } from '../../src/data/mapgen';
import { orientations, transformParcel, walkDistances } from '../../src/shared/mapgen/blueprint';
import type { Blueprint, ParcelDef, Side } from '../../src/shared/mapgen/types';

/** Seed sweeps: well over the 5 s default on slow CI runners. */
vi.setConfig({ testTimeout: 60_000 });

const SIZES = new Set(['8x8', '8x16', '16x8', '16x16']);
const POI_TAGS = new Set([
  'terminal',
  'cache',
  'captive',
  'pylon',
  'vehicle',
  'defend',
  'extraction',
  'landmark',
  'wreck',
  'survivor',
]);
const SOLID = new Set(['h', 'F', 'D']);

function walkable(rows: readonly string[], x: number, y: number): boolean {
  const ch = rows[y]?.[x];
  return ch !== undefined && !SOLID.has(ch);
}

/** Sides that have at least one walkable edge tile. */
function derivedEntrances(rows: readonly string[]): Side[] {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const out: Side[] = [];
  if ([...Array(w).keys()].some((x) => walkable(rows, x, 0))) out.push('n');
  if ([...Array(h).keys()].some((y) => walkable(rows, w - 1, y))) out.push('e');
  if ([...Array(w).keys()].some((x) => walkable(rows, x, h - 1))) out.push('s');
  if ([...Array(h).keys()].some((y) => walkable(rows, 0, y))) out.push('w');
  return out;
}

const sortSides = (s: readonly Side[]) => [...s].sort().join('');

/** Walkable tiles of the parcel not reachable from the walkable tiles on the given sides (all sides if omitted). */
function sealedTiles(
  rows: readonly string[],
  sides: readonly Side[] = ['n', 'e', 's', 'w'],
): number {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const bp = { width: w, height: h, terrain: rows.map((r) => [...r]) } as unknown as Blueprint;
  const starts = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const onSide =
        (sides.includes('n') && y === 0) ||
        (sides.includes('s') && y === h - 1) ||
        (sides.includes('w') && x === 0) ||
        (sides.includes('e') && x === w - 1);
      if (onSide && walkable(rows, x, y)) starts.push({ x, y });
    }
  const dist = walkDistances(bp, starts);
  let sealed = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (walkable(rows, x, y) && dist[y * w + x] === -1) sealed++;
  return sealed;
}

function checkParcel(
  def: ParcelDef,
  rows: readonly string[],
  v: ReturnType<typeof transformParcel>,
) {
  const w = rows[0]?.length ?? 0;
  const h = rows.length;
  const where = `${def.id}`;
  expect(
    rows.every((r) => r.length === w),
    `${where} rows rectangular`,
  ).toBe(true);
  expect(v.w).toBe(w);
  expect(v.h).toBe(h);
  for (const s of v.sockets) {
    expect(
      s.x >= 0 && s.y >= 0 && s.x + s.w <= w && s.y + s.h <= h,
      `${where} socket in bounds`,
    ).toBe(true);
    if (s.kind === 'poi' || s.kind === 'pod' || s.kind === 'lz')
      for (let y = s.y; y < s.y + s.h; y++)
        for (let x = s.x; x < s.x + s.w; x++)
          expect(walkable(rows, x, y), `${where} ${s.kind} socket tile ${x},${y} walkable`).toBe(
            true,
          );
  }
  for (const b of v.buildings) {
    expect(
      b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h,
      `${where} building in bounds`,
    ).toBe(true);
    let doors = 0;
    for (let y = b.y; y < b.y + b.h; y++)
      for (let x = b.x; x < b.x + b.w; x++) {
        const edge = x === b.x || y === b.y || x === b.x + b.w - 1 || y === b.y + b.h - 1;
        const corner = (x === b.x || x === b.x + b.w - 1) && (y === b.y || y === b.y + b.h - 1);
        if (!edge) continue;
        if (corner) expect(rows[y]?.[x], `${where} building corner ${x},${y}`).toBe('F');
        if (walkable(rows, x, y)) doors++;
      }
    expect(doors, `${where} building has a doorway`).toBeGreaterThan(0);
  }
  expect(sortSides(v.entrances), `${where} entrances match the rows`).toBe(
    sortSides(derivedEntrances(rows)),
  );
}

describe('parcel library', () => {
  it('has a healthy size and spread', () => {
    expect(PARCELS.length).toBeGreaterThanOrEqual(25);
    expect(PARCELS.length).toBeLessThanOrEqual(150);
    expect(new Set(PARCELS.map((p) => p.id)).size).toBe(PARCELS.length);
    for (const size of SIZES)
      expect(
        PARCELS.filter((p) => `${p.rows[0]?.length}x${p.rows.length}` === size).length,
        size,
      ).toBeGreaterThanOrEqual(3);
    const kinds = new Set(PARCELS.map((p) => p.kind));
    for (const k of ['building', 'yard', 'plaza', 'carpark', 'ruin', 'graveyard', 'park', 'lz'])
      expect(kinds.has(k as never), k).toBe(true);
    // Every POI tag the missions will ask for is available somewhere.
    const tags = new Set(
      PARCELS.flatMap((p) => p.sockets.filter((s) => s.kind === 'poi').map((s) => s.tags[0])),
    );
    for (const t of ['terminal', 'cache', 'captive', 'pylon', 'defend', 'extraction', 'landmark'])
      expect(tags.has(t), t).toBe(true);
  });

  for (const def of PARCELS) {
    it(`${def.id}: stamp is well formed`, () => {
      const w = def.rows[0]?.length ?? 0;
      expect(SIZES.has(`${w}x${def.rows.length}`), `size ${w}x${def.rows.length}`).toBe(true);
      for (const row of def.rows) expect(row).toMatch(/^[.hF^~D]+$/);
      for (const row of def.surfaces ?? []) expect(row).toMatch(/^[.=pdgrfx]+$/);
      if (def.surfaces) {
        expect(def.surfaces.length).toBe(def.rows.length);
        expect(def.surfaces.every((r) => r.length === w)).toBe(true);
      }
      for (const s of def.sockets) {
        if (s.kind === 'poi') expect(POI_TAGS.has(s.tags[0] ?? '')).toBe(true);
        if (s.kind === 'lz') expect(s.w * s.h).toBeGreaterThanOrEqual(12);
      }
      if (def.kind === 'lz') expect(def.sockets.filter((s) => s.kind === 'lz')).toHaveLength(1);
      expect(sealedTiles(def.rows), 'walkable tiles cut off from every edge').toBe(0);
      expect(def.entrances.length).toBeGreaterThan(0);
      // Any single entrance must give access to the whole parcel (a road may only touch one of them).
      for (const side of def.entrances)
        expect(
          sealedTiles(def.rows, [side]),
          `walkable tiles not reachable from entrance ${side}`,
        ).toBe(0);
      checkParcel(def, def.rows, transformParcel(def, 0, false));
    });

    it(`${def.id}: all orientations stay consistent`, () => {
      for (const [r, m] of orientations(def)) {
        const v = transformParcel(def, r, m);
        const swapped = r % 2 === 1;
        expect(v.w).toBe(swapped ? def.rows.length : (def.rows[0]?.length ?? 0));
        checkParcel(def, v.rows, v);
        expect(sealedTiles(v.rows)).toBe(0);
        if (v.surfaces) expect(v.surfaces.length).toBe(v.h);
      }
      // Four quarter turns, or two mirrors, give the original back.
      const full = transformParcel(def, 0, false);
      let cur = full;
      for (let i = 0; i < 4; i++)
        cur = transformParcel(
          {
            ...def,
            ...cur,
            rows: cur.rows,
            sockets: cur.sockets,
            entrances: cur.entrances,
            buildings: cur.buildings,
          },
          1,
          false,
        );
      expect(cur.rows).toEqual(full.rows);
      expect(cur.sockets).toEqual(full.sockets);
      expect(cur.entrances).toEqual(full.entrances);
      const mm = transformParcel({ ...def, ...transformParcel(def, 0, true) }, 0, true);
      expect(mm.rows).toEqual(full.rows);
      expect(mm.sockets).toEqual(full.sockets);
    });
  }
});

describe('biome parcel sets', () => {
  const count = (b: string) =>
    PARCELS.filter((p) => p.biomes.includes(b as never) && p.id !== '').length;
  // The Glass Flats bakes its ring-wall pieces once per side (north/east/south/west), so its set is larger.
  it.each([
    ['canyon', 36],
    ['farmland', 32],
    ['vael_site', 56],
  ])('%s has 16-%i parcels of its own', (b, max) => {
    expect(count(b)).toBeGreaterThanOrEqual(16);
    expect(count(b)).toBeLessThanOrEqual(max);
  });
  it('open-air parcels keep loose cover (h) to at most 40% of their tiles', () => {
    for (const def of PARCELS) {
      if (def.kind === 'building' || def.kind === 'lz') continue;
      const all = def.rows.join('');
      const loose = all.replace(/[^h]/g, '').length;
      expect(loose / all.length, `${def.id} loose cover share`).toBeLessThanOrEqual(0.4);
    }
  });
});

describe('plots', () => {
  it('there are at least two plots at 56x56', () => {
    expect(PLOTS.length).toBeGreaterThanOrEqual(2);
    for (const p of PLOTS) expect([p.width, p.height]).toEqual([56, 56]);
  });
});
