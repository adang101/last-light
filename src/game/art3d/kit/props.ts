import * as THREE from 'three';
import { mulberry32, fbm } from './noise';
import { glow, plain } from './builder';

/** tapered tube along a curve */
export function taperedTube(
  curve: THREE.Curve<THREE.Vector3>,
  r0: number,
  r1: number,
  seg = 14,
  radial = 7,
): THREE.BufferGeometry {
  const pts = curve.getSpacedPoints(seg);
  const fr = curve.computeFrenetFrames(seg, false);
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const n = fr.normals[i]
        .clone()
        .multiplyScalar(Math.cos(a))
        .add(fr.binormals[i].clone().multiplyScalar(Math.sin(a)));
      pos.push(pts[i].x + n.x * r, pts[i].y + n.y * r, pts[i].z + n.z * r);
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

let plantGlow: THREE.MeshStandardMaterial | undefined;
let plantStem: THREE.MeshStandardMaterial | undefined;

/** Alien plant: curved stems with emissive bulbous tips. */
export function alienPlant(
  seed: number,
  scale = 1,
  tip: THREE.ColorRepresentation = 0x8c9078,
): THREE.Group {
  const R = mulberry32(seed * 101 + 5);
  const g = new THREE.Group();
  plantStem ??= new THREE.MeshStandardMaterial({
    color: 0x3e4234,
    roughness: 0.5,
    metalness: 0.0,
    emissive: 0x000000,
  });
  const tipMat = glow(tip, 0.9);
  plantGlow = tipMat;
  const n = 3 + Math.floor(R() * 4);
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2;
    const lean = 0.25 + R() * 0.9;
    const h = (0.7 + R() * 1.1) * scale;
    const pts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.cos(a) * lean * 0.15 * h, h * 0.4, Math.sin(a) * lean * 0.15 * h),
      new THREE.Vector3(Math.cos(a) * lean * 0.5 * h, h * 0.8, Math.sin(a) * lean * 0.5 * h),
      new THREE.Vector3(Math.cos(a) * lean * 0.85 * h, h * 0.95, Math.sin(a) * lean * 0.85 * h),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const stem = new THREE.Mesh(taperedTube(curve, 0.035 * scale, 0.012 * scale), plantStem);
    stem.castShadow = true;
    g.add(stem);
    const e = pts[3];
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry((0.022 + R() * 0.02) * scale, 12, 8),
      tipMat,
    );
    bulb.position.copy(e);
    bulb.scale.set(1, 1.5, 1);
    g.add(bulb);
    // little side fronds
    for (let k = 0; k < 2; k++) {
      const p = curve.getPoint(0.4 + k * 0.25);
      const fr = new THREE.Mesh(new THREE.ConeGeometry(0.02 * scale, 0.28 * scale, 5), plantStem);
      fr.position.copy(p);
      fr.rotation.set(R() * 2 - 1, R() * 6, 1.1 + R() * 0.5);
      g.add(fr);
    }
  }
  void plantGlow;
  return g;
}

