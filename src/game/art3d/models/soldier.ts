/**
 * Colonial Defense Corps resistance fighters: human proportions (~7.3 heads), faded fatigues cut from
 * tapered, folded cloth, a plate carrier with pouches and partial hand-painted hard armour (chest plate,
 * shoulder plates, knee and shin guards), scarves, packs and tape, and a different head-gear per class.
 * Everything is matte and dirty; only goggle lenses and visors have any sheen. Built as a small rig
 * (hips, spine, chest, head, arms, legs) and posed with two-bone IK.
 */
import { Group, Mesh, PlaneGeometry, Quaternion, Vector3, type Texture } from 'three';
import type { MaterialLib } from '../materials';
import { drawChevron, decalTexture, numberDecal } from '../materials';
import { at, box, cyl, edged, plate, solveLimb, tbox, wedge } from './prims';
import { buildWeapon, type WeaponId } from './weapons';

export type SoldierClass = 'rifleman' | 'marksman' | 'heavy' | 'medic' | 'engineer' | 'scout';
export type SoldierPose = 'idle' | 'aim' | 'downed';

type Cloth = 'olive' | 'khaki' | 'grey' | 'black' | 'tan' | 'green' | 'brown' | 'drab';
type Paint = 'olive' | 'sand' | 'grey' | 'white' | 'dark' | 'rust' | 'khaki' | 'blue';

interface Spec {
  weapon: WeaponId;
  /** Width multiplier of the torso and limbs. */
  bulk: number;
  /** Overall height multiplier. */
  tall: number;
  number: string;
  trousers: Cloth;
  shirt: Cloth;
  vest: Cloth;
  plate: Paint;
  /** Second, mismatched plate colour (scavenged panels) and a third for patches. */
  plate2: Paint;
  patch: Paint;
}

const SPECS: Record<SoldierClass, Spec> = {
  rifleman: {
    weapon: 'cr7',
    bulk: 1,
    tall: 1,
    number: '07',
    plate2: 'rust',
    patch: 'khaki',
    trousers: 'olive',
    shirt: 'grey',
    vest: 'black',
    plate: 'olive',
  },
  marksman: {
    weapon: 'marksman',
    bulk: 0.95,
    tall: 1.02,
    number: '19',
    plate2: 'grey',
    patch: 'olive',
    trousers: 'brown',
    shirt: 'khaki',
    vest: 'brown',
    plate: 'sand',
  },
  heavy: {
    weapon: 'hmg',
    bulk: 1.24,
    tall: 1.04,
    number: '33',
    plate2: 'rust',
    patch: 'olive',
    trousers: 'grey',
    shirt: 'olive',
    vest: 'black',
    plate: 'dark',
  },
  medic: {
    weapon: 'smg',
    bulk: 0.96,
    tall: 0.99,
    number: '12',
    plate2: 'olive',
    patch: 'grey',
    trousers: 'khaki',
    shirt: 'tan',
    vest: 'tan',
    plate: 'white',
  },
  engineer: {
    weapon: 'cr7',
    bulk: 1.02,
    tall: 1,
    number: '24',
    plate2: 'dark',
    patch: 'rust',
    trousers: 'grey',
    shirt: 'khaki',
    vest: 'olive',
    plate: 'sand',
  },
  scout: {
    weapon: 'smg',
    bulk: 0.88,
    tall: 1.03,
    number: '05',
    plate2: 'rust',
    patch: 'sand',
    trousers: 'khaki',
    shirt: 'olive',
    vest: 'grey',
    plate: 'grey',
  },
};

const L_THIGH = 0.31;
const L_SHIN = 0.31;
const L_UP = 0.24;
const L_FORE = 0.22;
const HIP_Y = 0.75;
const SHOULDER_Y = 0.3; // above the chest pivot

export class SoldierModel {
  readonly root = new Group();
  readonly cls: SoldierClass;
  private readonly spec: Spec;
  private readonly body = new Group();
  private readonly hips = new Group();
  private readonly spine = new Group();
  private readonly chest = new Group();
  private readonly head = new Group();
  private readonly weapon: Group;
  private readonly arm: { u: Group; l: Group; hand: Group }[] = [];
  private readonly leg: { u: Group; l: Group; foot: Group }[] = [];
  /** side: +1 = character's left (+x), -1 = right (-x). */
  private readonly sides = [1, -1] as const;

