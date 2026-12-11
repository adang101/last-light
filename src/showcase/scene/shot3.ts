import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { pbr, glow, plain } from '../../game/art3d/kit/builder';
import { concreteSet } from '../../game/art3d/kit/textures';
import { makeParticles } from './fx';
import { setFog } from './fog';
import { characters, shade, type Pose, type TrooperVariant } from './figures';
import { lap, makeSun, type ShotDef } from './shot';

/** Studio environment: dark room with a few emissive soft-boxes, baked to PMREM. */
function studioEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(60, 30, 60),
    new THREE.MeshBasicMaterial({ color: 0x070a0e, side: THREE.BackSide }),
  );
  s.add(room);
  const box = (
    w: number,
    h: number,
    c: THREE.ColorRepresentation,
    k: number,
    p: [number, number, number],
    look: [number, number, number] = [0, 1.5, 0],
  ) => {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(c).multiplyScalar(k),
      side: THREE.DoubleSide,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    q.position.set(...p);
    q.lookAt(...look);
    s.add(q);
  };
  box(14, 9, 0xfff2e2, 5.5, [-9, 9, 13]); // key softbox (front-left, high)
  box(6, 16, 0x9fd4ff, 6, [14, 6, -9]); // cool rim right-back
  box(6, 16, 0xff9a5a, 6.5, [-14, 6, -9]); // warm rim left-back
  box(24, 6, 0xdfe8ff, 2.2, [0, 17, 2]); // top
  box(30, 3, 0x6aa8ff, 1.2, [0, 3, -22]); // back wash
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.02);
  pm.dispose();
  return rt.texture;
}

function nameplate(text: string, sub: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.fillStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 12;
  g.font = '600 56px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText(text, 256, 58);
  g.shadowBlur = 0;
  g.globalAlpha = 0.65;
  g.font = '600 28px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText(sub, 256, 100);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: t,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  mat.color.setScalar(1.3);
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.35, 0.34, 1);
  sp.userData.noAO = true;
  return sp;
}

