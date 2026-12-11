/**
 * The Vael: smooth, curved pearlescent purple-silver shells with teal light seams, no hard edges.
 * Mote = floating orb drone, Skitter = lean hunched digitigrade infantry, Warden = tall elegant
 * shield-bearer. Plus the shared translucent hex energy-shield shell.
 */
import {
  AdditiveBlending,
  BackSide,
  FrontSide,
  Group,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  type Material,
} from 'three';
import type { MaterialLib } from '../materials';
import { hexTexture } from '../materials';
import {
  at,
  capsule,
  crystal,
  cyl,
  edged,
  lathe,
  plate,
  sphere,
  taper as taperBase,
  tbox,
  torus,
  tube,
} from './prims';

/** Vael limbs are hex prisms: crystalline, not boxy. */
const taper = (a: number, b: number, len: number, mat: Material, o: { sz?: number } = {}) =>
  taperBase(a, b, len, mat, { ...o, sides: 6 });

export type VaelKind = 'mote' | 'skitter' | 'warden';
export type VaelPose = 'idle' | 'aim' | 'downed';

abstract class VaelBase {
  readonly root = new Group();
  protected readonly body = new Group();
  protected seams: Mesh[] = [];
  constructor(protected readonly m: MaterialLib) {
    this.root.add(this.body);
  }
  protected seam(mesh: Mesh): Mesh {
    this.seams.push(mesh);
    return mesh;
  }
  protected setGlow(on: boolean): void {
    const mat = on
      ? this.m.glow('vael_seam', 0x2fe0cc, 2.0)
      : this.m.glow('vael_dead', 0x24534f, 0.15);
    for (const s of this.seams) s.material = mat;
  }
  protected finish(): void {
    this.root.traverse((o) => {
      const mm = o as Mesh;
      if (mm.isMesh) {
        mm.castShadow = !(mm.material as Material).userData.glow;
        mm.receiveShadow = true;
      }
    });
  }
  abstract pose(p: VaelPose): void;
}

// ---------------------------------------------------------------------------------------------
// Mote
// ---------------------------------------------------------------------------------------------

export class MoteModel extends VaelBase {
  private readonly orb = new Group();
  constructor(m: MaterialLib) {
    super(m);
    const purple = m.vaelShell('purple');
    const silver = m.vaelShell('silver');
    const deep = m.vaelShell('deep');
    const teal = m.glow('vael_seam', 0x2fe0cc, 2.0);
    this.body.add(this.orb);
    this.orb.scale.setScalar(1.35);
    // Core: a cut-crystal octahedron body (upper and lower pyramids) with a raised silver spine ridge.
    this.orb.add(edged(crystal(0.24, purple, 1.0, 0.95, 1.15)));
    this.orb.add(edged(at(crystal(0.15, silver, 0.55, 1.0, 1.55), 0, 0.12, -0.04)));
    // Equatorial seam: a glowing hex ring split from the plates.
    const eq = this.seam(torus(0.245, 0.009, teal));
    eq.rotation.x = Math.PI / 2;
    eq.scale.set(1, 1.15, 1);
    this.orb.add(eq);
    // Eye: an angular black-glass brow with a glowing teal slit.
    const brow = edged(at(tbox(0.17, 0.05, 0.2, 0.08, 0.075, m.blackGlass()), 0, 0.035, 0.205));
    this.orb.add(brow);
    const slit = this.seam(at(tbox(0.15, 0.012, 0.15, 0.018, 0.03, teal), 0, 0.035, 0.235));
    this.orb.add(slit);
    // Fins: swept, sharp blade crystals on each side plus a small rear pair.
    for (const s of [-1, 1]) {
      const fin = edged(crystal(0.16, silver, 0.1, 0.62, 1.7));
      fin.position.set(s * 0.25, 0.02, -0.07);
      fin.rotation.set(0, s * 0.45, s * 0.4);
      this.orb.add(fin);
      const tip = this.seam(crystal(0.016, teal));
      tip.position.set(s * 0.33, 0.06, -0.2);
      this.orb.add(tip);
      const rear = crystal(0.1, deep, 0.12, 0.7, 1.3);
      rear.position.set(s * 0.11, -0.04, -0.25);
      rear.rotation.set(0.2, s * 0.3, s * 0.2);
      this.orb.add(rear);
    }
    // Underside emitter: an inverted spike with a glowing tip.
    this.orb.add(edged(at(cyl(0.001, 0.09, 0.2, silver, 4), 0, -0.3, 0)));
    const gl = this.seam(crystal(0.035, teal, 1, 0.8, 1));
    gl.position.y = -0.41;
    this.orb.add(gl);
    // Orbiting shards.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const bead = crystal(0.03, silver, 0.6, 1.5, 0.6);
      bead.position.set(Math.cos(a) * 0.34, 0.12 - i * 0.08, Math.sin(a) * 0.34);
      bead.rotation.y = a;
      this.orb.add(bead);
    }
    this.finish();
  }
  pose(p: VaelPose): void {
    this.setGlow(p !== 'downed');
    if (p === 'downed') {
      this.orb.position.set(0.0, 0.26, 0);
      this.orb.rotation.set(0.5, 0.3, 0.45);
    } else {
      this.orb.position.set(0, 0.7, 0);
      this.orb.rotation.set(p === 'aim' ? 0.18 : 0.0, 0, 0);
    }
    this.root.updateMatrixWorld(true);
  }
}

