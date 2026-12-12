/**
 * Extra part makers for the Vael outfits, on top of the toy kit: cheap flat boxes for glows and inset
 * slits (12 tris) and chunky extruded plates (kite shield, spikes, fins, blades, crests). Everything
 * stays mid-sized and clean: a plate is a simple polygon with one soft bevel, never a greeble.
 */
import * as THREE from 'three';
import { blockGeo, type V3 } from '../toy';

const geos = new Map<string, THREE.BufferGeometry>();

function put(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  p: V3,
  r: V3,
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

/** A plain 12-triangle box for glow slits, eyes and inset channels. */
export function flat(
  parent: THREE.Object3D,
  size: V3,
  mat: THREE.Material,
  p: V3 = [0, 0, 0],
  r: V3 = [0, 0, 0],
): THREE.Mesh {
  const key = `f|${size.join('|')}`;
  let g = geos.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(...size);
    geos.set(key, g);
  }
  return put(parent, g, mat, p, r);
}

export type Plane = 'zy' | 'xy' | 'xz';

/**
 * Extruded polygon plate. `zy`: profile in (z, y), thickness along x (side-on blades, fins, shield).
 * `xy`: profile in (x, y), thickness along z (front-on spikes). `xz`: profile in (x, z) lying flat,
 * thickness along y (petals). Centred on its thickness; a mirrored side uses scale.x = -1 on the mesh.
 */
export function plate(
  parent: THREE.Object3D,
  pts: ReadonlyArray<readonly [number, number]>,
  thick: number,
  mat: THREE.Material,
  p: V3 = [0, 0, 0],
  r: V3 = [0, 0, 0],
  plane: Plane = 'zy',
  bevel = 0.025,
): THREE.Mesh {
  const key = `p|${plane}|${thick}|${bevel}|${pts.map((q) => q.join(',')).join(';')}`;
  let g = geos.get(key);
  if (!g) {
    const shape = new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0], q[1])));
    const b = Math.min(bevel, thick * 0.3);
    g = new THREE.ExtrudeGeometry(shape, {
      depth: thick - 2 * b,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 1,
      curveSegments: 1,
    });
    g.translate(0, 0, -(thick - 2 * b) / 2);
    if (plane === 'zy') g.rotateY(-Math.PI / 2);
    else if (plane === 'xz') g.rotateX(-Math.PI / 2);
    geos.set(key, g);
  }
  return put(parent, g, mat, p, r);
}

export { blockGeo };
