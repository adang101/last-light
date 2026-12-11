/**
 * Colonial Defense Corps resistance fighters: human proportions (~7.3 heads), faded fatigues cut from
 * tapered, folded cloth, a plate carrier with pouches and partial hand-painted hard armour (chest plate,
 * shoulder plates, knee and shin guards), scarves, packs and tape, and a different head-gear per class.
 * Everything is matte and dirty; only goggle lenses and visors have any sheen. Built as a small rig
 * (hips, spine, chest, head, arms, legs) and posed with two-bone IK.
 */
import {
  CylinderGeometry,
  Group,
  Mesh,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type Material,
  type Texture,
} from 'three';
import type { MaterialLib } from '../materials';
import { drawChevron, decalTexture, numberDecal } from '../materials';
import { at, box, capsule, cyl, lathe, shell, solveLimb, sphere, taper, torus } from './prims';
import { buildWeapon, type WeaponId } from './weapons';

export type SoldierClass = 'rifleman' | 'marksman' | 'heavy' | 'medic' | 'engineer' | 'scout';
export type SoldierPose = 'idle' | 'aim' | 'downed';

type Cloth = 'olive' | 'khaki' | 'grey' | 'black' | 'tan' | 'green' | 'brown' | 'drab';
type Paint = 'olive' | 'sand' | 'grey' | 'white' | 'dark';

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
}

