/**
 * Mote: a hovering Vael sentry. A teardrop shell (pearl cap over a violet belly) with a hooded single eye,
 * swept side sails, lower petals and a hanging energy filament that ends in a glowing emitter.
 */
import * as THREE from 'three';
import { blade, body, ell, limb } from './sculpt';
import { joint, mesh, minY, type Kit, type VaelBuild, type VaelPose } from './rig';

export function buildMote(k: Kit): VaelBuild {
  const { m, g } = k;
  const root = new THREE.Group();
  const lift = joint(root);
  const sc = joint(lift);
  sc.scale.setScalar(1.3);
  const bod = joint(sc);

  // shell: pearl cap, violet teardrop belly, dark seam between
  mesh(
    bod,
    body(0.22, (t) => ({ rx: 0.285 * (1 - 0.12 * t), rz: 0.28 * (1 - 0.12 * t), n: 2.3 }), {
      round0: 0.05,
      round1: 0.75,
      steps: 10,
      seg: 28,
    }),
    m.plum,
    [0, 0.0, 0],
  );
  const belly = body(
    0.4,
    (t) => ({ rx: 0.285 * Math.pow(1 - t, 0.62), rz: 0.28 * Math.pow(1 - t, 0.62), n: 2.2 }),
    { round0: 0.0, round1: 0.4, steps: 12, seg: 28 },
  );
  belly.rotateX(Math.PI);
  mesh(bod, belly, m.violet, [0, 0, 0]);
  mesh(bod, ell(0.298, 0.028, 0.293, 2.2, 28, 5), m.deep, [0, 0.0, 0]);

  // the eye: recessed socket, teal iris, hot pupil, a pearl brow hood and a violet cheek
  const eye = joint(bod, [0, 0.03, 0.25]);
  mesh(eye, ell(0.15, 0.145, 0.07, 2), m.deep, [0, 0, 0]);
  const iris = joint(eye, [0, 0, 0.035]);
  mesh(iris, ell(0.105, 0.105, 0.05), g.teal);
  mesh(iris, ell(0.05, 0.05, 0.035), g.core, [0, 0, 0.022]);
  const hood = joint(eye, [0, 0.02, 0.02]);
  mesh(
    hood,
    blade(
      [
        [-0.17, 0.0],
        [-0.08, 0.1],
        [0.08, 0.1],
        [0.17, 0.0],
      ],
      0.07,
      0.035,
      0.1,
      { per: 5 },
    ),
    m.pearl,
    [0, 0.07, 0.02],
    [0.35, 0, 0],
  );
  mesh(
    eye,
    blade(
      [
        [-0.14, 0.0],
        [0, -0.05],
        [0.14, 0.0],
      ],
      0.04,
      0.02,
      0.07,
      { per: 5 },
    ),
    m.violet,
    [0, -0.13, 0.03],
    [0.2, 0, 0],
  );

  // sails: two big swept fins, asymmetric
  const sails: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const big = sx > 0 ? 0.78 : 0.6;
    const sail = joint(bod, [sx * 0.22, 0.06, -0.02], [0, sx * 0.25, sx * -0.55]);
    mesh(
      sail,
      blade(
        [
          [0.2, -0.02],
          [0.0, 0.06],
          [-0.3 * big, 0.2 * big],
          [-0.62 * big, 0.2 * big],
        ],
        0.34 * big,
        0.02,
        0.07,
        { plane: 'zy' },
      ),
      m.violet,
      [0, 0, 0],
    );
    mesh(
      sail,
      blade(
        [
          [0.16, 0.0],
          [-0.02, 0.07],
          [-0.26 * big, 0.2 * big],
          [-0.5 * big, 0.2 * big],
        ],
        0.035,
        0.01,
        0.08,
        { plane: 'zy' },
      ),
      g.teal,
      [0, 0.0, 0],
    );
    sails.push(sail);
  }
  // lower petals: four curled blades under the belly
  const petals: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const arm = joint(bod, [Math.sin(a) * 0.14, -0.1, Math.cos(a) * 0.14], [0, a, 0]);
    const pet = joint(arm);
    mesh(
      pet,
      blade(
        [
          [0, 0.0],
          [0.12, -0.06],
          [0.22, -0.18],
          [0.24, -0.34],
        ],
        0.15,
        0.012,
        0.04,
      ),
      i % 2 ? m.plum : m.violet,
    );
    petals.push(pet);
  }
  // top crest
  mesh(
    bod,
    blade(
      [
        [0.1, 0.16],
        [-0.05, 0.24],
        [-0.2, 0.22],
        [-0.32, 0.1],
      ],
      0.1,
      0.012,
      0.07,
      { plane: 'zy' },
    ),
    m.violet,
    [0, 0.04, 0],
  );

  // hanging filament: emitter housing, a curling tendril, an orb; two short side tendrils
  const fil = joint(bod, [0, -0.36, 0]);
  mesh(fil, ell(0.06, 0.07, 0.06), m.deep, [0, -0.02, 0]);
  const segs: THREE.Object3D[] = [];
  let parent: THREE.Object3D = fil;
  const lens = [0.1, 0.1, 0.09, 0.09, 0.08];
  lens.forEach((l, i) => {
    const j = joint(parent, [0, i ? -lens[i - 1]! : -0.07, 0], [0.18 * (i % 2 ? -1 : 1), 0, 0.12]);
    mesh(j, limb(l + 0.02, 0.026 - i * 0.002, 0.02 - i * 0.002, { n: 2.2 }), m.deep);
    mesh(j, ell(0.022, 0.022, 0.022), g.teal, [0, -l * 0.5, 0]);
    segs.push(j);
    parent = j;
  });
  const orb = joint(parent, [0, -0.1, 0]);
  mesh(orb, ell(0.07, 0.07, 0.07), g.teal);
  mesh(orb, ell(0.034, 0.034, 0.034), g.core);
  for (const sx of [-1, 1]) {
    const t = joint(fil, [sx * 0.03, -0.05, 0], [0, 0, sx * 0.8]);
    mesh(t, limb(0.2, 0.02, 0.008), m.deep);
  }

  const pose = (p: VaelPose): void => {
    const down = p === 'downed';
    eye.rotation.set(0, 0, 0);
    iris.scale.setScalar(1);
    hood.rotation.set(0, 0, 0);
    bod.rotation.set(0, 0, 0);
    bod.position.set(0, 0, 0);
    if (p === 'idle') {
      bod.rotation.set(0.05, 0, 0.06);
      sails.forEach((s, i) => s.rotation.set(0, (i ? 1 : -1) * 0.25, (i ? 1 : -1) * -0.55));
      petals.forEach((q) => q.rotation.set(0, 0, 0));
      segs.forEach((s, i) => s.rotation.set(0.18 * (i % 2 ? -1 : 1), 0, 0.12));
      iris.scale.setScalar(1);
    } else if (p === 'aim') {
      bod.rotation.set(-0.22, 0, 0.04);
      sails.forEach((s, i) => s.rotation.set(0, (i ? 1 : -1) * 0.5, (i ? 1 : -1) * -0.95));
      petals.forEach((q) => q.rotation.set(0, 0, -0.35));
      segs.forEach((s, i) => s.rotation.set(-0.22 + 0.1 * i, 0, 0.0));
      iris.scale.set(1.3, 1.3, 1.5);
      hood.rotation.set(-0.5, 0, 0);
    } else {
      bod.rotation.set(0.3, 0.5, 1.25);
      sails.forEach((s, i) =>
        s.rotation.set(0, (i ? 1 : -1) * 0.25, (i ? 1 : -1) * -0.1 - (i ? 0.6 : 0)),
      );
      petals.forEach((q, i) => q.rotation.set(0, 0, i % 2 ? 0.5 : 0.2));
      segs.forEach((s, i) => s.rotation.set(0.5, 0.35 * i, 0.4));
      iris.scale.setScalar(0.6);
      hood.rotation.set(0.5, 0, 0);
    }
    g.level(down ? 0.1 : p === 'aim' ? 1.5 : 1);
    if (down) {
      lift.position.y = 0;
      lift.position.y = -minY(lift) + 0.01;
    } else lift.position.y = 1.2;
  };
  pose('idle');
  return { root, pose, ground: false };
}
