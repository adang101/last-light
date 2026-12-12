/**
 * The street-level ground of the battlefield, built per chunk: asphalt, raised sidewalk, paved lot, dust
 * and turf as continuous textured surfaces (world-space UVs, so they run across chunk borders), curbs
 * where heights differ, lane markings, cracks, oil, puddles, drains, and low street furniture.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
  type Material,
} from 'three';
import type { TileType } from '../../../shared/battle';
import { KS, gameMats, kitDecor, type Decor } from '../kit/gameKit';
import { blotTexture, crackTexture, decalMaterial, wornTexture } from '../kit/decals';
import { CHUNK_MARGIN, roadAxis, tileHash, type ChunkRect, type Surface } from '../shared';

export const SLAB_DEPTH = 0.65;

/** Top height of each surface in model units (sidewalks sit on a kerb above the asphalt). */
const SURFACE_Y: Record<Surface, number> = {
  wall: 0.02,
  inner: 0.02,
  window: 0.02,
  road: 0,
  walk: 0.05,
  lot: 0.025,
  dust: 0.0,
  turf: 0.012,
  floor: 0.02,
};

/** Building walls and windows stand on the same plain floor as the interior. */
type GroundSurface = Exclude<Surface, 'wall' | 'inner' | 'window'>;
const floorOf = (s: Surface): GroundSurface =>
  s === 'wall' || s === 'inner' || s === 'window' ? 'floor' : s;

interface Bucket {
  pos: number[];
  nor: number[];
  uv: number[];
}
const bucket = (): Bucket => ({ pos: [], nor: [], uv: [] });

function tri(
  b: Bucket,
  a: Vector3,
  c: Vector3,
  d: Vector3,
  n: Vector3,
  uvs: [number, number][],
): void {
  const cross = new Vector3().subVectors(c, a).cross(new Vector3().subVectors(d, a));
  const flip = cross.dot(n) < 0;
  const order = flip ? [0, 2, 1] : [0, 1, 2];
  const pts = [a, c, d];
  for (const i of order) {
    const p = pts[i] as Vector3;
    b.pos.push(p.x, p.y, p.z);
    b.nor.push(n.x, n.y, n.z);
    b.uv.push((uvs[i] as [number, number])[0], (uvs[i] as [number, number])[1]);
  }
}

const M_PER = 1 / KS;

function topQuad(
  b: Bucket,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  tile: number,
): void {
  const n = new Vector3(0, 1, 0);
  const u = (x: number) => (x * M_PER) / tile;
  const v = (z: number) => (z * M_PER) / tile;
  const p0 = new Vector3(x0, y, z0);
  const p1 = new Vector3(x0, y, z1);
  const p2 = new Vector3(x1, y, z1);
  const p3 = new Vector3(x1, y, z0);
  tri(b, p0, p1, p2, n, [
    [u(x0), v(z0)],
    [u(x0), v(z1)],
    [u(x1), v(z1)],
  ]);
  tri(b, p0, p2, p3, n, [
    [u(x0), v(z0)],
    [u(x1), v(z1)],
    [u(x1), v(z0)],
  ]);
}

/** A vertical wall quad along an edge, facing `n` (horizontal), from y0 up to y1. */
function wallQuad(
  b: Bucket,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  y0: number,
  y1: number,
  n: Vector3,
  tile: number,
): void {
  const len = Math.hypot(bx - ax, bz - az);
  const u0 = ((ax + az) * M_PER) / tile;
  const u1 = u0 + (len * M_PER) / tile;
  const v0 = (y0 * M_PER) / tile;
  const v1 = (y1 * M_PER) / tile;
  const p0 = new Vector3(ax, y0, az);
  const p1 = new Vector3(bx, y0, bz);
  const p2 = new Vector3(bx, y1, bz);
  const p3 = new Vector3(ax, y1, az);
  tri(b, p0, p1, p2, n, [
    [u0, v0],
    [u1, v0],
    [u1, v1],
  ]);
  tri(b, p0, p2, p3, n, [
    [u0, v0],
    [u1, v1],
    [u0, v1],
  ]);
}