  constructor(
    cls: SoldierClass,
    private readonly m: MaterialLib,
  ) {
    this.cls = cls;
    this.spec = SPECS[cls];
    this.root.add(this.body);
    this.body.add(this.hips);
    this.weapon = buildWeapon(this.spec.weapon, m);
    this.buildLegsAndHips();
    this.buildTorso();
    this.buildArms();
    this.buildHead();
    // The scout carries a short, cut-down carbine (smaller than everyone else's long guns).
    if (cls === 'scout') this.weapon.scale.setScalar(0.8);
    this.body.scale.setScalar(this.spec.tall);
    this.chest.add(this.weapon);
    this.root.traverse((o) => {
      const mm = o as Mesh;
      if (mm.isMesh) {
        mm.castShadow = true;
        mm.receiveShadow = true;
      }
    });
  }

  private get b(): number {
    return this.spec.bulk;
  }

  // ------------------------------------------------------------------ legs and hips

  private buildLegsAndHips(): void {
    const { m, b } = this;
    const trousers = m.fabric(this.spec.trousers);
    const pad = m.paint(this.spec.plate);
    const pad2 = m.paint(this.spec.plate2);
    const dark = m.fabric('black');
    const rub = m.rubber();
    this.hips.position.set(0, HIP_Y, 0);
    // Pelvis block, thick belt, pouches, holster, back pouch.
    this.hips.add(at(tbox(0.3 * b, 0.19, 0.27 * b, 0.17, 0.13, trousers), 0, -0.01, 0));
    this.hips.add(at(box(0.325 * b, 0.05, 0.21, 0.012, rub), 0, 0.065, 0));
    this.hips.add(at(box(0.06, 0.045, 0.02, 0.008, m.paint('rust')), 0, 0.065, 0.108));
    for (const s of this.sides)
      this.hips.add(
        edged(at(box(0.075, 0.09, 0.055, 0.012, m.fabric('olive')), s * 0.105 * b, 0.015, 0.1)),
      );
    this.hips.add(at(box(0.14, 0.08, 0.06, 0.01, m.fabric('tan')), 0, 0.03, -0.12));
    this.hips.add(at(box(0.05, 0.13, 0.08, 0.01, m.fabric('black')), -0.175 * b, -0.04, 0.02));
    // Abdomen: shirt block under the vest.
    this.spine.position.set(0, 0.07, 0);
    this.hips.add(this.spine);
    this.spine.add(
      at(tbox(0.29 * b, 0.19, 0.26 * b, 0.17, 0.2, m.fabric(this.spec.shirt)), 0, 0.09, 0),
    );
    // Legs.
    for (const s of this.sides) {
      const u = new Group();
      u.position.set(s * 0.1 * b, -0.02, 0);
      const l = new Group();
      l.position.set(0, -L_THIGH, 0);
      u.add(l);
      u.add(
        at(
          tbox(0.155 * b, 0.16 * b, 0.115 * b, 0.115 * b, L_THIGH + 0.04, trousers),
          0,
          -L_THIGH / 2 + 0.01,
          0,
        ),
      );
      // Cargo pocket on the outer thigh, with a tape stripe.
      u.add(
        edged(
          at(
            box(0.05, 0.11, 0.1, 0.01, m.fabric(this.spec.trousers === 'grey' ? 'olive' : 'grey')),
            s * 0.095 * b,
            -0.13,
            0,
          ),
        ),
      );
      l.add(
        at(
          tbox(0.112 * b, 0.11 * b, 0.088 * b, 0.088 * b, L_SHIN + 0.03, trousers),
          0,
          -L_SHIN / 2,
          -0.004,
        ),
      );
      // Knee guard: an angular wedge plate strapped on, shin plate below.
      const knee = edged(at(wedge(0.12 * b, 0.075, 0.06, s > 0 ? pad : pad2), 0, 0.012, 0.075 * b));
      knee.rotation.x = Math.PI;
      l.add(knee);
      l.add(at(box(0.125 * b, 0.014, 0.1, 0.004, dark), 0, -0.03, 0));
      l.add(
        edged(
          at(
            tbox(0.075 * b, 0.032, 0.058 * b, 0.028, 0.19, s > 0 ? pad2 : pad),
            0,
            -0.14,
            0.063 * b,
          ),
        ),
      );
      const foot = new Group();
      foot.position.set(0, -L_SHIN, 0);
      l.add(foot);
      // Boot: cuff, chunky block upper, wedge toe cap and a thick sole.
      foot.add(
        at(tbox(0.105 * b, 0.105 * b, 0.1 * b, 0.1 * b, 0.1, m.fabric('black')), 0, 0.045, -0.005),
      );
      foot.add(edged(at(box(0.094 * b, 0.07, 0.2, 0.012, m.fabric('brown')), 0, -0.01, 0.06)));
      foot.add(at(wedge(0.088 * b, 0.045, 0.08, m.paint('dark')), 0, 0.0, 0.17));
      foot.add(at(box(0.104 * b, 0.03, 0.245, 0.008, rub), 0, -0.05, 0.065));
      this.hips.add(u);
      this.leg.push({ u, l, foot });
    }
  }

