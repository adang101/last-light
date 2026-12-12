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
