/**
 * Collectible-minifigure kit shared by the squad and the Vael: molded, soft-edged shapes in satin plastic,
 * no textures. A unit is 15 to 30 parts hung on a few joints (rounded boxes, ovoids, fused pieces); small
 * detail is printed as flush panels. Poses set joint rotations and nothing else.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];

const geos = new Map<string, THREE.BufferGeometry>();
const mats = new Map<string, THREE.MeshStandardMaterial>();

/** Molded plastic (satin, roughness 0.5). `glow` adds a self-lit tint for visors, eyes and seams; `metal` for gun steel. */
export function toy(color: number, glow = 0, rough = 0.5, metal = 0): THREE.MeshStandardMaterial {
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

/** Soft-edged block (w x h x d, centred). `round` is the corner radius as a fraction of the smallest side (0 = plain box). */
export function blockGeo(
  w: number,
  h: number,
  d: number,
  round = 0.3,
  seg = 1,
): THREE.BufferGeometry {
  const key = `b|${w}|${h}|${d}|${round}|${seg}`;
  let g = geos.get(key);
  if (!g) {
    // round 0 gives a plain 12-triangle box for printed panels; rounded boxes cost 108 (seg 1) or 300 (seg 2).
    g =
      round <= 0
        ? new THREE.BoxGeometry(w, h, d)
        : new RoundedBoxGeometry(w, h, d, seg, Math.min(round, 0.49) * Math.min(w, h, d));
    g.deleteAttribute('uv');
    geos.set(key, g);
  }
  return g;
}

/**
 * Molded pillow: a superellipsoid (n = 2 is an ellipsoid, 4 is a soft-cornered cube) with smooth normals.
 * Used for helmets, pauldrons, knee pads and mitts, where a box would read as a block.
 */
export function ovoidGeo(
  w: number,
  h: number,
  d: number,
  n = 3,
  ws = 12,
  hs = 8,
): THREE.BufferGeometry {
  const key = `o|${w}|${h}|${d}|${n}|${ws}|${hs}`;
  let g = geos.get(key);
  if (!g) {
    const s = new THREE.SphereGeometry(0.5, ws, hs);
    const pos = s.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) * 2;
      const y = pos.getY(i) * 2;
      const z = pos.getZ(i) * 2;
      const k = (Math.abs(x) ** n + Math.abs(y) ** n + Math.abs(z) ** n) ** (1 / n);
      pos.setXYZ(i, ((x / k) * w) / 2, ((y / k) * h) / 2, ((z / k) * d) / 2);
    }
    s.deleteAttribute('uv');
    s.deleteAttribute('normal');
    g = mergeVertices(s, 1e-5);
    g.computeVertexNormals();
    geos.set(key, g);
  }
  return g;
}

/** A flat plate with a rounded outline and an optional rounded window, extruded with a soft bevel (face on +z, centred). */
export function frameGeo(
  w: number,
  h: number,
  depth: number,
  hole?: { w: number; h: number; y?: number; chamfer?: number },
  radius = 0.08,
  bevel = 0.025,
): THREE.BufferGeometry {
  const key = `f|${w}|${h}|${depth}|${hole ? `${hole.w},${hole.h},${hole.y ?? 0},${hole.chamfer ?? 0}` : ''}|${radius}|${bevel}`;
  let g = geos.get(key);
  if (!g) {
    const rr = (x: number, y: number, ww: number, hh: number, r: number, p: THREE.Path): void => {
      p.moveTo(x - ww / 2 + r, y - hh / 2);
      p.lineTo(x + ww / 2 - r, y - hh / 2);
      p.quadraticCurveTo(x + ww / 2, y - hh / 2, x + ww / 2, y - hh / 2 + r);
      p.lineTo(x + ww / 2, y + hh / 2 - r);
      p.quadraticCurveTo(x + ww / 2, y + hh / 2, x + ww / 2 - r, y + hh / 2);
      p.lineTo(x - ww / 2 + r, y + hh / 2);
      p.quadraticCurveTo(x - ww / 2, y + hh / 2, x - ww / 2, y + hh / 2 - r);
      p.lineTo(x - ww / 2, y - hh / 2 + r);
      p.quadraticCurveTo(x - ww / 2, y - hh / 2, x - ww / 2 + r, y - hh / 2);
    };
    const shape = new THREE.Shape();
    rr(0, 0, w - 2 * bevel, h - 2 * bevel, radius, shape);
    if (hole) {
      const path = new THREE.Path();
      const hy = hole.y ?? 0;
      const hw = hole.w + 2 * bevel;
      const hh = hole.h + 2 * bevel;
      if (hole.chamfer) {
        // Visor slot with the lower corners cut away: a hard, narrowing glare.
        const c = hole.chamfer * hh;
        const n = hh * 0.34;
        const pts: [number, number][] = [
          [-hw / 2, hy + hh / 2],
          [0, hy + hh / 2 - n],
          [hw / 2, hy + hh / 2],
          [hw / 2, hy - hh / 2 + c],
          [hw / 2 - c * 1.6, hy - hh / 2],
          [-hw / 2 + c * 1.6, hy - hh / 2],
          [-hw / 2, hy - hh / 2 + c],
        ];
        path.moveTo(...pts[0]!);
        for (const q of pts.slice(1)) path.lineTo(...q);
        path.closePath();
      } else rr(0, hy, hw, hh, Math.min(hole.h / 2.2, radius), path);
      shape.holes.push(path);
    }
    g = new THREE.ExtrudeGeometry(shape, {
      depth: depth - 2 * bevel,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 3,
    });
    g.translate(0, 0, -(depth - 2 * bevel) / 2);
    geos.set(key, g);
  }
  return g;
}

export interface Piece {
  geo: THREE.BufferGeometry;
  p?: V3;
  r?: V3;
  s?: V3;
}

/** Fuse several shapes into one molded part (a single mesh, one material).  */
export function fuse(pieces: Piece[]): THREE.BufferGeometry {
  const parts = pieces.map(({ geo, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (g.hasAttribute('uv')) g.deleteAttribute('uv');
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ')),
      new THREE.Vector3(...s),
    );
    g.applyMatrix4(m);
    return g;
  });
  return mergeGeometries(parts, false);
}

/** Put any geometry in the scene as one part. */
export function mold(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  p: V3 = [0, 0, 0],
  r: V3 = [0, 0, 0],
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p);
  m.rotation.order = 'YXZ';
  m.rotation.set(...r);
  m.castShadow = !mat.userData.glow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** A printed marking: a 12-triangle slab that sits 1 to 2 mm proud of the surface it is printed on. */
export function print(
  parent: THREE.Object3D,
  mat: THREE.Material,
  size: V3,
  p: V3,
  r: V3 = [0, 0, 0],
): THREE.Mesh {
  const m = mold(parent, blockGeo(size[0], size[1], size[2], 0), mat, p, r);
  m.castShadow = false;
  return m;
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
  round = 0.3,
  seg = 1,
): THREE.Mesh {
  return mold(parent, blockGeo(size[0], size[1], size[2], round, seg), mat, p, r);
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