  // ------------------------------------------------------------------ torso

  private buildTorso(): void {
    const { m, b, cls } = this;
    const sp = this.spec;
    const plate1 = m.paint(sp.plate);
    const plate2 = m.paint(sp.plate2);
    const patch = m.paint(sp.patch);
    const vest = m.fabric(sp.vest);
    const web = m.fabric('black');
    const shirt = m.fabric(sp.shirt);
    this.chest.position.set(0, 0.15, 0);
    this.spine.add(this.chest);
    // Chest: shirt block, boxy plate carrier, angular chest plate (cut corners).
    this.chest.add(at(tbox(0.33 * b, 0.2, 0.28 * b, 0.17, 0.34, shirt), 0, 0.16, 0));
    this.chest.add(edged(at(tbox(0.37 * b, 0.235, 0.3 * b, 0.2, 0.31, vest), 0, 0.165, 0)));
    const front = edged(
      plate(
        [
          [-0.115 * b, -0.1],
          [0.115 * b, -0.1],
          [0.13 * b, 0.06],
          [0.08 * b, 0.12],
          [-0.08 * b, 0.12],
          [-0.13 * b, 0.06],
        ],
        0.05,
        0.008,
        plate1,
      ),
    );
    front.rotation.x = -0.06;
    this.chest.add(at(front, 0, 0.2, 0.128 * b + 0.02));
    // Mismatched lower panel (scavenged) and a patch of tape.
    this.chest.add(edged(at(box(0.22 * b, 0.07, 0.04, 0.01, plate2), 0, 0.08, 0.145 * b + 0.01)));
    this.chest.add(at(box(0.05, 0.04, 0.012, 0.002, m.hazard()), 0.1 * b, 0.23, 0.18 * b + 0.01));
    this.chest.add(edged(at(box(0.2 * b, 0.19, 0.045, 0.012, patch), 0, 0.19, -0.125 * b)));
    for (let i = -1; i <= 1; i++)
      this.chest.add(
        edged(
          at(
            box(0.07 * b, 0.09, 0.05, 0.01, m.fabric(sp.vest === 'black' ? 'olive' : 'black')),
            i * 0.082 * b,
            0.025,
            0.162 * b,
          ),
        ),
      );
    const strap = box(0.02, 0.28, 0.012, 0.003, web);
    strap.rotation.z = 0.6;
    this.chest.add(at(strap, 0.0, 0.18, 0.19 * b));
    // Neck block and the scarf as a folded wedge.
    this.chest.add(at(box(0.09, 0.1, 0.09, 0.012, m.skin()), 0, 0.34, 0.005));
    const scarfCol: Cloth =
      cls === 'heavy' ? 'black' : cls === 'medic' ? 'green' : cls === 'marksman' ? 'tan' : 'khaki';
    this.chest.add(edged(at(tbox(0.2, 0.17, 0.24, 0.2, 0.07, m.fabric(scarfCol)), 0, 0.315, 0.01)));
    const tail = wedge(0.07, 0.14, 0.05, m.fabric(scarfCol));
    tail.rotation.set(0.15, 0, 0.12);
    this.chest.add(at(tail, 0.05, 0.25, 0.12));
    // Stencilled corps chevron.
    const chev = decalTexture(
      (g, w, h) => drawChevron(g, w / 2, h / 2, w * 0.36, 'rgba(236,232,214,0.92)'),
      128,
      128,
    );
    this.chest.add(
      at(plateDecal(m, 'chev', chev, 0.08, 0.08), -0.06 * b, 0.215, 0.128 * b + 0.047),
    );
    this.buildPack();
    if (cls === 'medic') {
      this.chest.add(
        at(box(0.26 * b, 0.036, 0.056, 0.008, m.fabric('green')), 0, 0.26, 0.128 * b + 0.002),
      );
    }
    if (cls === 'heavy') {
      this.chest.add(
        edged(at(tbox(0.28 * b, 0.07, 0.22 * b, 0.07, 0.14, m.paint('dark')), 0, 0.06, 0.16 * b)),
      );
      this.chest.add(edged(at(box(0.27 * b, 0.075, 0.07, 0.014, patch), 0, 0.3, 0.12 * b)));
    }
    this.head.position.set(0, 0.375, 0.012);
    this.chest.add(this.head);

    // Shoulder armour. The left shoulder always carries one big scavenged angular plate (layered
    // wedge + slab) with the number stencilled; the right gets a small strapped pad (heavy: both big).
    for (const s of this.sides) {
      const shoulder = new Group();
      shoulder.position.set(s * 0.235 * b, SHOULDER_Y - 0.035, 0);
      this.chest.add(shoulder);
      shoulder.add(at(box(0.1, 0.11, 0.11, 0.014, shirt), s * 0.0, 0.0, 0)); // sleeve cap block
      const big = s > 0 || cls === 'heavy';
      const k = cls === 'heavy' ? 1.2 : cls === 'scout' ? 0.8 : 1.0;
      const mat = s > 0 ? plate1 : plate2;
      if (big) {
        const slab = edged(
          at(tbox(0.12 * k, 0.15 * k, 0.17 * k, 0.17 * k, 0.045, mat), s * 0.03, 0.065, 0),
        );
        slab.rotation.z = -s * 0.32;
        shoulder.add(slab);
        const lame = edged(
          at(box(0.1 * k, 0.03, 0.15 * k, 0.008, s > 0 ? patch : plate1), s * 0.065, 0.03, 0),
        );
        lame.rotation.z = -s * 0.7;
        shoulder.add(lame);
        if (s > 0) {
          const num = plateDecal(
            m,
            `num_${sp.number}`,
            numberDecal(sp.number, '#f4f1e2'),
            0.1,
            0.075,
          );
          num.rotation.order = 'YXZ';
          num.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
          num.position.set(s * 0.03 + 0.012, 0.065 + 0.0235 + 0.04, 0);
          num.rotation.z = -Math.PI / 2 + s * 0.0;
          num.rotation.x = -Math.PI / 2 + 0.32 * 0;
          shoulder.add(num);
        }
      } else {
        shoulder.add(
          edged(at(box(0.07, 0.04, 0.12, 0.008, m.fabric('black')), s * 0.03, 0.065, 0)),
        );
      }
    }
  }