function toMesh(b: Bucket, mat: Material): Mesh | null {
  if (b.pos.length === 0) return null;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(b.pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(b.nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(b.uv), 2));
  const m = new Mesh(g, mat);
  m.receiveShadow = true;
  return m;
}

interface GroundMats {
  road: Material;
  walk: Material;
  lot: Material;
  dust: Material;
  turf: Material;
  floor: Material;
  curb: Material;
  side: Material;
}
let gm: GroundMats | null = null;
function groundMats(): GroundMats {
  if (gm) return gm;
  const m = gameMats();
  const dust = (m.concrete as MeshStandardMaterial).clone();
  dust.color.set(0x978b72);
  const floor = (m.concrete as MeshStandardMaterial).clone();
  floor.color.set(0x8c8678);
  floor.userData.tile = 2;
  const side = (m.concrete as MeshStandardMaterial).clone();
  side.color.set(0x8a8070);
  side.userData.tile = 4;
  const curb = (m.sidewalk as MeshStandardMaterial).clone();
  curb.color.set(0xd6d0c4);
  curb.userData.tile = 4;
  gm = {
    road: m.asphalt,
    walk: m.sidewalk,
    lot: m.concrete,
    dust,
    turf: m.grass,
    floor,
    curb,
    side,
  };
  return gm;
}
const tileOf = (m: Material): number => (m.userData.tile as number | undefined) ?? 3;

// ---------------------------------------------------------------------------------------------
// Decals
// ---------------------------------------------------------------------------------------------

interface Decals {
  white: Material;
  yellow: Material;
  oil: Material[];
  scorch: Material;
  dirt: Material[];
  puddle: Material;
  crack: Material[];
  crackLight: Material[];
  drain: Material;
  sand: Material;
}
let decals: Decals | null = null;
function decalSet(): Decals {
  if (decals) return decals;
  const worn = wornTexture();
  decals = {
    white: decalMaterial(worn, 0xcdcbc0, 0.92, 0.6),
    yellow: decalMaterial(worn, 0xb89c4c, 0.92, 0.6),
    oil: [1, 2, 3].map((i) => decalMaterial(blotTexture(i), 0x07080a, 0.5, 0.42)),
    scorch: decalMaterial(blotTexture(4), 0x050505, 0.8, 0.95),
    dirt: [5, 6].map((i) => decalMaterial(blotTexture(i), i === 5 ? 0x5a4a38 : 0x3d352c, 0.3, 1)),
    puddle: decalMaterial(blotTexture(7), 0x15191a, 0.88, 0.03, 0.2),
    crack: [1, 2, 3].map((i) => decalMaterial(crackTexture(i), 0x0b0b0c, 0.75, 1)),
    crackLight: [4, 5].map((i) => decalMaterial(crackTexture(i), 0x2a2724, 0.6, 1)),
    drain: decalMaterial(blotTexture(8), 0x050607, 0.9, 0.5),
    sand: decalMaterial(blotTexture(9), 0x8c8068, 0.45, 1),
  };
  return decals;
}

let mapBounds = { w: 0, h: 0 };

function flat(
  mat: Material,
  w: number,
  d: number,
  x: number,
  y: number,
  z: number,
  ry = 0,
  order = 3,
): Mesh {
  const m = new Mesh(new PlaneGeometry(w, d), mat);
  m.rotation.set(-Math.PI / 2, 0, ry);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  m.renderOrder = order;
  const hx = (Math.abs(Math.cos(ry)) * w + Math.abs(Math.sin(ry)) * d) / 2;
  const hz = (Math.abs(Math.sin(ry)) * w + Math.abs(Math.cos(ry)) * d) / 2;
  // Decals never hang over the edge of the map.
  if (
    x - hx < -0.02 ||
    z - hz < -0.02 ||
    x + hx > mapBounds.w + 0.02 ||
    z + hz > mapBounds.h + 0.02
  )
    m.visible = false;
  return m;
}

