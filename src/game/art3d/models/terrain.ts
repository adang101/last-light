/** Ground, platforms, hazards and ground clutter for the board. */
import {
  BoxGeometry,
  BufferAttribute,
  Color,
  ConeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  type Texture,
} from 'three';
import type { TileType } from '../../../shared/battle';
import { LEVEL_H } from '../camera';
import { groundTextures, hexTexture, type MaterialLib } from '../materials';
import { at, box, mesh, rock, sphere, torus, tube } from './prims';
import { tileHash } from './props';

export const SLAB_DEPTH = 0.65;

const GROUND_REPEAT = 3.4;
const groundCache = new WeakMap<object, ReturnType<typeof groundTextures>>();

/**
 * One chunk of the terrain slab: the top surface for tiles [x0,x1) x [y0,y1) with UVs taken from
 * whole-map coordinates (so the rock texture is continuous across chunks), plus strata walls only
 * on the edges that are the edge of the map. `grow` overlaps interior edges by a hair to hide seams.
 */
export function buildGroundChunk(
  dims: { w: number; h: number },
  c: { x0: number; y0: number; x1: number; y1: number },
  lib: MaterialLib,
  texSize = 256,
  grow = 0.04,
): Group {
  const g = new Group();
  let t = groundCache.get(lib);
  if (!t) {
    t = groundTextures(texSize, 11);
    for (const tx of [t.map, t.bump, t.rough] as Texture[]) tx.wrapS = tx.wrapT = RepeatWrapping;
    groundCache.set(lib, t);
  }
  const gx0 = c.x0 === 0 ? 0 : c.x0 - grow;
  const gz0 = c.y0 === 0 ? 0 : c.y0 - grow;
  const gx1 = c.x1 >= dims.w ? dims.w : c.x1 + grow;
  const gz1 = c.y1 >= dims.h ? dims.h : c.y1 + grow;
  const geo = new PlaneGeometry(gx1 - gx0, gz1 - gz0, 1, 1);
  const pos = geo.attributes.position as BufferAttribute;
  const uv = geo.attributes.uv as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const wx = (gx0 + gx1) / 2 + pos.getX(i);
    const wz = (gz0 + gz1) / 2 - pos.getY(i);
    uv.setXY(i, wx / GROUND_REPEAT, (dims.h - wz) / GROUND_REPEAT);
  }
  const top = new Mesh(
    geo,
    new MeshStandardMaterial({
      map: t.map,
      bumpMap: t.bump,
      bumpScale: 5,
      roughnessMap: t.rough,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.45,
    }),
  );
  top.rotation.x = -Math.PI / 2;
  top.position.set((gx0 + gx1) / 2, 0, (gz0 + gz1) / 2);
  top.receiveShadow = true;
  g.add(top);
  const side = new MeshStandardMaterial({
    color: 0x5a3322,
    roughness: 1,
    metalness: 0,
    map: t.map,
    bumpMap: t.bump,
    bumpScale: 4,
  });
  // Walls on the map's outer edges only (facing outward), hanging SLAB_DEPTH below the surface.
  const wall = (len: number, cx: number, cz: number, ry: number, u0: number): void => {
    const wg = new PlaneGeometry(len, SLAB_DEPTH);
    const wuv = wg.attributes.uv as BufferAttribute;
    for (let i = 0; i < wuv.count; i++)
      wuv.setXY(i, u0 + wuv.getX(i) * (len / GROUND_REPEAT), wuv.getY(i) * 0.2);
    const m = new Mesh(wg, side);
    m.position.set(cx, -SLAB_DEPTH / 2 - 0.004, cz);
    m.rotation.y = ry;
    m.receiveShadow = true;
    g.add(m);
  };
  if (c.y1 >= dims.h) wall(gx1 - gx0, (gx0 + gx1) / 2, dims.h, 0, gx0 / GROUND_REPEAT); // south, faces +z
  if (c.x1 >= dims.w) wall(gz1 - gz0, dims.w, (gz0 + gz1) / 2, Math.PI / 2, gz0 / GROUND_REPEAT); // east, faces +x
  if (c.y0 === 0) wall(gx1 - gx0, (gx0 + gx1) / 2, 0, Math.PI, gx0 / GROUND_REPEAT); // north
  if (c.x0 === 0) wall(gz1 - gz0, 0, (gz0 + gz1) / 2, -Math.PI / 2, gz0 / GROUND_REPEAT); // west
  return g;
}