  private buildPack(): void {
    const { m, b, cls } = this;
    const c = this.chest;
    const canvas = m.fabric(cls === 'heavy' ? 'black' : 'olive');
    // Rucksack: blocky pack, bedroll prism on top, canteen on the side.
    c.add(edged(at(tbox(0.25 * b, 0.12, 0.3 * b, 0.15, 0.3, canvas), 0, 0.15, -0.22 * b)));
    c.add(edged(at(box(0.2 * b, 0.1, 0.07, 0.012, m.fabric('tan')), 0, 0.06, -0.3 * b)));
    const roll = cyl(0.05, 0.05, 0.32 * b, m.fabric('khaki'), 6);
    roll.rotation.z = Math.PI / 2;
    c.add(at(roll, 0, 0.32, -0.22 * b));
    c.add(at(cyl(0.04, 0.04, 0.13, m.fabric('olive'), 6), 0.14 * b, 0.1, -0.22 * b));
    // Radio set; only the rifleman carries a short whip antenna.
    c.add(edged(at(box(0.055, 0.11, 0.05, 0.01, m.gunDark()), -0.09 * b, 0.22, -0.3 * b)));
    if (cls === 'rifleman') {
      const ant = at(cyl(0.004, 0.006, 0.26, m.blackMetal(), 4), -0.09 * b, 0.4, -0.3 * b);
      ant.rotation.set(-0.1, 0, 0.12);
      c.add(ant);
    }
    if (cls === 'scout') {
      // Antenna rig: two tall whips, a folded dish and a cable run, so the scout reads at a glance.
      for (const [x, tilt] of [
        [-0.09, 0.14],
        [0.1, -0.1],
      ] as const) {
        const whip = at(cyl(0.004, 0.006, 0.55, m.blackMetal(), 4), x * b, 0.55, -0.3 * b);
        whip.rotation.set(-0.08, 0, tilt);
        c.add(whip);
      }
      const dish = edged(at(cyl(0.09, 0.02, 0.03, m.gunmetal(), 6), 0.02 * b, 0.46, -0.3 * b));
      dish.rotation.x = 1.2;
      c.add(dish);
      c.add(edged(at(box(0.07, 0.07, 0.05, 0.01, m.gunDark()), 0.1 * b, 0.22, -0.3 * b)));
    }
    if (cls === 'medic') {
      // Boxy med pack: faded white shell with green bands (no cross emblem).
      c.add(
        edged(at(tbox(0.27 * b, 0.12, 0.3 * b, 0.14, 0.28, m.paint('white')), 0, 0.15, -0.29 * b)),
      );
      for (const y of [0.06, 0.24])
        c.add(at(box(0.31 * b, 0.036, 0.14, 0.008, m.fabric('green')), 0, y, -0.29 * b));
    }
    if (cls === 'heavy') {
      c.add(edged(at(box(0.32 * b, 0.27, 0.15, 0.02, m.paint('dark')), 0, 0.15, -0.3 * b)));
      const tank = cyl(0.09, 0.09, 0.2, m.gunmetal(), 6);
      tank.rotation.x = Math.PI / 2;
      c.add(edged(at(tank, 0, 0.12, -0.42 * b)));
    }
    if (cls === 'engineer') {
      c.add(edged(at(box(0.32 * b, 0.25, 0.13, 0.02, m.engineerPlate()), 0, 0.15, -0.3 * b)));
      c.add(at(box(0.04, 0.14, 0.05, 0.01, m.gunDark()), 0.1, 0.4, -0.3 * b));
    }
    if (cls === 'marksman') {
      c.add(at(cyl(0.035, 0.035, 0.36, m.gunDark(), 6), -0.12 * b, 0.2, -0.34 * b)); // spare scope tube
    }
  }