// ---------------------------------------------------------------------------------------------
// The chunk
// ---------------------------------------------------------------------------------------------

export interface GroundSource {
  tiles: readonly (readonly TileType[])[];
  surf: readonly (readonly Surface[])[];
  dims: { w: number; h: number };
}

/**
 * One chunk's ground: surfaces and curbs for tiles [x0,x1) x [y0,y1), the strata walls on outer map
 * edges, and (for tiles near the chunk) markings, decals and street furniture.
 */
export function buildGroundTiles(src: GroundSource, c: ChunkRect, grow = 0.03): Group {
  const { dims, surf, tiles } = src;
  mapBounds = { w: dims.w, h: dims.h };
  const g = new Group();
  const mats = groundMats();
  const bk: Record<GroundSurface | 'curb' | 'side', Bucket> = {
    floor: bucket(),
    road: bucket(),
    walk: bucket(),
    lot: bucket(),
    dust: bucket(),
    turf: bucket(),
    curb: bucket(),
    side: bucket(),
  };
  const sAt = (x: number, y: number): Surface | null =>
    x < 0 || y < 0 || x >= dims.w || y >= dims.h
      ? null
      : ((surf[y] as readonly Surface[])[x] ?? null);
  const tAt = (x: number, y: number): TileType | null =>
    x < 0 || y < 0 || x >= dims.w || y >= dims.h
      ? null
      : ((tiles[y] as readonly TileType[])[x] ?? null);
  const up = new Vector3(0, 1, 0);
  for (let y = c.y0; y < c.y1; y++)
    for (let x = c.x0; x < c.x1; x++) {
      const s = floorOf(sAt(x, y) as Surface);
      const y0 = SURFACE_Y[s];
      const gx0 = x === 0 || x === c.x0 ? x - (x === 0 ? 0 : grow) : x;
      const gz0 = y === 0 || y === c.y0 ? y - (y === 0 ? 0 : grow) : y;
      const gx1 = x === c.x1 - 1 ? x + 1 + (x + 1 >= dims.w ? 0 : grow) : x + 1;
      const gz1 = y === c.y1 - 1 ? y + 1 + (y + 1 >= dims.h ? 0 : grow) : y + 1;
      topQuad(bk[s], gx0, gz0, gx1, gz1, y0, tileOf(mats[s]));
      // Kerbs and steps wherever this tile stands higher than a neighbour.
      const nb: [number, number, number, number, number, number, Vector3][] = [
        [1, 0, x + 1, y, x + 1, y + 1, new Vector3(1, 0, 0)],
        [-1, 0, x, y + 1, x, y, new Vector3(-1, 0, 0)],
        [0, 1, x + 1, y + 1, x, y + 1, new Vector3(0, 0, 1)],
        [0, -1, x, y, x + 1, y, new Vector3(0, 0, -1)],
      ];
      for (const [dx, dy, ax, az, bx, bz, n] of nb) {
        const ns0 = sAt(x + dx, y + dy);
        if (!ns0) continue;
        const ns = floorOf(ns0);
        const dh = y0 - SURFACE_Y[ns];
        if (dh > 0.004) wallQuad(bk.curb, ax, az, bx, bz, SURFACE_Y[ns], y0, n, tileOf(mats.curb));
      }
    }
  // Strata walls on the map's outer edges only, from just above the top surface down SLAB_DEPTH.
  const top = 0.05;
  const bot = -SLAB_DEPTH;
  const sideT = tileOf(mats.side);
  if (c.y1 >= dims.h)
    wallQuad(bk.side, c.x0, dims.h, c.x1, dims.h, bot, top, new Vector3(0, 0, 1), sideT);
  if (c.x1 >= dims.w)
    wallQuad(bk.side, dims.w, c.y1, dims.w, c.y0, bot, top, new Vector3(1, 0, 0), sideT);
  if (c.y0 === 0) wallQuad(bk.side, c.x1, 0, c.x0, 0, bot, top, new Vector3(0, 0, -1), sideT);
  if (c.x0 === 0) wallQuad(bk.side, 0, c.y0, 0, c.y1, bot, top, new Vector3(-1, 0, 0), sideT);
  void up;
  for (const k of ['road', 'walk', 'lot', 'dust', 'turf', 'floor', 'curb', 'side'] as const) {
    const m = toMesh(bk[k], (mats as unknown as Record<string, Material>)[k] as Material);
    if (m) g.add(m);
  }

  // ---- dressing: only for tiles whose images matter to this chunk (itself plus a one-tile ring)
  const decor = new Group();
  const marks = new Group();
  const D = decalSet();
  for (let y = c.y0 - 1; y < c.y1 + 1; y++)
    for (let x = c.x0 - 1; x < c.x1 + 1; x++) {
      const s = sAt(x, y);
      const t = tAt(x, y);
      if (!s || !t) continue;
      const h = (k: number) => tileHash(x, y, k);
      const cx = x + 0.5;
      const cz = y + 0.5;
      const sy = SURFACE_Y[s];
      if (s === 'road') {
        const axis = roadAxis(surf, x, y);
        const isR = (xx: number, yy: number) => sAt(xx, yy) === 'road';
        // Edge lines against kerbs, centre dashes on two-lane streets, zebra at crossings.
        const edge = (dx: number, dz: number) => {
          if (isR(x + dx, y + dz) || !sAt(x + dx, y + dz)) return;
          const horizontal = dx === 0;
          const len = 1.0;
          const px = cx + dx * 0.42;
          const pz = cz + dz * 0.42;
          marks.add(
            flat(
              D.white,
              horizontal ? len : 0.07,
              horizontal ? 0.07 : len,
              px,
              sy + 0.004,
              pz,
              0,
              4,
            ),
          );
        };
        edge(0, -1);
        edge(0, 1);
        edge(-1, 0);
        edge(1, 0);
        const dash = (alongX: boolean, px: number, pz: number) => {
          for (let i = 0; i < 2; i++) {
            const o = -0.25 + i * 0.5;
            marks.add(
              flat(
                D.yellow,
                alongX ? 0.3 : 0.06,
                alongX ? 0.06 : 0.3,
                px + (alongX ? o : 0),
                sy + 0.004,
                pz + (alongX ? 0 : o),
                0,
                4,
              ),
            );
          }
        };
        if (axis === 'h' && isR(x, y + 1) && !isR(x, y - 1)) dash(true, cx, y + 1);
        if (axis === 'v' && isR(x + 1, y) && !isR(x - 1, y)) dash(false, x + 1, cz);
        const crossing =
          (axis === 'h' &&
            (roadAxis(surf, x + 1, y) === 'v' && isR(x + 1, y) && !isR(x + 1, y - 1) ? 1 : 0)) ||
          (axis === 'v' && (roadAxis(surf, x, y + 1) === 'h' && isR(x, y + 1) ? 1 : 0));
        if (crossing) {
          for (let i = 0; i < 5; i++) {
            const o = -0.36 + i * 0.18;
            if (axis === 'h')
              marks.add(flat(D.white, 0.26, 0.1, cx + 0.3, sy + 0.005, cz + o, 0, 4));
            else marks.add(flat(D.white, 0.1, 0.26, cx + o, sy + 0.005, cz + 0.3, 0, 4));
          }
        }
        if (h(11) < 0.1) {
          marks.add(
            flat(
              D.oil[Math.floor(h(12) * 3)] as Material,
              0.7 + h(13) * 0.5,
              0.5 + h(14) * 0.4,
              cx + (h(15) - 0.5) * 0.4,
              sy + 0.007,
              cz + (h(16) - 0.5) * 0.4,
              h(17) * 6,
              3,
            ),
          );
        }
        if (h(18) < 0.07)
          marks.add(
            flat(
              D.puddle,
              0.9,
              0.55,
              cx + (h(19) - 0.5) * 0.3,
              sy + 0.008,
              cz + (h(20) - 0.5) * 0.3,
              h(21) * 6,
              3,
            ),
          );
        if (h(22) < 0.05) {
          const mh = new Mesh(new PlaneGeometry(0.34, 0.34), D.drain);
          mh.rotation.set(-Math.PI / 2, 0, 0);
          mh.position.set(cx + 0.2, sy + 0.008, cz - 0.15);
          marks.add(mh);
        }
      }
      if (s !== 'turf' && h(30) < (s === 'road' ? 0.32 : 0.42)) {
        const ci = Math.floor(h(31) * 3);
        const mat = (s === 'road' ? D.crackLight : D.crack)[
          ci % (s === 'road' ? 2 : 3)
        ] as Material;
        marks.add(
          flat(
            mat,
            0.9,
            0.9,
            cx + (h(32) - 0.5) * 0.2,
            sy + 0.006,
            cz + (h(33) - 0.5) * 0.2,
            Math.floor(h(34) * 4) * (Math.PI / 2),
            2,
          ),
        );
      }
      if (s === 'dust' && h(48) < 0.7)
        marks.add(
          flat(
            D.sand,
            1.6 + h(49) * 0.8,
            1.3 + h(50) * 0.8,
            cx + (h(51) - 0.5) * 0.6,
            sy + 0.005,
            cz + (h(52) - 0.5) * 0.6,
            h(53) * 6,
            2,
          ),
        );
      if (s !== 'road' && s !== 'turf' && h(40) < 0.22)
        marks.add(
          flat(
            D.dirt[Math.floor(h(41) * 2)] as Material,
            1.1 + h(42) * 0.8,
            0.8 + h(43) * 0.7,
            cx + (h(44) - 0.5) * 0.5,
            sy + 0.007,
            cz + (h(45) - 0.5) * 0.5,
            h(46) * 6,
            3,
          ),
        );
      if (t === 'hazard') marks.add(flat(D.scorch, 1.6, 1.4, cx, sy + 0.009, cz, h(47) * 6, 3));
      // Street furniture and clutter: only on plain open tiles, pushed toward an edge so it never fills the tile.
      if (t !== 'open' || x < c.x0 - 1 || x >= c.x1 + 1) continue;
      const pick = h(60);
      let kind: Decor | null = null;
      const nearRoad = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dz]) => sAt(x + (dx as number), y + (dz as number)) === 'road');
      if (s === 'walk') {
        if (pick < 0.06) kind = 'hydrant';
        else if (pick < 0.12) kind = 'trash';
        else if (pick < 0.16 && nearRoad) kind = 'bollards';
        else if (pick < 0.2) kind = 'bench';
        else if (pick < 0.27) kind = 'planter';
      } else if (s === 'lot') {
        if (pick < 0.07) kind = 'crate';
        else if (pick < 0.15) kind = 'debris';
        else if (pick < 0.2) kind = 'bush';
        else if (pick < 0.26) kind = 'alien';
      } else if (s === 'dust') {
        if (pick < 0.1) kind = 'debris';
        else if (pick < 0.2) kind = 'alien';
        else if (pick < 0.27) kind = 'bush';
      } else if (s === 'turf') {
        if (pick < 0.22) kind = 'alien';
        else if (pick < 0.38) kind = 'bush';
      } else if (pick < 0.03) kind = 'debris';
      if (!kind) continue;
      const d = kitDecor(kind, Math.floor(h(61) * 1000), nearRoad);
      const edgeX = (h(62) < 0.5 ? -1 : 1) * 0.28;
      const edgeZ = (h(63) < 0.5 ? -1 : 1) * 0.28;
      d.position.set(cx + edgeX * (h(64) < 0.5 ? 1 : 0.2), sy, cz + edgeZ);
      d.rotation.y = Math.floor(h(65) * 4) * (Math.PI / 2) + (h(66) - 0.5) * 0.3;
      decor.add(d);
    }
  g.add(marks, decor);
  void CHUNK_MARGIN;
  return g;
}