// ---------------------------------------------------------------------------------------------
// Digitigrade walkers (Skitter, Warden)
// ---------------------------------------------------------------------------------------------

interface WalkerSpec {
  scale: number;
  thigh: number;
  shin: number;
  meta: number;
  /** Absolute angles (radians, + = backward) of thigh, shin, metatarsus. */
  angles: [number, number, number];
  hipY: number;
  torsoLen: number;
  torsoR: number;
  lean: number;
  neck: number;
  armUp: number;
  armLow: number;
}

abstract class Walker extends VaelBase {
  protected hips = new Group();
  protected torso = new Group();
  protected head = new Group();
  protected legs: { u: Group; l: Group; mt: Group }[] = [];
  protected arms: { u: Group; l: Group }[] = [];
  protected gun = new Group();

  protected buildLegs(sp: WalkerSpec, width: number): void {
    const { m } = this;
    const purple = m.vaelShell('purple');
    const silver = m.vaelShell('silver');
    const deep = m.vaelShell('deep');
    const glow = m.glow('vael_seam', 0x2fe0cc, 2.0);
    this.hips.position.y = sp.hipY;
    this.body.add(this.hips);
    this.hips.add(sphere(sp.torsoR * 1.25, purple, 1.15, 0.8, 1.2));
    for (const s of [-1, 1]) {
      const u = new Group();
      u.position.set(s * width, 0, 0);
      u.rotation.x = sp.angles[0];
      // Heavy thigh haunch that tapers into the knee, with a swept armour plate on the outside.
      u.add(
        at(
          taper(sp.torsoR * 0.72, sp.torsoR * 0.44, sp.thigh + 0.05, purple, { sz: 0.9 }),
          0,
          -sp.thigh / 2 + 0.02,
          0,
        ),
      );
      const outer = sphere(
        sp.torsoR * 0.6,
        silver,
        0.34,
        1.45 * (sp.thigh / (sp.torsoR * 2.6)),
        0.8,
      );
      outer.position.set(s * sp.torsoR * 0.5, -sp.thigh * 0.4, 0.0);
      outer.rotation.z = s * 0.22;
      u.add(outer);
      const l = new Group();
      l.position.y = -sp.thigh;
      l.rotation.x = sp.angles[1] - sp.angles[0];
      u.add(l);
      l.add(sphere(sp.torsoR * 0.5, deep, 1, 1, 1));
      l.add(
        at(
          taper(sp.torsoR * 0.56, sp.torsoR * 0.3, sp.shin + 0.04, silver, { sz: 0.9 }),
          0,
          -sp.shin / 2,
          0,
        ),
      );
      // Spur blade at the hock.
      const spur = taper(0.002, sp.torsoR * 0.14, sp.torsoR * 0.9, silver);
      spur.rotation.x = -2.2;
      l.add(at(spur, 0, -sp.shin * 0.96, -sp.torsoR * 0.22));
      const knee = this.seam(torus(sp.torsoR * 0.47, 0.007, glow));
      knee.rotation.y = Math.PI / 2;
      l.add(knee);
      const mt = new Group();
      mt.position.y = -sp.shin;
      mt.rotation.x = sp.angles[2] - sp.angles[1];
      l.add(mt);
      mt.add(sphere(sp.torsoR * 0.36, purple));
      mt.add(
        at(
          taper(sp.torsoR * 0.3, sp.torsoR * 0.2, sp.meta + 0.02, silver, { sz: 0.9 }),
          0,
          -sp.meta / 2,
          0,
        ),
      );
      for (const tx of [-1, 1]) {
        const toe = taper(sp.torsoR * 0.14, sp.torsoR * 0.04, sp.meta * 0.55, deep);
        toe.rotation.x = -1.55;
        toe.rotation.z = tx * 0.22;
        mt.add(at(toe, tx * sp.torsoR * 0.13, -sp.meta, sp.meta * 0.22));
      }
      this.hips.add(u);
      this.legs.push({ u, l, mt });
    }
  }

