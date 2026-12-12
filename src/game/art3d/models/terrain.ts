/** Ground, platforms, hazards and ground clutter for the board. */
import {
  Color,
  ConeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  type Texture,
} from 'three';
import type { TileType } from '../../../shared/battle';
import { LEVEL_H } from '../camera';
import { hexTexture, type MaterialLib } from '../materials';
import { Builder, cyl } from '../kit/builder';
import { KS, gameMats } from '../kit/gameKit';
import { xform as M } from '../kit/xcomProps';
import { at, box, mesh, rock, sphere, torus, tube } from './prims';
import { tileHash } from './props';
import { biomeHighGround } from '../kit/biomeKit';
import type { ArtBiome } from '../shared';

export { SLAB_DEPTH, buildGroundTiles } from './ground';

/** Raised platform for high ground: a poured concrete plinth with a hazard-striped kerb and steel posts. */
export function buildHighGround(
  m: MaterialLib,
  biome: ArtBiome = 'outskirts',
  /** Which neighbours (1 = -y, 2 = +x, 4 = +y, 8 = -x) are also high ground: no cliff face or step between them. */
  mask = 0,
  x = 0,
  y = 0,
): Group {
  void m;
  const H = (0.4 * LEVEL_H) / KS;
  const themed = biomeHighGround(biome, mask, x, y, H + 0.04);
  if (themed) return themed;
  const k = gameMats();
  const b = new Builder();
  b.box(k.concrete, 1.55, H, 1.55, M(0, H / 2, 0), 0.03);
  b.box(k.sidewalk, 1.52, 0.08, 1.52, M(0, H + 0.0, 0), 0.02);
  for (let i = 0; i < 6; i++) {
    const c = i % 2 ? k.frame : k.yellowPaint;
    b.box(c, 0.25, 0.1, 0.03, M(-0.62 + i * 0.25, H + 0.04, 0.77), 0.002);
    b.box(c, 0.03, 0.1, 0.25, M(0.77, H + 0.04, -0.62 + i * 0.25), 0.002);
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.add(k.frame, cyl(0.04, 0.04, 0.5, 8), M(sx * 0.7, H + 0.3, sz * 0.7));
  const g = new Group();
  const inner = b.build();
  inner.scale.setScalar(KS);
  g.add(inner);
  return g;
}

/** Hazard tile: Vael energy field (glowing hex disc) or burning debris. */
export function buildHazard(
  m: MaterialLib,
  x: number,
  y: number,
  biome: ArtBiome = 'outskirts',
): Group {
  const g = new Group();
  if (biome === 'farmland') return buildDitch(x, y);
  // Vael ground carries Vael energy; the rest keep the energy/fire mix.
  const fire = biome === 'vael_site' ? false : tileHash(x, y, 4) > 0.5;
  const vael = biome === 'vael_site';
  // On a Vael site the pools are dim and inset so Vael units outshine them; elsewhere they stay bright.
  const gl = vael ? 0.28 : 1;
  const sz = vael ? 0.8 : 0.98;
  if (!fire) {
    // Vael energy field: a glowing teal hex grid over a dim cell floor, with a bright rim and light motes.
    hexTex ??= hexTexture();
    const base = new Mesh(
      new PlaneGeometry(sz + 0.1, sz + 0.1),
      new MeshBasicMaterial({
        color: vael ? new Color(0.01, 0.07, 0.07) : new Color(0.02, 0.28, 0.3),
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
      new PlaneGeometry(sz, sz),
      new MeshBasicMaterial({
        map: hexTex,
        color: new Color(0.5 * gl, 2.6 * gl, 2.3 * gl),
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
      new PlaneGeometry(sz + 0.02, sz + 0.02),
      new MeshBasicMaterial({ color: new Color(0.3 * gl, 2.0 * gl, 1.8 * gl), wireframe: true }),
    );
    rim.material.userData.glow = true;
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.018;
    g.add(rim);
    const hs = sz / 2;
    const seam = m.glow('vael_seam', 0x2fe0cc, vael ? 1.0 : 3.2);
    g.add(at(box(sz, 0.012, 0.03, 0.004, seam), 0, 0.02, hs));
    g.add(at(box(sz, 0.012, 0.03, 0.004, seam), 0, 0.02, -hs));
    g.add(at(box(0.03, 0.012, sz, 0.004, seam), hs, 0.02, 0));
    g.add(at(box(0.03, 0.012, sz, 0.004, seam), -hs, 0.02, 0));
    for (let i = 0; i < (vael ? 2 : 5); i++) {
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

let ditchMats: {
  water: MeshStandardMaterial;
  mud: MeshStandardMaterial;
  reed: MeshStandardMaterial;
} | null = null;

/** Farmland hazard: a muddy irrigation ditch. Low mud banks at the corners, a dark muted grey-green surface, reeds. */
function buildDitch(x: number, y: number): Group {
  ditchMats ??= {
    water: new MeshStandardMaterial({ color: 0x3e463a, roughness: 0.4, metalness: 0.05 }),
    mud: new MeshStandardMaterial({ color: 0x5a4f3f, roughness: 1, metalness: 0 }),
    reed: new MeshStandardMaterial({ color: 0x6b6f48, roughness: 0.95, metalness: 0 }),
  };
  const dm = ditchMats;
  const g = new Group();
  const water = new Mesh(new PlaneGeometry(1.0, 1.0), dm.water);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.012;
  water.receiveShadow = true;
  g.add(water);
  // Low mud humps along the edges; they are irregular, so a run of ditch tiles reads as one muddy channel.
  for (let i = 0; i < 3; i++) {
    const e = Math.floor(tileHash(i, x + y, 9) * 4);
    const t = (tileHash(i, y, 10) - 0.5) * 0.8;
    const hump = mesh(new SphereGeometry(0.5, 7, 4), dm.mud, false);
    hump.scale.set(0.3 + tileHash(i, x, 11) * 0.25, 0.07, 0.14);
    hump.position.set(
      e % 2 ? (e === 1 ? 0.47 : -0.47) : t,
      0.03,
      e % 2 ? t : e === 0 ? 0.47 : -0.47,
    );
    hump.rotation.y = e % 2 ? Math.PI / 2 : 0;
    g.add(hump);
  }
  for (let i = 0; i < 4; i++) {
    const a = tileHash(i, x, 5) * 6.28;
    const r = 0.28 + tileHash(i, y, 6) * 0.14;
    const h = 0.3 + tileHash(i, x + y, 7) * 0.22;
    const reed = mesh(new ConeGeometry(0.018, h, 4), dm.reed, false);
    reed.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    reed.rotation.set(Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15);
    g.add(reed);
  }
  return g;
}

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
    const stalk = m.solid(0x7e8472, { rough: 0.9 });
    const pod = m.solid(0xb4b8a6, { rough: 0.8 });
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