  // ------------------------------------------------------------------ arms

  private buildArms(): void {
    const { m, b, cls } = this;
    const sp = this.spec;
    const sleeve = m.fabric(sp.shirt);
    const glove = m.fabric('black');
    const plate = m.paint(sp.plate2);
    for (const s of this.sides) {
      const u = new Group();
      u.position.set(s * 0.235 * b, SHOULDER_Y - 0.03, 0);
      const l = new Group();
      l.position.set(0, -L_UP, 0);
      u.add(l);
      u.add(
        at(
          tbox(0.115 * b, 0.115 * b, 0.092 * b, 0.092 * b, L_UP + 0.03, sleeve),
          0,
          -L_UP / 2 + 0.005,
          0,
        ),
      );
      l.add(
        at(
          tbox(0.095 * b, 0.09 * b, 0.076 * b, 0.076 * b, L_FORE + 0.02, sleeve),
          0,
          -L_FORE / 2,
          0,
        ),
      );
      l.add(edged(at(wedge(0.1 * b, 0.06, 0.05, plate), 0, 0.0, -0.06))); // elbow guard
      // Tape wrap at the wrist, forearm tape stripe.
      l.add(at(box(0.082 * b, 0.025, 0.082 * b, 0.004, m.fabric('tan')), 0, -0.1, 0));
      const hand = new Group();
      hand.position.set(0, -L_FORE, 0);
      l.add(hand);
      hand.add(at(box(0.08 * b, 0.1, 0.085, 0.012, glove), 0, -0.035, 0));
      this.chest.add(u);
      this.arm.push({ u, l, hand });
    }
    // Class marks on the sleeves.
    const L = this.arm[0] as { u: Group; l: Group };
    if (cls === 'medic') {
      L.u.add(at(box(0.12 * b, 0.07, 0.12 * b, 0.008, m.fabric('green')), 0, -0.1, 0)); // green armband
    }
    if (cls === 'engineer') {
      L.l.add(at(box(0.05, 0.08, 0.06, 0.012, m.engineerPlate()), 0.05, -0.12, 0));
    }
  }

  // ------------------------------------------------------------------ head

