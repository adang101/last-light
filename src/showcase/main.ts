import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import '@fontsource/barlow-condensed/600.css';
import { installHeightFog, fxU } from './scene/fog';
import { Post, type Quality } from './scene/post';
import type { ShotDef } from './scene/shot';
import { usingRealCharacters } from './scene/figures';

installHeightFog();

const qs = new URLSearchParams(location.search);
const canvas = document.getElementById('stage') as HTMLCanvasElement;
const manual = qs.get('manual') === '1';
if (qs.get('ui') === '0') document.body.classList.add('noui');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // r187: PCFShadowMap is the soft (radius-blurred) PCF variant

type Builder = (r: THREE.WebGLRenderer) => ShotDef;
const builders: Record<number, () => Promise<Builder>> = {
  1: async () => (await import('./scene/shot1')).buildShot1,
  2: async () => (await import('./scene/shot2')).buildShot2,
  3: async () => (await import('./scene/shot3')).buildShot3,
};
const shots = new Map<number, ShotDef>();
let current: ShotDef | undefined;
let post: Post | undefined;
let quality: Quality = (qs.get('q') as Quality) || 'high';
let controls: OrbitControls | undefined;
let frames = 0;
let simTime = qs.has('t') ? Number(qs.get('t')) : 0;
let fps = 0;
let spin = qs.get('spin') === '1';
let busy = false;

const api = {
  ready: false,
  frames: 0,
  fps: 0,
  quality,
  shot: 0,
  real: usingRealCharacters,
  setShot: (n: number) => switchShot(n),
  setView: (name: string) => setView(name),
  setQuality: (q: Quality) => setQuality(q),
  renderFrames: (n: number) => {
    for (let i = 0; i < n; i++) frame(1 / 60, true);
  },
  setSpin: (on: boolean) => {
    spin = on;
    current?.setSpin?.(on);
    refreshUi();
  },
};
(window as unknown as { __showcase: typeof api }).__showcase = api;

function size() {
  return [window.innerWidth, window.innerHeight] as const;
}

function setQuality(q: Quality) {
  quality = q;
  api.quality = q;
  const sizes = { high: 4096, medium: 2048, low: 1024 } as const;
  for (const s of shots.values()) {
    s.scene.traverse((o) => {
      const l = o as THREE.DirectionalLight;
      if (l.isLight && l.castShadow && l.shadow) {
        const base = (l.userData.baseShadow as number) ?? l.shadow.mapSize.x;
        l.userData.baseShadow = base;
        const want = Math.min(base, sizes[q]);
        if (l.shadow.mapSize.x !== want) {
          l.shadow.mapSize.set(want, want);
          l.shadow.map?.dispose();
          l.shadow.map = null;
        }
      }
    });
  }
  post?.setQuality(q);
  refreshUi();
}

