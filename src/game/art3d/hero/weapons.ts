// Original weapon designs (bullpup assault rifle, heavy machine gun, anti-materiel rifle, PDW).
// Built from bevelled side-profile extrusions + lofts; +Z is the muzzle, +Y up, right side is -X.
import * as THREE from 'three';
import {
  Parts,
  plate,
  polyShape,
  loft,
  loftZ,
  cyl,
  rbox,
  lathe,
  transformGeo,
  tube,
  V3,
  type Ring,
} from './geo';
import { gripFrame } from './rig';
import { counterTexture } from './tex';

export type WeaponKind = 'rifle' | 'mg' | 'sniper' | 'pdw';

export interface WeaponPalette {
  metal: THREE.Material;
  poly: THREE.Material;
  paint: THREE.Material;
  accent: THREE.Material;
  lens: THREE.Material;
  glow: THREE.Material;
}

const rad = Math.PI / 180;

/** Side profile in (z,y) metres -> bevelled slab of given width centred on X=0. */
function slab(
  pts: [number, number][],
  width: number,
  bevel = 0.006,
  r = 0.01,
): THREE.BufferGeometry {
  const depth = Math.max(0.001, width - bevel * 2);
  const g = plate(polyShape(pts, r), {
    depth,
    bevel,
    bevelSegs: 3,
    maxEdge: 0.03,
    wearWidth: 0.012,
  });
  g.rotateY(-Math.PI / 2);
  g.translate(depth / 2, 0, 0);
  return g;
}

function boxAt(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  r = 0.004,
): THREE.BufferGeometry {
  return transformGeo(rbox(w, h, d, r), [x, y, z]);
}

export interface WeaponBuild {
  group: THREE.Group;
  grips: {
    R: { p: THREE.Vector3; q: THREE.Quaternion };
    L: { p: THREE.Vector3; q: THREE.Quaternion };
  };
}