  private buildHead(): void {
    const { m, cls } = this;
    const h = this.head;
    const plate1 = m.paint(this.spec.plate);
    const plate2 = m.paint(this.spec.plate2);
    // Head block (matte skin) always present so no helmet ever shows daylight.
    h.add(at(tbox(0.15, 0.17, 0.13, 0.15, 0.17, m.skin()), 0, 0.085, 0.004));
    h.add(at(box(0.035, 0.04, 0.045, 0.006, m.skin()), 0, 0.06, 0.092)); // nose
    const band = (y: number): void => {
      h.add(at(box(0.215, 0.022, 0.225, 0.004, m.fabric('black')), 0, y, -0.012));
    };
    const goggles = (tint: 'amber' | 'red' | 'blue', up: boolean): void => {
      for (const sx of [-1, 1]) {
        const g = new Group();
        g.add(edged(box(0.062, 0.04, 0.022, 0.006, m.rubber())));
        g.add(at(box(0.048, 0.028, 0.008, 0.002, m.lens(tint)), 0, 0, 0.012));
        if (up) {
          g.position.set(sx * 0.04, 0.178, 0.085);
          g.rotation.x = -0.85;
        } else {
          g.position.set(sx * 0.044, 0.1, 0.11);
          g.rotation.y = sx * 0.2;
        }
        h.add(g);
      }
      band(up ? 0.165 : 0.1);
    };
    // Balaclava / face wrap: a fabric shell over the whole head block so only a dark eye slit shows.
    const wrap = (col: Cloth): void => {
      h.add(edged(at(tbox(0.158, 0.178, 0.138, 0.158, 0.176, m.fabric(col)), 0, 0.085, 0.004)));
      h.add(at(box(0.11, 0.026, 0.01, 0.002, m.skin()), 0, 0.105, 0.083)); // shadowed eye slit
    };
    const mask = (col: Cloth): void => {
      h.add(at(wedge(0.15, 0.08, 0.06, m.fabric(col)), 0, 0.025, 0.09).rotateX(Math.PI));
    };
    // Combat helmet: shell block, flat crown, angular brim, ear cups.
    const helmet = (cover: Cloth, trim: Paint): void => {
      h.add(edged(at(tbox(0.17, 0.2, 0.225, 0.245, 0.1, m.fabric(cover)), 0, 0.175, -0.012)));
      h.add(edged(at(tbox(0.12, 0.16, 0.17, 0.2, 0.05, m.fabric(cover)), 0, 0.245, -0.014)));
      const brim = edged(at(box(0.2, 0.02, 0.07, 0.006, m.paint(trim)), 0, 0.15, 0.125));
      brim.rotation.x = 0.35;
      h.add(brim);
      for (const s of this.sides)
        h.add(at(box(0.03, 0.07, 0.085, 0.008, m.gunDark()), s * 0.125, 0.07, 0.0));
    };
    if (cls === 'rifleman' || cls === 'engineer') {
      helmet(cls === 'rifleman' ? 'olive' : 'khaki', 'dark');
      // Scrim net and a primer patch on the cover.
      h.add(at(box(0.09, 0.012, 0.1, 0.002, m.paint('rust')), 0.05, 0.272, -0.02));
      wrap(cls === 'rifleman' ? 'black' : 'grey');
      goggles(cls === 'rifleman' ? 'amber' : 'blue', cls === 'engineer');
      mask('black');
    } else if (cls === 'heavy') {
      // Full faceplate: armoured shell, an angular plate over the whole face with a visor slit.
      helmet('drab', 'dark');
      h.add(edged(at(tbox(0.21, 0.07, 0.235, 0.255, 0.1, plate2), 0, 0.2, -0.01)));
      const face = edged(
        plate(
          [
            [-0.095, 0.06],
            [0.095, 0.06],
            [0.1, -0.02],
            [0.05, -0.08],
            [-0.05, -0.08],
            [-0.1, -0.02],
          ],
          0.04,
          0.008,
          plate1,
        ),
      );
      h.add(at(face, 0, 0.07, 0.108));
      h.add(at(box(0.16, 0.024, 0.01, 0.002, m.lens('amber')), 0, 0.105, 0.132));
      h.add(edged(at(cyl(0.035, 0.04, 0.06, m.gunDark(), 6).rotateX(Math.PI / 2), 0, 0.0, 0.145)));
      for (const s of this.sides)
        h.add(edged(at(box(0.04, 0.1, 0.1, 0.012, plate2), s * 0.125, 0.06, 0.0)));
    } else if (cls === 'marksman') {
      // Hood: peaked block with a forward lip, half mask, one scope monocular, ragged cloak planes.
      const drab = m.fabric('drab');
      h.add(edged(at(tbox(0.17, 0.22, 0.25, 0.27, 0.13, drab), 0, 0.17, -0.03)));
      const peak = edged(at(wedge(0.2, 0.06, 0.1, drab), 0, 0.2, 0.115));
      peak.rotation.x = Math.PI;
      h.add(peak);
      h.add(at(tbox(0.14, 0.2, 0.2, 0.26, 0.2, drab), 0, 0.12, -0.12));
      wrap('drab');
      mask('drab');
      h.add(at(cyl(0.025, 0.028, 0.08, m.gunDark(), 6).rotateX(Math.PI / 2), -0.05, 0.1, 0.13));
      h.add(at(box(0.026, 0.026, 0.01, 0.002, m.lens('red')), -0.05, 0.1, 0.173));
      band(0.12);
      // Cloak: a few flat jagged planes hung from the shoulders (thin extruded polygons).
      const cloak = (
        pts: [number, number][],
        x: number,
        z: number,
        ry: number,
        rx: number,
      ): void => {
        const p = edged(
          plate(pts, 0.012, 0.003, m.fabric(cls === 'marksman' ? 'drab' : 'olive')),
          0.18,
        );
        p.position.set(x, 0.3, z);
        p.rotation.set(rx, ry, 0);
        this.chest.add(p);
      };
      cloak(
        [
          [-0.2, 0],
          [0.2, 0],
          [0.26, -0.28],
          [0.12, -0.42],
          [0.02, -0.3],
          [-0.1, -0.48],
          [-0.24, -0.3],
        ],
        0,
        -0.2,
        Math.PI,
        0.12,
      );
      cloak(
        [
          [-0.15, 0],
          [0.15, 0],
          [0.19, -0.22],
          [0.05, -0.34],
          [-0.08, -0.2],
          [-0.2, -0.3],
        ],
        0.23,
        -0.04,
        -Math.PI / 2 + 0.2,
        0.1,
      );
      cloak(
        [
          [-0.15, 0],
          [0.15, 0],
          [0.22, -0.3],
          [0.08, -0.22],
          [-0.04, -0.4],
          [-0.18, -0.26],
        ],
        -0.23,
        -0.04,
        Math.PI / 2 - 0.2,
        0.1,
      );
    } else if (cls === 'medic') {
      // Soft patrol cap: low block with a short brim, headset boom, bandana; face open.
      const g = m.fabric('green');
      h.add(edged(at(tbox(0.15, 0.19, 0.2, 0.225, 0.075, g), 0, 0.185, -0.012)));
      h.add(edged(at(box(0.14, 0.014, 0.07, 0.004, g), 0, 0.165, 0.125)).rotateX(0.2));
      wrap('grey'); // pulled-up neck gaiter and a dark smear across the eyes keep the face in shadow
      band(0.14);
      for (const s of this.sides)
        h.add(at(box(0.03, 0.06, 0.05, 0.008, m.gunDark()), s * 0.098, 0.075, 0.0));
      h.add(at(box(0.006, 0.006, 0.1, 0.002, m.gunDark()), 0.085, 0.03, 0.05));
      mask('grey');
      for (const sx of [-1, 1])
        h.add(at(box(0.016, 0.016, 0.01, 0.002, m.rubber()), sx * 0.032, 0.1, 0.087));
    } else {
      // Scout: deep hood with a long cowl down the back, face wrap, slim half-visor and a headset boom.
      const olive = m.fabric('olive');
      h.add(edged(at(tbox(0.17, 0.22, 0.24, 0.26, 0.11, olive), 0, 0.17, -0.02)));
      h.add(edged(at(tbox(0.15, 0.2, 0.2, 0.26, 0.2, olive), 0, 0.1, -0.12)));
      const cowl = edged(at(wedge(0.2, 0.1, 0.12, olive), 0, 0.17, 0.112));
      cowl.rotation.x = Math.PI;
      h.add(cowl);
      wrap('black');
      h.add(at(box(0.19, 0.03, 0.02, 0.004, m.lens('blue')), 0, 0.1, 0.1));
      mask('black');
      h.add(at(box(0.006, 0.006, 0.1, 0.002, m.gunDark()), 0.09, 0.05, 0.05));
    }
  }

