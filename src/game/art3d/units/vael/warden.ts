/**
 * Warden: the Vael shield-elite. ~2.3 m forward-hunched predator: charcoal under-body, plum carapace
 * plates, dark-pearl only on a few key edges, a long neck, a skull that sweeps back into a crest with
 * jutting mandibles and a glowing slit, high swept pauldrons, long digitigrade shins and a big crescent
 * shield on one arm. Limbs are continuous tapering shells with long overlapping armour plates (no balls).
 */
import * as THREE from 'three';
import { alongZ, blade, body, ell, limb, plate } from './sculpt';
import { joint, mesh, minY, type Kit, type VaelBuild, type VaelPose } from './rig';

/** Smoothstep through (t, v) pairs. */
const prof =
  (pts: [number, number][]) =>
  (t: number): number => {
    for (let i = 1; i < pts.length; i++)
      if (t <= pts[i]![0]) {
        const a = pts[i - 1]!;
        const u = (t - a[0]) / (pts[i]![0] - a[0]);
        return a[1] + (pts[i]![1] - a[1]) * u * u * (3 - 2 * u);
      }
    return pts[pts.length - 1]![1];
  };

export function buildWarden(k: Kit): VaelBuild {
  const { m, g } = k;
  const root = new THREE.Group();
  const lift = joint(root);
  const S = joint(lift);
  const hips = joint(S, [0, 1.05, 0]);

  // pelvis
  mesh(hips, ell(0.3, 0.16, 0.23, 2.6), m.deep, [0, -0.02, 0]);
  mesh(
    hips,
    blade(
      [
        [0.1, 0.06],
        [-0.15, 0.1],
        [-0.4, 0.0],
        [-0.55, -0.22],
      ],
      0.26,
      0.03,
      0.14,
      { plane: 'zy' },
    ),
    m.violet,
  );

  // ---------------------------------------------------------------- torso (hunched)
  const tor = joint(hips, [0, 0.08, 0]);
  const cw = prof([
    [0, 0.2],
    [0.28, 0.26],
    [0.6, 0.42],
    [0.86, 0.48],
    [1, 0.24],
  ]);
  const cd = prof([
    [0, 0.15],
    [0.28, 0.18],
    [0.6, 0.25],
    [0.86, 0.26],
    [1, 0.15],
  ]);
  mesh(
    tor,
    body(0.98, (t) => ({ rx: cw(t), rz: cd(t), n: 2.8 }), {
      round0: 0.15,
      round1: 0.12,
      steps: 11,
    }),
    m.deep,
  );
  // breastplate wedge + hot keel
  mesh(
    tor,
    plate(
      [
        [-0.27, 0.0],
        [-0.33, 0.3],
        [-0.2, 0.52],
        [0.0, 0.4],
        [0.2, 0.52],
        [0.33, 0.3],
        [0.27, 0.0],
        [0.0, -0.14],
      ],
      0.09,
      0.035,
    ),
    m.plum,
    [0, 0.4, 0.22],
    [-0.1, 0, 0],
  );
  mesh(
    tor,
    plate(
      [
        [-0.035, 0.0],
        [0, -0.04],
        [0.035, 0.0],
        [0.028, 0.34],
        [-0.028, 0.34],
      ],
      0.03,
      0.008,
    ),
    g.teal,
    [0, 0.46, 0.265],
    [-0.1, 0, 0],
  );
  // dorsal carapace: three overlapping shells stepping up the back
  [
    [0.32, 0.42, 0.3],
    [0.62, 0.36, 0.28],
  ].forEach(([y, wd, d], i) =>
    mesh(
      tor,
      ell(wd!, 0.07, d!, 3.0),
      i ? m.violet : m.plum,
      [0, y!, -0.2 - i * 0.02],
      [-0.5 + i * 0.1, 0, 0],
    ),
  );
  // the tall swept dorsal fin with a hot seam, and two lower flanking fins
  mesh(
    tor,
    blade(
      [
        [-0.12, 0.45],
        [-0.26, 0.8],
        [-0.5, 1.12],
        [-0.85, 1.2],
      ],
      0.3,
      0.04,
      0.1,
      { plane: 'zy' },
    ),
    m.plum,
  );
  mesh(
    tor,
    blade(
      [
        [-0.14, 0.5],
        [-0.28, 0.82],
        [-0.5, 1.08],
        [-0.78, 1.15],
      ],
      0.036,
      0.012,
      0.116,
      { plane: 'zy' },
    ),
    g.teal,
  );

  // neck (long) and head (jutting forward)
  const neck = joint(tor, [0, 0.92, 0.04], [0.3, 0, 0]);
  mesh(
    neck,
    body(0.55, (t) => ({ rx: 0.1 - 0.025 * t, rz: 0.09 - 0.02 * t, n: 2.4 }), {
      round0: 0.2,
      round1: 0.2,
      steps: 6,
    }),
    m.deep,
  );
  mesh(
    neck,
    blade(
      [
        [-0.03, 0.05],
        [-0.07, 0.25],
        [-0.04, 0.5],
      ],
      0.08,
      0.04,
      0.05,
      { plane: 'zy' },
    ),
    m.violet,
    [0, 0, 0],
  );
  const head = joint(neck, [0, 0.55, 0.05], [-0.8, 0, 0]);
  head.scale.setScalar(1.5);
  const hx = prof([
    [0, 0.012],
    [0.2, 0.05],
    [0.42, 0.12],
    [0.62, 0.16],
    [0.8, 0.13],
    [0.94, 0.08],
    [1, 0.04],
  ]);
  const hy = prof([
    [0, 0.01],
    [0.2, 0.035],
    [0.42, 0.1],
    [0.62, 0.14],
    [0.8, 0.11],
    [0.94, 0.07],
    [1, 0.04],
  ]);
  const hc = prof([
    [0, -0.12],
    [0.3, -0.07],
    [0.6, 0.0],
    [1, 0.06],
  ]);
  mesh(
    head,
    alongZ(
      body(0.86, (t) => ({ rx: hx(t), rz: hy(t), cz: hc(t), n: 2.7 }), {
        round0: 0.1,
        round1: 0.3,
        steps: 12,
      }),
    ),
    m.violet,
    [0, 0, -0.55],
  );
  // dark-pearl crest line, brow ridges, glowing slit across the face, jutting mandibles
  mesh(
    head,
    blade(
      [
        [0.06, 0.15],
        [-0.2, 0.18],
        [-0.45, 0.19],
        [-0.66, 0.1],
      ],
      0.07,
      0.01,
      0.06,
      { plane: 'zy' },
    ),
    m.pearl,
  );
  for (const sx of [-1, 1]) {
    mesh(
      head,
      blade(
        [
          [0.0, 0.0],
          [0.12, 0.02],
          [0.24, -0.04],
        ],
        0.07,
        0.015,
        0.05,
        { plane: 'zy' },
      ),
      m.deep,
      [sx * 0.1, 0.075, 0.03],
      [0, sx * 0.3, 0],
    );
    mesh(
      head,
      blade(
        [
          [0.0, 0.0],
          [0.1, -0.06],
          [0.22, -0.16],
          [0.3, -0.2],
        ],
        0.06,
        0.008,
        0.035,
        { plane: 'zy' },
      ),
      m.pearl,
      [sx * 0.06, -0.07, 0.2],
      [0, sx * 0.12, 0],
    );
  }
  mesh(
    head,
    plate(
      [
        [-0.115, 0.0],
        [-0.1, -0.075],
        [0.1, -0.075],
        [0.115, 0.0],
        [0.09, 0.055],
        [-0.09, 0.055],
      ],
      0.08,
      0.02,
    ),
    m.deep,
    [0, 0.0, 0.19],
    [0.16, 0, 0],
  );
  mesh(
    head,
    plate(
      [
        [-0.11, 0.01],
        [-0.075, 0.034],
        [0.075, 0.034],
        [0.11, 0.01],
        [0.075, -0.012],
        [-0.075, -0.012],
      ],
      0.035,
      0.007,
    ),
    g.core,
    [0, 0.005, 0.245],
    [0.16, 0, 0],
  );

  // ---------------------------------------------------------------- arms
  const arm: Record<string, { sh: THREE.Object3D; el: THREE.Object3D; hand: THREE.Object3D }> = {};
  for (const sx of [1, -1]) {
    const big = sx > 0;
    const sh = joint(tor, [sx * 0.46, 0.8, -0.03]);
    // high swept pauldron: a dome with a long spike sweeping back
    mesh(
      sh,
      ell(big ? 0.3 : 0.25, 0.11, big ? 0.28 : 0.23, 3.2),
      m.plum,
      [sx * 0.04, 0.07, 0],
      [0, 0, sx * -0.3],
    );
    mesh(
      sh,
      blade(
        [
          [0, 0],
          [-0.18, 0.1],
          [-0.36, 0.18],
          [-0.52, 0.14],
        ],
        big ? 0.2 : 0.15,
        0.015,
        0.07,
        { plane: 'zy' },
      ),
      m.violet,
      [sx * 0.06, 0.12, 0],
    );
    if (big)
      mesh(sh, ell(0.2, 0.05, 0.18, 3.2), m.pearl, [sx * 0.05, 0.16, 0.0], [0, 0, sx * -0.3]);
    mesh(sh, limb(0.5, 0.17, 0.12, { round: 0.3 }), m.violet, [0, 0, 0]);
    mesh(
      sh,
      blade(
        [
          [0.0, -0.02],
          [0.02, -0.25],
          [0.0, -0.5],
        ],
        0.19,
        0.05,
        0.1,
        { plane: 'zy' },
      ),
      m.plum,
      [sx * 0.12, 0, 0],
    );
    const el = joint(sh, [0, -0.48, 0]);
    mesh(el, limb(0.76, 0.13, 0.06, { round: 0.3 }), m.violet, [0, 0.0, 0]);
    mesh(
      el,
      blade(
        [
          [0.0, 0.02],
          [0.03, -0.3],
          [0.0, -0.62],
        ],
        0.17,
        0.04,
        0.08,
        { plane: 'zy' },
      ),
      m.plum,
      [sx * 0.1, 0, 0],
    );
    mesh(
      el,
      blade(
        [
          [0, 0.05],
          [-0.12, 0.0],
          [-0.26, -0.1],
        ],
        0.1,
        0.01,
        0.06,
        { plane: 'zy' },
      ),
      m.violet,
      [0, 0, 0],
    );
    const hand = joint(el, [0, -0.78, 0]);
    mesh(hand, ell(0.055, 0.06, 0.05), m.deep);
    for (const [fx, fz, a] of [
      [-0.04, 0.0, 0.14],
      [0.04, 0.0, -0.14],
      [0, 0.05, 0.0],
    ] as [number, number, number][])
      mesh(hand, limb(0.2, 0.025, 0.006, { round: 0.1 }), m.pearl, [fx, -0.02, fz], [-0.25, 0, a]);
    arm[big ? 'S' : 'W'] = { sh, el, hand };
  }
  const shA = arm.S!;
  const wpA = arm.W!;

  // shield gauntlet: tall crescent, plum face, dark-pearl rim, teal inner edge
  const shield = joint(shA.el, [0.2, -0.4, 0.05], [0, 0.35, 0]);
  const cres = (w: number, h: number): [number, number][] => [
    [-0.12, -h / 2 - 0.02],
    [0.02, -h / 2 - 0.12],
    [w * 0.7, -h * 0.36],
    [w, -0.02],
    [w * 0.82, h * 0.36],
    [0.04, h / 2 + 0.16],
    [-0.12, h / 2],
    [-0.02, 0.0],
  ];
  mesh(shield, plate(cres(0.42, 1.0), 0.09, 0.04), m.violet, [0, 0, 0], [0, Math.PI / 2, 0]);
  mesh(shield, plate(cres(0.45, 1.06), 0.03, 0.01), m.pearl, [-0.05, 0, 0], [0, Math.PI / 2, 0]);
  mesh(shield, plate(cres(0.34, 0.82), 0.05, 0.02), m.plum, [0.06, 0, 0], [0, Math.PI / 2, 0]);
  mesh(
    shield,
    blade(
      [
        [0.0, 0.42],
        [0.06, 0.0],
        [0.0, -0.42],
      ],
      0.036,
      0.036,
      0.02,
      { plane: 'zy' },
    ),
    g.teal,
    [0.1, 0.0, 0.14],
  );

  // arc emitter
  const gun = joint(wpA.hand, [0, -0.03, 0.03], [Math.PI / 2, 0, 0]);
  mesh(
    gun,
    blade(
      [
        [-0.2, 0],
        [0.05, 0.015],
        [0.32, 0.03],
        [0.55, 0.0],
      ],
      0.1,
      0.035,
      0.08,
      { plane: 'zy' },
    ),
    m.deep,
  );
  mesh(
    gun,
    blade(
      [
        [0.0, 0.035],
        [0.28, 0.055],
        [0.5, 0.02],
      ],
      0.04,
      0.02,
      0.1,
      { plane: 'zy' },
    ),
    m.violet,
  );
  mesh(gun, ell(0.05, 0.05, 0.05), g.core, [0, 0.0, 0.58]);

  // ---------------------------------------------------------------- legs: long shins, sweeping plates
  const legs: {
    hip: THREE.Object3D;
    knee: THREE.Object3D;
    ankle: THREE.Object3D;
    toe: THREE.Object3D;
  }[] = [];
  for (const sx of [-1, 1]) {
    const hip = joint(hips, [sx * 0.2, -0.04, 0.0]);
    mesh(hip, limb(0.56, 0.27, 0.15, { round: 0.25 }), m.violet, [0, 0.04, 0]);
    mesh(
      hip,
      blade(
        [
          [0.02, 0.04],
          [0.04, -0.28],
          [0.0, -0.55],
        ],
        0.3,
        0.07,
        0.1,
        { plane: 'zy' },
      ),
      m.plum,
      [sx * 0.18, 0, 0.0],
    );
    mesh(
      hip,
      blade(
        [
          [0.1, 0.0],
          [0.15, -0.2],
          [0.12, -0.5],
        ],
        0.24,
        0.05,
        0.1,
        { plane: 'zy' },
      ),
      m.plum,
      [-sx * 0.13, 0, 0.0],
    );
    const knee = joint(hip, [0, -0.52, 0.02]);
    mesh(knee, limb(0.66, 0.16, 0.07, { round: 0.25 }), m.violet, [0, 0.02, 0]);
    mesh(
      knee,
      blade(
        [
          [0.06, 0.06],
          [0.2, 0.0],
          [0.34, -0.1],
        ],
        0.12,
        0.012,
        0.09,
        { plane: 'zy' },
      ),
      m.pearl,
      [0, 0.0, 0],
    );
    mesh(
      knee,
      blade(
        [
          [0.06, 0.0],
          [0.07, -0.3],
          [0.03, -0.6],
        ],
        0.2,
        0.04,
        0.1,
        { plane: 'zy' },
      ),
      m.plum,
      [sx * 0.1, 0, 0],
    );
    const ankle = joint(knee, [0, -0.64, -0.02]);
    mesh(ankle, limb(0.44, 0.08, 0.05, { round: 0.2 }), m.violet, [0, 0.0, 0]);
    mesh(
      ankle,
      blade(
        [
          [0.0, 0.0],
          [-0.1, -0.1],
          [-0.18, -0.22],
        ],
        0.07,
        0.01,
        0.05,
        { plane: 'zy' },
      ),
      m.violet,
    );
    const toe = joint(ankle, [0, -0.44, 0.0]);
    for (const fx of [-0.06, 0.06])
      mesh(
        toe,
        blade(
          [
            [0, 0],
            [0.14, -0.005],
            [0.34, -0.03],
          ],
          0.09,
          0.012,
          0.09,
          { plane: 'zy' },
        ),
        m.pearl,
        [fx, 0, 0],
        [0, fx * 2.2, 0],
      );
    legs.push({ hip, knee, ankle, toe });
  }

  const idle = (): void => {
    hips.position.set(0, 1.05, 0);
    hips.rotation.set(0.05, 0.12, 0);
    tor.rotation.set(0.5, -0.2, 0.04);
    neck.rotation.set(0.25, 0.1, 0);
    head.rotation.set(-0.8, 0.05, 0);
    shA.sh.rotation.set(-0.4, 0, -0.2);
    shA.el.rotation.set(-0.8, 0, 0);
    shield.rotation.set(0, 0.35, 0);
    wpA.sh.rotation.set(-0.3, 0, 0.12);
    wpA.el.rotation.set(-0.8, 0, 0);
    legs.forEach((l, i) => {
      l.hip.rotation.set(i ? -0.65 : -0.4, 0, 0);
      l.knee.rotation.set(i ? 1.2 : 0.95, 0, 0);
      l.ankle.rotation.set(i ? -0.55 : -0.5, 0, 0);
      l.toe.rotation.set(0.45, 0, 0);
    });
  };
  const poses: Record<VaelPose, () => void> = {
    idle,
    aim: () => {
      idle();
      hips.rotation.set(0.05, -0.1, 0);
      tor.rotation.set(0.4, 0.1, 0);
      head.rotation.set(-0.7, 0, 0);
      shA.sh.rotation.set(-0.7, 0, -0.1);
      shA.el.rotation.set(-1.1, 0, 0);
      wpA.sh.rotation.set(-1.45, 0, 0.1);
      wpA.el.rotation.set(-0.1, 0, 0);
      legs.forEach((l, i) => {
        l.hip.rotation.set(i ? -0.85 : -0.25, 0, 0);
        l.knee.rotation.set(i ? 1.45 : 0.75, 0, 0);
        l.ankle.rotation.set(i ? -0.6 : -0.5, 0, 0);
      });
    },
    downed: () => {
      idle();
      hips.rotation.set(0.3, 0.0, 0);
      tor.rotation.set(1.3, 0.0, 0.15);
      neck.rotation.set(0.5, 0, 0);
      head.rotation.set(-0.3, 0, 0.1);
      shA.sh.rotation.set(0.5, 0, -0.5);
      shA.el.rotation.set(-1.2, 0, 0);
      wpA.sh.rotation.set(0.7, 0, 0.45);
      wpA.el.rotation.set(-1.4, 0, 0);
      legs.forEach((l, i) => {
        l.hip.rotation.set(i ? -1.9 : -1.55, 0, i ? 0.3 : -0.2);
        l.knee.rotation.set(i ? 2.6 : 2.5, 0, 0);
        l.ankle.rotation.set(-0.8, 0, 0);
        l.toe.rotation.set(0.5, 0, 0);
      });
      lift.rotation.set(0, 0.3, 1.2);
    },
  };
  poses.idle();
  lift.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(lift, true);
  S.scale.multiplyScalar(1.88 / (bb.max.y - bb.min.y));
  return {
    root,
    ground: true,
    pose(p) {
      lift.position.y = 0;
      lift.rotation.set(0, 0, 0);
      poses[p]();
      g.level(p === 'downed' ? 0.12 : p === 'aim' ? 1.25 : 1);
      lift.position.y = -minY(lift);
    },
  };
}
