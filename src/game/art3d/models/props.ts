/**
 * Cover and props. Every builder returns a Group on the ground (y = 0) centred on a 1x1 tile.
 * Heights follow iso.tileHeight via LEVEL_H: half cover ~0.5 level, full ~1 level.
 */
import { CylinderGeometry, Group, Mesh } from 'three';
import type { TileType } from '../../../shared/battle';
import { LEVEL_H } from '../camera';
import type { MaterialLib } from '../materials';
import { numberDecal, decalTexture, drawChevron } from '../materials';
import {
  at,
  box,
  crystal,
  cyl,
  edged,
  lathe,
  mesh,
  plate,
  sphere,
  tbox,
  torus,
  wedge,
} from './prims';
import { PlaneGeometry } from 'three';

export { tileHash, variantFor, VARIANTS } from '../shared';
import { tileHash } from '../shared';

function decalQuad(
  m: MaterialLib,
  name: string,
  tex: import('three').Texture,
  w: number,
  h: number,
): Mesh {
  return new Mesh(new PlaneGeometry(w, h), m.decal(name, tex));
}

/** Dark scorch mark and a few bits of debris on the ground around a cover piece. */
function grime(m: MaterialLib, g: Group, seed: number, r = 0.5): void {
  const tex = decalTexture(
    (c, w, h) => {
      const grad = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      grad.addColorStop(0, 'rgba(8,6,5,0.85)');
      grad.addColorStop(0.55, 'rgba(14,10,8,0.5)');
      grad.addColorStop(1, 'rgba(14,10,8,0)');
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);
    },
    64,
    64,
  );
  const sc = new Mesh(new PlaneGeometry(r * 2.1, r * 1.7), m.decal('scorch', tex));
  sc.rotation.x = -Math.PI / 2;
  sc.rotation.z = seed * 2.1;
  sc.position.set((tileHash(seed, 1, 2) - 0.5) * 0.2, 0.006, (tileHash(seed, 2, 3) - 0.5) * 0.2);
  g.add(sc);
  for (let i = 0; i < 3; i++) {
    const d = box(
      0.07 + tileHash(seed, i, 5) * 0.08,
      0.025,
      0.05 + tileHash(seed, i, 6) * 0.06,
      0.006,
      i % 2 ? m.rustySteel() : m.gunDark(),
    );
    d.position.set((tileHash(seed, i, 7) - 0.5) * 1.0, 0.014, (tileHash(seed, i, 8) - 0.5) * 1.0);
    d.rotation.set(0.15, tileHash(seed, i, 9) * 6, 0.1);
    g.add(d);
  }
}

/** Half-height barricade, sandbags or crate stack. */
function halfCover(m: MaterialLib, v: number, along: boolean): Group {
  const g = new Group();
  const H = 0.5 * LEVEL_H;
  if (v === 0) {
    // Jersey-style plate barrier, painted olive with a hazard-striped cap and a worn stencil.
    const body = plate(
      [
        [-0.27, 0],
        [0.27, 0],
        [0.2, 0.18 * H * 3],
        [0.12, H - 0.06],
        [0.12, H],
        [-0.12, H],
        [-0.12, H - 0.06],
        [-0.2, 0.18 * H * 3],
      ],
      0.9,
      0.025,
      m.oliveArmor(),
    );
    g.add(body);
    const cap = box(0.25, 0.05, 0.92, 0.014, m.hazard());
    cap.position.y = H + 0.0;
    g.add(cap);
    for (const s of [-1, 1]) {
      g.add(at(box(0.07, 0.09, 0.93, 0.02, m.gunDark()), s * 0.215, 0.05, 0));
      g.add(at(box(0.012, 0.12, 0.7, 0.004, m.blackMetal()), s * 0.115, H - 0.17, 0));
    }
    const num = decalQuad(m, 'barnum', numberDecal('14'), 0.34, 0.26);
    num.position.set(0.19, 0.22, 0.12);
    num.rotation.y = Math.PI / 2;
    num.rotation.x = -0.0;
    g.add(num);
    const chev = decalQuad(
      m,
      'barchev',
      decalTexture((c, w, h) => drawChevron(c, w / 2, h / 2, w * 0.36, 'rgba(216,212,194,0.9)')),
      0.2,
      0.2,
    );
    chev.position.set(-0.19, 0.2, -0.1);
    chev.rotation.y = -Math.PI / 2;
    g.add(chev);
    g.rotation.y = along ? 0 : Math.PI / 2;
  } else if (v === 1) {
    // Sandbag wall: three courses of bags.
    const mat = m.sandbag();
    for (let row = 0; row < 3; row++) {
      const n = row % 2 ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const w = 0.27;
        const b = box(w, 0.15, 0.34, 0.07, mat, 4);
        const t = tileHash(i, row, 3);
        b.position.set(
          (i - (n - 1) / 2) * 0.265 + (t - 0.5) * 0.02,
          0.07 + row * 0.13,
          (tileHash(i, row, 9) - 0.5) * 0.04,
        );
        b.rotation.set((t - 0.5) * 0.12, (t - 0.5) * 0.2, (tileHash(i, row, 5) - 0.5) * 0.1);
        b.scale.y = 0.95 + t * 0.15;
        g.add(b);
      }
    }
    g.rotation.y = along ? Math.PI / 2 : 0;
    // Dust-sand spill at the base.
    g.add(at(sphere(0.35, mat, 1.4, 0.06, 0.5), 0, 0.01, 0));
  } else {
    // Scrap-metal barricade: welded plates and sheet at angles, a bent girder, one ammo crate.
    const rust = m.rustySteel();
    const sheet = m.corrugated('scrap', 0x5a5048, 14);
    const pl = (
      w: number,
      h: number,
      x: number,
      z: number,
      ry: number,
      rz: number,
      mat = rust,
      d = 0.035,
    ) => {
      const p = edged(box(w, h, d, 0.01, mat));
      p.position.set(x, h / 2 + 0.02, z);
      p.rotation.set(0, ry, rz);
      g.add(p);
    };
    pl(0.5, 0.34, -0.2, 0.05, 0.15, 0.05, sheet);
    pl(0.42, 0.28, 0.17, -0.02, -0.25, -0.07, rust);
    pl(0.34, 0.4, 0.0, 0.16, 0.6, 0.1, m.gunDark());
    pl(0.3, 0.22, -0.3, -0.15, -0.5, 0.0, m.paint('olive'));
    const girder = edged(box(0.07, 0.07, 0.8, 0.012, m.gunmetal()));
    girder.position.set(0, 0.42, 0.0);
    girder.rotation.set(0, 1.2, 0.15);
    g.add(girder);
    g.add(edged(at(box(0.26, 0.2, 0.22, 0.014, m.oliveDark()), 0.25, 0.1, 0.22)));
    g.add(at(box(0.27, 0.04, 0.22, 0.004, m.hazard()), 0.25, 0.14, 0.22));
    g.add(at(wedge(0.18, 0.14, 0.2, rust), -0.28, 0.07, 0.25));
    g.rotation.y = along ? 0.1 : -0.12;
  }
  grime(m, g, v + 3, 0.55);
  return g;
}