  // ------------------------------------------------------------------ poses

  /** Plant a boot at `foot` (body space, ankle position) with a yaw, knee pushed toward `knee`. */
  private setLeg(i: number, foot: Vector3, yaw: number, knee: Vector3): void {
    const leg = this.leg[i] as { u: Group; l: Group; foot: Group };
    const world = this.body.localToWorld(foot.clone());
    const local = this.hips.worldToLocal(world).sub(leg.u.position);
    local.add(leg.u.position);
    solveLimb(leg.u, leg.l, L_THIGH, L_SHIN, local, knee);
    leg.u.updateWorldMatrix(true, true);
    const lq = leg.l.getWorldQuaternion(new Quaternion());
    const bq = this.body.getWorldQuaternion(new Quaternion());
    const yq = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
    leg.foot.quaternion.copy(lq.invert()).multiply(bq).multiply(yq);
  }

  private setArm(i: number, target: Vector3, pole: Vector3): void {
    const a = this.arm[i] as { u: Group; l: Group; hand: Group };
    solveLimb(a.u, a.l, L_UP, L_FORE, target, pole);
    // Hand follows the forearm; tilt it to hold the weapon.
    a.hand.rotation.set(-0.2, 0, 0);
  }

  pose(name: SoldierPose): void {
    const w = this.weapon;
    this.body.rotation.set(0, 0, 0);
    this.body.position.set(0, 0, 0);
    this.hips.rotation.set(0, 0, 0);
    this.spine.rotation.set(0, 0, 0);
    this.chest.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.hips.position.set(0, HIP_Y, 0);
    if (w.parent !== this.chest) this.chest.add(w);
    const L = 0;
    const R = 1;
    if (name === 'idle') {
      // Relaxed ready stance: weight on the right leg, weapon across the body at low ready.
      this.hips.position.set(0, HIP_Y - 0.01, 0);
      this.hips.rotation.set(0, -0.12, 0.02);
      this.spine.rotation.set(0.03, 0.12, -0.02);
      this.chest.rotation.set(0.04, 0.08, 0);
      this.head.rotation.set(-0.18, -0.1, 0);
      w.position.set(-0.07, 0.1, 0.19);
      w.rotation.set(0.52, 0.16, 0.0);
      this.root.updateMatrixWorld(true);
      this.setLeg(L, new Vector3(0.12 * this.b, 0.065, 0.03), 0.18, new Vector3(0, 0, 1));
      this.setLeg(R, new Vector3(-0.12 * this.b, 0.065, -0.04), -0.2, new Vector3(0, 0, 1));
      this.holdWeapon();
    } else if (name === 'aim') {
      // Braced firing stance, blading to the target, rifle shouldered.
      this.hips.position.set(0, HIP_Y - 0.045, 0);
      this.hips.rotation.set(0, 0.5, 0);
      this.spine.rotation.set(0.0, 0.0, 0.0);
      this.chest.rotation.set(-0.02, 0.18, 0);
      this.head.rotation.set(-0.12, -0.55, 0.12);
      w.position.set(-0.12, 0.255, 0.1);
      w.rotation.set(-0.02, -0.0, 0);
      this.root.updateMatrixWorld(true);
      this.setLeg(L, new Vector3(0.2 * this.b, 0.065, 0.2), 0.5, new Vector3(0, 0, 1));
      this.setLeg(R, new Vector3(-0.14 * this.b, 0.065, -0.18), -0.1, new Vector3(0.3, 0, 1));
      this.holdWeapon();
    } else {
      // Downed: lying on the back, limbs loose, weapon dropped beside the body.
      this.body.rotation.set(-Math.PI / 2, 0, 0);
      this.body.position.set(0, 0.17, 0.2);
      this.hips.rotation.set(0, 0.0, 0.0);
      this.spine.rotation.set(0.1, 0.0, 0.0);
      this.chest.rotation.set(0.0, 0.3, 0.1);
      this.head.rotation.set(0.1, -0.5, 0.2);
      this.root.updateMatrixWorld(true);
      this.setLeg(L, new Vector3(0.2, 0.065, 0.12), 0.3, new Vector3(0.1, 0.0, 1));
      this.setLeg(R, new Vector3(-0.18, 0.065, -0.12), -0.5, new Vector3(-0.2, 0, 1));
      this.root.add(w);
      w.position.set(-0.32, 0.03, 0.15);
      w.rotation.set(0, 1.2, Math.PI / 2 - 0.05);
      this.setArm(L, new Vector3(0.28 * this.b, 0.02, 0.08), new Vector3(0.5, 0, -0.5));
      this.setArm(R, new Vector3(-0.2 * this.b, 0.0, 0.16), new Vector3(-0.5, 0, -0.5));
    }
    this.root.updateMatrixWorld(true);
  }

  /** Put both hands on the weapon (right hand on the grip, left on the fore-end). */
  private holdWeapon(): void {
    const w = this.weapon;
    w.updateMatrix();
    const grip = (w.userData.grip as Vector3).clone().applyMatrix4(w.matrix);
    const fore = (w.userData.fore as Vector3).clone().applyMatrix4(w.matrix);
    const shoulderL = (this.arm[0] as { u: Group }).u.position;
    const shoulderR = (this.arm[1] as { u: Group }).u.position;
    // Character's left arm (+x) takes the fore-end, the right arm the grip.
    void shoulderL;
    void shoulderR;
    this.setArm(0, fore, new Vector3(0.6, -0.9, -0.2));
    this.setArm(1, grip, new Vector3(-0.7, -0.8, -0.3));
  }

  dispose(): void {
    /* geometries are tiny; the foundry's context teardown frees them */
  }
}

/** A flat decal quad (alpha texture) sitting just off a surface. */
function plateDecal(m: MaterialLib, name: string, map: Texture, w: number, h: number): Mesh {
  return new Mesh(new PlaneGeometry(w, h), m.decal(name, map));
}

export const SOLDIER_HEIGHT = 1.58;