export function buildWeapon(
  kind: WeaponKind,
  pal: WeaponPalette,
  scale = 1,
  ammo = '30',
): WeaponBuild {
  const grp = new THREE.Group();
  grp.name = `weapon-${kind}`;
  const P = new Parts();
  const long = kind === 'sniper';
  const mg = kind === 'mg';
  const pdw = kind === 'pdw';
  const W = mg ? 0.075 : 0.062;

  // ---- receiver / stock slab (bullpup: everything behind the grip)
  const butt = long ? -0.46 : pdw ? -0.26 : mg ? -0.36 : -0.34;
  const rec: [number, number][] = long
    ? [
        [butt, -0.04],
        [butt, 0.07],
        [-0.4, 0.1],
        [-0.3, 0.1],
        [-0.2, 0.082],
        [0.0, 0.085],
        [0.22, 0.085],
        [0.26, 0.07],
        [0.26, -0.035],
        [0.12, -0.05],
        [0.0, -0.055],
        [-0.1, -0.05],
        [-0.2, -0.08],
        [-0.34, -0.1],
        [butt, -0.08],
      ]
    : [
        [butt, -0.015],
        [butt, 0.058],
        [butt + 0.04, 0.088],
        [-0.2, 0.098],
        [-0.12, 0.088],
        [0.1, 0.088],
        [mg ? 0.28 : 0.2, 0.08],
        [mg ? 0.3 : 0.22, 0.06],
        [mg ? 0.3 : 0.22, -0.04],
        [0.12, -0.05],
        [0.04, -0.06],
        [-0.04, -0.046],
        [-0.1, -0.046],
        [-0.2, -0.066],
        [butt + 0.04, -0.07],
        [butt, -0.045],
      ];
  P.add(grp, pal.paint, slab(rec, W, 0.007, 0.012));
  // recessed side panel (darker) for readability
  P.add(
    grp,
    pal.metal,
    slab(
      long
        ? [
            [-0.15, 0.062],
            [0.17, 0.062],
            [0.17, -0.03],
            [-0.15, -0.03],
          ]
        : [
            [-0.05, 0.062],
            [0.15, 0.062],
            [0.15, 0.0],
            [-0.05, 0.0],
          ],
      W + 0.006,
      0.004,
      0.006,
    ),
  );
  // butt pad
  P.add(
    grp,
    pal.poly,
    slab(
      [
        [butt - 0.012, -0.05],
        [butt - 0.012, 0.06],
        [butt + 0.01, 0.065],
        [butt + 0.01, -0.05],
      ],
      W * 0.9,
      0.008,
      0.01,
    ),
  );

  // ---- pistol grip
  const gripKeys = [
    { y: -0.04, rx: 0.02, rf: 0.021, rb: 0.022, cz: 0 },
    { y: -0.09, rx: 0.0195, rf: 0.0215, rb: 0.0235, cz: -0.003 },
    { y: -0.14, rx: 0.021, rf: 0.022, rb: 0.026, cz: -0.006 },
    { y: -0.16, rx: 0.019, rf: 0.02, rb: 0.022, cz: -0.006 },
  ] as Ring[];
  const gripGeo = loft(
    gripKeys.map((k) => ({ ...k, p: 2.6 })),
    { seg: 20, rings: 12, capBottom: true },
  );
  P.add(grp, pal.poly, gripGeo);
  // trigger guard
  P.add(
    grp,
    pal.metal,
    tube(
      [
        new V3(0, -0.045, 0.022),
        new V3(0, -0.075, 0.05),
        new V3(0, -0.06, 0.09),
        new V3(0, -0.04, 0.095),
      ],
      () => 0.0055,
      { radial: 8, tubular: 14, round: 0.004 },
    ),
  );
  P.add(grp, pal.metal, boxAt(0.008, 0.026, 0.008, 0, -0.056, 0.03, 0.002));

  // ---- magazine (curved, behind grip for bullpup)
  const magZ = kind === 'sniper' ? 0.1 : -0.1;
  if (mg) {
    // belt box on the left (+X)
    P.add(grp, pal.paint, transformGeo(rbox(0.1, 0.17, 0.22, 0.014), [0.095, -0.05, 0.0]));
    P.add(grp, pal.metal, transformGeo(rbox(0.012, 0.16, 0.2, 0.004), [0.147, -0.05, 0.0]));
    P.add(
      grp,
      pal.metal,
      tube(
        [new V3(0.06, 0.04, 0.0), new V3(0.04, 0.07, 0.02), new V3(0.025, 0.05, 0.06)],
        () => 0.014,
        { radial: 10, tubular: 14, round: 0.01 },
      ),
    );
    // belt links
    for (let i = 0; i < 9; i++) {
      P.add(
        grp,
        pal.accent,
        transformGeo(rbox(0.02, 0.016, 0.014, 0.003), [
          0.05 - i * 0.003,
          0.05 + i * 0.004 * 0,
          0.02 + i * 0.008,
        ]),
      );
    }
  } else {
    const mag: [number, number][] = [
      [magZ - 0.032, -0.04],
      [magZ + 0.032, -0.04],
      [magZ + 0.05, -0.2],
      [magZ + 0.0, -0.215],
      [magZ - 0.03, -0.2],
    ];
    P.add(
      grp,
      pal.poly,
      slab(
        mag.map(([z, y]) => [z, y] as [number, number]),
        0.036,
        0.005,
        0.006,
      ),
    );
    P.add(
      grp,
      pal.metal,
      slab(
        [
          [magZ - 0.03, -0.195],
          [magZ + 0.046, -0.195],
          [magZ + 0.0, -0.22],
          [magZ - 0.03, -0.205],
        ],
        0.04,
        0.004,
        0.004,
      ),
    );
  }

  // ---- handguard, barrel, muzzle
  const hg0 = 0.2;
  const hgLen = long ? 0.3 : pdw ? 0.12 : mg ? 0.3 : 0.24;
  const hgKeys = [
    { z: hg0 - 0.02, w: W * 0.5 + 0.004, top: 0.034, bot: 0.04, yc: 0.022, p: 3.2 },
    { z: hg0 + 0.02, w: W * 0.5 - 0.002, top: 0.032, bot: 0.034, yc: 0.02, p: 3.2 },
    { z: hg0 + hgLen, w: W * 0.5 - 0.006, top: 0.027, bot: 0.028, yc: 0.019, p: 3.0 },
    { z: hg0 + hgLen + 0.012, w: W * 0.5 - 0.012, top: 0.022, bot: 0.022, yc: 0.019, p: 2.4 },
  ];
  P.add(grp, pal.paint, loftZ(hgKeys));
  // vent slots on handguard sides
  for (let i = 0; i < (mg ? 7 : 4); i++) {
    const z = hg0 + 0.04 + (i * (hgLen - 0.06)) / (mg ? 6 : 3);
    for (const sx of [-1, 1])
      P.add(grp, pal.metal, boxAt(0.006, 0.016, 0.018, sx * (W * 0.5 - 0.004), 0.022, z, 0.002));
  }
  const barrelEnd = long ? 1.02 : pdw ? 0.52 : mg ? 0.86 : 0.72;
  const brl = barrelEnd - (hg0 + hgLen);
  P.add(
    grp,
    pal.metal,
    transformGeo(cyl(mg ? 0.0135 : 0.0105, brl + 0.05, 'z', 0.002, 20), [
      0,
      0.019,
      hg0 + hgLen + brl / 2 - 0.02,
    ]),
  );
  // muzzle device
  if (pdw) {
    P.add(
      grp,
      pal.metal,
      transformGeo(
        lathe(
          [
            [0.0001, 0],
            [0.022, 0.003],
            [0.024, 0.04],
            [0.024, 0.2],
            [0.021, 0.208],
            [0.0001, 0.208],
          ],
          28,
          { rings: 20 },
        ).rotateX(Math.PI / 2),
        [0, 0.019, barrelEnd - 0.06],
      ),
    );
  } else {
    const mz = lathe(
      [
        [0.0001, 0],
        [0.014, 0.004],
        [0.019, 0.012],
        [0.019, 0.026],
        [0.015, 0.03],
        [0.019, 0.038],
        [0.019, 0.06],
        [0.0125, 0.064],
        [0.0001, 0.064],
      ],
      24,
      { rings: 24 },
    );
    mz.rotateX(Math.PI / 2);
    P.add(grp, pal.metal, transformGeo(mz, [0, 0.019, barrelEnd - 0.05]));
    // brake ports
    for (let i = 0; i < 3; i++)
      P.add(
        grp,
        pal.poly,
        boxAt(0.04, 0.007, 0.006, 0, 0.019, barrelEnd - 0.04 + i * 0.011, 0.002),
      );
  }
  // gas block + front sight
  P.add(grp, pal.metal, boxAt(0.02, 0.026, 0.05, 0, 0.044, hg0 + hgLen - 0.04, 0.005));

  // ---- top rail + optic
  P.add(
    grp,
    pal.metal,
    boxAt(0.026, 0.01, long ? 0.46 : 0.5, 0, 0.094, long ? 0.0 : 0.04 + (pdw ? -0.04 : 0), 0.003),
  );
  for (let i = 0; i < 18; i++) {
    P.add(
      grp,
      pal.poly,
      boxAt(0.028, 0.005, 0.008, 0, 0.1, (long ? -0.22 : -0.2) + i * (long ? 0.025 : 0.024), 0.002),
    );
  }
  if (long) {
    // big scope
    const scope = lathe(
      [
        [0.0001, 0],
        [0.02, 0.004],
        [0.022, 0.07],
        [0.0175, 0.1],
        [0.0175, 0.22],
        [0.024, 0.25],
        [0.034, 0.3],
        [0.036, 0.36],
        [0.034, 0.39],
        [0.0001, 0.392],
      ],
      36,
      { rings: 40 },
    );
    scope.rotateX(Math.PI / 2);
    P.add(grp, pal.metal, transformGeo(scope, [0, 0.148, -0.2]));
    P.add(grp, pal.accent, transformGeo(cyl(0.018, 0.035, 'x', 0.004), [0.026, 0.158, -0.02]));
    P.add(grp, pal.accent, transformGeo(cyl(0.018, 0.035, 'y', 0.004), [0, 0.18, -0.03]));
    P.add(grp, pal.lens, transformGeo(new THREE.CircleGeometry(0.031, 28), [0, 0.148, 0.186]));
    P.add(
      grp,
      pal.lens,
      transformGeo(new THREE.CircleGeometry(0.0155, 20).rotateY(Math.PI), [0, 0.148, -0.2055]),
    );
    for (const z of [-0.05, 0.08])
      P.add(grp, pal.metal, boxAt(0.02, 0.05, 0.03, 0, 0.115, z, 0.004));
  } else {
    // holographic reflex sight
    P.add(grp, pal.metal, boxAt(0.05, 0.012, 0.075, 0, 0.108, -0.02, 0.004));
    P.add(
      grp,
      pal.poly,
      slab(
        [
          [-0.052, 0.114],
          [0.012, 0.114],
          [0.012, 0.16],
          [-0.052, 0.16],
        ],
        0.056,
        0.006,
        0.012,
      ),
    );
    P.add(
      grp,
      pal.lens,
      transformGeo(new THREE.PlaneGeometry(0.046, 0.04), [0, 0.139, -0.02], [0, 0, 0]),
    );
    P.add(grp, pal.glow, transformGeo(new THREE.CircleGeometry(0.003, 10), [0, 0.139, -0.0195]));
  }

  // ---- foregrip (left hand) + bipod/details
  const fgZ = long ? 0.36 : pdw ? 0.25 : mg ? 0.4 : 0.34;
  const fg = loft(
    [
      { y: 0.0, rx: 0.02, rf: 0.021, rb: 0.021, p: 2.8 },
      { y: -0.04, rx: 0.0185, rf: 0.0195, rb: 0.0195, p: 2.6 },
      { y: -0.095, rx: 0.02, rf: 0.021, rb: 0.021, p: 2.6 },
      { y: -0.115, rx: 0.017, rf: 0.0185, rb: 0.0185, p: 2.4 },
    ],
    { seg: 20, rings: 10, capBottom: true },
  );
  P.add(grp, pal.poly, transformGeo(fg, [0, -0.02, fgZ]));
  P.add(grp, pal.metal, boxAt(0.04, 0.012, 0.06, 0, -0.016, fgZ, 0.004));
  if (long || mg) {
    // folded bipod
    for (const s of [-1, 1]) {
      P.add(
        grp,
        pal.metal,
        tube(
          [
            new V3(s * 0.03, -0.02, hg0 + hgLen - 0.03),
            new V3(s * 0.05, -0.04, hg0 + hgLen + 0.12),
            new V3(s * 0.06, -0.045, hg0 + hgLen + 0.22),
          ],
          () => 0.0055,
          { radial: 8, tubular: 14, round: 0.004 },
        ),
      );
    }
  }
  // charging handle + ejection port + ammo readout
  P.add(grp, pal.metal, boxAt(0.012, 0.012, 0.04, -W / 2 - 0.006, 0.07, 0.06, 0.003));
  P.add(grp, pal.poly, boxAt(0.004, 0.026, 0.075, -W / 2 - 0.0006, 0.036, -0.075, 0.002));
  const dispMat = new THREE.MeshStandardMaterial({
    map: counterTexture(ammo),
    emissiveMap: counterTexture(ammo),
    emissive: 0xffffff,
    emissiveIntensity: 1.6,
    roughness: 0.4,
    name: 'ammoCounter',
  });
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.026), dispMat);
  disp.position.set(-W / 2 - 0.0035, 0.036, -0.075);
  disp.rotation.y = -Math.PI / 2;
  disp.name = 'ammoCounter';
  grp.add(disp);
  // accent stripe
  P.add(
    grp,
    pal.accent,
    slab(
      [
        [-0.2, 0.0],
        [-0.08, 0.0],
        [-0.06, -0.012],
        [-0.2, -0.012],
      ],
      W + 0.004,
      0.002,
      0.002,
    ),
  );
  // sling loops
  P.add(
    grp,
    pal.metal,
    tube(
      [
        new V3(0, 0.0, butt + 0.01),
        new V3(-0.02, -0.02, butt - 0.01),
        new V3(0, -0.04, butt + 0.01),
      ],
      () => 0.005,
      { radial: 8, tubular: 12, round: 0.003 },
    ),
  );

  P.flush();
  grp.scale.setScalar(scale);
  // grips in weapon-local space (pre-scale) -> convert
  const sc = scale;
  const R = gripFrame(0.0, -0.095 * sc, (pdw ? 0 : 0.0) * sc);
  const L = gripFrame(0.0, (-0.02 - 0.056) * sc, fgZ * sc);
  R.p.set(0, -0.095 * sc, 0);
  L.p.set(0, -0.078 * sc, fgZ * sc);
  grp.scale.setScalar(1);
  grp.children.forEach((c) => {
    c.scale.multiplyScalar(sc);
    c.position.multiplyScalar(sc);
  });
  void rad;
  return { group: grp, grips: { R, L } };
}