/** low-poly lush tree (trunk + displaced canopy blobs with baked vertex color) */
export function tree(seed: number, h = 5, leaf: THREE.ColorRepresentation = 0x62694a): THREE.Group {
  const R = mulberry32(seed * 313 + 11);
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.95 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3((R() - 0.5) * 0.4, h * 0.4, (R() - 0.5) * 0.4),
    new THREE.Vector3((R() - 0.5) * 0.7, h * 0.75, (R() - 0.5) * 0.7),
  ]);
  const trunk = new THREE.Mesh(taperedTube(curve, h * 0.045, h * 0.02, 10, 8), bark);
  trunk.castShadow = true;
  g.add(trunk);
  const lc = new THREE.Color(leaf);
  const geos: THREE.BufferGeometry[] = [];
  const blobs = 6 + Math.floor(R() * 4);
  for (let i = 0; i < blobs; i++) {
    const ic = new THREE.IcosahedronGeometry(1, 2);
    const p = ic.getAttribute('position');
    const col = new Float32Array(p.count * 3);
    const bx = (R() - 0.5) * h * 0.55;
    const by = h * (0.62 + R() * 0.35);
    const bz = (R() - 0.5) * h * 0.55;
    const br = h * (0.2 + R() * 0.12);
    for (let j = 0; j < p.count; j++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, j);
      const n = fbm(v.x * 2 + i * 5, v.y * 2 + v.z * 2, 3, 4096, i);
      v.multiplyScalar(br * (0.75 + n * 0.5));
      v.x += bx;
      v.y += by + 0;
      v.z += bz;
      p.setXYZ(j, v.x, v.y, v.z);
      const shade = 0.55 + ((v.y - by) / br) * 0.28 + n * 0.3;
      const tint = new THREE.Color()
        .copy(lc)
        .offsetHSL((n - 0.5) * 0.04, 0, 0)
        .multiplyScalar(shade);
      col.set([tint.r, tint.g, tint.b], j * 3);
    }
    ic.setAttribute('color', new THREE.BufferAttribute(col, 3));
    ic.deleteAttribute('uv');
    geos.push(ic.index ? ic.toNonIndexed() : ic);
  }
  const merged = mergeSimple(geos);
  const leafMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    flatShading: false,
  });
  const canopy = new THREE.Mesh(merged, leafMat);
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);
  return g;
}

function mergeSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  for (const g of geos) n += g.getAttribute('position').count;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    g.computeVertexNormals();
    const p = g.getAttribute('position');
    const c = g.getAttribute('color');
    pos.set(p.array as Float32Array, o * 3);
    col.set(c.array as Float32Array, o * 3);
    o += p.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  m.computeVertexNormals();
  return m;
}

export function debris(
  seed: number,
  n: number,
  spread: number,
  mat: THREE.Material = plain(0x30343a, 0.5, 0.7),
): THREE.Group {
  const R = mulberry32(seed);
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const w = 0.2 + R() * 1.2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04 + R() * 0.1, w * (0.4 + R())), mat);
    m.position.set((R() - 0.5) * spread, 0.05, (R() - 0.5) * spread);
    m.rotation.set((R() - 0.5) * 0.5, R() * 6, (R() - 0.5) * 0.5);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** dense low-poly shrub */
export function bush(
  seed: number,
  r = 0.8,
  leaf: THREE.ColorRepresentation = 0x646a4a,
): THREE.Mesh {
  const R = mulberry32(seed * 57 + 3);
  const lc = new THREE.Color(leaf);
  const geos: THREE.BufferGeometry[] = [];
  const n = 5 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) {
    const ic = new THREE.IcosahedronGeometry(1, 2);
    const p = ic.getAttribute('position');
    const col = new Float32Array(p.count * 3);
    const bx = (R() - 0.5) * r * 1.6;
    const bz = (R() - 0.5) * r * 1.2;
    const br = r * (0.45 + R() * 0.35);
    const by = br * 0.7;
    for (let j = 0; j < p.count; j++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, j);
      const n1 = fbm(v.x * 2.5 + i * 4, v.y * 2.5 + v.z * 2, 3, 4096, i);
      v.multiplyScalar(br * (0.8 + n1 * 0.45));
      v.x += bx;
      v.y = Math.max(v.y + by, 0.02);
      v.z += bz;
      p.setXYZ(j, v.x, v.y, v.z);
      const sh = 0.5 + (v.y / (r * 1.2)) * 0.6 + n1 * 0.3;
      const tint = new THREE.Color()
        .copy(lc)
        .offsetHSL((n1 - 0.5) * 0.05, 0, 0)
        .multiplyScalar(sh);
      col.set([tint.r, tint.g, tint.b], j * 3);
    }
    ic.setAttribute('color', new THREE.BufferAttribute(col, 3));
    ic.deleteAttribute('uv');
    geos.push(ic.index ? ic.toNonIndexed() : ic);
  }
  const mesh = new THREE.Mesh(
    mergeSimple(geos),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