async function switchShot(n: number) {
  if (busy) return;
  busy = true;
  api.ready = false;
  document.getElementById('busy')!.style.display = 'flex';
  await new Promise((r) => setTimeout(r, 30));
  let s = shots.get(n);
  if (!s) {
    const t0 = performance.now();
    const b = await builders[n]();
    s = b(renderer);
    console.log(`[showcase] shot ${n} built in ${((performance.now() - t0) / 1000).toFixed(1)}s`);
    shots.set(n, s);
  }
  current = s;
  api.shot = n;
  const [w, h] = size();
  s.camera.aspect = w / h;
  s.camera.updateProjectionMatrix();
  if (!post) post = new Post(renderer, s.scene, s.camera, w, h);
  post.setShot(s.scene, s.camera, s.post);
  post.setSize(w, h);
  setQuality(quality);
  controls?.dispose();
  controls = new OrbitControls(s.camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.target.copy(s.target);
  controls.minDistance = s.orbit?.minDist ?? 1;
  controls.maxDistance = s.orbit?.maxDist ?? 100;
  controls.maxPolarAngle = s.orbit?.maxPolar ?? Math.PI * 0.9;
  controls.update();
  s.setSpin?.(spin);
  document.getElementById('title')!.textContent = `Ashes of Eden  /  ${s.name}`;
  refreshUi();
  const view = qs.get('view');
  if (view && s.views?.[view]) setView(view);
  busy = false;
  document.getElementById('busy')!.style.display = 'none';
  if (manual) {
    // warm-up frames so shadow maps / PMREM / AO are fully populated
    for (let i = 0; i < 2; i++) frame(1 / 60, true);
  }
  api.ready = true;
}

function setView(name: string) {
  const s = current;
  const v = s?.views?.[name];
  if (!s || !v || !controls) return;
  s.camera.position.set(...v.pos);
  s.camera.fov = v.fov;
  s.camera.updateProjectionMatrix();
  controls.target.set(...v.target);
  controls.update();
}

function refreshUi() {
  const ui = document.getElementById('ui')!;
  ui.innerHTML = '';
  const mk = (label: string, on: boolean, fn: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (on) b.className = 'on';
    b.onclick = fn;
    ui.appendChild(b);
  };
  mk('1  Halo key art', api.shot === 1, () => switchShot(1));
  mk('2  XCOM tactical', api.shot === 2, () => switchShot(2));
  mk('3  Lineup', api.shot === 3, () => switchShot(3));
  const sp = document.createElement('div');
  sp.className = 'sp';
  ui.appendChild(sp);
  if (current?.views)
    for (const k of Object.keys(current.views)) mk(`view: ${k}`, false, () => setView(k));
  mk('Rotate (R)', spin, () => api.setSpin(!spin));
  mk(`Quality: ${quality} (Q)`, false, () =>
    setQuality(quality === 'high' ? 'medium' : quality === 'medium' ? 'low' : 'high'),
  );
  const f = document.createElement('span');
  f.id = 'fps';
  f.textContent = `${fps.toFixed(0)} fps`;
  ui.appendChild(f);
}

window.addEventListener('keydown', (e) => {
  if (e.key === '1' || e.key === '2' || e.key === '3') switchShot(Number(e.key));
  else if (e.key === 'q' || e.key === 'Q')
    setQuality(quality === 'high' ? 'medium' : quality === 'medium' ? 'low' : 'high');
  else if (e.key === 'r' || e.key === 'R') api.setSpin(!spin);
  else if (e.key === 'c' || e.key === 'C') {
    const v = current?.views && Object.keys(current.views);
    if (v?.length) setView(v[0]);
  } else if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('noui');
});

window.addEventListener('resize', () => {
  const [w, h] = size();
  renderer.setSize(w, h, false);
  post?.setSize(w, h);
  for (const s of shots.values()) {
    s.camera.aspect = w / h;
    s.camera.updateProjectionMatrix();
  }
});

let last = performance.now();
let acc = 0;
let nAcc = 0;
function frame(dt: number, fixed = false) {
  if (!current || !post) return;
  simTime += dt;
  fxU.uTime.value = simTime;
  const cam = current.camera;
  const sky = current.sky;
  if (sky) sky.position.copy(cam.position);
  fxU.uPx.value =
    (canvas.height || window.innerHeight) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
  controls?.update();
  current.update(simTime, dt);
  post.render(simTime);
  frames++;
  api.frames = frames;
  if (!fixed) {
    acc += dt;
    nAcc++;
    if (acc > 1) {
      fps = nAcc / acc;
      api.fps = fps;
      const el = document.getElementById('fps');
      if (el) el.textContent = `${fps.toFixed(0)} fps`;
      acc = 0;
      nAcc = 0;
    }
  }
}

function loop() {
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!busy) frame(dt);
  requestAnimationFrame(loop);
}

void switchShot(Number(qs.get('shot') ?? 1)).then(() => {
  if (!manual) requestAnimationFrame(loop);
});
