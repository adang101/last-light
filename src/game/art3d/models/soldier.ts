/**
 * Colonial Defense Corps soldiers: a black rubberised undersuit under bulky layered olive and
 * gunmetal plate, a segmented abdomen, big pauldrons, thigh and shin plates, a utility belt and an
 * original rounded helmet with one wide reflective gold visor. ~7.5 heads tall, heavy and grounded.
 * Built as a small rig (hips, spine, chest, head, arms, legs) and posed with two-bone IK.
 */
import { Group, Mesh, PlaneGeometry, Quaternion, Vector3, type Texture } from 'three';
import type { MaterialLib } from '../materials';
import { drawChevron, decalTexture, numberDecal } from '../materials';
import { at, box, capsule, cyl, lathe, plate, shell, solveLimb, sphere, torus } from './prims';
import { buildWeapon, type WeaponId } from './weapons';

export type SoldierClass = 'rifleman' | 'marksman' | 'heavy' | 'medic' | 'engineer' | 'scout';
export type SoldierPose = 'idle' | 'aim' | 'downed';

interface Spec {
  weapon: WeaponId;
  /** Width multiplier of the torso and limbs. */
  bulk: number;
  /** Overall height multiplier. */
  tall: number;
  number: string;
}

const SPECS: Record<SoldierClass, Spec> = {
  rifleman: { weapon: 'cr7', bulk: 1, tall: 1, number: '07' },
  marksman: { weapon: 'marksman', bulk: 0.95, tall: 1.02, number: '19' },
  heavy: { weapon: 'hmg', bulk: 1.22, tall: 1.04, number: '33' },
  medic: { weapon: 'smg', bulk: 0.96, tall: 0.99, number: '12' },
  engineer: { weapon: 'cr7', bulk: 1.02, tall: 1, number: '24' },
  scout: { weapon: 'smg', bulk: 0.88, tall: 1.03, number: '05' },
};