/** The terrain slab (top surface rock and ash with relief, strata sides) for a w x h grid. */
export function buildGround(w: number, h: number, lib: MaterialLib, texSize = 512): Group {
  const g = new Group();
  const t = groundTextures(texSize, 11);
  for (const tx of [t.map, t.bump, t.rough] as Texture[]) {
    tx.wrapS = tx.wrapT = RepeatWrapping;
    tx.repeat.set(w / 3.4, h / 3.4);
  }
  const top = new Mesh(
    new PlaneGeometry(w, h),
    new MeshStandardMaterial({
      map: t.map,
      bumpMap: t.bump,
      bumpScale: 5,
      roughnessMap: t.rough,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.55,
    }),
  );
  top.rotation.x = -Math.PI / 2;
  top.position.set(w / 2, 0, h / 2);
  top.receiveShadow = true;
  g.add(top);
  const side = new MeshStandardMaterial({
    color: 0x5a3322,
    roughness: 1,
    metalness: 0,
    map: t.map,
    bumpMap: t.bump,
    bumpScale: 4,
  });
  const slab = new Mesh(new BoxGeometry(w, SLAB_DEPTH, h), side);
  slab.position.set(w / 2, -SLAB_DEPTH / 2 - 0.004, h / 2);
  slab.receiveShadow = true;
  g.add(slab);
  void lib;
  return g;
}

/** Raised platform for high ground: a rocky footing under a poured concrete pad with a steel kerb. */
export function buildHighGround(m: MaterialLib): Group {
  const g = new Group();
  const H = 0.4 * LEVEL_H;
  const rock = box(1.0, H * 0.75, 1.0, 0.07, m.rock(), 4);
  rock.position.y = (H * 0.75) / 2;
  g.add(rock);
  const pad = box(0.94, H * 0.3, 0.94, 0.02, m.concrete());
  pad.position.y = H * 0.75 + (H * 0.3) / 2 - 0.01;
  g.add(pad);
  for (const s of [-1, 1]) {
    g.add(at(box(0.94, 0.03, 0.03, 0.004, m.blackMetal()), 0, H + 0.0, s * 0.455));
    g.add(at(box(0.03, 0.03, 0.88, 0.004, m.blackMetal()), s * 0.455, H + 0.0, 0));
  }
  return g;
}

/** Hazard tile: Vael energy field (glowing hex disc) or burning debris. */
export function buildHazard(m: MaterialLib, x: number, y: number): Group {
  const g = new Group();
  const fire = tileHash(x, y, 4) > 0.5;
  if (!fire) {
    // Vael energy field: a glowing teal hex grid over a dim cell floor, with a bright rim and light motes.
    hexTex ??= hexTexture();
    const base = new Mesh(
      new PlaneGeometry(0.98, 0.98),
      new MeshBasicMaterial({
        color: new Color(0.02, 0.28, 0.3),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    );
    base.material.userData.glow = true;
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.008;
    g.add(base);
    const disc = new Mesh(
      new PlaneGeometry(0.98, 0.98),
      new MeshBasicMaterial({
        map: hexTex,
        color: new Color(0.5, 2.6, 2.3),
        transparent: true,
        opacity: 1,
        depthWrite: false,
      }),
    );
    disc.material.userData.glow = true;
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.014;
    g.add(disc);
    const rim = new Mesh(
      new PlaneGeometry(1.0, 1.0),
      new MeshBasicMaterial({ color: new Color(0.3, 2.0, 1.8), wireframe: true }),
    );
    rim.material.userData.glow = true;
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.018;
    g.add(rim);
    g.add(at(box(0.98, 0.012, 0.03, 0.004, m.glow('vael_seam', 0x2fe0cc, 3.2)), 0, 0.02, 0.49));
    g.add(at(box(0.98, 0.012, 0.03, 0.004, m.glow('vael_seam', 0x2fe0cc, 3.2)), 0, 0.02, -0.49));
    g.add(at(box(0.03, 0.012, 0.98, 0.004, m.glow('vael_seam', 0x2fe0cc, 3.2)), 0.49, 0.02, 0));
    g.add(at(box(0.03, 0.012, 0.98, 0.004, m.glow('vael_seam', 0x2fe0cc, 3.2)), -0.49, 0.02, 0));
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.4;
      g.add(
        at(
          sphere(0.022, m.glow('vael_seam', 0x6ffff0, 4), 0.6, 2.6, 0.6),
          Math.cos(a) * 0.28,
          0.08 + (i % 3) * 0.05,
          Math.sin(a) * 0.28,
        ),
      );
    }
  } else {
    const flame = m.glow('fire', 0xff7a22, 2.6);
    const char = m.rustySteel();
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3;
      const c = box(0.22, 0.09 + tileHash(i, x, 1) * 0.1, 0.16, 0.02, char);
      c.position.set(Math.cos(a) * 0.22, 0.05, Math.sin(a) * 0.22);
      c.rotation.set(0.3, a, 0.2);
      g.add(c);
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.9 + 0.5;
      const f = mesh(new ConeGeometry(0.07 - i * 0.008, 0.28 + i * 0.05, 8), flame, false);
      f.position.set(Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12);
      g.add(f);
    }
    g.add(at(sphere(0.2, m.glow('ember', 0xff5a14, 1.6), 1.2, 0.12, 1.2), 0, 0.05, 0));
  }
  return g;
}
let hexTex: Texture | null = null;