const SPECS: Record<SoldierClass, Spec> = {
  rifleman: {
    weapon: 'cr7',
    bulk: 1,
    tall: 1,
    number: '07',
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
    const dark = m.fabric('black');
    const rub = m.rubber();
    this.hips.position.set(0, HIP_Y, 0);
    // Pelvis in cloth, a thick belt with pouches, a holster and a back pouch.
    this.hips.add(at(sphere(0.1, trousers, 1.7 * b, 1.05, 1.15), 0, -0.01, 0));
    const belt = cyl(0.155 * b, 0.15 * b, 0.05, rub, 22);
    belt.scale.z = 0.76;
    this.hips.add(at(belt, 0, 0.065, 0));
    this.hips.add(at(box(0.05, 0.04, 0.02, 0.012, m.blackMetal()), 0, 0.065, 0.118 * b));
    for (const s of this.sides)
      this.hips.add(
        at(box(0.07, 0.085, 0.05, 0.02, m.fabric('olive')), s * 0.1 * b, 0.015, 0.115 * b),
      );
    this.hips.add(at(box(0.13, 0.07, 0.055, 0.022, m.fabric('tan')), 0, 0.03, -0.12 * b));
    this.hips.add(at(box(0.05, 0.12, 0.07, 0.022, m.fabric('black')), -0.165 * b, -0.04, 0.02));
    // Abdomen: a shirt under the vest.
    this.spine.position.set(0, 0.07, 0);
    this.hips.add(this.spine);
    this.spine.add(
      at(
        taper(0.135 * b, 0.145 * b, 0.2, m.fabric(this.spec.shirt), { folds: 0.03, sz: 0.76 }),
        0,
        0.09,
        0,
      ),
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
          taper(0.092 * b, 0.07 * b, L_THIGH + 0.05, trousers, { folds: 0.045, phase: s }),
          0,
          -L_THIGH / 2 + 0.01,
          0,
        ),
      );
      // Cargo pocket on the outer thigh.
      u.add(
        at(
          box(0.04, 0.1, 0.085, 0.018, m.fabric(this.spec.trousers === 'grey' ? 'olive' : 'grey')),
          s * 0.085 * b,
          -0.13,
          0.0,
        ),
      );
      l.add(
        at(
          taper(0.07 * b, 0.05 * b, L_SHIN + 0.03, trousers, { folds: 0.05, phase: s * 2 }),
          0,
          -L_SHIN / 2,
          -0.004,
        ),
      );
      // Knee guard: a rounded painted cap strapped on.
      const knee = sphere(0.07, pad, 1.15 * b, 0.95, 0.65);
      l.add(at(knee, 0, 0.01, 0.062 * b));
      l.add(at(torus(0.062 * b, 0.011, dark), 0, -0.03, 0));
      // Shin guard.
      const shin = taper(0.046 * b, 0.036 * b, 0.19, pad, { sz: 0.55 });
      l.add(at(shin, 0, -0.14, 0.05 * b));
      const foot = new Group();
      foot.position.set(0, -L_SHIN, 0);
      l.add(foot);
      // Boot: cuff, rounded upper, toe cap and a chunky sole.
      foot.add(
        at(taper(0.056 * b, 0.05 * b, 0.12, m.fabric('black'), { folds: 0.03 }), 0, 0.045, -0.005),
      );
      const upper = capsule(0.054 * b, 0.1, m.fabric('brown'));
      upper.rotation.x = Math.PI / 2;
      foot.add(at(upper, 0, -0.002, 0.075));
      foot.add(at(sphere(0.05, rub, 1.1 * b, 0.4, 2.3), 0, -0.05, 0.065));
      foot.add(at(sphere(0.045, m.paint('dark'), 1.0 * b, 0.55, 0.8), 0, 0.015, 0.145));
      this.hips.add(u);
      this.leg.push({ u, l, foot });
    }
  }

  // ------------------------------------------------------------------ torso

  private buildTorso(): void {
    const { m, b, cls } = this;
    const sp = this.spec;
    const plate = m.paint(sp.plate);
    const vest = m.fabric(sp.vest);
    const web = m.fabric('black');
    const shirt = m.fabric(sp.shirt);
    this.chest.position.set(0, 0.15, 0);
    this.spine.add(this.chest);
    // Chest: shirt, plate carrier (an ellipsoid vest) and plates.
    this.chest.add(at(taper(0.15 * b, 0.14 * b, 0.34, shirt, { sz: 0.78 }), 0, 0.16, 0));
    this.chest.add(at(sphere(0.2, vest, 0.95 * b, 0.9, 0.62), 0, 0.15, 0.0));
    // Front plate and a smaller back plate, painted and scuffed.
    const front = box(0.24 * b, 0.22, 0.05, 0.026, plate, 4);
    front.rotation.x = -0.05;
    this.chest.add(at(front, 0, 0.185, 0.115 * b));
    this.chest.add(at(box(0.22 * b, 0.2, 0.045, 0.024, plate, 4), 0, 0.19, -0.115 * b));
    // Mag pouches, a radio pouch and a utility strap across the carrier.
    for (let i = -1; i <= 1; i++)
      this.chest.add(
        at(
          box(0.065 * b, 0.085, 0.045, 0.02, m.fabric(sp.vest === 'black' ? 'olive' : 'black')),
          i * 0.075 * b,
          0.045,
          0.125 * b,
        ),
      );
    const strap = taper(0.012, 0.012, 0.25, web, { sz: 1 });
    strap.rotation.z = 0.7;
    this.chest.add(at(strap, 0.0, 0.18, 0.148 * b));
    // Shoulder yoke straps (padded) over each shoulder.
    for (const s of this.sides) {
      const yoke = taper(0.034, 0.03, 0.15, vest, { sz: 0.7 });
      yoke.rotation.z = -s * 1.28;
      this.chest.add(at(yoke, s * 0.13 * b, 0.285, 0));
    }
    // Neck, scarf / gaiter.
    this.chest.add(at(taper(0.048, 0.056, 0.13, m.skin()), 0, 0.34, 0.005));
    const scarfCol: Cloth =
      cls === 'heavy' ? 'black' : cls === 'medic' ? 'green' : cls === 'marksman' ? 'tan' : 'khaki';
    const scarf = torus(0.066, 0.032, m.fabric(scarfCol));
    scarf.rotation.x = Math.PI / 2 - 0.25;
    this.chest.add(at(scarf, 0, 0.318, 0.012));
    this.chest.add(at(sphere(0.045, m.fabric(scarfCol), 1.0, 0.8, 0.8), 0.04, 0.29, 0.07));
    // Stencilled corps chevron and the soldier's number on the chest plate.
    const chev = decalTexture(
      (g, w, h) => drawChevron(g, w / 2, h / 2, w * 0.36, 'rgba(236,232,214,0.92)'),
      128,
      128,
    );
    this.chest.add(
      at(plateDecal(m, 'chev', chev, 0.075, 0.075), -0.065 * b, 0.215, 0.1425 * b + 0.0),
    );
    this.buildPack();
    if (cls === 'medic') {
      // Green stripe across the plate (no cross emblem).
      this.chest.add(
        at(box(0.25 * b, 0.034, 0.054, 0.012, m.fabric('green')), 0, 0.255, 0.117 * b),
      );
    }
    if (cls === 'heavy') {
      this.chest.add(at(box(0.27 * b, 0.12, 0.06, 0.03, m.paint('dark'), 4), 0, 0.07, 0.14 * b)); // apron plate
      this.chest.add(at(box(0.26 * b, 0.07, 0.05, 0.025, m.paint('sand'), 3), 0, 0.28, 0.1 * b)); // collar plate
    }
    this.head.position.set(0, 0.375, 0.012);
    this.chest.add(this.head);

    // Shoulder armour: the left shoulder always carries a painted plate with the number on top; the
    // heavy wears two big ones, the marksman's sit under his cloak, the scout's is small.
    for (const s of this.sides) {
      const shoulder = new Group();
      shoulder.position.set(s * 0.225 * b, SHOULDER_Y - 0.035, 0);
      this.chest.add(shoulder);
      shoulder.add(at(sphere(0.065, shirt, 1, 0.95, 1), s * 0.012, 0.0, 0)); // sleeve cap
      const wears = s > 0 || cls === 'heavy';
      if (!wears) continue;
      const big = cls === 'heavy' ? 1.2 : cls === 'scout' ? 0.78 : 1.0;
      const cap = shell(0.115, plate, {
        thetaLen: Math.PI * 0.5,
        sx: 1.12 * big,
        sy: 0.7 * big,
        sz: 1.08 * big,
      });
      cap.position.set(s * 0.03, 0.012, 0);
      cap.rotation.z = -s * 0.28;
      shoulder.add(cap);
      const lame = shell(0.12, m.paint(sp.plate === 'dark' ? 'olive' : 'dark'), {
        thetaStart: Math.PI * 0.33,
        thetaLen: Math.PI * 0.2,
        sx: 1.12 * big,
        sy: 0.7 * big,
        sz: 1.1 * big,
      });
      lame.position.set(s * 0.05, -0.03, 0);
      lame.rotation.z = -s * 0.5;
      shoulder.add(lame);
      if (s > 0) {
        const num = plateDecal(
          m,
          `num_${sp.number}`,
          numberDecal(sp.number, '#f4f1e2'),
          0.12,
          0.09,
        );
        num.rotation.order = 'YXZ';
        num.rotation.set(-Math.PI / 2 + 0.28, 0, -Math.PI / 2);
        num.position.set(s * 0.045, 0.012 + 0.115 * 0.7 * big + 0.006, 0);
        shoulder.add(num);
      }
    }
  }

  private buildPack(): void {
    const { m, b, cls } = this;
    const c = this.chest;
    const canvas = m.fabric(cls === 'heavy' ? 'black' : 'olive');
    // Rucksack: a soft rounded pack with a bedroll on top and a canteen on the side.
    c.add(at(sphere(0.15, canvas, 0.95 * b, 1.0, 0.62), 0, 0.15, -0.195 * b));
    c.add(at(box(0.18 * b, 0.1, 0.07, 0.03, m.fabric('tan')), 0, 0.06, -0.255 * b));
    const roll = taper(0.05, 0.05, 0.3 * b, m.fabric('khaki'), { folds: 0.03 });
    roll.rotation.z = Math.PI / 2;
    c.add(at(roll, 0, 0.3, -0.2 * b));
    for (const x of [-0.07, 0.07])
      c
        .add(at(torus(0.052, 0.008, m.fabric('black')), x * b, 0.3, -0.2 * b))
        .children.at(-1)!.rotation.y = Math.PI / 2;
    c.add(at(cyl(0.035, 0.035, 0.12, m.fabric('olive'), 12), 0.13 * b, 0.1, -0.2 * b));
    // Radio set; only the rifleman carries a short whip antenna.
    c.add(at(box(0.05, 0.1, 0.045, 0.018, m.gunDark()), -0.09 * b, 0.22, -0.265 * b));
    if (cls === 'rifleman') {
      const ant = at(cyl(0.003, 0.005, 0.26, m.blackMetal(), 6), -0.09 * b, 0.4, -0.265 * b);
      ant.rotation.set(-0.1, 0, 0.12);
      c.add(ant);
    }
    if (cls === 'medic') {
      // Medic pack: faded white shell with green bands and a rolled stretcher (no cross emblem).
      c.add(at(box(0.27 * b, 0.27, 0.13, 0.05, m.paint('white'), 4), 0, 0.15, -0.255 * b));
      for (const y of [0.06, 0.24])
        c.add(at(box(0.275 * b, 0.036, 0.134, 0.012, m.fabric('green')), 0, y, -0.255 * b));
    }
    if (cls === 'heavy') {
      c.add(at(box(0.3 * b, 0.26, 0.14, 0.05, m.paint('dark'), 4), 0, 0.15, -0.25 * b));
      c
        .add(at(cyl(0.09, 0.09, 0.15, m.gunmetal(), 16), 0, 0.12, -0.34 * b))
        .children.at(-1)!.rotation.x = Math.PI / 2;
    }
    if (cls === 'engineer') {
      c.add(at(box(0.3 * b, 0.24, 0.12, 0.05, m.engineerPlate(), 4), 0, 0.15, -0.255 * b));
      c.add(at(box(0.04, 0.14, 0.05, 0.015, m.gunDark()), 0.1, 0.4, -0.27 * b));
    }
    if (cls === 'marksman') {
      c
        .add(at(cyl(0.032, 0.032, 0.34, m.gunDark(), 10), -0.12 * b, 0.2, -0.28 * b))
        .children.at(-1)!.rotation.z = 0.0; // spare scope tube
    }
  }

  // ------------------------------------------------------------------ arms

  private buildArms(): void {
    const { m, b, cls } = this;
    const sp = this.spec;
    const sleeve = m.fabric(sp.shirt);
    const glove = m.fabric('black');
    const plate = m.paint(sp.plate);
    for (const s of this.sides) {
      const u = new Group();
      u.position.set(s * 0.235 * b, SHOULDER_Y - 0.03, 0);
      const l = new Group();
      l.position.set(0, -L_UP, 0);
      u.add(l);
      u.add(
        at(
          taper(0.062 * b, 0.05 * b, L_UP + 0.03, sleeve, { folds: 0.04, phase: s }),
          0,
          -L_UP / 2 + 0.005,
          0,
        ),
      );
      l.add(
        at(
          taper(0.05 * b, 0.04 * b, L_FORE + 0.02, sleeve, { folds: 0.04, phase: s + 2 }),
          0,
          -L_FORE / 2,
          0,
        ),
      );
      l.add(at(sphere(0.05, plate, 1.05 * b, 0.8, 0.95), 0, 0.0, -0.01)); // elbow pad
      // Tape wraps and a forearm wrap.
      l.add(at(torus(0.046 * b, 0.007, m.fabric('tan')), 0, -0.1, 0)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      const hand = new Group();
      hand.position.set(0, -L_FORE, 0);
      l.add(hand);
      hand.add(at(sphere(0.046, glove, 1.0 * b, 1.15, 1.0), 0, -0.04, 0));
      hand.add(at(taper(0.042 * b, 0.04 * b, 0.05, glove), 0, 0.0, 0));
      this.chest.add(u);
      this.arm.push({ u, l, hand });
    }
    // Class marks on the sleeves.
    const L = this.arm[0] as { u: Group; l: Group };
    if (cls === 'medic') {
      L.u.add(at(taper(0.062 * b, 0.058 * b, 0.07, m.fabric('green'), {}), 0, -0.12, 0));
    }
    if (cls === 'engineer') {
      L.l.add(at(box(0.05, 0.08, 0.06, 0.02, m.engineerPlate()), 0.05, -0.12, 0));
    }
  }

  // ------------------------------------------------------------------ head

  private buildHead(): void {
    const { m, cls } = this;
    const h = this.head;
    const olive = m.paint(this.spec.plate);
    // Skull and face (matte skin), always present so no helmet ever shows daylight.
    h.add(at(sphere(0.082, m.skin(), 0.95, 1.18, 1.05), 0, 0.085, 0.004));
    h.add(at(sphere(0.04, m.skin(), 0.9, 0.75, 0.7), 0, 0.055, 0.075)); // brow/nose mass
    const dome = (r: number, cover: Material, lowerY = -0.01, upperY = 0.2): Mesh => {
      const prof: [number, number][] = [
        [0.0, upperY],
        [r * 0.4, upperY - 0.006],
        [r * 0.75, upperY - 0.026],
        [r * 0.95, upperY - 0.06],
        [r, upperY - 0.1],
        [r, lowerY + 0.07],
        [r * 1.04, lowerY + 0.02],
        [r * 1.1, lowerY],
      ];
      const d = lathe([...prof].reverse(), cover, 30);
      d.scale.z = 1.1;
      d.position.z = -0.012;
      return d;
    };
    const strap = (y: number, r = 0.121): Mesh => {
      const t = torus(r, 0.01, m.fabric('black'));
      t.rotation.x = Math.PI / 2;
      t.scale.set(1, 1.1, 1);
      return at(t, 0, y, -0.012);
    };
    const goggles = (lensTint: 'amber' | 'red' | 'blue', pushedUp: boolean): void => {
      // Elastic strap round the head plus two lenses in rubber rims.
      h.add(strap(pushedUp ? 0.17 : 0.1, pushedUp ? 0.119 : 0.126));
      for (const sx of [-1, 1]) {
        const rim = torus(0.03, 0.01, m.rubber());
        const lens = cyl(0.03, 0.03, 0.016, m.lens(lensTint), 14);
        const g = new Group();
        g.add(rim, lens);
        rim.rotation.x = Math.PI / 2;
        if (pushedUp) {
          g.position.set(sx * 0.04, 0.178, 0.065);
          g.rotation.x = -0.85;
        } else {
          g.position.set(sx * 0.042, 0.1, 0.112);
          g.rotation.x = 0.0;
          g.rotation.y = sx * 0.28;
        }
        h.add(g);
      }
    };
    const mask = (col: Cloth, r = 1.0): void => {
      h.add(at(sphere(0.075, m.fabric(col), 1.0 * r, 0.62, 0.78), 0, 0.01, 0.062));
    };
    if (cls === 'rifleman' || cls === 'engineer') {
      // Combat helmet with a cloth cover, brim, chin strap; goggles on (rifleman) or pushed up (engineer).
      h.add(dome(0.123, m.fabric(cls === 'rifleman' ? 'olive' : 'khaki')));
      h.add(strap(0.06, 0.122));
      h.add(at(box(0.16, 0.022, 0.05, 0.01, m.paint('dark')), 0, 0.15, 0.125)).rotation.x = 0.35; // front brim lip
      goggles(cls === 'rifleman' ? 'amber' : 'blue', cls === 'engineer');
      mask(cls === 'rifleman' ? 'khaki' : 'grey');
      for (const s of this.sides)
        h.add(at(box(0.03, 0.06, 0.07, 0.015, m.gunDark()), s * 0.125, 0.06, 0.0)); // ear cup
      if (cls === 'rifleman') {
        // Net of scrim loops across the cover.
        for (let i = 0; i < 3; i++)
          h
            .add(at(torus(0.1, 0.004, m.fabric('brown')), 0, 0.13 + i * 0.01, -0.012))
            .children.at(-1)!.rotation.x = Math.PI / 2 + (i - 1) * 0.2;
      }
    } else if (cls === 'heavy') {
      // Full faceplate helmet: armoured shell, a wide curved faceplate with a narrow visor slit.
      h.add(dome(0.132, m.paint('dark'), -0.03, 0.205));
      const face = shell(0.143, m.paint('olive'), {
        phiStart: Math.PI / 2 - 0.95,
        phiLen: 1.9,
        thetaStart: Math.PI * 0.4,
        thetaLen: Math.PI * 0.38,
        sz: 1.1,
      });
      face.position.set(0, 0.075, -0.012);
      h.add(face);
      const slit = new Mesh(
        new CylinderGeometry(0.1475, 0.1475, 0.024, 22, 1, true, -0.78, 1.56),
        m.lens('amber'),
      );
      slit.scale.z = 1.1;
      slit.position.set(0, 0.105, -0.012);
      h.add(slit);
      h.add(at(cyl(0.032, 0.036, 0.06, m.gunDark(), 12), 0, 0.0, 0.155)).rotation.x = Math.PI / 2; // respirator
      for (const s of this.sides) {
        h.add(at(box(0.04, 0.09, 0.09, 0.02, m.paint('dark')), s * 0.135, 0.05, 0.0)); // ear plates
        h.add(at(box(0.025, 0.05, 0.03, 0.01, m.gunDark()), s * 0.1, -0.005, 0.12));
      }
      h.add(at(box(0.15, 0.05, 0.06, 0.02, m.paint('sand')), 0, 0.2, -0.02)); // crest guard
    } else if (cls === 'marksman') {
      // Hood and cowl, half mask, one scope monocular over the right eye, ragged cloak below.
      const hood = shell(0.14, m.fabric('drab'), {
        phiStart: Math.PI / 2 + 0.78,
        phiLen: Math.PI * 2 - 1.56,
        thetaStart: 0,
        thetaLen: Math.PI * 0.78,
        sy: 1.12,
        sz: 1.18,
      });
      hood.position.set(0, 0.07, -0.03);
      h.add(hood);
      h.add(at(sphere(0.12, m.fabric('drab'), 1.0, 0.9, 0.85), 0, 0.13, -0.06));
      mask('tan');
      const scope = cyl(0.022, 0.026, 0.075, m.gunDark(), 12);
      scope.rotation.x = Math.PI / 2;
      h.add(at(scope, -0.05, 0.1, 0.13));
      h.add(at(cyl(0.02, 0.02, 0.01, m.lens('red'), 12), -0.05, 0.1, 0.171)).rotation.x =
        Math.PI / 2;
      h.add(strap(0.12, 0.122));
      const cloakMat = m.fabric('drab');
      const mantle = lathe(
        [
          [0.1, 0.0],
          [0.185, -0.05],
          [0.245, -0.16],
          [0.28, -0.31],
          [0.31, -0.46],
        ],
        cloakMat,
        22,
      );
      const g = mantle.geometry;
      const pos = g.attributes.position!;
      for (let i = 0; i < pos.count; i++) {
        const a = Math.atan2(pos.getX(i), pos.getZ(i));
        const back = Math.cos(a - Math.PI);
        const y = pos.getY(i);
        if (y < -0.4) pos.setY(i, y + (Math.sin(a * 7) * 0.04 - 0.03) + (1 - back) * 0.08);
        pos.setZ(i, pos.getZ(i) - 0.02 * Math.max(0, back));
      }
      g.computeVertexNormals();
      mantle.position.set(0, -0.03, -0.01);
      mantle.scale.set(1.0, 1, 0.95);
      this.chest.add(at(mantle, 0, 0.3, -0.03));
    } else if (cls === 'medic') {
      // Soft patrol cap with a short brim, a headset boom, bandana; face open.
      const cap = shell(0.118, m.fabric('green'), {
        thetaLen: Math.PI * 0.46,
        sx: 1.0,
        sy: 0.78,
        sz: 1.15,
      });
      cap.position.set(0, 0.125, -0.015);
      h.add(cap);
      h.add(at(box(0.13, 0.014, 0.06, 0.007, m.fabric('green')), 0, 0.145, 0.12)).rotation.x = 0.2;
      h.add(strap(0.125, 0.115));
      for (const s of this.sides)
        h.add(at(sphere(0.035, m.gunDark(), 0.5, 1, 0.9), s * 0.092, 0.075, 0.0));
      h.add(at(taper(0.004, 0.004, 0.1, m.gunDark()), 0.08, 0.03, 0.06)).rotation.z = 1.2;
      mask('khaki', 0.9);
      for (const sx of [-1, 1]) h.add(at(sphere(0.011, m.rubber()), sx * 0.032, 0.1, 0.087));
    } else {
      // Scout: close-fitting hood cap, a slim half-visor band and a face wrap.
      const cap = shell(0.118, m.fabric('olive'), { thetaLen: Math.PI * 0.62, sz: 1.12, sy: 1.05 });
      cap.position.set(0, 0.11, -0.02);
      h.add(cap);
      const band = new Mesh(
        new CylinderGeometry(0.128, 0.128, 0.03, 24, 1, true, -0.9, 1.8),
        m.lens('blue'),
      );
      band.scale.z = 1.1;
      band.position.set(0, 0.1, -0.012);
      h.add(band);
      mask('grey');
      h.add(strap(0.14, 0.12));
    }
    void olive;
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