export function buildShot3(renderer: THREE.WebGLRenderer): ShotDef {
  lap('start3');
  RectAreaLightUniformsLib.init();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070b);
  scene.environment = studioEnv(renderer);
  scene.environmentIntensity = 0.9;
  setFog(scene, 0x080b10, 0.0035, 0.04);

  // ---- stage ----
  const floorMat = pbr(concreteSet(), {
    color: 0x34393f,
    rough: 0.75,
    metal: 0,
    normal: 0.6,
    env: 1.4,
  });
  floorMat.userData.tile = 6;
  const floorTex = floorMat.map!;
  floorTex.repeat.set(5, 5);
  floorMat.normalMap!.repeat.set(5, 5);
  floorMat.roughnessMap!.repeat.set(5, 5);
  floorMat.transparent = true;
  floorMat.opacity = 0.88;
  floorMat.aoMap = null;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(22, 96), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.userData.noAO = false;
  scene.add(floor);
  // lit concentric rings
  for (const [r, w, c, k] of [
    [7.3, 0.04, 0x58d8ff, 3],
    [9.6, 0.03, 0xff9a50, 2],
    [12.5, 0.025, 0x58d8ff, 1.4],
  ] as const) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + w, 128), glow(c, k));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.006;
    ring.userData.noAO = true;
    scene.add(ring);
  }
  // backdrop: curved cyclorama with a soft horizon glow + vertical light strips
  const gc = document.createElement('canvas');
  gc.width = 8;
  gc.height = 256;
  const gg = gc.getContext('2d')!;
  const grad = gg.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#05080d');
  grad.addColorStop(0.45, '#0b131d');
  grad.addColorStop(0.82, '#1c3a52');
  grad.addColorStop(1, '#2d5f7a');
  gg.fillStyle = grad;
  gg.fillRect(0, 0, 8, 256);
  const gt = new THREE.CanvasTexture(gc);
  gt.colorSpace = THREE.SRGBColorSpace;
  const wallMat = new THREE.MeshBasicMaterial({ map: gt, side: THREE.BackSide, fog: false });
  wallMat.color.setScalar(1.25);
  const wallM = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 20, 96, 1, true), wallMat);
  wallM.position.y = 10;
  wallM.userData.noAO = true;
  scene.add(wallM);
  const strips = new THREE.Group();
  for (let i = 0; i < 15; i++) {
    const a = Math.PI * (1.2 + 0.6 * (i / 14));
    const c = i % 4 === 2 ? 0xff9a50 : 0x58d8ff;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 9 + (i % 3) * 2.5, 0.08),
      glow(c, i % 4 === 2 ? 2.4 : 1.8),
    );
    m.position.set(Math.cos(a) * 25.2, 5.5 + (i % 3) * 0.6, Math.sin(a) * 25.2);
    m.lookAt(0, m.position.y, 0);
    m.userData.noAO = true;
    strips.add(m);
  }
  scene.add(strips);
  const panelM = new THREE.MeshStandardMaterial({
    color: 0x151b23,
    roughness: 0.35,
    metalness: 0.8,
  });
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.22 + 0.56 * (i / 6));
    const p = new THREE.Mesh(new THREE.BoxGeometry(6.2, 11, 0.5), panelM);
    p.position.set(Math.cos(a) * 24.4, 5.5, Math.sin(a) * 24.4);
    p.lookAt(0, 5.5, 0);
    scene.add(p);
  }

  // ---- lights ----
  const key = new THREE.RectAreaLight(0xfff0e0, 5, 8, 5);
  key.position.set(-6, 7.5, 12);
  key.lookAt(0, 1.2, 0);
  scene.add(key);
  const keySpot = new THREE.SpotLight(0xfff1e0, 900, 60, 0.55, 0.8, 2);
  keySpot.position.set(-7.5, 11, 13);
  keySpot.target.position.set(0, 1, 0);
  keySpot.castShadow = true;
  keySpot.shadow.mapSize.set(4096, 4096);
  keySpot.shadow.bias = -0.0002;
  keySpot.shadow.normalBias = 0.04;
  keySpot.shadow.radius = 3;
  keySpot.shadow.camera.near = 5;
  keySpot.shadow.camera.far = 40;
  scene.add(keySpot, keySpot.target);
  const rimL = new THREE.SpotLight(0xff8f4a, 1400, 50, 0.7, 0.6, 2);
  rimL.position.set(-13, 6, -8);
  rimL.target.position.set(-2, 1.2, 0);
  scene.add(rimL, rimL.target);
  const rimR = new THREE.SpotLight(0x74c4ff, 1600, 50, 0.7, 0.6, 2);
  rimR.position.set(13, 6, -8);
  rimR.target.position.set(2, 1.2, 0);
  scene.add(rimR, rimR.target);
  const top = new THREE.SpotLight(0xdfe8ff, 700, 40, 0.8, 0.9, 2);
  top.position.set(0, 14, 1);
  top.target.position.set(0, 0, 0);
  scene.add(top, top.target);
  const fillL = new THREE.PointLight(0x4a78b8, 160, 30, 2);
  fillL.position.set(8, 2.5, 9);
  scene.add(fillL);
  // the sun slot is unused here but ShotDef wants one for quality-scaling consistency
  const sun = makeSun(0xffffff, 0, new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1, 10, 512);
  sun.castShadow = false;
  scene.add(sun);
  lap('stage');

  // ---- cast ----
  interface Slot {
    make: () => THREE.Group;
    pose: Pose;
    label: string;
    sub: string;
    color: string;
    ring: THREE.ColorRepresentation;
  }
  const V: TrooperVariant[] = ['assault', 'heavy', 'marksman', 'medic'];
  const names = ['ASSAULT', 'HEAVY', 'MARKSMAN', 'MEDIC'];
  const slots: Slot[] = [
    ...V.map((v, i): Slot => ({
      make: () => characters.buildArmoredTrooper(v, { seed: i + 1 }),
      pose: i === 0 ? 'hero' : 'idle',
      label: names[i],
      sub: 'ARMORED TROOPER',
      color: '#bfe9ff',
      ring: 0x58d8ff,
    })),
    ...V.map((v, i): Slot => ({
      make: () => characters.buildTacticalSoldier(v, { seed: i + 11 }),
      pose: i === 1 ? 'hero' : 'idle',
      label: names[i],
      sub: 'TACTICAL SOLDIER',
      color: '#ffe3b0',
      ring: 0xffc060,
    })),
    {
      make: () => characters.buildAlienWarden(),
      pose: 'idle',
      label: 'WARDEN',
      sub: 'HOSTILE',
      color: '#ff9ae8',
      ring: 0xff4fd0,
    },
    {
      make: () => characters.buildAlienDrone(),
      pose: 'idle',
      label: 'DRONE',
      sub: 'HOSTILE',
      color: '#ff9ae8',
      ring: 0xff4fd0,
    },
  ];
  // staggered three-tier arc: warden + troopers on a raised back tier, tactical soldiers mid, drone front
  const layout: { x: number; z: number; lift: number }[] = [
    { x: -4.6, z: -2.2, lift: 0.5 },
    { x: -2.3, z: -2.2, lift: 0.5 },
    { x: 2.3, z: -2.3, lift: 0.5 },
    { x: 4.6, z: -2.2, lift: 0.5 },
    { x: -3.45, z: 0.5, lift: 0 },
    { x: -1.15, z: 0.7, lift: 0 },
    { x: 1.15, z: 0.7, lift: 0 },
    { x: 3.45, z: 0.5, lift: 0 },
    { x: 0, z: -2.6, lift: 0.5 },
    { x: 0, z: 2.9, lift: 0 },
  ];
  const figs: { g: THREE.Group; mirror: THREE.Group; base: number }[] = [];
  const pedMat = new THREE.MeshStandardMaterial({
    color: 0x14181e,
    roughness: 0.35,
    metalness: 0.85,
  });
  // raised back platform
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.95, 0.5, 96), pedMat);
  plat.position.set(0, 0.25, -2.7);
  plat.scale.z = 0.34;
  plat.receiveShadow = true;
  plat.castShadow = true;
  scene.add(plat);
  const platEdge = new THREE.Mesh(new THREE.RingGeometry(6.55, 6.6, 128), glow(0x58d8ff, 3));
  platEdge.rotation.x = -Math.PI / 2;
  platEdge.scale.y = 0.34;
  platEdge.position.set(0, 0.505, -2.7);
  platEdge.userData.noAO = true;
  scene.add(platEdge);
  // slots are listed human-armored(4), tactical(4), warden, drone: remap onto the layout above
  const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  order.forEach((si, k) => {
    const s = slots[si];
    const { x, z, lift } = layout[k];
    const yaw = -Math.atan2(x, 26) * 0.9;
    const g = shade(s.make());
    characters.setPose(g, s.pose);
    const y0 = lift + (si === 9 ? 0.9 : 0.0);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.1, 48), pedMat);
    ped.position.set(x, lift + 0.05, z);
    ped.receiveShadow = true;
    ped.castShadow = true;
    scene.add(ped);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.55, 64), glow(s.ring, 3.2));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, lift + 0.102, z);
    ring.userData.noAO = true;
    scene.add(ring);
    g.position.set(x, lift + 0.1 + (y0 - lift), z);
    g.rotation.y = yaw;
    scene.add(g);
    const mirror = g.clone(true);
    mirror.scale.y = -1;
    mirror.position.set(x, -(lift + 0.1 + (y0 - lift)), z);
    mirror.traverse((o) => {
      o.castShadow = false;
      o.receiveShadow = false;
    });
    scene.add(mirror);
    const np = nameplate(s.label, s.sub, s.color);
    np.center.set(0.5, 1);
    np.position.set(x, lift + 0.01, z + 1.0);
    scene.add(np);
    figs.push({ g, mirror, base: yaw });
  });
  // slight group captions on the floor edge
  lap('cast');

  scene.add(
    makeParticles({
      count: 380,
      center: new THREE.Vector3(0, 3.5, 2),
      extent: new THREE.Vector3(11, 3.5, 6),
      rise: 1.0,
      drift: new THREE.Vector3(0.6, 0, 0.2),
      size: 0.02,
      life: 14,
      color: 0xcfe4ff,
      intensity: 0.9,
      seed: 17,
      turbulence: 0.4,
    }),
  );

  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 200);
  camera.position.set(0.0, 2.05, 15.2);
  const target = new THREE.Vector3(0.0, 1.45, -0.4);
  camera.lookAt(target);
  let spin = false;
  void plain;
  return {
    id: 3,
    name: 'Character lineup',
    scene,
    camera,
    target,
    sun,
    post: {
      exposure: 1.0,
      bloom: { strength: 0.35, radius: 0.6, threshold: 1.1 },
      ao: { radius: 0.5, intensity: 0.9 },
      grade: {
        lift: [0.004, 0.008, 0.016],
        gamma: [1.0, 1.0, 1.0],
        gain: [1.02, 1.0, 1.0],
        shadowTint: [-0.008, 0.008, 0.028],
        highlightTint: [0.018, 0.008, -0.012],
        splitAmount: 1,
        contrast: 1.1,
        saturation: 1.1,
        vignette: 0.5,
        grain: 0.03,
        aberration: 0.0007,
      },
    },
    setSpin(on) {
      spin = on;
      if (!on)
        for (const f of figs) {
          f.g.rotation.y = f.base;
          f.mirror.rotation.y = f.base;
        }
    },
    update(t) {
      if (!spin) return;
      figs.forEach((f, i) => {
        const a = f.base + t * 0.6 + i * 0.4;
        f.g.rotation.y = a;
        f.mirror.rotation.y = a;
      });
    },
    views: {
      armored: { pos: [-3.4, 1.8, 7.6], target: [-3.4, 1.5, -1], fov: 30 },
      tactical: { pos: [0.0, 1.5, 6.4], target: [0.0, 1.0, 0.5], fov: 30 },
      hostile: { pos: [0.5, 1.9, 8.2], target: [0.0, 1.5, -1.5], fov: 28 },
    },
    orbit: { minDist: 2, maxDist: 40, maxPolar: Math.PI * 0.5 },
  };
}
