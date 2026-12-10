/**
 * The Vael: smooth, curved pearlescent purple-silver shells with teal light seams, no hard edges.
 * Mote = floating orb drone, Skitter = lean hunched digitigrade infantry, Warden = tall elegant
 * shield-bearer. Plus the shared translucent hex energy-shield shell.
 */
import {
  AdditiveBlending,
  BackSide,
  DoubleSide,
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
import { at, capsule, cyl, lathe, shell, sphere, torus, tube } from './prims';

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
    this.body.add(this.orb);
    this.orb.add(sphere(0.2, purple, 1, 0.94, 1, 40));
    // Equatorial seam, a raised silver collar either side of it.
    const eq = this.seam(torus(0.201, 0.0075, m.glow('vael_seam', 0x2fe0cc, 2.0)));
    eq.rotation.x = Math.PI / 2;
    eq.scale.set(1, 1, 1);
    this.orb.add(eq);
    for (const y of [0.05, -0.05]) {
      const c = torus(Math.sqrt(0.2 * 0.2 - y * y) * 0.99, 0.009, silver);
      c.rotation.x = Math.PI / 2;
      c.position.y = y;
      this.orb.add(c);
    }
    // Eye: a recessed lens in a black glass ring, facing +z.
    const ring = torus(0.07, 0.014, m.blackGlass());
    ring.position.set(0, 0.03, 0.19);
    ring.rotation.x = 0.1;
    this.orb.add(ring);
    const eye = this.seam(sphere(0.062, m.glow('vael_seam', 0x2fe0cc, 2.0), 1, 1, 0.45, 20));
    eye.position.set(0, 0.03, 0.188);
    this.orb.add(eye);
    // Fins: smooth blades swept back on each side.
    for (const s of [-1, 1]) {
      const fin = sphere(0.1, silver, 0.2, 0.7, 1.1, 20);
      fin.position.set(s * 0.215, 0.02, -0.04);
      fin.rotation.set(0, s * 0.35, s * 0.35);
      this.orb.add(fin);
      const tip = this.seam(sphere(0.012, m.glow('vael_seam', 0x2fe0cc, 2.0)));
      tip.position.set(s * 0.255, 0.04, -0.14);
      this.orb.add(tip);
    }
    // Underside emitter.
    const cone = lathe(
      [
        [0.0, -0.215],
        [0.045, -0.2],
        [0.08, -0.15],
      ],
      silver,
      24,
    );
    this.orb.add(cone);
    const glowDisc = this.seam(sphere(0.04, m.glow('vael_seam', 0x2fe0cc, 2.0), 1, 0.4, 1));
    glowDisc.position.y = -0.21;
    this.orb.add(glowDisc);
    // Orbiting beads.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const bead = sphere(0.022, silver);
      bead.position.set(Math.cos(a) * 0.3, 0.12 - i * 0.08, Math.sin(a) * 0.3);
      this.orb.add(bead);
    }
    this.finish();
  }
  pose(p: VaelPose): void {
    this.setGlow(p !== 'downed');
    if (p === 'downed') {
      this.orb.position.set(0.0, 0.19, 0);
      this.orb.rotation.set(0.5, 0.3, 0.45);
    } else {
      this.orb.position.set(0, 0.58, 0);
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
    this.hips.position.y = sp.hipY;
    this.body.add(this.hips);
    this.hips.add(sphere(sp.torsoR * 1.2, purple, 1.05, 0.85, 1.1));
    for (const s of [-1, 1]) {
      const u = new Group();
      u.position.set(s * width, 0, 0);
      u.rotation.x = sp.angles[0];
      u.add(at(capsule(sp.torsoR * 0.52, sp.thigh - sp.torsoR, purple), 0, -sp.thigh / 2, 0));
      const l = new Group();
      l.position.y = -sp.thigh;
      l.rotation.x = sp.angles[1] - sp.angles[0];
      u.add(l);
      l.add(sphere(sp.torsoR * 0.5, silver));
      l.add(at(capsule(sp.torsoR * 0.36, sp.shin - sp.torsoR * 0.7, silver), 0, -sp.shin / 2, 0));
      const knee = this.seam(torus(sp.torsoR * 0.5, 0.006, m.glow('vael_seam', 0x2fe0cc, 2.0)));
      knee.rotation.y = Math.PI / 2;
      l.add(knee);
      const mt = new Group();
      mt.position.y = -sp.shin;
      mt.rotation.x = sp.angles[2] - sp.angles[1];
      l.add(mt);
      mt.add(sphere(sp.torsoR * 0.36, purple));
      mt.add(at(capsule(sp.torsoR * 0.24, sp.meta - sp.torsoR * 0.5, silver), 0, -sp.meta / 2, 0));
      const toe = at(capsule(sp.torsoR * 0.22, sp.meta * 0.35, silver), 0, -sp.meta, sp.meta * 0.2);
      toe.rotation.x = -1.35;
      mt.add(toe);
      this.hips.add(u);
      this.legs.push({ u, l, mt });
    }
  }

  protected buildArms(sp: WalkerSpec, shoulderY: number, spread: number): void {
    const { m } = this;
    const silver = m.vaelShell('silver');
    const purple = m.vaelShell('purple');
    for (const s of [-1, 1]) {
      const u = new Group();
      u.position.set(s * spread, shoulderY, 0);
      u.add(sphere(sp.torsoR * 0.62, purple, 1, 0.9, 1));
      u.add(at(capsule(sp.torsoR * 0.27, sp.armUp - sp.torsoR * 0.5, silver), 0, -sp.armUp / 2, 0));
      const l = new Group();
      l.position.y = -sp.armUp;
      u.add(l);
      l.add(sphere(sp.torsoR * 0.3, purple));
      l.add(
        at(capsule(sp.torsoR * 0.23, sp.armLow - sp.torsoR * 0.4, silver), 0, -sp.armLow / 2, 0),
      );
      for (let f = -1; f <= 1; f++) {
        const fing = at(
          capsule(sp.torsoR * 0.07, sp.torsoR * 0.5, silver, 6),
          f * sp.torsoR * 0.16,
          -sp.armLow - sp.torsoR * 0.3,
          0.0,
        );
        l.add(fing);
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
      thigh: 0.18,
      shin: 0.22,
      meta: 0.17,
      angles: [-0.9, 0.95, -0.7],
      hipY: 0.4,
      torsoLen: 0.26,
      torsoR: 0.085,
      lean: 1.0,
      neck: 0.1,
      armUp: 0.16,
      armLow: 0.17,
    };
    const purple = m.vaelShell('purple');
    const silver = m.vaelShell('silver');
    const glow = m.glow('vael_seam', 0x2fe0cc, 2.0);
    this.buildLegs(sp, 0.075);
    this.torso.position.set(0, 0.02, 0.02);
    this.torso.rotation.x = sp.lean;
    this.hips.add(this.torso);
    this.torso.add(at(capsule(sp.torsoR, sp.torsoLen, purple), 0, sp.torsoLen / 2 + 0.03, 0));
    // Spine seam along the back.
    const spine = this.seam(
      tube(
        [
          [0, 0.02, -0.088],
          [0, 0.18, -0.092],
          [0, 0.34, -0.085],
        ],
        0.0065,
        glow,
        16,
      ),
    );
    this.torso.add(spine);
    for (const y of [0.08, 0.2]) {
      const r = this.seam(torus(sp.torsoR * 1.03, 0.005, glow));
      r.rotation.x = Math.PI / 2;
      r.position.y = y;
      this.torso.add(r);
    }
    this.buildArms(sp, 0.3, 0.1);
    // Head: long smooth ellipsoid with a swept-back crest and a teal slit.
    this.head.position.set(0, 0.42, 0.0);
    this.head.rotation.x = -0.75;
    this.torso.add(this.head);
    this.head.add(at(capsule(0.032, 0.05, silver), 0, -0.02, 0.0));
    const skull = sphere(0.065, purple, 0.82, 0.85, 1.55, 24);
    skull.position.set(0, 0.07, 0.04);
    this.head.add(skull);
    const crest = lathe(
      [
        [0.0, 0.0],
        [0.034, 0.012],
        [0.03, 0.09],
        [0.0, 0.17],
      ],
      silver,
      14,
    );
    crest.rotation.x = -1.35;
    crest.position.set(0, 0.1, -0.03);
    this.head.add(crest);
    const slit = this.seam(sphere(0.048, glow, 0.9, 0.16, 0.85, 14));
    slit.position.set(0, 0.075, 0.1);
    this.head.add(slit);
    // Tail with a glowing tip.
    const tail = tube(
      [
        [0, 0.02, -0.08],
        [0, -0.04, -0.2],
        [0, -0.02, -0.33],
        [0, 0.08, -0.42],
      ],
      0.032,
      purple,
      18,
      true,
    );
    this.hips.add(tail);
    const tip = this.seam(sphere(0.026, glow));
    tip.position.set(0, 0.08, -0.43);
    this.hips.add(tip);
    // Needle pistol: a pearl crescent with a teal needle.
    this.gun.add(at(capsule(0.017, 0.15, silver, 8), 0, 0, 0.08));
    this.gun.children[0]!.rotation.x = Math.PI / 2;
    this.gun.add(at(cyl(0.004, 0.004, 0.13, glow, 6), 0, 0.012, 0.22));
    this.gun.children[1]!.rotation.x = Math.PI / 2;
    this.seam(this.gun.children[1] as Mesh);
    this.gun.add(at(capsule(0.014, 0.05, purple, 8), 0, -0.04, 0.0));
    this.torso.add(this.gun);
    this.finish();
  }
  protected hold(p: VaelPose): void {
    if (p === 'aim') {
      this.torso.rotation.set(0.85, 0.0, 0);
      this.head.rotation.x = -0.55;
      this.gun.position.set(-0.03, 0.28, 0.2);
      this.gun.rotation.set(-0.75, 0, 0);
      this.setArm(0, -0.2, -0.0);
      this.arms[0]!.u.rotation.set(-1.3, 0, -0.3);
      this.arms[0]!.l.rotation.set(-0.3, 0, 0);
      this.arms[1]!.u.rotation.set(-1.45, 0, 0.15);
      this.arms[1]!.l.rotation.set(-0.15, 0, 0);
    } else {
      this.torso.rotation.set(1.0, 0.0, 0);
      this.head.rotation.x = -0.75;
      this.gun.position.set(-0.05, 0.17, 0.2);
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
      thigh: 0.3,
      shin: 0.36,
      meta: 0.22,
      angles: [-0.5, 0.6, -0.5],
      hipY: 0.8,
      torsoLen: 0.44,
      torsoR: 0.12,
      lean: 0.12,
      neck: 0.2,
      armUp: 0.3,
      armLow: 0.32,
    };
    const purple = m.vaelShell('purple');
    const silver = m.vaelShell('silver');
    const glow = m.glow('vael_seam', 0x2fe0cc, 2.0);
    this.buildLegs(sp, 0.1);
    this.torso.position.set(0, 0.04, 0);
    this.torso.rotation.x = sp.lean;
    this.hips.add(this.torso);
    this.torso.add(at(capsule(sp.torsoR, sp.torsoLen, purple), 0, sp.torsoLen / 2 + 0.05, 0));
    // Chest: a smooth breastplate with a teal seam down the centre.
    const chest = shell(0.13, silver, {
      thetaLen: Math.PI * 0.7,
      phiStart: Math.PI / 2 - 0.9,
      phiLen: 1.8,
      sx: 0.95,
      sy: 1.5,
      sz: 0.8,
    });
    chest.position.set(0, 0.36, 0.0);
    chest.rotation.x = Math.PI * 0.5 - 0.0;
    this.torso.add(chest);
    this.torso.add(
      this.seam(
        tube(
          [
            [0, 0.1, 0.098],
            [0, 0.3, 0.115],
            [0, 0.5, 0.098],
          ],
          0.007,
          glow,
          14,
        ),
      ),
    );
    for (const y of [0.12, 0.34]) {
      const r = this.seam(torus(sp.torsoR * 1.04, 0.005, glow));
      r.rotation.x = Math.PI / 2;
      r.position.y = y;
      this.torso.add(r);
    }
    this.buildArms(sp, 0.52, 0.2);
    // Neck and tall swept-back crested head.
    this.torso.add(at(cyl(0.035, 0.05, sp.neck, silver, 14), 0, 0.57 + sp.neck / 2 - 0.02, 0.01));
    this.head.position.set(0, 0.57 + sp.neck, 0.02);
    this.torso.add(this.head);
    const skull = sphere(0.075, purple, 0.82, 1.12, 1.25, 28);
    skull.position.set(0, 0.07, 0);
    this.head.add(skull);
    const crest = lathe(
      [
        [0.0, 0.0],
        [0.05, 0.02],
        [0.04, 0.16],
        [0.012, 0.3],
        [0.0, 0.34],
      ],
      silver,
      16,
    );
    crest.rotation.x = -1.05;
    crest.position.set(0, 0.11, -0.05);
    crest.scale.set(1.0, 1, 0.6);
    this.head.add(crest);
    const visor = this.seam(sphere(0.052, glow, 0.95, 0.2, 0.7, 14));
    visor.position.set(0, 0.075, 0.075);
    this.head.add(visor);
    // Flared fluted skirt: elegant pearl petals hanging from the waist.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const petal = sphere(0.11, silver, 0.45, 1.9, 0.18, 14);
      petal.position.set(Math.sin(a) * 0.12, -0.04, Math.cos(a) * 0.12);
      petal.rotation.set(Math.cos(a) * 0.4, a, 0);
      this.hips.add(petal);
    }
    this.hips.add(this.seam(torus(0.1, 0.007, glow)));
    (this.hips.children.at(-1) as Mesh).rotation.x = Math.PI / 2;
    // Shield gauntlet on the character's left forearm: a curved crescent with a lit rim.
    const arm = this.arms[0] as { l: Group };
    const cres = shell(0.14, purple, {
      phiStart: -0.9,
      phiLen: 1.8,
      thetaStart: Math.PI * 0.12,
      thetaLen: Math.PI * 0.76,
      sx: 0.5,
      sy: 1.0,
      sz: 1.0,
    });
    cres.rotation.y = Math.PI / 2 + Math.PI;
    cres.position.set(0.045, -0.18, 0.02);
    cres.material = purple;
    (cres.material as Material).side = DoubleSide;
    this.shieldArm.add(cres);
    const rim = this.seam(torus(0.1, 0.008, glow, Math.PI * 1.5));
    rim.rotation.set(0, Math.PI / 2, 0);
    rim.position.set(0.075, -0.18, 0.02);
    this.shieldArm.add(rim);
    arm.l.add(this.shieldArm);
    // Lance-pistol, long and slender.
    this.gun.add(at(capsule(0.018, 0.34, silver, 8), 0, 0, 0.17)).children[0]!.rotation.x =
      Math.PI / 2;
    this.gun.add(at(cyl(0.005, 0.005, 0.22, glow, 6), 0, 0.012, 0.42)).children[1]!.rotation.x =
      Math.PI / 2;
    this.seam(this.gun.children[1] as Mesh);
    this.gun.add(at(capsule(0.015, 0.06, purple, 8), 0, -0.04, 0.0));
    this.torso.add(this.gun);
    this.finish();
  }
  protected hold(p: VaelPose): void {
    if (p === 'aim') {
      this.torso.rotation.set(0.12, 0.3, 0);
      this.head.rotation.y = -0.3;
      this.gun.position.set(-0.17, 0.5, 0.22);
      this.gun.rotation.set(-0.02, 0, 0);
      this.arms[1]!.u.rotation.set(-1.45, 0, -0.1);
      this.arms[1]!.l.rotation.set(-0.15, 0, 0);
      this.arms[0]!.u.rotation.set(-0.5, 0, -0.35);
      this.arms[0]!.l.rotation.set(-1.4, 0, 0);
    } else {
      this.torso.rotation.set(0.1, 0.0, 0);
      this.head.rotation.y = 0;
      this.gun.position.set(-0.17, 0.3, 0.2);
      this.gun.rotation.set(0.5, 0, 0);
      this.arms[1]!.u.rotation.set(-0.6, 0, -0.05);
      this.arms[1]!.l.rotation.set(-0.6, 0, 0);
      this.arms[0]!.u.rotation.set(-0.35, 0, 0.2);
      this.arms[0]!.l.rotation.set(-1.1, 0, 0);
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