  protected buildArms(sp: WalkerSpec, shoulderY: number, spread: number): void {
    const { m } = this;
    const silver = m.vaelShell('silver');
    const purple = m.vaelShell('purple');
    const deep = m.vaelShell('deep');
    for (const s of [-1, 1]) {
      const u = new Group();
      u.position.set(s * spread, shoulderY, 0);
      // Swept shoulder carapace: a curved shell, not a human pauldron.
      const cap = edged(crystal(sp.torsoR * 0.78, purple, 1.1, 0.5, 1.35));
      cap.rotation.z = -s * 0.5;
      cap.position.set(s * 0.01, 0.01, -0.01);
      u.add(cap);
      u.add(sphere(sp.torsoR * 0.5, deep));
      u.add(
        at(
          taper(sp.torsoR * 0.42, sp.torsoR * 0.3, sp.armUp + 0.04, silver, { sz: 0.95 }),
          0,
          -sp.armUp / 2,
          0,
        ),
      );
      const l = new Group();
      l.position.y = -sp.armUp;
      u.add(l);
      l.add(sphere(sp.torsoR * 0.32, purple));
      l.add(
        at(
          taper(sp.torsoR * 0.34, sp.torsoR * 0.2, sp.armLow + 0.03, purple, { sz: 0.9 }),
          0,
          -sp.armLow / 2,
          0,
        ),
      );
      // Long three-fingered hand.
      for (let f = -1; f <= 1; f++) {
        const fing = taper(sp.torsoR * 0.09, sp.torsoR * 0.03, sp.torsoR * 0.95, silver);
        fing.rotation.z = f * 0.22;
        l.add(at(fing, f * sp.torsoR * 0.14, -sp.armLow - sp.torsoR * 0.35, 0.0));
      }
      this.torso.add(u);
      this.arms.push({ u, l });
    }
  }

  protected setArm(i: number, upX: number, lowX: number, upZ = 0): void {
    const a = this.arms[i] as { u: Group; l: Group };
    a.u.rotation.set(upX, 0, upZ);
    a.l.rotation.set(lowX, 0, 0);
  }

  protected abstract hold(p: VaelPose): void;

  pose(p: VaelPose): void {
    this.setGlow(p !== 'downed');
    this.body.rotation.set(0, 0, 0);
    this.body.position.set(0, 0, 0);
    if (p === 'downed') {
      this.body.rotation.set(0, 0, Math.PI / 2 - 0.15);
      this.body.position.set(0.0, 0.15, 0);
    }
    this.hold(p);
    this.root.updateMatrixWorld(true);
  }
}

