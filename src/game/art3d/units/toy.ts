/**
 * Toy-figure kit shared by the squad and the Vael: clean bevelled blocks, flat colours, no textures.
 * A unit is 10 to 20 `blk`s hung on a few joints; poses set joint rotations and nothing else.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type V3 = [number, number, number];

const geos = new Map<string, THREE.BufferGeometry>();
const mats = new Map<string, THREE.MeshStandardMaterial>();

/** Flat painted material (roughness 0.6). `glow` adds a self-lit tint for visors, eyes and seams; `metal` for gun steel. */
export function toy(color: number, glow = 0, rough = 0.6, metal = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${glow}|${rough}|${metal}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: glow > 0 ? new THREE.Color(color).multiplyScalar(0.35) : color,
      roughness: rough,
      metalness: metal,
      emissive: glow > 0 ? color : 0x000000,
      emissiveIntensity: glow,
    });
    if (glow > 2) m.userData.glow = true;
    mats.set(key, m);
  }
  return m;
}

/** Soft-edged block (w x h x d, centred); the bevel is a small uniform fraction of its size. */
export function blockGeo(w: number, h: number, d: number, bevel = 0.035): THREE.BufferGeometry {
  const key = `${w}|${h}|${d}|${bevel}`;
  let g = geos.get(key);
  if (!g) {
    // bevel 0 gives a plain 12-triangle box for small fittings (pouches, buckles); bevelled boxes cost 108.
    const r = Math.min(bevel, Math.min(w, h, d) * 0.3);
    g = bevel <= 0 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, r);
    geos.set(key, g);
  }
  return g;
}

export function joint(parent: THREE.Object3D, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0]): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...p);
  g.rotation.order = 'YXZ';
  g.rotation.set(...r);
  parent.add(g);
  return g;
}

export function blk(
  parent: THREE.Object3D,
  size: V3,
  mat: THREE.Material,
  p: V3 = [0, 0, 0],
  r: V3 = [0, 0, 0],
  bevel = 0.035,
): THREE.Mesh {
  const m = new THREE.Mesh(blockGeo(size[0], size[1], size[2], bevel), mat);
  m.position.set(...p);
  m.rotation.order = 'YXZ';
  m.rotation.set(...r);
  m.castShadow = !mat.userData.glow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const flatGeos = new Map<string, THREE.BufferGeometry>();

function flat(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  n.computeVertexNormals();
  return n;
}

function place(m: THREE.Mesh, parent: THREE.Object3D, p: V3, r: V3): THREE.Mesh {
  m.position.set(...p);
  m.rotation.order = 'YXZ';
  m.rotation.set(...r);
  m.castShadow = !(m.material as THREE.Material).userData.glow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Flat-shaded tapered box (12 triangles, razor edges): `bot` and `top` are [w, d] of its lower and upper
 * faces, `shift` slides the top face [x, z] (a leaning or flared panel). For coat panels, plates, a snout.
 */
export function hull(
  parent: THREE.Object3D,
  bot: [number, number],
  top: [number, number],
  h: number,
  mat: THREE.Material,
  p: V3 = [0, 0, 0],
  r: V3 = [0, 0, 0],
  shift: [number, number] = [0, 0],
): THREE.Mesh {
  const key = `h|${bot}|${top}|${h}|${shift}`;
  let g = flatGeos.get(key);
  if (!g) {
    const y = h / 2;
    const v: number[][] = [
      [-bot[0] / 2, -y, -bot[1] / 2],
      [bot[0] / 2, -y, -bot[1] / 2],
      [bot[0] / 2, -y, bot[1] / 2],
      [-bot[0] / 2, -y, bot[1] / 2],
      [-top[0] / 2 + shift[0], y, -top[1] / 2 + shift[1]],
      [top[0] / 2 + shift[0], y, -top[1] / 2 + shift[1]],
      [top[0] / 2 + shift[0], y, top[1] / 2 + shift[1]],
      [-top[0] / 2 + shift[0], y, top[1] / 2 + shift[1]],
    ];
    const quads = [
      [3, 2, 1, 0],
      [4, 5, 6, 7],
      [3, 7, 6, 2],
      [1, 5, 4, 0],
      [2, 6, 5, 1],
      [0, 4, 7, 3],
    ];
    const pos: number[] = [];
    for (const q of quads) {
      for (const i of [q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!]) pos.push(...v[i]!);
    }
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    flatGeos.set(key, g);
  }
  return place(new THREE.Mesh(g, mat), parent, p, r);
}

/** Flat-shaded faceted cylinder / frustum along Y (helmet dome, lens, canister); `sz` stretches it along z. */
export function prism(
  parent: THREE.Object3D,
  rBot: number,
  rTop: number,
  h: number,
  segs: number,
  mat: THREE.Material,
  p: V3 = [0, 0, 0],
  r: V3 = [0, 0, 0],
  sz = 1,
): THREE.Mesh {
  const key = `p|${rBot}|${rTop}|${h}|${segs}|${sz}`;
  let g = flatGeos.get(key);
  if (!g) {
    const c = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1);
    c.rotateY(Math.PI / segs);
    c.scale(1, 1, sz);
    g = flat(c);
    flatGeos.set(key, g);
  }
  return place(new THREE.Mesh(g, mat), parent, p, r);
}

/** Faceted ring (a rim round a lens) facing +z, centred, `depth` thick. */
export function ring(
  parent: THREE.Object3D,
  rOut: number,
  rIn: number,
  depth: number,
  segs: number,
  mat: THREE.Material,
  p: V3 = [0, 0, 0],
): THREE.Mesh {
  const key = `r|${rOut}|${rIn}|${depth}|${segs}`;
  let g = flatGeos.get(key);
  if (!g) {
    const s = new THREE.Shape();
    for (let i = 0; i < segs; i++) {
      const a = ((i + 0.5) / segs) * Math.PI * 2;
      if (i === 0) s.moveTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
      else s.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
    }
    const hole = new THREE.Path();
    for (let i = 0; i < segs; i++) {
      const a = ((i + 0.5) / segs) * Math.PI * 2;
      if (i === 0) hole.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      else hole.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
    }
    s.holes.push(hole);
    const e = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 });
    e.translate(0, 0, -depth / 2);
    g = flat(e);
    flatGeos.set(key, g);
  }
  return place(new THREE.Mesh(g, mat), parent, p, [0, 0, 0]);
}

/** Bounding box of `obj` in `root`'s local space (exact for boxes, whatever the holder is doing). */
export function localBox(root: THREE.Object3D, obj: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const out = new THREE.Box3();
  const c = new THREE.Vector3();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    g.computeBoundingBox();
    const bb = g.boundingBox as THREE.Box3;
    const mat = inv.clone().multiply(m.matrixWorld);
    for (let i = 0; i < 8; i++) {
      c.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z);
      out.expandByPoint(c.applyMatrix4(mat));
    }
  });
  return out;
}

/** Rest `inner` on y = 0 and centre it on x/z (in `root`'s local space (`inner` is its child)), e.g. for a downed figure. */
export function layOnGround(root: THREE.Object3D, inner: THREE.Object3D): void {
  inner.position.set(0, 0, 0);
  const b = localBox(root, inner);
  const c = b.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -b.min.y, -c.z);
}

export function triCount(root: THREE.Object3D): { tris: number; meshes: number } {
  let tris = 0;
  let meshes = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes++;
    const g = m.geometry;
    tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  });
  return { tris, meshes };
}
