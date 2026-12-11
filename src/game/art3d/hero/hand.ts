// Gripping hand: palm loft + four curled fingers + wrapped thumb, authored for the RIGHT hand
// (palm faces +X, fingers run along -Y then curl around a grip axis parallel to Z).
import * as THREE from 'three';
import { loft, tube, rbox, plate, rrect, polyShape, transformGeo, V3, type Ring } from './geo';

export interface HandGeos {
  glove: THREE.BufferGeometry[];
  plate: THREE.BufferGeometry[];
}

export function buildHandGeos(
  o: { scale?: number; armored?: boolean; fingerless?: boolean; knuckle?: boolean } = {},
): HandGeos {
  const s = o.scale ?? 1;
  const glove: THREE.BufferGeometry[] = [];
  const plates: THREE.BufferGeometry[] = [];
  // palm
  const palm: Ring[] = [
    { y: 0.012, rx: 0.026, rf: 0.031, rb: 0.031, cx: 0.0, p: 2.6 },
    { y: -0.03, rx: 0.023, rf: 0.04, rb: 0.04, cx: 0.003, p: 2.9 },
    { y: -0.075, rx: 0.02, rf: 0.044, rb: 0.044, cx: 0.005, p: 3.2 },
    { y: -0.101, rx: 0.016, rf: 0.042, rb: 0.042, cx: 0.004, p: 3.0 },
    { y: -0.108, rx: 0.007, rf: 0.036, rb: 0.036, cx: 0.004, p: 2.4 },
  ];
  glove.push(loft(palm, { seg: 28, rings: 14, capTop: true }));
  const C = new V3(0.036, -0.1, 0);
  const rf = 0.0285;
  const zs = [-0.033, -0.0115, 0.0105, 0.031];
  const rads = [0.0088, 0.0098, 0.0102, 0.0094];
  zs.forEach((z, i) => {
    const pts: THREE.Vector3[] = [new V3(0.002, -0.09, z), new V3(C.x - rf, C.y + 0.004, z)];
    for (let a = 190; a <= 345; a += 22) {
      const r = (a * Math.PI) / 180;
      pts.push(new V3(C.x + Math.cos(r) * rf, C.y + Math.sin(r) * rf, z));
    }
    glove.push(
      tube(pts, (t) => rads[i] * (1 - 0.22 * t), { radial: 12, tubular: 26, round: 0.008 }),
    );
    if (o.armored) {
      // segmented finger plates riding the outside of the curl
      for (const a of [215, 262, 310]) {
        const r = (a * Math.PI) / 180;
        const cx = C.x + Math.cos(r) * (rf + rads[i] * 0.55);
        const cy = C.y + Math.sin(r) * (rf + rads[i] * 0.55);
        const g = rbox(0.0165, 0.0075, 0.0225, 0.0025);
        g.rotateZ(r + Math.PI / 2);
        g.translate(cx, cy, z);
        plates.push(g);
      }
    }
  });
  // thumb
  const th: THREE.Vector3[] = [new V3(0.006, -0.03, 0.034), new V3(0.016, -0.066, 0.05)];
  for (let a = 232; a <= 335; a += 25) {
    const r = (a * Math.PI) / 180;
    th.push(new V3(C.x + Math.cos(r) * (rf + 0.001), C.y + Math.sin(r) * (rf + 0.001), 0.053));
  }
  glove.push(tube(th, (t) => 0.0118 * (1 - 0.25 * t), { radial: 12, tubular: 22, round: 0.009 }));
  // back-of-hand: plate or knit cuff
  if (o.armored) {
    const sh = polyShape(
      [
        [-0.034, 0.0],
        [0.034, 0.0],
        [0.044, -0.07],
        [0.039, -0.104],
        [-0.039, -0.104],
        [-0.044, -0.07],
      ],
      0.01,
    );
    const g = plate(sh, {
      depth: 0.004,
      bevel: 0.004,
      maxEdge: 0.012,
      map: (v) => {
        // shape x -> hand Z, shape y -> hand Y, normal -> -X (back of hand)
        const bend = v.x * v.x * 5.5;
        const x = -0.027 - v.z - bend * 0.9;
        v.set(x, v.y - 0.003, v.x);
      },
    });
    plates.push(g);
    // wrist cuff
    const cuff = loft(
      [
        { y: 0.03, rx: 0.036, rf: 0.04, rb: 0.04, p: 2.5 },
        { y: 0.0, rx: 0.037, rf: 0.042, rb: 0.042, p: 2.5 },
        { y: -0.02, rx: 0.032, rf: 0.038, rb: 0.038, p: 2.5 },
      ],
      { seg: 28, rings: 8 },
    );
    plates.push(cuff);
  } else if (o.knuckle) {
    const g = plate(rrect(0.082, 0.05, 0.012), {
      depth: 0.003,
      bevel: 0.003,
      maxEdge: 0.012,
      map: (v) => {
        const x = -0.024 - v.z - v.x * v.x * 4;
        v.set(x, v.y - 0.085, v.x);
      },
    });
    plates.push(g);
  }
  if (s !== 1) {
    for (const g of [...glove, ...plates]) transformGeo(g, undefined, undefined, s);
  }
  return { glove, plate: plates };
}