/** Ground clutter for an open tile: deterministic rocks, glass shards, plants, debris. */
export function buildClutter(m: MaterialLib, x: number, y: number): Group {
  const g = new Group();
  const n = tileHash(x, y, 21);
  // Roughly a fifth of the tiles are left bare so the ground reads as ground, not as a prop field.
  if (tileHash(x, y, 99) < 0.2) return g;
  const place = (k: number) => ({
    px: (tileHash(x, y, 30 + k) - 0.5) * 0.8,
    pz: (tileHash(x, y, 50 + k) - 0.5) * 0.8,
    r: tileHash(x, y, 70 + k),
  });
  // Pebbles and small rocks.
  const rocks = n > 0.78 ? 2 : 1;
  for (let i = 0; i < rocks; i++) {
    const p = place(i);
    const s = 0.04 + p.r * 0.09;
    const r = rock(s, m.rock(), i + x * 3 + y * 7);
    r.scale.set(1, 0.6 + p.r * 0.4, 1.1);
    r.position.set(p.px, s * 0.4, p.pz);
    r.rotation.set(p.r * 5, p.r * 9, 0);
    r.castShadow = r.receiveShadow = true;
    g.add(r);
  }
  if (n > 0.8) {
    // A larger rock outcrop.
    const p = place(9);
    const s = 0.16 + p.r * 0.1;
    const r = rock(s, m.rock(), x + y * 5, 0);
    r.scale.set(1.1, 0.7, 0.9);
    r.position.set(p.px * 0.8, s * 0.5, p.pz * 0.8);
    r.rotation.y = p.r * 6;
    r.castShadow = r.receiveShadow = true;
    g.add(r);
  }
  if (n < 0.14) {
    // Black volcanic glass shards.
    const p = place(5);
    for (let i = 0; i < 3; i++) {
      const sh = new Mesh(new ConeGeometry(0.03, 0.12 + i * 0.05, 4), m.glassShard());
      sh.position.set(p.px + i * 0.04, 0.06, p.pz + (i % 2) * 0.05);
      sh.rotation.set((i - 1) * 0.3, i, 0.2);
      sh.castShadow = true;
      g.add(sh);
    }
  }
  if (n > 0.4 && n < 0.52) {
    // Sparse pale alien plants: matte grey-green stalks with pale pods.
    const p = place(11);
    const stalk = m.solid(0x8a967c, { rough: 0.9 });
    const pod = m.solid(0xd2dac4, { rough: 0.8 });
    for (let i = 0; i < 3; i++) {
      const bx = p.px + (i - 1) * 0.06;
      const bz = p.pz + (i % 2) * 0.05;
      const hgt = 0.12 + tileHash(i, x, 3) * 0.14;
      g.add(
        tube(
          [
            [bx, 0, bz],
            [bx + 0.02, hgt * 0.6, bz - 0.02],
            [bx + 0.05, hgt, bz],
          ],
          0.005,
          stalk,
          8,
        ),
      );
      g.add(at(sphere(0.022, pod), bx + 0.05, hgt + 0.01, bz));
    }
  }
  if (n > 0.58 && n < 0.64) {
    // Colony debris: a bent sheet of corrugated iron and a tyre.
    const p = place(13);
    const pl = box(0.22, 0.02, 0.16, 0.006, m.paint(0x6b6e60, { ribs: 6, seed: 17, streaks: 1 }));
    pl.position.set(p.px, 0.035, p.pz);
    pl.rotation.set(0.2, p.r * 6, 0.14);
    g.add(pl);
    g
      .add(at(torus(0.07, 0.03, m.rubber()), p.px + 0.22, 0.035, p.pz + 0.12))
      .children.at(-1)!.rotation.x = Math.PI / 2;
  }
  if (n > 0.64 && n < 0.7) {
    // Loose planks from a broken pallet.
    const p = place(15);
    const wood = m.wood(0x7e6644, 11);
    for (let i = 0; i < 3; i++) {
      const pl = box(0.26, 0.018, 0.06, 0.003, wood);
      pl.position.set(p.px + i * 0.03, 0.01 + i * 0.016, p.pz + i * 0.07);
      pl.rotation.y = p.r * 5 + i * 0.4;
      g.add(pl);
    }
  }
  return g;
}

/** Soft dark ambient-occlusion blob under a tile object. */
export function buildAoBlob(map: Texture, scale: number): Mesh {
  const mat = new MeshBasicMaterial({ map, transparent: true, opacity: 0.5, depthWrite: false });
  const mm = new Mesh(new PlaneGeometry(scale, scale), mat);
  mm.rotation.x = -Math.PI / 2;
  mm.position.y = 0.006;
  return mm;
}

export function tileKind(t: TileType): 'cover' | 'high' | 'hazard' | 'open' {
  if (t === 'half' || t === 'full' || t === 'destructible') return 'cover';
  if (t === 'high') return 'high';
  if (t === 'hazard') return 'hazard';
  return 'open';
}
