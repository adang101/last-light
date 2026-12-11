/**
 * Skitter: a low, fast six-legged Vael hunter. Armoured segmented back plates, scything forelimbs,
 * glowing eye cluster and dorsal seams; wide and flat so it never reads as a Warden or a Mote.
 */
import * as THREE from 'three';
import { alongZ, blade, body, ell, limb } from './sculpt';
import { joint, mesh, minY, type Kit, type VaelBuild, type VaelPose } from './rig';

export function buildSkitter(k: Kit): VaelBuild {
  const { m, g } = k;
  const root = new THREE.Group();
  const lift = joint(root);
  const sc = joint(lift);
  sc.scale.setScalar(1.2);
  const bod = joint(sc, [0, 0.36, 0]);
  const front = joint(bod, [0, 0, 0.1]);

  // underbody
  mesh(
    bod,
    alongZ(
      body(
        1.15,
        (t) => {
          const w = Math.sin(Math.PI * Math.pow(t, 0.8));
          return { rx: 0.05 + 0.2 * w, rz: 0.04 + 0.12 * w, n: 2.6 };
        },
        { round0: 0.3, round1: 0.3, steps: 10 },
      ),
    ),
    m.deep,
    [0, -0.02, -0.62],
  );
  // dorsal plates: overlapping arches, big in the middle, stepping down to the tail
  const plates: [number, number, number, number][] = [
    [0.34, 0.1, 0.19, 0.2],
    [0.2, 0.15, 0.21, 0.23],
    [0.05, 0.165, 0.22, 0.24],
    [-0.11, 0.16, 0.2, 0.22],
    [-0.27, 0.14, 0.17, 0.2],
    [-0.42, 0.1, 0.13, 0.16],
  ];
  plates.forEach(([z, y, r, rx], i) => {
    mesh(
      bod,
      ell(rx, r * 0.55, 0.15, 2.6),
      i % 2 ? m.violet : m.plum,
      [0, y, z],
      [-0.1 - i * 0.04, 0, 0],
    );
    if (i)
      mesh(
        bod,
        ell(rx * 0.86, r * 0.3, 0.1, 2.4, 14, 5),
        g.teal,
        [0, y - 0.045, z + 0.1],
        [0.1, 0, 0],
      );
  });
  // spine ridge
  mesh(
    bod,
    blade(
      [
        [0.3, 0.15],
        [0.0, 0.3],
        [-0.3, 0.25],
        [-0.55, 0.12],
      ],
      0.1,
      0.01,
      0.05,
      { plane: 'zy' },
    ),
    m.violet,
    [0, 0.02, 0],
  );
  // abdomen tail with a stinger-emitter
  const tail = joint(bod, [0, 0.05, -0.55], [0.5, 0, 0]);
  mesh(tail, ell(0.1, 0.12, 0.12), m.violet, [0, 0, -0.03]);
  mesh(tail, limb(0.34, 0.06, 0.02, { n: 2.2 }), m.deep, [0, 0.0, -0.05], [-1.9, 0, 0]);
  mesh(tail, ell(0.04, 0.04, 0.04), g.teal, [0, 0.2, -0.28]);

  // head: a wedge with a visor of glowing eyes and two fangs
  const head = joint(front, [0, 0.02, 0.38]);
  mesh(
    head,
    alongZ(
      body(0.38, (t) => ({ rx: 0.17 - 0.05 * t, rz: 0.1 - 0.025 * t, n: 2.8 }), {
        round0: 0.35,
        round1: 0.4,
        steps: 8,
      }),
    ),
    m.pearl,
    [0, 0.0, -0.1],
  );
  mesh(
    head,
    blade(
      [
        [0.0, 0.0],
        [0.12, 0.02],
        [0.22, 0.0],
      ],
      0.07,
      0.02,
      0.2,
      { plane: 'zy' },
    ),
    m.deep,
    [0, 0.07, 0.0],
  );
  for (const sx of [-1, 1]) {
    mesh(head, ell(0.045, 0.035, 0.03), g.teal, [sx * 0.085, 0.045, 0.17], [0, 0, 0]);
    mesh(head, ell(0.025, 0.02, 0.02), g.core, [sx * 0.085, 0.045, 0.19]);
    mesh(head, ell(0.025, 0.02, 0.02), g.teal, [sx * 0.13, 0.03, 0.12]);
    mesh(
      head,
      blade(
        [
          [0, 0],
          [0.02, -0.06],
          [0, -0.14],
        ],
        0.045,
        0.006,
        0.03,
        { plane: 'zy' },
      ),
      m.trim,
      [sx * 0.05, -0.02, 0.2],
      [0, sx * 0.2, 0],
    );
  }
  // shoulder mass the scythes grow from
  mesh(front, ell(0.2, 0.1, 0.12, 2.6), m.violet, [0, 0.05, -0.02]);

  // scythe forelimbs
  const scythes: THREE.Object3D[] = [];
  const scyElbow: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const sh = joint(front, [sx * 0.2, 0.02, 0.04]);
    mesh(sh, ell(0.07, 0.07, 0.07), m.deep);
    mesh(sh, limb(0.28, 0.06, 0.04, { n: 2.2 }), m.violet, [0, 0, 0], [0, 0, 0]);
    const el = joint(sh, [0, -0.28, 0]);
    // the blade: long, curved, serrated by two stacked edges
    mesh(
      el,
      blade(
        [
          [0, 0],
          [0.04, 0.05],
          [0.12, 0.22],
          [0.2, 0.44],
          [0.12, 0.62],
        ],
        0.1,
        0.005,
        0.045,
        { plane: 'zy', ease: 0.7 },
      ),
      m.pearl,
      [0, 0, 0],
      [0, 0, 0],
    );
    mesh(
      el,
      blade(
        [
          [0, 0.0],
          [0.03, 0.05],
          [0.1, 0.22],
          [0.17, 0.42],
        ],
        0.02,
        0.004,
        0.05,
        { plane: 'zy' },
      ),
      g.teal,
      [0, 0, 0],
    );
    mesh(el, ell(0.045, 0.045, 0.045), m.deep);
    scythes.push(sh);
    scyElbow.push(el);
  }

  // six walking legs: femur up and out, tibia down to the ground
  const legs: { c: THREE.Object3D; knee: THREE.Object3D; sx: number; i: number }[] = [];
  const zs = [0.18, -0.08, -0.32];
  const A = 0.6; // femur elevation
  const B = 1.15; // tibia angle below horizontal
  for (const sx of [-1, 1])
    zs.forEach((z, i) => {
      const c = joint(bod, [sx * 0.2, 0.0, z], [0, (i - 1) * -0.5 * sx * -1, 0]);
      const hipj = joint(c, [0, 0, 0], [0, 0, sx * (Math.PI / 2 + A)]);
      mesh(hipj, ell(0.06, 0.06, 0.06), m.deep);
      mesh(hipj, limb(0.34, 0.055, 0.04, { bulge: 0.15 }), i === 1 ? m.plum : m.violet);
      const knee = joint(hipj, [0, -0.34, 0], [0, 0, sx * -(A + B)]);
      mesh(knee, ell(0.05, 0.05, 0.05), m.pearl);
      mesh(knee, limb(0.5, 0.04, 0.012, { n: 2.2 }), m.deep);
      legs.push({ c, knee, sx, i });
    });

  const pose = (p: VaelPose): void => {
    const set = (rx: number, y: number, sc: number) => {
      bod.rotation.set(rx, 0, 0);
      bod.position.y = y;
      front.rotation.set(0, 0, 0);
      scythes.forEach((s, i) => s.rotation.set(sc, (i ? -1 : 1) * 0.0, (i ? -1 : 1) * 0.0));
    };
    if (p === 'idle') {
      set(0.0, 0.38, -0.2);
      scyElbow.forEach((e, i) => e.rotation.set(-0.9, 0, (i ? 1 : -1) * 0.35));
      head.rotation.set(0.1, 0, 0);
    } else if (p === 'aim') {
      set(-0.5, 0.52, -2.3);
      scyElbow.forEach((e, i) => e.rotation.set(0.2, 0, (i ? 1 : -1) * 0.35));
      head.rotation.set(0.45, 0, 0);
    } else {
      set(0.05, 0.12, 0.6);
      bod.rotation.z = 0.28;
      scyElbow.forEach((e, i) => e.rotation.set(-0.3, 0, (i ? 1 : -1) * 1.0));
      head.rotation.set(0.4, 0.3, 0.3);
    }
    legs.forEach((l) => {
      const d = p === 'downed';
      const fan = (l.i - 1) * -0.45;
      l.c.rotation.y = l.sx * (d ? fan * 1.8 : fan) + (l.sx < 0 ? Math.PI * 0 : 0);
      if (d) l.knee.rotation.z = l.sx * -(A + B) * 0.35 - (l.i % 2 ? 0.3 : -0.2);
      else l.knee.rotation.z = l.sx * -(A + B);
      if (d)
        (l.knee.parent as THREE.Object3D).rotation.z =
          l.sx * (Math.PI / 2 + A + (l.i === 1 ? 0.5 : 0.1));
      else (l.knee.parent as THREE.Object3D).rotation.z = l.sx * (Math.PI / 2 + A);
    });
    g.level(p === 'downed' ? 0.1 : p === 'aim' ? 1.3 : 1);
    lift.position.y = 0;
    lift.position.y = -minY(lift);
  };
  pose('idle');
  return { root, pose, ground: true };
}