/** Full-height cover: cargo container, ruined prefab wall, Vael monolith. */
function fullCover(m: MaterialLib, v: number, along: boolean): Group {
  const g = new Group();
  const H = LEVEL_H * 0.98;
  if (v === 0) {
    const c = box(0.5, H, 0.92, 0.02, m.corrugated('cargo', 0x3f5a68, 4));
    c.position.y = H / 2;
    g.add(c);
    // Corner posts, top rails, door bar and a hazard band.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        g.add(at(box(0.055, H + 0.02, 0.055, 0.012, m.gunDark()), sx * 0.255, H / 2, sz * 0.465));
    for (const sx of [-1, 1]) g.add(at(box(0.04, 0.05, 0.94, 0.01, m.gunDark()), sx * 0.255, H, 0));
    g.add(at(box(0.012, 0.55, 0.025, 0.004, m.blackMetal()), 0.255, H * 0.5, 0.0));
    g.add(at(box(0.4, 0.05, 0.02, 0.005, m.hazard()), 0, H * 0.18, 0.47));
    const id = decalQuad(m, 'cargoid', numberDecal('CDC-114'), 0.5, 0.18);
    id.position.set(0.256, H * 0.72, -0.15);
    id.rotation.y = Math.PI / 2;
    g.add(id);
    const chev = decalQuad(
      m,
      'cargochev',
      decalTexture((c, w, h) => drawChevron(c, w / 2, h / 2, w * 0.36, 'rgba(230,226,208,0.9)')),
      0.22,
      0.22,
    );
    chev.position.set(-0.256, H * 0.55, 0.15);
    chev.rotation.y = -Math.PI / 2;
    g.add(chev);
    // Dents: skewed wedge panels pushed into the flanks, and a buckled top corner.
    for (const [x, y, z, ry] of [
      [0.257, H * 0.35, 0.2, 0.0],
      [-0.257, H * 0.8, -0.25, Math.PI],
    ] as const) {
      const d = edged(wedge(0.14, 0.26, 0.2, m.rustySteel()));
      d.position.set(x, y, z);
      d.rotation.set(0.0, ry + Math.PI / 2, 0.0);
      g.add(d);
    }
    const bent = edged(wedge(0.4, 0.12, 0.25, m.gunDark()));
    bent.position.set(0, H + 0.04, 0.4);
    bent.rotation.set(0.1, 0, 0.12);
    g.add(bent);
    grime(m, g, 7, 0.6);
    g.rotation.y = along ? 0 : Math.PI / 2;
  } else if (v === 1) {
    // Burnt-out prefab wall chunks: two leaning panels with a broken, charred top edge.
    const panel = plate(
      [
        [-0.45, 0],
        [0.45, 0],
        [0.45, H * 0.8],
        [0.3, H * 0.97],
        [0.12, H * 0.82],
        [-0.05, H],
        [-0.2, H * 0.78],
        [-0.45, H * 0.9],
      ],
      0.14,
      0.015,
      m.rustySteel(),
    );
    g.add(panel);
    const frame = plate(
      [
        [-0.45, 0],
        [-0.36, 0],
        [-0.36, H * 0.86],
        [-0.45, H * 0.9],
      ],
      0.2,
      0.01,
      m.gunDark(),
    );
    g.add(frame);
    const side = plate(
      [
        [-0.3, 0],
        [0.3, 0],
        [0.3, H * 0.6],
        [0.0, H * 0.7],
        [-0.3, H * 0.52],
      ],
      0.12,
      0.012,
      m.corrugated('prefab', 0x6b5a48, 9),
    );
    side.position.set(0.12, 0, 0.26);
    side.rotation.y = 0.3;
    g.add(side);
    // Window opening and scorch.
    g.add(at(box(0.28, 0.3, 0.16, 0.01, m.blackGlass()), -0.08, H * 0.55, 0));
    g.add(at(box(0.3, 0.34, 0.17, 0.01, m.gunDark()), -0.08, H * 0.55, -0.001))
      .children.at(-1)!
      .scale.set(1, 1, 0.98);
    grime(m, g, 11, 0.6);
    g.rotation.y = along ? 0.05 : Math.PI / 2 + 0.05;
  } else {
    // Vael monolith: smooth tapered obelisk of dark glass with teal light seams.
    const mono = lathe(
      [
        [0.0, 0.0],
        [0.26, 0.0],
        [0.24, 0.12],
        [0.17, H * 0.6],
        [0.1, H * 1.0],
        [0.0, H * 1.13],
      ],
      m.monolith(),
      6,
    );
    mono.rotation.y = 0.5;
    g.add(edged(mono, 0.3));
    for (let i = 0; i < 3; i++) {
      const gs = edged(crystal(0.08, m.glassShard(), 0.5, 1.8, 0.5), 0.3);
      gs.position.set(0.28 * Math.cos(i * 2.2 + 1), 0.1, 0.28 * Math.sin(i * 2.2 + 1));
      gs.rotation.set(0.3 * (i - 1), i, 0.3);
      g.add(gs);
    }
    const glow = m.glow('vael_seam', 0x2fe0cc, 2.0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.5 + Math.PI / 6;
      const strip = mesh(new CylinderGeometry(0.006, 0.006, H * 0.7, 6), glow, false);
      const rBase = 0.2;
      strip.position.set(Math.cos(a) * rBase * 0.86, H * 0.38, Math.sin(a) * rBase * 0.86);
      strip.rotation.z = 0.0;
      g.add(strip);
    }
    for (const y of [0.2, 0.5, 0.78]) {
      const r = 0.255 - y * 0.15;
      g.add(at(torus(r * 0.86, 0.008, glow), 0, H * y, 0)).children.at(-1)!.rotation.x =
        Math.PI / 2;
    }
    g.add(at(crystal(0.06, glow, 1, 1.6, 1), 0, H * 1.2, 0));
    // Floating shards.
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1;
      const sh = edged(crystal(0.07, m.vaelShell('purple'), 0.45, 1.8, 0.45));
      sh.position.set(Math.cos(a) * 0.3, H * (0.35 + i * 0.22), Math.sin(a) * 0.3);
      sh.rotation.z = 0.3;
      g.add(sh);
    }
    g.add(at(tbox(0.3, 0.3, 0.64, 0.64, 0.06, m.monolith()), 0, 0.03, 0));
  }
  return g;
}