export class SkitterModel extends Walker {
  constructor(m: MaterialLib) {
    super(m);
    const sp: WalkerSpec = {
      scale: 1,
      thigh: 0.22,
      shin: 0.27,
      meta: 0.2,
      angles: [-0.9, 0.95, -0.7],
      hipY: 0.5,
      torsoLen: 0.3,
      torsoR: 0.125,
      lean: 1.0,
      neck: 0.1,
      armUp: 0.2,
      armLow: 0.2,
    };
    const purple = m.vaelShell('purple');
    const silver = m.vaelShell('silver');
    const deep = m.vaelShell('deep');
    const glow = m.glow('vael_seam', 0x2fe0cc, 2.0);
    this.buildLegs(sp, 0.09);
    this.torso.position.set(0, 0.02, 0.02);
    this.torso.rotation.x = sp.lean;
    this.hips.add(this.torso);
    // Barrel chest narrowing to the waist, a ribbed carapace and a ridge of back blades.
    this.torso.add(
      at(
        taper(sp.torsoR * 1.15, sp.torsoR * 0.8, sp.torsoLen + 0.12, purple, { sz: 0.92 }),
        0,
        sp.torsoLen / 2 + 0.06,
        0,
      ),
    );
    for (let i = 0; i < 4; i++) {
      const y = 0.06 + i * 0.085;
      const rib = sphere(sp.torsoR * (1.05 + i * 0.03), silver, 1.02, 0.17, 0.96);
      rib.position.y = y;
      this.torso.add(rib);
      const blade = taper(0.001, sp.torsoR * 0.22, 0.12 - i * 0.012, deep);
      blade.rotation.x = 2.5;
      this.torso.add(at(blade, 0, y + 0.01, -sp.torsoR * 1.0));
    }
    const spine = this.seam(
      tube(
        [
          [0, 0.02, -0.11],
          [0, 0.18, -0.118],
          [0, 0.37, -0.105],
        ],
        0.0075,
        glow,
        16,
      ),
    );
    this.torso.add(spine);
    for (const y of [0.09, 0.21]) {
      const r = this.seam(torus(sp.torsoR * 1.08, 0.006, glow));
      r.rotation.x = Math.PI / 2;
      r.position.y = y;
      this.torso.add(r);
    }
    this.buildArms(sp, 0.37, 0.12);
    // Head: long smooth wedge with a swept-back crest, twin side mandible plates and a teal slit.
    this.head.position.set(0, 0.5, 0.0);
    this.head.rotation.x = -0.75;
    this.torso.add(this.head);
    this.head.add(at(taper(0.04, 0.05, 0.09, silver), 0, -0.01, 0.0));
    const skull = sphere(0.08, purple, 0.78, 0.8, 1.7, 26);
    skull.position.set(0, 0.07, 0.05);
    this.head.add(skull);
    for (const s of [-1, 1]) {
      const mand = sphere(0.05, silver, 0.22, 0.6, 1.25, 14);
      mand.position.set(s * 0.058, 0.05, 0.1);
      mand.rotation.y = s * 0.25;
      this.head.add(mand);
    }
    const crest = lathe(
      [
        [0.0, 0.0],
        [0.04, 0.012],
        [0.036, 0.1],
        [0.0, 0.21],
      ],
      silver,
      14,
    );
    crest.rotation.x = -1.35;
    crest.position.set(0, 0.11, -0.04);
    this.head.add(crest);
    const slit = this.seam(sphere(0.052, glow, 0.9, 0.16, 0.85, 14));
    slit.position.set(0, 0.085, 0.125);
    this.head.add(slit);
    // Tail with a glowing tip.
    const tail = tube(
      [
        [0, 0.02, -0.1],
        [0, -0.05, -0.24],
        [0, -0.02, -0.4],
        [0, 0.1, -0.5],
      ],
      0.04,
      purple,
      18,
      true,
    );
    this.hips.add(tail);
    const tip = this.seam(sphere(0.03, glow));
    tip.position.set(0, 0.1, -0.51);
    this.hips.add(tip);
    // Needle pistol: a pearl crescent with a teal needle.
    this.gun.add(at(capsule(0.02, 0.17, silver, 8), 0, 0, 0.09));
    this.gun.children[0]!.rotation.x = Math.PI / 2;
    this.gun.add(at(cyl(0.005, 0.005, 0.15, glow, 6), 0, 0.012, 0.25));
    this.gun.children[1]!.rotation.x = Math.PI / 2;
    this.seam(this.gun.children[1] as Mesh);
    this.gun.add(at(capsule(0.016, 0.055, purple, 8), 0, -0.04, 0.0));
    this.torso.add(this.gun);
    this.finish();
  }
  protected hold(p: VaelPose): void {
    if (p === 'aim') {
      this.torso.rotation.set(0.85, 0.0, 0);
      this.head.rotation.x = -0.55;
      this.gun.position.set(-0.03, 0.34, 0.24);
      this.gun.rotation.set(-0.75, 0, 0);
      this.arms[0]!.u.rotation.set(-1.3, 0, -0.3);
      this.arms[0]!.l.rotation.set(-0.3, 0, 0);
      this.arms[1]!.u.rotation.set(-1.45, 0, 0.15);
      this.arms[1]!.l.rotation.set(-0.15, 0, 0);
    } else {
      this.torso.rotation.set(1.0, 0.0, 0);
      this.head.rotation.x = -0.75;
      this.gun.position.set(-0.05, 0.22, 0.24);
      this.gun.rotation.set(-0.5, 0.2, 0);
      this.arms[0]!.u.rotation.set(-0.9, 0, -0.15);
      this.arms[0]!.l.rotation.set(-0.5, 0, 0);
      this.arms[1]!.u.rotation.set(-1.0, 0, 0.1);
      this.arms[1]!.l.rotation.set(-0.7, 0, 0);
    }
    if (p === 'downed') {
      this.torso.rotation.set(0.5, 0.4, 0);
      this.gun.position.set(0.18, 0.05, 0.1);
      this.gun.rotation.set(0, 1.2, 0);
    }
  }
}