const L_THIGH = 0.26;
const L_SHIN = 0.26;
const L_UP = 0.19;
const L_FORE = 0.19;
const HIP_Y = 0.6;
const SHOULDER_Y = 0.27; // above the chest pivot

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
    const suit = m.suit();
    const olive = m.oliveArmor();
    const gun = m.gunmetal();
    const dark = m.gunDark();
    this.hips.position.set(0, HIP_Y, 0);
    // Pelvis block and belt.
    this.hips.add(at(box(0.3 * b, 0.12, 0.2 * b, 0.04, suit), 0, 0.0, 0));
    this.hips.add(at(box(0.33 * b, 0.05, 0.225 * b, 0.015, m.rubber()), 0, 0.075, 0));
    this.hips.add(at(box(0.07, 0.05, 0.02, 0.008, m.blackMetal()), 0, 0.075, 0.116 * b)); // buckle
    // Pouches: two front, one back, holster on the right hip.
    for (const s of this.sides) {
      const p = at(box(0.075, 0.075, 0.045, 0.012, m.tanPlate()), s * 0.095 * b, 0.02, 0.122 * b);
      this.hips.add(p);
      this.hips.add(
        at(box(0.077, 0.02, 0.047, 0.006, m.oliveDark()), s * 0.095 * b, 0.052, 0.122 * b),
      );
    }
    this.hips.add(at(box(0.14, 0.07, 0.05, 0.012, m.tanPlate()), 0, 0.03, -0.125 * b));
    this.hips.add(at(box(0.05, 0.12, 0.07, 0.014, dark), -0.175 * b, -0.04, 0.02));
    // Hip armour wings.
    for (const s of this.sides)
      this.hips.add(at(box(0.04, 0.09, 0.16, 0.014, olive), s * 0.16 * b, 0.01, 0));
    // Segmented abdomen: ribbed black rings with gunmetal clasps.
    this.spine.position.set(0, 0.07, 0);
    this.hips.add(this.spine);
    for (let i = 0; i < 3; i++) {
      const w = (0.28 - i * 0.008) * b;
      this.spine.add(at(box(w, 0.052, 0.19 * b, 0.02, suit), 0, 0.02 + i * 0.052, 0));
      this.spine.add(
        at(box(w + 0.012, 0.012, 0.2 * b, 0.005, i % 2 ? dark : gun), 0, 0.048 + i * 0.052, 0),
      );
    }
    this.spine.add(at(box(0.09, 0.14, 0.03, 0.01, olive), 0, 0.09, 0.098 * b)); // front abdominal guard
    // Legs.
    for (const s of this.sides) {
      const u = new Group();
      u.position.set(s * 0.095 * b, -0.02, 0);
      const l = new Group();
      l.position.set(0, -L_THIGH, 0);
      u.add(l);
      const th = at(capsule(0.066 * b, L_THIGH - 0.1, suit), 0, -L_THIGH / 2, 0);
      u.add(th);
      u.add(at(box(0.1 * b, 0.19, 0.045, 0.02, olive), s * 0.012, -0.12, 0.062 * b)); // thigh plate
      u.add(at(box(0.04, 0.17, 0.1, 0.016, gun), s * 0.075 * b, -0.12, 0.0)); // outer thigh plate
      l.add(at(capsule(0.056 * b, L_SHIN - 0.1, suit), 0, -L_SHIN / 2, -0.004));
      // Knee pad with a ridge.
      l.add(at(box(0.095 * b, 0.1, 0.06, 0.03, olive), 0, 0.01, 0.052 * b));
      l.add(at(box(0.05 * b, 0.02, 0.07, 0.008, gun), 0, 0.02, 0.058 * b));
      // Shin guard (front) and calf guard (back).
      l.add(at(box(0.085 * b, 0.2, 0.04, 0.016, gun), 0, -0.14, 0.05 * b));
      l.add(at(box(0.07 * b, 0.11, 0.04, 0.014, dark), 0, -0.12, -0.056 * b));
      // Boot.
      const foot = new Group();
      foot.position.set(0, -L_SHIN, 0);
      l.add(foot);
      foot.add(at(box(0.095 * b, 0.12, 0.13, 0.03, m.rubber()), 0, 0.03, 0.0)); // ankle
      foot.add(at(box(0.1 * b, 0.07, 0.25, 0.03, m.blackMetal()), 0, -0.002, 0.06));
      foot.add(at(box(0.108 * b, 0.026, 0.265, 0.012, m.rubber()), 0, -0.05, 0.06)); // sole
      foot.add(at(box(0.07 * b, 0.04, 0.09, 0.015, olive), 0, 0.02, 0.15)); // toe cap
      this.hips.add(u);
      this.leg.push({ u, l, foot });
    }
  }

  // ------------------------------------------------------------------ torso

  private buildTorso(): void {
    const { m, b, cls } = this;
    const olive = m.oliveArmor();
    const gun = m.gunmetal();
    const dark = m.gunDark();
    const suit = m.suit();
    this.chest.position.set(0, 0.14, 0);
    this.spine.add(this.chest);
    // Under-chest suit block and the layered plates.
    this.chest.add(at(box(0.3 * b, 0.28, 0.2 * b, 0.05, suit), 0, 0.14, 0));
    // Lower chest plate (olive, wide), upper chest plate (gunmetal, wedge), collar yoke.
    this.chest.add(at(box(0.35 * b, 0.12, 0.25 * b, 0.035, olive), 0, 0.075, 0.012));
    const upper = plate(
      [
        [-0.175 * b, 0],
        [0.175 * b, 0],
        [0.2 * b, 0.12],
        [0.13 * b, 0.165],
        [-0.13 * b, 0.165],
        [-0.2 * b, 0.12],
      ],
      0.24 * b,
      0.02,
      cls === 'medic' ? m.whitePlate() : gun,
    );
    upper.position.set(0, 0.11, 0.002);
    this.chest.add(upper);
    this.chest.add(at(box(0.25 * b, 0.1, 0.045, 0.025, olive), 0, 0.19, 0.125 * b)); // front chest plate
    this.chest.add(at(box(0.16 * b, 0.05, 0.05, 0.015, dark), 0, 0.118, 0.14 * b)); // vent bar
    for (let i = 0; i < 3; i++)
      this.chest.add(
        at(box(0.15 * b, 0.007, 0.052, 0.002, m.rubber()), 0, 0.105 + i * 0.012, 0.142 * b),
      );
    // Collar / gorget.
    this.chest.add(at(box(0.22 * b, 0.05, 0.19 * b, 0.02, dark), 0, 0.255, 0));
    this.chest.add(
      at(box(0.075, 0.075, 0.02, 0.008, m.glow('chestlamp', 0xffa040, 0.0)), 0, 0.05, 0),
    );
    // Back plate and pack.
    this.chest.add(at(box(0.3 * b, 0.2, 0.05, 0.02, olive), 0, 0.2, -0.125 * b));
    this.buildPack();
    // Stencilled emblem and numbers on the chest plate (own Corps chevron).
    const chev = decalTexture(
      (g, w, h) => drawChevron(g, w / 2, h / 2, w * 0.36, 'rgba(216,212,194,0.92)'),
      128,
      128,
    );
    const em = at(plateDecal(m, 'chev', chev, 0.07, 0.07), -0.075 * b, 0.19, 0.1485 * b);
    this.chest.add(em);
    if (cls === 'medic') {
      this.chest.add(at(box(0.27 * b, 0.034, 0.052, 0.01, m.medicPlate()), 0, 0.235, 0.126 * b));
    }
    if (cls === 'heavy') {
      this.chest.add(at(box(0.3 * b, 0.19, 0.06, 0.03, gun), 0, 0.12, 0.15 * b)); // extra apron plate
      this.chest.add(at(box(0.34 * b, 0.05, 0.1, 0.02, olive), 0, 0.29, 0.085));
      this.chest.add(at(box(0.18 * b, 0.12, 0.04, 0.02, dark), 0, 0.16, 0.19 * b));
    }
    // Neck and head pivot.
    this.chest.add(at(cyl(0.045, 0.055, 0.09, suit, 14), 0, 0.3, 0.005));
    this.head.position.set(0, 0.325, 0.012);
    this.head.scale.setScalar(1.16);
    this.chest.add(this.head);

    // Pauldrons: domed shell over a ring, stencilled number on the outside.
    for (const s of this.sides) {
      const shoulder = new Group();
      shoulder.position.set(s * 0.215 * b, SHOULDER_Y - 0.02, 0);
      const big = cls === 'heavy' ? 1.0 : cls === 'scout' ? 0.68 : 0.8;
      const cap = shell(0.13, olive, {
        thetaLen: Math.PI * 0.46,
        sx: 1.12 * big,
        sy: 0.62 * big,
        sz: 1.16 * big,
      });
      cap.position.set(s * 0.025, 0.035, 0);
      cap.rotation.z = -s * 0.28;
      shoulder.add(cap);
      const lame = shell(0.14, m.oliveDark(), {
        thetaLen: Math.PI * 0.4,
        sx: 1.12 * big,
        sy: 0.5 * big,
        sz: 1.2 * big,
      });
      lame.position.set(s * 0.04, -0.005, 0);
      lame.rotation.z = -s * 0.42;
      shoulder.add(lame);
      const ridge = box(0.03 * big, 0.026, 0.19 * big, 0.01, dark);
      ridge.position.set(s * 0.03, 0.082 * big, 0);
      ridge.rotation.z = -s * 0.28;
      shoulder.add(ridge);
      const under = box(0.15 * big, 0.04, 0.2 * big, 0.015, gun);
      under.position.set(s * 0.05, -0.05, 0);
      under.rotation.z = -s * 0.5;
      shoulder.add(under);
      if (cls === 'heavy') {
        const top = box(0.1, 0.035, 0.17, 0.014, gun);
        top.position.set(s * 0.06, 0.1, 0);
        top.rotation.z = -s * 0.3;
        shoulder.add(top);
      }
      this.chest.add(shoulder);
      // Number on the left shoulder, class band on the right (medic: green band on the left).
      if (s > 0) {
        const num = plateDecal(
          m,
          `num_${this.spec.number}`,
          numberDecal(this.spec.number),
          0.1,
          0.075,
        );
        num.position.set(0.145 * big, 0.035, 0.0);
        num.rotation.z = 0;
        num.rotation.set(0, Math.PI / 2, -0.22 * s * 0.0);
        num.rotation.y = Math.PI / 2;
        shoulder.add(num);
      }
      if (cls === 'medic' && s > 0) {
        const band = torus(0.11, 0.022, m.medicPlate());
        band.rotation.set(Math.PI / 2, 0, -s * 0.22);
        band.position.set(s * 0.02, 0.04, 0);
        shoulder.add(band);
      }
      if (cls === 'engineer' && s < 0) {
        const lamp = box(0.04, 0.04, 0.05, 0.01, dark);
        lamp.position.set(-0.03, 0.12, 0.04);
        shoulder.add(lamp);
        shoulder
          .add(at(cyl(0.014, 0.014, 0.01, m.glow('lamp', 0xffe0a0, 2.5), 10), -0.03, 0.12, 0.068))
          .children.at(-1)!.rotation.x = Math.PI / 2;
      }
    }
  }

  private buildPack(): void {
    const { m, b, cls } = this;
    const dark = m.gunDark();
    const olive = m.oliveDark();
    const c = this.chest;
    c.add(at(box(0.24 * b, 0.24, 0.1, 0.03, olive), 0, 0.17, -0.19 * b));
    c.add(at(box(0.2 * b, 0.05, 0.085, 0.015, dark), 0, 0.3, -0.19 * b));
    // Radio antenna.
    const ant = at(cyl(0.004, 0.006, 0.42, m.blackMetal(), 6), 0.095 * b, 0.46, -0.2 * b);
    ant.rotation.x = -0.08;
    c.add(ant);
    c.add(at(cyl(0.018, 0.02, 0.04, dark, 10), 0.095 * b, 0.27, -0.2 * b));
    if (cls === 'medic') {
      // Medic pack: white shell with green bands and a rolled stretcher (no cross emblem).
      c.add(at(box(0.27 * b, 0.28, 0.13, 0.03, m.whitePlate()), 0, 0.16, -0.21 * b));
      for (const y of [0.07, 0.25])
        c.add(at(box(0.275 * b, 0.034, 0.134, 0.008, m.medicPlate()), 0, y, -0.21 * b));
      c
        .add(at(cyl(0.04, 0.04, 0.3, m.cloth('roll', 0x6b7a4a, 63), 12), 0, 0.33, -0.2 * b))
        .children.at(-1)!.rotation.z = Math.PI / 2;
    }
    if (cls === 'heavy') {
      c.add(at(box(0.3 * b, 0.26, 0.14, 0.03, dark), 0, 0.15, -0.22 * b));
      c
        .add(at(cyl(0.09, 0.09, 0.15, m.gunmetal(), 16), 0, 0.12, -0.31 * b))
        .children.at(-1)!.rotation.x = Math.PI / 2;
      c.add(at(box(0.3 * b, 0.03, 0.15, 0.006, m.hazard()), 0, 0.28, -0.22 * b));
    }
    if (cls === 'engineer') {
      c.add(at(box(0.3 * b, 0.24, 0.12, 0.03, m.engineerPlate()), 0, 0.15, -0.22 * b));
      c.add(at(box(0.05, 0.3, 0.05, 0.012, dark), 0.1, 0.4, -0.24 * b));
      c.add(at(box(0.18, 0.04, 0.05, 0.012, dark), 0.04, 0.54, -0.24 * b));
    }
    if (cls === 'marksman') {
      c
        .add(at(cyl(0.035, 0.035, 0.34, dark, 10), -0.12 * b, 0.2, -0.28 * b))
        .children.at(-1)!.rotation.z = 0.0; // spare scope tube
    }
  }

  // ------------------------------------------------------------------ arms

  private buildArms(): void {
    const { m, b, cls } = this;
    const suit = m.suit();
    const gun = m.gunmetal();
    const olive = m.oliveArmor();
    for (const s of this.sides) {
      const u = new Group();
      u.position.set(s * 0.225 * b, SHOULDER_Y - 0.03, 0);
      const l = new Group();
      l.position.set(0, -L_UP, 0);
      u.add(l);
      u.add(at(capsule(0.05 * b, L_UP - 0.1, suit), 0, -L_UP / 2, 0));
      u.add(at(box(0.075 * b, 0.1, 0.085 * b, 0.025, olive), s * 0.006, -0.09, 0)); // bicep plate
      l.add(at(capsule(0.046 * b, L_FORE - 0.09, suit), 0, -L_FORE / 2, 0));
      l.add(at(box(0.078 * b, 0.14, 0.09 * b, 0.025, gun), 0, -0.11, 0)); // bracer
      l.add(at(box(0.09 * b, 0.05, 0.1 * b, 0.02, olive), 0, -0.02, 0.0)); // elbow cop
      const hand = new Group();
      hand.position.set(0, -L_FORE, 0);
      l.add(hand);
      hand.add(at(box(0.07 * b, 0.085, 0.09, 0.03, m.rubber()), 0, -0.035, 0));
      hand.add(at(box(0.06 * b, 0.02, 0.08, 0.01, m.gunDark()), 0, -0.002, 0));
      this.chest.add(u);
      this.arm.push({ u, l, hand });
    }
    if (cls === 'engineer') {
      // Wrist tool rig on the left forearm.
      const l = (this.arm[0] as { l: Group }).l;
      l.add(at(box(0.05, 0.08, 0.06, 0.012, m.engineerPlate()), 0.055, -0.12, 0));
    }
  }

  // ------------------------------------------------------------------ head

  private buildHead(): void {
    const { m, cls } = this;
    const olive = m.oliveArmor();
    const gun = m.gunmetal();
    const dark = m.gunDark();
    const h = this.head;
    const heavy = cls === 'heavy';
    const scout = cls === 'scout';
    // Skull block (undersuit hood) so gaps never show daylight.
    h.add(at(sphere(0.088, m.suit(), 1, 1.1, 1.1), 0, 0.085, 0));
    // Helmet shell: a rounded, slightly elongated dome, wider at the back.
    const prof: [number, number][] = [
      [0.0, 0.205],
      [0.05, 0.2],
      [0.095, 0.182],
      [0.122, 0.148],
      [0.135, 0.105],
      [0.132, 0.055],
      [0.12, 0.012],
      [0.105, -0.015],
    ];
    const dome = lathe([...prof].reverse(), olive, 28);
    dome.scale.set(1.02, 1, 1.0);
    dome.position.set(0, 0, -0.03);
    h.add(dome);
    // Brow ridge: heavy bar over the visor.
    const brow = box(0.2, 0.034, 0.1, 0.014, heavy ? gun : olive);
    brow.position.set(0, 0.148, 0.115);
    brow.rotation.x = 0.12;
    h.add(brow);

    // Single wide visor: a curved band of reflective gold.
    const visor = shell(0.152, m.visor(), {
      phiStart: Math.PI / 2 - 1.12,
      phiLen: 2.24,
      thetaStart: Math.PI * 0.26,
      thetaLen: Math.PI * (scout ? 0.24 : 0.32),
      sx: 1.0,
      sy: 1.0,
      sz: 1.13,
    });
    visor.position.set(0, 0.02, -0.012);
    visor.rotation.y = 0;
    h.add(visor);
    // Visor frame.
    const frame = shell(0.157, dark, {
      phiStart: Math.PI / 2 - 1.2,
      phiLen: 2.4,
      thetaStart: Math.PI * 0.235,
      thetaLen: Math.PI * 0.03,
      sz: 1.13,
    });
    frame.position.set(0, 0.02, -0.012);
    h.add(frame);
    // Cheek guards, mouthpiece with vent rings, chin.
    for (const s of this.sides) {
      const cheek = box(0.034, 0.085, 0.1, 0.014, gun);
      cheek.position.set(s * 0.108, 0.0, 0.03);
      cheek.rotation.y = s * 0.2;
      h.add(cheek);
    }
    h.add(at(box(0.11, 0.06, 0.07, 0.022, dark), 0, -0.04, 0.095));
    for (let i = 0; i < 3; i++)
      h.add(at(box(0.08, 0.006, 0.01, 0.002, m.rubber()), 0, -0.056 + i * 0.015, 0.132));
    h.add(at(cyl(0.022, 0.026, 0.05, gun, 12), 0, -0.035, 0.128)).children.at(-1)!.rotation.x =
      Math.PI / 2; // respirator
    if (heavy) h.add(at(box(0.15, 0.08, 0.06, 0.024, gun), 0, -0.04, 0.115));
    // Rear neck guard.
    h.add(at(box(0.15, 0.06, 0.04, 0.016, olive), 0, -0.01, -0.125));
    // Side module on the right with an antenna, lamp on the left.
    h.add(at(box(0.05, 0.07, 0.08, 0.018, gun), -0.128, 0.065, -0.01));
    const ant = at(cyl(0.0035, 0.0035, 0.2, m.blackMetal(), 6), -0.14, 0.17, -0.04);
    ant.rotation.z = 0.06;
    h.add(ant);
    h.add(at(box(0.04, 0.045, 0.06, 0.014, dark), 0.128, 0.07, 0.02));
    h
      .add(at(cyl(0.008, 0.008, 0.008, m.glow('hlamp', 0xffe0b0, 2), 8), 0.151, 0.07, 0.03))
      .children.at(-1)!.rotation.z = Math.PI / 2;
    // Top ridge.
    h.add(at(box(0.04, 0.025, 0.2, 0.012, dark), 0, 0.2, -0.02));
    if (cls === 'marksman') {
      // Hood: a cloth cowl over the back of the helmet and a mantle over the shoulders.
      const cowl = shell(0.158, m.cloth('cloak', 0x4b4d36, 71), {
        phiStart: Math.PI / 2 + 0.55,
        phiLen: Math.PI * 2 - 1.1,
        thetaStart: Math.PI * 0.3,
        thetaLen: Math.PI * 0.4,
        sy: 1.1,
        sz: 1.15,
      });
      cowl.position.set(0, 0.06, -0.035);
      h.add(cowl);
      const mantle = lathe(
        [
          [0.1, 0.0],
          [0.185, -0.05],
          [0.255, -0.16],
          [0.3, -0.31],
          [0.34, -0.5],
        ],
        m.cloth('cloak', 0x4b4d36, 71),
        22,
      );
      const g = mantle.geometry;
      const pos = g.attributes.position!;
      for (let i = 0; i < pos.count; i++) {
        const a = Math.atan2(pos.getX(i), pos.getZ(i));
        // Open the front; drag the hem into a ragged edge that trails on the left.
        const back = Math.cos(a - Math.PI);
        const y = pos.getY(i);
        if (y < -0.4) pos.setY(i, y + (Math.sin(a * 7) * 0.04 - 0.03) + (1 - back) * 0.08);
        pos.setZ(i, pos.getZ(i) - 0.02 * Math.max(0, back));
      }
      g.computeVertexNormals();
      mantle.position.set(0, -0.03, -0.01);
      mantle.scale.set(1.0, 1, 0.95);
      this.chest.add(at(mantle, 0, 0.27, -0.03));
    }
    if (scout) h.add(at(box(0.02, 0.02, 0.18, 0.008, dark), 0.09, 0.12, -0.02));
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
      this.head.rotation.set(0.0, -0.1, 0);
      w.position.set(-0.07, 0.07, 0.17);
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
      this.head.rotation.set(0.05, -0.55, 0.12);
      w.position.set(-0.115, 0.215, 0.1);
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

export const SOLDIER_HEIGHT = 1.34;