/** Destructible cover: explosive-fuel drums and a crate, marked with hazard bands. */
function destructible(m: MaterialLib, v: number): Group {
  const g = new Group();
  const drum = (x: number, z: number, h = 0.62) => {
    const d = cyl(0.16, 0.16, h, m.rustySteel(), 18);
    d.position.set(x, h / 2, z);
    g.add(d);
    g.add(at(cyl(0.165, 0.165, 0.05, m.hazard(), 18), x, h * 0.55, z));
    for (const y of [0.04, h - 0.04])
      g.add(at(torus(0.16, 0.012, m.gunDark()), x, y, z)).children.at(-1)!.rotation.x = Math.PI / 2;
    g.add(at(cyl(0.05, 0.05, 0.03, m.blackMetal(), 10), x + 0.05, h + 0.01, z - 0.04));
  };
  drum(-0.17, 0.12);
  drum(0.18, 0.17);
  drum(0.0, -0.2);
  const lie = cyl(0.15, 0.15, 0.5, m.rustySteel(), 18);
  lie.rotation.set(0, 0.4 + v * 0.5, Math.PI / 2);
  lie.position.set(0.0, 0.66 + 0.12, 0.0);
  g.add(lie);
  g.add(at(box(0.5, 0.06, 0.5, 0.012, m.gunDark()), 0, 0.64, 0.0));
  g.add(at(box(0.36, 0.2, 0.36, 0.02, m.oliveDark()), 0.0, 0.1, 0.0));
  return g;
}

export function buildCover(type: TileType, variant: number, m: MaterialLib, along: boolean): Group {
  if (type === 'half') return halfCover(m, variant, along);
  if (type === 'full') return fullCover(m, variant, along);
  return destructible(m, variant);
}