export class WardenModel extends Walker {
  private readonly shieldArm = new Group();
  constructor(m: MaterialLib) {
    super(m);
    const sp: WalkerSpec = {
      scale: 1,
      thigh: 0.4,
      shin: 0.44,
      meta: 0.26,
      angles: [-0.55, 0.65, -0.5],
      hipY: 0.98,
      torsoLen: 0.46,
      torsoR: 0.2,
      lean: 0.22,
      neck: 0.1,
      armUp: 0.34,
      armLow: 0.36,
    };
    const purple = m.vaelShell('purple');
    const silver = m.vaelShell('silver');
    const deep = m.vaelShell('deep');
    const glow = m.glow('vael_seam', 0x2fe0cc, 2.0);
    this.buildLegs(sp, 0.15);
    this.torso.position.set(0, 0.04, 0);
    this.torso.rotation.x = sp.lean;
    this.hips.add(this.torso);
    // Powerful tapering torso: broad chest, narrow waist, a flared pearl breastplate and a fluted spine.
    this.torso.add(
      at(
        taper(sp.torsoR * 1.28, sp.torsoR * 0.85, sp.torsoLen + 0.2, purple, { sz: 0.82 }),
        0,
        sp.torsoLen / 2 + 0.1,
        0,
      ),
    );
    for (const sx of [-1, 1]) {
      const flare = sphere(0.2, silver, 0.3, 1.0, 0.55, 18);
      flare.position.set(sx * 0.2, 0.52, 0.02);
      flare.rotation.z = -sx * 0.55;
      this.torso.add(flare);
    }
    const chest = edged(
      plate(
        [
          [-0.17, -0.08],
          [0.17, -0.08],
          [0.26, 0.16],
          [0.12, 0.3],
          [-0.12, 0.3],
          [-0.26, 0.16],
        ],
        0.07,
        0.012,
        silver,
      ),
    );
    chest.position.set(0, 0.35, 0.17);
    chest.rotation.x = -0.12;
    this.torso.add(chest);
    this.torso.add(
      this.seam(
        tube(
          [
            [0, 0.12, 0.17],
            [0, 0.36, 0.2],
            [0, 0.62, 0.17],
          ],
          0.009,
          glow,
          14,
        ),
      ),
    );
    for (const y of [0.14, 0.4]) {
      const r = this.seam(torus(sp.torsoR * 1.22, 0.006, glow));
      r.rotation.x = Math.PI / 2;
      r.scale.set(1.0, 0.85, 1);
      r.position.y = y;
      this.torso.add(r);
    }
    // Dorsal fan: a crest of swept pearl blades down the back.
    for (let i = 0; i < 5; i++) {
      const blade = sphere(0.14, silver, 0.2, 1.5 - i * 0.12, 0.4, 14);
      blade.position.set(0, 0.62 - i * 0.1, -sp.torsoR * 1.0 - i * 0.012);
      blade.rotation.x = 0.25 + i * 0.08;
      this.torso.add(blade);
    }
    this.buildArms(sp, 0.62, 0.34);
    this.torso.add(at(taper(0.08, 0.1, sp.neck + 0.1, silver), 0, 0.68 + sp.neck / 2, 0.01));
    this.head.position.set(0, 0.7 + sp.neck, 0.04);
    this.torso.add(this.head);
    const skull = sphere(0.13, purple, 0.82, 1.0, 1.3, 28);
    skull.position.set(0, 0.09, 0);
    this.head.add(skull);
    for (const s of [-1, 1]) {
      const horn = taper(0.002, 0.035, 0.34, silver);
      horn.rotation.set(-1.25, 0, s * 0.55);
      this.head.add(at(horn, s * 0.06, 0.2, -0.1));
      const cheek = sphere(0.06, silver, 0.22, 0.75, 1.0, 14);
      cheek.position.set(s * 0.085, 0.06, 0.05);
      this.head.add(cheek);
    }
    const crest = lathe(
      [
        [0.0, 0.0],
        [0.06, 0.02],
        [0.048, 0.18],
        [0.014, 0.34],
        [0.0, 0.4],
      ],
      silver,
      16,
    );
    crest.rotation.x = -1.5;
    crest.position.set(0, 0.15, -0.06);
    crest.scale.set(1.0, 0.5, 0.5);
    this.head.add(crest);
    const visor = this.seam(sphere(0.09, glow, 0.95, 0.2, 0.7, 14));
    visor.position.set(0, 0.1, 0.12);
    this.head.add(visor);
    // Flowing skirt: overlapping pearl fins from the waist, longer at the back.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const back = Math.max(0, -Math.cos(a));
      const petal = sphere(0.16, i % 2 ? silver : deep, 0.42, 2.0 + back * 1.1, 0.16, 14);
      petal.position.set(Math.sin(a) * 0.21, -0.2 - back * 0.1, Math.cos(a) * 0.21);
      petal.rotation.set(Math.cos(a) * 0.35, a, 0);
      this.hips.add(petal);
    }
    this.hips.add(this.seam(torus(0.15, 0.009, glow)));
    (this.hips.children.at(-1) as Mesh).rotation.x = Math.PI / 2;
    // Shield gauntlet: a big convex pearl plate strapped over the front of the forearm, lit rim.
    const arm = this.arms[0] as { l: Group };
    const hexPts: [number, number][] = [
      [0, 0.36],
      [0.2, 0.22],
      [0.2, -0.2],
      [0, -0.4],
      [-0.2, -0.2],
      [-0.2, 0.22],
    ];
    const plateMesh = edged(plate(hexPts, 0.06, 0.012, purple));
    plateMesh.position.set(0, -0.2, 0.1);
    this.shieldArm.add(plateMesh);
    const inner = plate(
      hexPts.map(([x, y]) => [x * 0.8, y * 0.8] as [number, number]),
      0.03,
      0.006,
      deep,
    );
    inner.position.set(0, -0.2, 0.14);
    this.shieldArm.add(inner);
    const rim = this.seam(torus(0.3, 0.013, glow));
    rim.scale.set(0.7, 1.25, 1);
    rim.position.set(0, -0.2, 0.17);
    this.shieldArm.add(rim);
    const boss = this.seam(crystal(0.06, glow, 1, 1.4, 0.5));
    boss.position.set(0, -0.2, 0.205);
    this.shieldArm.add(boss);
    arm.l.add(this.shieldArm);
    // Lance-pistol, long and slender.
    this.gun.add(at(capsule(0.024, 0.4, silver, 8), 0, 0, 0.2)).children[0]!.rotation.x =
      Math.PI / 2;
    this.gun.add(at(cyl(0.006, 0.006, 0.26, glow, 6), 0, 0.014, 0.5)).children[1]!.rotation.x =
      Math.PI / 2;
    this.seam(this.gun.children[1] as Mesh);
    this.gun.add(at(capsule(0.02, 0.07, purple, 8), 0, -0.05, 0.0));
    this.torso.add(this.gun);
    this.finish();
  }
  protected hold(p: VaelPose): void {
    if (p === 'aim') {
      this.torso.rotation.set(0.1, 0.3, 0);
      this.head.rotation.y = -0.3;
      this.gun.position.set(-0.22, 0.64, 0.28);
      this.gun.rotation.set(-0.02, 0, 0);
      this.arms[1]!.u.rotation.set(-1.45, 0, -0.1);
      this.arms[1]!.l.rotation.set(-0.15, 0, 0);
      this.arms[0]!.u.rotation.set(-0.7, 0, 0.05);
      this.arms[0]!.l.rotation.set(-0.7, 0, 0);
    } else {
      this.torso.rotation.set(0.08, 0.0, 0);
      this.head.rotation.y = 0;
      this.gun.position.set(-0.22, 0.4, 0.26);
      this.gun.rotation.set(0.5, 0, 0);
      this.arms[1]!.u.rotation.set(-0.6, 0, -0.05);
      this.arms[1]!.l.rotation.set(-0.6, 0, 0);
      this.arms[0]!.u.rotation.set(-0.5, 0, 0.1);
      this.arms[0]!.l.rotation.set(-0.55, 0, 0);
    }
    if (p === 'downed') {
      this.gun.position.set(0.2, 0.05, 0.1);
      this.gun.rotation.set(0, 1.3, 0.2);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Energy shield shell
// ---------------------------------------------------------------------------------------------

let hex: Texture | null = null;

/** Fresnel hex shell: bright at grazing angles, faint hex cells across the surface. */
export function buildShieldShell(kind: 'small' | 'tall'): Group {
  hex ??= hexTexture();
  const g = new Group();
  const mat = new ShaderMaterial({
    uniforms: { tHex: { value: hex }, uColor: { value: [0.25, 0.95, 0.85] } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0);
        vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `
      uniform sampler2D tHex; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float h = texture2D(tHex, vUv*vec2(10.0,6.0)).r;
        float a = clamp(f*0.9 + h*(0.10+0.35*f) + 0.03, 0.0, 0.9);
        gl_FragColor = vec4(uColor*(0.6+1.6*f+0.6*h), a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: BackSide,
  });
  mat.userData.glow = true;
  const front = mat.clone();
  front.side = FrontSide;
  front.userData.glow = true;
  const geo = new SphereGeometry(1, 48, 32);
  const sx = kind === 'tall' ? 0.5 : 0.52;
  const sy = kind === 'tall' ? 0.98 : 0.55;
  for (const mm of [mat, front]) {
    const mesh = new Mesh(geo, mm);
    mesh.scale.set(sx, sy, sx);
    mesh.position.y = kind === 'tall' ? 0.85 : 0.45;
    g.add(mesh);
  }
  return g;
}
