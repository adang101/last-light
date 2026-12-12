import * as THREE from 'three';

export type TrooperVariant = 'assault' | 'heavy' | 'marksman' | 'medic';
export type Pose = 'idle' | 'aim' | 'crouch' | 'hero';

export interface CharAPI {
  buildArmoredTrooper(v: TrooperVariant, opts?: { seed?: number }): THREE.Group;
  buildTacticalSoldier(v: TrooperVariant, opts?: { seed?: number }): THREE.Group;
  buildAlienWarden(): THREE.Group;
  buildAlienDrone(): THREE.Group;
  setPose(g: THREE.Group, pose: Pose): void;
}

import { makeUnit } from '../../game/art3d/units';
import type { ArtKind } from '../../game/art/unitArt';

type Unit = ReturnType<typeof makeUnit>;
const unitOf = new WeakMap<THREE.Group, Unit>();
const VARIANT_KIND: Record<TrooperVariant, ArtKind> = {
  assault: 'rifleman',
  heavy: 'heavy',
  marksman: 'marksman',
  medic: 'medic',
};
function fromUnit(kind: ArtKind): THREE.Group {
  const u = makeUnit(kind);
  unitOf.set(u.root, u);
  return u.root;
}
const mods: Record<string, Partial<CharAPI>> = {
  squad: {
    buildArmoredTrooper: (v) => fromUnit(VARIANT_KIND[v]),
    buildTacticalSoldier: (v) => fromUnit(VARIANT_KIND[v]),
    buildAlienWarden: () => fromUnit('warden'),
    buildAlienDrone: () => fromUnit('mote'),
    setPose: (g, p) => unitOf.get(g)?.pose(p === 'aim' ? 'aim' : 'idle'),
  },
};

function capsule(h: number, r: number, color: number, emissive = 0x000000): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.3, emissive });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(r, h - r * 2 - 0.3, 6, 14), mat);
  body.position.y = (h - 0.3) / 2 + 0.0 + 0.0;
  body.position.y = 0.3 + (h - 0.3) / 2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(r * 0.85, 16, 12), mat);
  head.position.y = h - r * 0.7;
  for (const m of [body, head]) {
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.7, 0.4, 10), mat);
  legs.position.y = 0.2;
  legs.castShadow = true;
  g.add(legs);
  return g;
}

const standIn: CharAPI = {
  buildArmoredTrooper: (v) => capsule(v === 'heavy' ? 2.15 : 2.05, 0.28, 0x4a5a3a),
  buildTacticalSoldier: () => capsule(1.8, 0.24, 0x55606b),
  buildAlienWarden() {
    const g = capsule(2.4, 0.34, 0x6a3a8a, 0x1a0a30);
    const s = new THREE.Mesh(
      new THREE.SphereGeometry(1.2, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0x44ccff, transparent: true, opacity: 0.15 }),
    );
    s.name = 'shield';
    s.position.y = 1.2;
    g.add(s);
    return g;
  },
  buildAlienDrone: () => capsule(1.1, 0.3, 0x7a2e6a, 0x2a0a20),
  setPose() {},
};

const forceStandIn =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('stand') === '1';
const real = forceStandIn
  ? undefined
  : Object.values(mods).find((m) => typeof m.buildArmoredTrooper === 'function');

/** time every build call (the characters module bakes its own textures) */
function timed<A extends unknown[]>(label: string, f: (...a: A) => THREE.Group) {
  return (...a: A) => {
    const t = performance.now();
    const g = f(...a);
    console.log(
      `[showcase] ${label}(${a.map((x) => JSON.stringify(x)).join(',')}) ${((performance.now() - t) / 1000).toFixed(1)}s`,
    );
    return g;
  };
}

/** fall back to the stand-in while the real module only returns an empty group */
function nonEmpty(f: () => THREE.Group, fb: () => THREE.Group) {
  return () => {
    const g = f();
    let meshes = 0;
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    return meshes ? g : fb();
  };
}

export const characters: CharAPI = real
  ? {
      buildArmoredTrooper: timed('trooper', real.buildArmoredTrooper!),
      buildTacticalSoldier: timed(
        'soldier',
        real.buildTacticalSoldier ?? standIn.buildTacticalSoldier,
      ),
      buildAlienWarden: nonEmpty(
        timed('warden', real.buildAlienWarden ?? standIn.buildAlienWarden),
        standIn.buildAlienWarden,
      ),
      buildAlienDrone: nonEmpty(
        timed('drone', real.buildAlienDrone ?? standIn.buildAlienDrone),
        standIn.buildAlienDrone,
      ),
      setPose: real.setPose ?? standIn.setPose,
    }
  : standIn;

export const usingRealCharacters = !!real;

/** shadow flags for any imported figure */
export function shade<T extends THREE.Object3D>(g: T): T {
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}
