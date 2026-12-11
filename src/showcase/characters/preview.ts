// Dev harness: studio light rig + RoomEnvironment PMREM + ACES, driven from Playwright via window.show().
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeUnit } from '../../game/art3d/units';
import type { ArtKind } from '../../game/art/unitArt';

type TrooperVariant = 'assault' | 'heavy' | 'marksman' | 'medic';
const KIND_OF: Record<TrooperVariant, ArtKind> = {
  assault: 'rifleman',
  heavy: 'heavy',
  marksman: 'marksman',
  medic: 'medic',
};

interface Item {
  kind: 'trooper' | 'tactical' | 'warden' | 'drone';
  variant?: TrooperVariant;
  pose?: 'idle' | 'aim' | 'crouch' | 'hero';
  x?: number;
  z?: number;
  yaw?: number;
  seed?: number;
}
interface Opts {
  items: Item[];
  cam: { pos: [number, number, number]; target: [number, number, number]; fov?: number };
  w?: number;
  h?: number;
  bg?: string;
}

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.75;

const key = new THREE.DirectionalLight(0xfff0dc, 3.2);
key.position.set(3, 5, 4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -4;
key.shadow.camera.right = 4;
key.shadow.camera.top = 4;
key.shadow.camera.bottom = -1;
key.shadow.bias = -0.0003;
key.shadow.normalBias = 0.02;
scene.add(key);
const fill = new THREE.DirectionalLight(0x9db8ff, 0.9);
fill.position.set(-4, 2, 2);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffc890, 2.6);
rim.position.set(-2, 3, -4);
scene.add(rim);
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(12, 64),
  new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.9, metalness: 0.0 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

let stage = new THREE.Group();
scene.add(stage);
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);

declare global {
  interface Window {
    show: (o: Opts) => { tris: number; ms: number };
    __ready: boolean;
  }
}

window.show = (o: Opts) => {
  const t0 = performance.now();
  scene.remove(stage);
  stage = new THREE.Group();
  scene.add(stage);
  let tris = 0;
  for (const it of o.items) {
    const kind: ArtKind =
      it.kind === 'warden'
        ? 'warden'
        : it.kind === 'drone'
          ? 'mote'
          : KIND_OF[it.variant ?? 'assault'];
    const unit = makeUnit(kind);
    const g = unit.root;
    unit.pose(it.pose === 'aim' ? 'aim' : 'idle');
    g.position.set(it.x ?? 0, 0, it.z ?? 0);
    g.rotation.y = it.yaw ?? 0;
    stage.add(g);
    g.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.isMesh) tris += m.geometry.getAttribute('position').count / 3;
    });
  }
  const w = o.w ?? 1000;
  const h = o.h ?? 1000;
  renderer.setPixelRatio(1);
  renderer.setSize(w, h);
  scene.background = new THREE.Color(o.bg ?? '#14171c');
  camera.aspect = w / h;
  camera.fov = o.cam.fov ?? 30;
  camera.position.set(...o.cam.pos);
  camera.lookAt(...o.cam.target);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  renderer.render(scene, camera);
  return { tris, ms: performance.now() - t0 };
};
window.__ready = true;
