/**
 * Colonial Defense Corps infantry: realistic human proportions (about 7.3 heads), clean low-poly
 * with hard edges and chamfers, flat shading and no noise. Each soldier is dressed in solid-colour
 * fatigues (olive drab, khaki or field grey in slightly different values, trousers a shade darker)
 * and real-world kit: M1 / PASGT style helmets with covers and bands, a boonie hat, a soft cap with
 * a headset, canvas webbing with magazine pouches, belts with canteens, packs with poncho rolls, a
 * field radio with a whip antenna, scarves, gloves and laced boots. Wear sits where it happens: knees,
 * elbows, boot toes and the dust line on the lower trousers. Built as a small rig (hips, spine,
 * chest, head, arms, legs) and posed with two-bone IK.
 */
import {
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
import { at, box, cyl, lathe, loft, solveLimb, tbox, wedge, type Ring } from './prims';
import { buildWeapon, type WeaponId } from './weapons';

export type SoldierClass = 'rifleman' | 'marksman' | 'heavy' | 'medic' | 'engineer' | 'scout';
export type SoldierPose = 'idle' | 'aim' | 'downed';

type HeadGear = 'm1' | 'heavy' | 'boonie' | 'cap';

interface Look {
  weapon: WeaponId;
  /** Width multiplier of the torso and limbs. */
  bulk: number;
  /** Overall height multiplier. */
  tall: number;
  number: string;
  skin: number;
  hair: number;
  beard?: boolean;
  ponytail?: boolean;
  shirt: number;
  trousers: number;
  rolled: boolean;
  gear: HeadGear;
  cover: number;
  band: number;
  webbing: number;
  pouch: number;
  pack: number;
  scarf: number;
  /** Scarf pulled up over the nose (a balaclava style wrap) instead of resting at the neck. */
  masked?: boolean;
  boots: number;
  gloves: number;
}

const LOOKS: Record<SoldierClass, Look> = {
  rifleman: {
    weapon: 'cr7',
    bulk: 1,
    tall: 1,
    number: '07',
    skin: 1,
    hair: 0x2a1f17,
    shirt: 0x6a7048,
    trousers: 0x565d3b,
    rolled: false,
    gear: 'm1',
    cover: 0x5b6140,
    band: 0x2b2c26,
    webbing: 0x8b7e59,
    pouch: 0x5f6542,
    pack: 0x535a3a,
    scarf: 0x9a9272,
    boots: 0x2c231b,
    gloves: 0x2f2b25,
  },
  marksman: {
    weapon: 'marksman',
    bulk: 0.95,
    tall: 1.02,
    number: '19',
    skin: 0,
    hair: 0x8a6c3e,
    shirt: 0x9b9168,
    trousers: 0x6e684c,
    rolled: false,
    gear: 'boonie',
    cover: 0x6b6f55,
    band: 0x4a4a38,
    webbing: 0x5b4731,
    pouch: 0x4f4330,
    pack: 0x5a5e44,
    scarf: 0xb2a98a,
    masked: true,
    boots: 0x3b2c20,
    gloves: 0x3d3228,
  },
  heavy: {
    weapon: 'hmg',
    bulk: 1.2,
    tall: 1.04,
    number: '33',
    skin: 3,
    hair: 0x1b1612,
    beard: true,
    shirt: 0x6f736a,
    trousers: 0x4e5744,
    rolled: false,
    gear: 'heavy',
    cover: 0x4e5543,
    band: 0x2d2f2a,
    webbing: 0x3c3f35,
    pouch: 0x4a4e3a,
    pack: 0x464b38,
    scarf: 0x35372f,
    boots: 0x241d17,
    gloves: 0x2a2724,
  },
  medic: {
    weapon: 'smg',
    bulk: 0.96,
    tall: 0.99,
    number: '12',
    skin: 2,
    hair: 0x3a2618,
    ponytail: true,
    shirt: 0xa59b74,
    trousers: 0x7e7a58,
    rolled: true,
    gear: 'm1',
    cover: 0x646a4a,
    band: 0xd9d6c8,
    webbing: 0x8e8560,
    pouch: 0x6d7050,
    pack: 0xb9b49b,
    scarf: 0x6e8a58,
    boots: 0x3a2d22,
    gloves: 0x6d5f48,
  },
  engineer: {
    weapon: 'cr7',
    bulk: 1.02,
    tall: 1,
    number: '24',
    skin: 4,
    hair: 0x15110e,
    shirt: 0x80805c,
    trousers: 0x5c5a45,
    rolled: true,
    gear: 'm1',
    cover: 0x8b855f,
    band: 0x3f3a2b,
    webbing: 0x6a5238,
    pouch: 0x5a4a34,
    pack: 0x6b6648,
    scarf: 0x8a6a42,
    boots: 0x4a3626,
    gloves: 0x6b4f35,
  },
  scout: {
    weapon: 'smg',
    bulk: 0.88,
    tall: 1.03,
    number: '05',
    skin: 2,
    hair: 0x4b3420,
    shirt: 0x727a68,
    trousers: 0x877e5c,
    rolled: false,
    gear: 'cap',
    cover: 0x595e43,
    band: 0x2a2b25,
    webbing: 0x7a7050,
    pouch: 0x565a40,
    pack: 0x4d5339,
    scarf: 0x8c8f84,
    boots: 0x30261d,
    gloves: 0x34302a,
  },
};

const L_THIGH = 0.31;
const L_SHIN = 0.31;
const L_UP = 0.24;
const L_FORE = 0.22;
const HIP_Y = 0.75;
const SHOULDER_Y = 0.3; // above the chest pivot

/** Scale a packed colour toward black (k < 1) or white (k > 1). */
function shade(hex: number, k: number): number {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (c((hex >> 16) & 255) << 16) | (c((hex >> 8) & 255) << 8) | c(hex & 255);
}

export class SoldierModel {
  readonly root = new Group();
  readonly cls: SoldierClass;
  private readonly look: Look;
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
    const raw = LOOKS[cls];
    // Fatigues sit a touch darker and flatter than the palette values so ACES does not wash them out.
    this.look = {
      ...raw,
      shirt: shade(raw.shirt, 0.88),
      trousers: shade(raw.trousers, 0.86),
      cover: shade(raw.cover, 0.9),
      pack: shade(raw.pack, 0.9),
    };
    this.root.add(this.body);
    this.body.add(this.hips);
    this.weapon = buildWeapon(this.look.weapon, m);
    this.buildLegsAndHips();
    this.buildTorso();
    this.buildArms();
    this.buildHead();
    if (cls === 'scout') this.weapon.scale.setScalar(0.92);
    this.body.scale.setScalar(this.look.tall);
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
    return this.look.bulk;
  }

  // ------------------------------------------------------------------ legs and hips

  private buildLegsAndHips(): void {
    const { m, b, look } = this;
    const S = (c: number, o?: Parameters<MaterialLib['solid']>[1]) => m.solid(c, o);
    const trousers = S(look.trousers);
    const kneeMat = S(shade(look.trousers, 0.84));
    const leather = S(look.boots, { rough: 0.7 });
    const toe = S(shade(look.boots, 1.35), { rough: 0.62 });
    const sole = m.rubber();
    const belt = S(shade(look.webbing, 0.8));
    this.hips.position.set(0, HIP_Y, 0);
    // Pelvis in trousers: narrow waist flaring to the seat and thighs, shifted back for the glutes.
    this.hips.add(
      loft(
        [
          { y: -0.12, rx: 0.15 * b, rz: 0.098 * b, cz: -0.012 },
          { y: -0.06, rx: 0.165 * b, rz: 0.112 * b, cz: -0.02 },
          { y: 0.0, rx: 0.158 * b, rz: 0.112 * b, cz: -0.012 },
          { y: 0.05, rx: 0.14 * b, rz: 0.1 * b, cz: -0.004 },
          { y: 0.1, rx: 0.13 * b, rz: 0.094 * b },
        ],
        trousers,
        8,
      ),
    );
    // Thin belt strap hugging the waist (barely proud of the trousers, no cylinder lip).
    this.hips.add(
      loft(
        [
          { y: 0.048, rx: 0.145 * b, rz: 0.105 * b },
          { y: 0.086, rx: 0.138 * b, rz: 0.1 * b },
        ],
        belt,
        8,
      ),
    );
    this.hips.add(at(box(0.04, 0.034, 0.012, 0.003, m.steel()), 0, 0.068, 0.106 * b));
    // Belt kit: canteen in its cover on the right hip, a utility pouch on the left, a kidney pouch behind.
    const canteen = at(cyl(0.05, 0.05, 0.1, S(look.pouch), 8), -0.158 * b, -0.04, -0.03);
    canteen.rotation.z = -0.06;
    this.hips.add(canteen);
    this.hips.add(at(cyl(0.032, 0.032, 0.03, m.steel(), 8), -0.158 * b, 0.026, -0.03));
    this.hips.add(at(box(0.06, 0.08, 0.05, 0.008, S(look.pouch)), 0.158 * b, 0.02, 0.06));
    this.hips.add(at(box(0.12, 0.07, 0.05, 0.008, S(look.pouch)), 0, 0.03, -0.12 * b));
    // Abdomen: shirt tucked under the chest rig.
    this.spine.position.set(0, 0.07, 0);
    this.hips.add(this.spine);
    for (const s of this.sides) {
      const u = new Group();
      u.position.set(s * 0.1 * b, -0.02, 0);
      const l = new Group();
      l.position.set(0, -L_THIGH, 0);
      u.add(l);
      u.add(
        loft(
          [
            { y: -L_THIGH - 0.01, rx: 0.06 * b, rz: 0.066 * b },
            { y: -0.2, rx: 0.07 * b, rz: 0.076 * b },
            { y: -0.1, rx: 0.082 * b, rz: 0.086 * b },
            { y: 0.04, rx: 0.088 * b, rz: 0.09 * b },
          ],
          trousers,
          8,
        ),
      );
      // Cargo pocket with a flap on the outer thigh.
      u.add(at(box(0.034, 0.1, 0.082, 0.007, trousers), s * 0.087 * b, -0.13, 0.012));
      u.add(at(box(0.038, 0.026, 0.086, 0.004, kneeMat), s * 0.09 * b, -0.092, 0.012));
      // Shin: trousers bloused into the boot tops.
      l.add(
        loft(
          [
            { y: -L_SHIN + 0.03, rx: 0.054 * b, rz: 0.058 * b },
            { y: -0.24, rx: 0.045 * b, rz: 0.05 * b },
            { y: -0.1, rx: 0.05 * b, rz: 0.056 * b },
            { y: 0.03, rx: 0.06 * b, rz: 0.064 * b },
          ],
          trousers,
          8,
        ),
      );
      // Knee: a worn, darker reinforcement patch over the cap.
      l.add(at(box(0.08 * b, 0.09, 0.016, 0.005, kneeMat), 0, 0.0, 0.064 * b));
      if (this.cls === 'heavy')
        l.add(at(box(0.09 * b, 0.07, 0.03, 0.01, m.polymer()), 0, 0.0, 0.075 * b));
      const foot = new Group();
      foot.position.set(0, -L_SHIN, 0);
      l.add(foot);
      // Boot: leather shaft with the trouser hem over it, upper, laces, scuffed toe cap, lugged sole.
      foot.add(
        loft(
          [
            { y: -0.03, rx: 0.05 * b, rz: 0.056 * b },
            { y: 0.05, rx: 0.049 * b, rz: 0.054 * b },
            { y: 0.1, rx: 0.052 * b, rz: 0.057 * b },
          ],
          leather,
          8,
        ),
      );
      foot.add(at(tbox(0.074 * b, 0.19, 0.088 * b, 0.23, 0.06, leather), 0, -0.006, 0.075));
      foot.add(at(box(0.08 * b, 0.046, 0.06, 0.012, toe), 0, -0.012, 0.17));
      foot.add(at(box(0.026, 0.006, 0.09, 0.002, m.solid(0xb8ae94)), 0, 0.026, 0.055));
      foot.add(at(box(0.096 * b, 0.028, 0.262, 0.006, sole), 0, -0.05, 0.072));
      foot.add(at(box(0.09 * b, 0.034, 0.05, 0.006, sole), 0, -0.05, -0.035));
      this.hips.add(u);
      this.leg.push({ u, l, foot });
    }
  }

  // ------------------------------------------------------------------ torso

  private torsoRings(grow = 0, from = 0): Ring[] {
    const b = this.b;
    const base: Ring[] = [
      { y: -0.17, rx: 0.165 * b, rz: 0.115 * b },
      { y: -0.05, rx: 0.162 * b, rz: 0.112 * b },
      { y: 0.07, rx: 0.178 * b, rz: 0.118 * b },
      { y: 0.17, rx: 0.2 * b, rz: 0.124 * b },
      { y: 0.26, rx: 0.205 * b, rz: 0.112 * b },
      { y: 0.305, rx: 0.12 * b, rz: 0.082 * b },
      { y: 0.33, rx: 0.05, rz: 0.05 },
    ];
    return base
      .filter((r) => r.y >= from)
      .map((r) => ({ ...r, rx: r.rx + grow, rz: r.rz + grow * 1.1 }));
  }

  private buildTorso(): void {
    const { m, b, cls, look } = this;
    const S = (c: number, o?: Parameters<MaterialLib['solid']>[1]) => m.solid(c, o);
    const shirt = S(look.shirt);
    const rig = S(look.webbing);
    const pouch = S(look.pouch);
    const strap = S(shade(look.webbing, 0.78));
    this.chest.position.set(0, 0.15, 0);
    this.spine.add(this.chest);
    // Shirt, then the canvas chest rig over it.
    this.chest.add(loft(this.torsoRings(), shirt, 8));
    this.chest.add(
      loft(
        [
          { y: 0.02, rx: 0.17 * b, rz: 0.118 * b },
          { y: 0.1, rx: 0.19 * b, rz: 0.13 * b },
          { y: 0.2, rx: 0.21 * b, rz: 0.134 * b },
        ],
        rig,
        8,
      ),
    );
    // Shoulder straps.
    for (const s of this.sides) {
      const st = at(box(0.05, 0.016, 0.15 * b, 0.004, rig), s * 0.1 * b, 0.285, 0.0);
      st.rotation.z = -s * 0.18;
      this.chest.add(st);
    }
    // Neck and collar.
    this.chest.add(
      loft(
        [
          { y: 0.3, rx: 0.052, rz: 0.054 },
          { y: 0.385, rx: 0.046, rz: 0.05 },
        ],
        m.skin(look.skin),
        8,
      ),
    );
    this.chest.add(
      loft(
        [
          { y: 0.3, rx: 0.07, rz: 0.07 },
          { y: 0.335, rx: 0.062, rz: 0.062 },
        ],
        shirt,
        8,
      ),
    );
    // Name tape and the stencilled corps number would be unreadable at game size: only the chevron
    // patch (on the right sleeve) and a white number on the pack flap.
    this.buildRigPouches(pouch, strap);
    this.buildNeckwear();
    this.buildPack();
    this.head.position.set(0, 0.375, 0.012);
    this.chest.add(this.head);
    // Shoulder: epaulette flap on each side.
    for (const s of this.sides) {
      const ep = at(box(0.05, 0.012, 0.09, 0.003, shirt), s * 0.2 * b, 0.285, 0.0);
      ep.rotation.z = -s * 0.2;
      this.chest.add(ep);
    }
    void cls;
  }

  /** Magazine pouches and class specific front kit on the chest rig. */
  private buildRigPouches(pouch: Material, strap: Material): void {
    const { m, b, cls, look } = this;
    const c = this.chest;
    const front = 0.138 * b;
    const mag = (x: number, y: number, mat: Material = pouch) => {
      c.add(at(box(0.052 * b, 0.082, 0.046, 0.008, mat), x, y, front + 0.018));
      c.add(at(box(0.054 * b, 0.016, 0.05, 0.003, strap), x, y + 0.04, front + 0.02));
    };
    if (cls === 'heavy') {
      // Crossed ammunition belts: a strap with brass rounds, and a flat utility pouch.
      for (const s of [1, -1]) {
        const belt = at(box(0.026, 0.32, 0.012, 0.003, strap), s * 0.0, 0.13, front + 0.012);
        belt.rotation.z = s * 0.66;
        c.add(belt);
        const brass = m.solid(0xa88434, { rough: 0.4, metal: 0.8, env: 0.9, dust: false });
        for (let i = 0; i < 7; i++) {
          const t = (i - 3) * 0.04;
          const r = at(
            box(0.014, 0.022, 0.016, 0.002, brass),
            -s * Math.sin(0.66) * t * -1 * 1.0,
            0.13 + Math.cos(0.66) * t,
            front + 0.022,
          );
          r.rotation.z = s * 0.66;
          c.add(r);
        }
      }
      c.add(at(box(0.1 * b, 0.07, 0.04, 0.008, pouch), 0, 0.02, front + 0.018));
    } else if (cls === 'medic') {
      mag(-0.08 * b, 0.09);
      mag(0.08 * b, 0.09);
      // Diagonal satchel strap over the shoulder.
      const sat = at(box(0.028, 0.4, 0.012, 0.003, strap), 0.02, 0.14, front + 0.012);
      sat.rotation.z = 0.5;
      c.add(sat);
    } else if (cls === 'engineer') {
      mag(-0.095 * b, 0.08);
      mag(-0.035 * b, 0.08);
      c.add(at(box(0.09 * b, 0.07, 0.04, 0.008, pouch), 0.085 * b, 0.075, front + 0.018));
      // Pliers and a small flashlight tucked into the rig.
      c.add(at(cyl(0.012, 0.012, 0.08, m.blackMetal(), 6), 0.13 * b, 0.19, front + 0.01));
    } else if (cls === 'marksman') {
      mag(-0.06 * b, 0.1);
      mag(0.0, 0.1);
      c.add(at(box(0.07 * b, 0.07, 0.04, 0.008, pouch), 0.075 * b, 0.1, front + 0.018));
      // Binocular case.
      c.add(at(box(0.08 * b, 0.06, 0.05, 0.008, m.polymer()), 0.0, 0.2, front + 0.02));
    } else if (cls === 'scout') {
      mag(-0.06 * b, 0.09);
      mag(0.0, 0.09);
      // Handset on the shoulder strap with a coiled cord.
      c.add(at(box(0.036, 0.09, 0.03, 0.006, m.polymer()), 0.09 * b, 0.2, front + 0.02));
    } else {
      mag(-0.09 * b, 0.09);
      mag(-0.03 * b, 0.09);
      mag(0.03 * b, 0.09);
      c.add(at(box(0.05 * b, 0.07, 0.04, 0.008, pouch), 0.09 * b, 0.085, front + 0.018));
      c.add(at(box(0.034, 0.055, 0.03, 0.006, m.polymer()), 0.11 * b, 0.19, front + 0.014));
    }
    void look;
  }

  private buildNeckwear(): void {
    const { m, b, look } = this;
    const scarf = m.solid(look.scarf);
    const c = this.chest;
    c.add(
      loft(
        [
          { y: 0.3, rx: 0.086, rz: 0.088 },
          { y: 0.335, rx: 0.07, rz: 0.072 },
          { y: 0.362, rx: 0.062, rz: 0.066 },
        ],
        scarf,
        8,
      ),
    );
    // A knot and a hanging tail.
    const tail = wedge(0.07, 0.15, 0.03, scarf);
    tail.rotation.set(0.0, 0.0, 0.1);
    c.add(at(tail, 0.05 * b, 0.25, 0.115 * b));
  }

  private buildPack(): void {
    const { m, b, cls, look } = this;
    const S = (c: number, o?: Parameters<MaterialLib['solid']>[1]) => m.solid(c, o);
    const c = this.chest;
    const pack = S(look.pack);
    const flap = S(shade(look.pack, 1.12));
    const bz = -(0.124 * b + 0.01);
    const bigPack = cls === 'heavy' || cls === 'engineer';
    const pd = bigPack ? 0.17 : 0.13;
    const ph = bigPack ? 0.34 : cls === 'scout' ? 0.3 : 0.28;
    const pw = bigPack ? 0.3 : 0.26;
    const py = 0.09;
    c.add(at(tbox(pw * 0.92 * b, pd * 0.8, pw * b, pd, ph, pack), 0, py, bz - pd / 2));
    c.add(at(box(pw * 0.94 * b, ph * 0.4, 0.025, 0.006, flap), 0, py + ph * 0.28, bz - pd - 0.006));
    for (const x of [-0.07, 0.07])
      c.add(
        at(
          box(0.016, 0.1, 0.012, 0.003, S(shade(look.webbing, 0.8))),
          x * b,
          py + 0.06,
          bz - pd - 0.016,
        ),
      );
    // Side pockets.
    for (const s of this.sides)
      c.add(
        at(box(0.04, 0.12, 0.09, 0.008, flap), s * (pw / 2 + 0.01) * b, py - 0.04, bz - pd / 2),
      );
    // Poncho or blanket roll lashed on top (a short capped cylinder).
    if (cls !== 'medic' && cls !== 'scout') {
      const roll = cyl(0.05, 0.05, 0.25 * b, S(shade(look.pack, 0.9)), 8);
      roll.rotation.z = Math.PI / 2;
      c.add(at(roll, 0, py - ph / 2 - 0.02, bz - pd / 2 - 0.02));
      for (const x of [-0.08, 0.08])
        c.add(
          at(
            box(0.014, 0.11, 0.11, 0.003, S(shade(look.webbing, 0.8))),
            x * b,
            py + ph / 2 + 0.04,
            bz - pd / 2 - 0.01,
          ),
        );
    }
    // Stencilled number on the flap, readable from behind.
    const num = plateDecal(
      m,
      `num_${look.number}`,
      numberDecal(look.number, '#e8e5d6'),
      0.09,
      0.07,
    );
    num.rotation.y = Math.PI;
    num.position.set(0, py + ph * 0.28, bz - pd - 0.021);
    c.add(num);
    if (cls === 'scout') {
      // Field radio strapped on top of the pack with a long whip antenna and a stubby knob.
      const radio = at(
        box(0.13 * b, 0.1, 0.07, 0.01, m.paint(0x555b40, { seed: 9, wear: 0.9 })),
        0,
        py + ph / 2 + 0.07,
        bz - 0.07,
      );
      c.add(radio);
      c.add(at(box(0.07, 0.03, 0.01, 0.002, m.polymer()), 0, py + ph / 2 + 0.09, bz - 0.108));
      c.add(at(cyl(0.012, 0.012, 0.04, m.polymer(), 6), -0.04 * b, py + ph / 2 + 0.145, bz - 0.07));
      const ant = at(
        cyl(0.0035, 0.006, 0.7, m.blackMetal(), 4),
        0.05 * b,
        py + ph / 2 + 0.45,
        bz - 0.08,
      );
      ant.rotation.set(-0.1, 0, -0.14);
      c.add(ant);
    }
    if (cls === 'medic') {
      // Medic pack: faded white shell with a green band (no cross emblem) and a satchel on the hip.
      c.add(
        at(box(pw * 1.02 * b, 0.045, pd * 1.04, 0.008, S(0x5b8a4f)), 0, py + 0.03, bz - pd / 2),
      );
      this.hips.add(at(box(0.07, 0.13, 0.17, 0.01, S(0xc6c1a8)), 0.2 * b, -0.04, 0.0));
      this.hips.add(at(box(0.074, 0.03, 0.172, 0.004, S(0x5b8a4f)), 0.2 * b, 0.0, 0.0));
    }
    if (cls === 'engineer') {
      // Entrenching tool: wooden handle and steel blade strapped to the pack, and a coil of cable.
      c.add(
        at(box(0.024, 0.3, 0.02, 0.004, m.wood(0x8a6a46, 6)), 0.1 * b, py - 0.0, bz - pd - 0.02),
      );
      c.add(at(box(0.1, 0.1, 0.012, 0.003, m.steel()), 0.1 * b, py + 0.2, bz - pd - 0.02));
      c.add(
        at(cyl(0.07, 0.07, 0.06, S(0x2e2f2b), 8), -0.09 * b, py - 0.02, bz - pd - 0.04).rotateX(
          Math.PI / 2,
        ),
      );
      // Claw hammer on the belt.
      this.hips.add(
        at(box(0.016, 0.14, 0.016, 0.003, m.wood(0x8a6a46, 6)), 0.17 * b, -0.07, -0.07),
      );
      this.hips.add(at(box(0.07, 0.03, 0.026, 0.004, m.steel()), 0.17 * b, 0.0, -0.07));
    }
    if (cls === 'marksman') {
      // Spotting-scope tube strapped upright on the pack.
      c.add(at(cyl(0.032, 0.032, 0.3, m.polymer(), 8), -0.1 * b, py + 0.05, bz - pd - 0.04));
    }
    if (cls === 'heavy') {
      // Spare barrel in a canvas sleeve.
      const sp = at(cyl(0.028, 0.028, 0.36, S(0x34362d), 8), 0.0, py - 0.0, bz - pd - 0.04);
      sp.rotation.z = 0.0;
      c.add(sp);
    }
  }

  // ------------------------------------------------------------------ arms

  private buildArms(): void {
    const { m, b, cls, look } = this;
    const S = (c: number, o?: Parameters<MaterialLib['solid']>[1]) => m.solid(c, o);
    const shirt = S(look.shirt);
    const patch = S(shade(look.shirt, 0.82));
    const skin = m.skin(look.skin);
    const glove = S(look.gloves, { rough: 0.7 });
    for (const s of this.sides) {
      const u = new Group();
      u.position.set(s * 0.225 * b, SHOULDER_Y - 0.03, 0);
      const l = new Group();
      l.position.set(0, -L_UP, 0);
      u.add(l);
      u.add(
        loft(
          [
            { y: -L_UP - 0.01, rx: 0.042 * b, rz: 0.042 * b },
            { y: -0.12, rx: 0.047 * b, rz: 0.048 * b },
            { y: 0.0, rx: 0.057 * b, rz: 0.055 * b },
            { y: 0.03, rx: 0.036 * b, rz: 0.036 * b },
          ],
          shirt,
          8,
        ),
      );
      if (look.rolled) {
        // Sleeves rolled above the elbow: bare forearms and a rolled cuff.
        l.add(
          loft(
            [
              { y: -L_FORE - 0.01, rx: 0.03 * b, rz: 0.031 * b },
              { y: -0.12, rx: 0.036 * b, rz: 0.037 * b },
              { y: -0.02, rx: 0.042 * b, rz: 0.042 * b },
            ],
            skin,
            8,
          ),
        );
        l.add(
          loft(
            [
              { y: -0.0, rx: 0.049 * b, rz: 0.049 * b },
              { y: 0.04, rx: 0.049 * b, rz: 0.049 * b },
            ],
            shirt,
            8,
          ),
        );
      } else {
        l.add(
          loft(
            [
              { y: -L_FORE - 0.01, rx: 0.033 * b, rz: 0.034 * b },
              { y: -0.12, rx: 0.039 * b, rz: 0.04 * b },
              { y: 0.0, rx: 0.044 * b, rz: 0.044 * b },
              { y: 0.03, rx: 0.042 * b, rz: 0.042 * b },
            ],
            shirt,
            8,
          ),
        );
        // Elbow patch: worn reinforcement on the back of the elbow.
        l.add(at(box(0.06 * b, 0.06, 0.014, 0.004, patch), 0, 0.0, -0.043 * b));
      }
      const hand = new Group();
      hand.position.set(0, -L_FORE, 0);
      l.add(hand);
      hand.add(at(box(0.064 * b, 0.026, 0.066, 0.006, glove), 0, -0.002, 0)); // cuff
      hand.add(at(box(0.07 * b, 0.07, 0.06, 0.012, glove), 0, -0.05, 0));
      hand.add(at(box(0.024, 0.044, 0.03, 0.006, glove), s * 0.0, -0.045, 0.04)); // thumb / knuckles
      this.chest.add(u);
      this.arm.push({ u, l, hand });
    }
    // Sleeve badges: our own CDC chevron on the right shoulder, class marks on the left arm.
    const R = this.arm[1] as { u: Group };
    const chev = decalTexture(
      (g, w, h) => drawChevron(g, w / 2, h / 2, w * 0.36, 'rgba(236,232,214,0.95)'),
      128,
      128,
    );
    const chevQuad = plateDecal(m, 'chev', chev, 0.07, 0.07);
    chevQuad.rotation.y = -Math.PI / 2;
    chevQuad.position.set(-0.057 * b, -0.04, 0);
    R.u.add(chevQuad);
    const L = this.arm[0] as { u: Group; l: Group };
    if (cls === 'medic') {
      // White armband with a green stripe: legible without any red cross.
      L.u.add(
        loft(
          [
            { y: -0.16, rx: 0.052 * b, rz: 0.052 * b },
            { y: -0.07, rx: 0.052 * b, rz: 0.052 * b },
          ],
          S(0xdcd8c8),
          8,
        ),
      );
      L.u.add(
        loft(
          [
            { y: -0.128, rx: 0.0535 * b, rz: 0.0535 * b },
            { y: -0.102, rx: 0.0535 * b, rz: 0.0535 * b },
          ],
          S(0x4a8f55),
          8,
        ),
      );
    }
    if (cls === 'engineer') {
      L.l.add(at(box(0.07 * b, 0.025, 0.07 * b, 0.004, S(0xb4602a)), 0, -0.1, 0)); // tape band
    }
  }

  // ------------------------------------------------------------------ head

  private buildHead(): void {
    const { m, cls, look } = this;
    const h = this.head;
    const S = (c: number, o?: Parameters<MaterialLib['solid']>[1]) => m.solid(c, o);
    const skin = m.skin(look.skin);
    const dark = S(shade(look.hair, 0.8), { dust: false });
    const hairMat = m.hair(look.hair);
    // Skull: a faceted loft with a brow, jaw and chin, a nose, ears and a few dark marks for the eyes.
    h.add(
      loft(
        [
          { y: 0.0, rx: 0.03, rz: 0.04, cz: 0.03 },
          { y: 0.032, rx: 0.056, rz: 0.066, cz: 0.022 },
          { y: 0.078, rx: 0.07, rz: 0.083, cz: 0.006 },
          { y: 0.122, rx: 0.073, rz: 0.088, cz: 0.0 },
          { y: 0.164, rx: 0.07, rz: 0.088, cz: -0.004 },
          { y: 0.2, rx: 0.052, rz: 0.07, cz: -0.01 },
          { y: 0.214, rx: 0.02, rz: 0.03, cz: -0.012 },
        ],
        skin,
        8,
        { rot: 0 },
      ),
    );
    const nose = at(box(0.022, 0.044, 0.036, 0.004, skin), 0, 0.088, 0.1);
    nose.rotation.x = -0.22;
    h.add(nose);
    h.add(at(box(0.118, 0.018, 0.026, 0.004, skin), 0, 0.131, 0.078)); // brow ridge
    for (const s of [-1, 1]) {
      h.add(
        at(box(0.02, 0.009, 0.008, 0.001, S(0x1b1512, { dust: false })), s * 0.03, 0.112, 0.09),
      );
      h.add(at(box(0.034, 0.008, 0.01, 0.002, dark), s * 0.032, 0.126, 0.09)); // eyebrow
      h.add(at(box(0.012, 0.042, 0.03, 0.004, skin), s * 0.075, 0.092, -0.004)); // ear
    }
    h.add(
      at(
        box(
          0.036,
          0.006,
          0.008,
          0.001,
          S(shade(SKIN_LIP[look.skin] ?? 0x8a5a4a, 1), { dust: false }),
        ),
        0,
        0.044,
        0.086,
      ),
    );
    // Hair at the nape and sides (the rest is under headgear).
    h.add(at(tbox(0.12, 0.07, 0.13, 0.09, 0.08, hairMat), 0, 0.1, -0.066));
    for (const s of [-1, 1])
      h.add(at(box(0.014, 0.05, 0.07, 0.003, hairMat), s * 0.072, 0.128, -0.02));
    if (look.beard) {
      h.add(
        loft(
          [
            { y: -0.008, rx: 0.034, rz: 0.046, cz: 0.032 },
            { y: 0.032, rx: 0.06, rz: 0.07, cz: 0.024 },
            { y: 0.07, rx: 0.074, rz: 0.088, cz: 0.008 },
          ],
          hairMat,
          8,
          { rot: 0 },
        ),
      );
    }
    if (look.ponytail) {
      const pt = tbox(0.04, 0.05, 0.03, 0.04, 0.16, hairMat);
      pt.rotation.x = 0.25;
      h.add(at(pt, 0, 0.075, -0.115));
    }
    // Headgear.
    if (look.gear === 'm1' || look.gear === 'heavy') this.helmet(look.gear === 'heavy');
    else if (look.gear === 'boonie') this.boonie();
    else this.cap();
    if (cls === 'rifleman' || cls === 'engineer')
      this.goggles(cls === 'rifleman' ? 'amber' : 'blue');
    void S;
  }

  /** M1 / PASGT style shell with a cloth cover, a band and a chin strap; the heavy gets ear flaps and a face shield. */
  private helmet(heavy: boolean): void {
    const { m, look } = this;
    const h = this.head;
    const k = heavy ? 1.1 : 1;
    const cover = m.solid(look.cover, { rough: 0.9 });
    const shell = lathe(
      [
        [0.0, 0.222 * k],
        [0.04 * k, 0.219 * k],
        [0.078 * k, 0.207 * k],
        [0.1 * k, 0.185 * k],
        [0.108 * k, 0.16 * k],
        [0.106 * k, 0.14 * k],
        [0.099 * k, 0.116 * k],
      ].reverse() as [number, number][],
      cover,
      10,
    );
    shell.scale.z = 1.14;
    shell.position.set(0, heavy ? -0.008 : 0, -0.006);
    h.add(shell);
    // Rim lip and a front peak.
    const peak = at(
      box(0.17 * k, 0.012, 0.045, 0.004, cover),
      0,
      0.126 * k + (heavy ? -0.008 : 0),
      0.118 * k,
    );
    peak.rotation.x = 0.22;
    h.add(peak);
    // Elastic band (white on the medic), with a few cover knots.
    const band = lathe(
      [
        [0.1105 * k, 0.133],
        [0.1125 * k, 0.133],
        [0.1125 * k, 0.15],
        [0.1105 * k, 0.15],
      ],
      m.solid(look.band, { rough: 0.9 }),
      10,
    );
    band.scale.z = 1.14;
    band.position.set(0, heavy ? -0.008 : 0, -0.006);
    h.add(band);
    // Chin strap: two straps down to a chin cup.
    const strap = m.leather(0x2a241c);
    for (const s of [-1, 1]) {
      const st = at(box(0.008, 0.1, 0.006, 0.001, strap), s * 0.078, 0.07, 0.03);
      st.rotation.z = s * -0.12;
      h.add(st);
    }
    h.add(at(box(0.06, 0.012, 0.03, 0.003, strap), 0, 0.012, 0.05));
    if (heavy) {
      // Ear and neck protection, and a flip-down polycarbonate face shield on a metal frame.
      for (const s of [-1, 1])
        h.add(at(box(0.016, 0.07, 0.1, 0.004, cover), s * 0.103, 0.095, -0.01));
      h.add(at(wedge(0.15, 0.07, 0.04, cover), 0, 0.075, -0.115).rotateX(Math.PI * 0.5));
      const frame = m.solid(0x353930, { rough: 0.5, metal: 0.6, env: 0.7 });
      h.add(at(box(0.168, 0.016, 0.05, 0.004, frame), 0, 0.172, 0.095));
      const shield = at(box(0.146, 0.09, 0.008, 0.002, m.lens('clear')), 0, 0.118, 0.128);
      shield.rotation.x = -0.12;
      h.add(shield);
      for (const s of [-1, 1])
        h.add(at(box(0.012, 0.1, 0.012, 0.002, frame), s * 0.076, 0.12, 0.124));
    }
  }

  /** Goggles worn pushed up on the helmet band. */
  private goggles(tint: 'amber' | 'blue'): void {
    const { m, look } = this;
    const h = this.head;
    const frame = m.rubber();
    const g = new Group();
    g.add(at(box(0.15, 0.036, 0.016, 0.004, frame), 0, 0, 0));
    for (const s of [-1, 1])
      g.add(at(box(0.055, 0.03, 0.01, 0.003, m.lens(tint)), s * 0.034, 0, 0.007));
    g.position.set(0, 0.165, 0.112);
    g.rotation.x = -0.35;
    h.add(g);
    void look;
  }

  /** Soft boonie hat: a floppy crown and a full brim, with a hatband. */
  private boonie(): void {
    const { m, look } = this;
    const h = this.head;
    const cloth = m.solid(look.cover, { rough: 0.95 });
    const crown = lathe(
      [
        [0.0, 0.232],
        [0.058, 0.226],
        [0.092, 0.205],
        [0.1, 0.165],
        [0.1, 0.122],
      ].reverse() as [number, number][],
      cloth,
      10,
    );
    crown.scale.z = 1.12;
    crown.position.set(0, 0, -0.006);
    h.add(crown);
    const brim = lathe(
      [
        [0.098, 0.128],
        [0.13, 0.13],
        [0.16, 0.12],
        [0.162, 0.113],
        [0.13, 0.121],
        [0.098, 0.117],
      ],
      cloth,
      12,
    );
    brim.scale.z = 1.02;
    brim.position.set(0, 0.0, -0.004);
    h.add(brim);
    const band = lathe(
      [
        [0.1, 0.13],
        [0.1025, 0.13],
        [0.1025, 0.15],
        [0.1, 0.15],
      ],
      m.solid(look.band, { rough: 0.9 }),
      10,
    );
    band.scale.z = 1.12;
    band.position.set(0, 0, -0.006);
    h.add(band);
  }

  /** Soft patrol cap with a short bill and a radio headset. */
  private cap(): void {
    const { m, look } = this;
    const h = this.head;
    const cloth = m.solid(look.cover, { rough: 0.92 });
    const dome = lathe(
      [
        [0.0, 0.228],
        [0.056, 0.222],
        [0.094, 0.2],
        [0.102, 0.16],
        [0.099, 0.122],
      ].reverse() as [number, number][],
      cloth,
      10,
    );
    dome.scale.z = 1.14;
    dome.position.set(0, 0, -0.006);
    h.add(dome);
    const bill = at(box(0.13, 0.01, 0.075, 0.003, cloth), 0, 0.145, 0.126);
    bill.rotation.x = 0.28;
    h.add(bill);
    // Headset: ear cups, a headband and a boom microphone.
    const dk = m.polymer();
    for (const s of [-1, 1]) h.add(at(box(0.026, 0.06, 0.05, 0.006, dk), s * 0.087, 0.09, -0.004));
    h.add(at(box(0.18, 0.008, 0.012, 0.002, dk), 0, 0.232, -0.01));
    const boom = at(box(0.005, 0.005, 0.1, 0.001, dk), -0.075, 0.06, 0.04);
    boom.rotation.y = -0.2;
    h.add(boom);
    h.add(at(box(0.016, 0.014, 0.016, 0.003, dk), -0.052, 0.058, 0.09));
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
      this.head.rotation.set(-0.1, -0.1, 0);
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
      this.head.rotation.set(-0.08, -0.55, 0.12);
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
    // Character's left arm (+x) takes the fore-end, the right arm the grip.
    this.setArm(0, fore, new Vector3(0.6, -0.9, -0.2));
    this.setArm(1, grip, new Vector3(-0.7, -0.8, -0.3));
  }

  dispose(): void {
    /* geometries are tiny; the foundry's context teardown frees them */
  }
}

const SKIN_LIP = [0xb87868, 0xa06552, 0x7f4a3a, 0x5a3328, 0x40251d];

/** A flat decal quad (alpha texture) sitting just off a surface. */
function plateDecal(m: MaterialLib, name: string, map: Texture, w: number, h: number): Mesh {
  return new Mesh(new PlaneGeometry(w, h), m.decal(name, map));
}

export const SOLDIER_HEIGHT = 1.58;
