import * as THREE from 'three';
import { Builder, pbr, glow, plain, extrude, cyl } from '../../game/art3d/kit/builder';
import { concreteSet, panelSet, rustSet } from '../../game/art3d/kit/textures';
import { fbm, ridged, smoothstep, mulberry32, clamp01 } from '../../game/art3d/kit/noise';
import { makeSky, bakeEnv } from '../../game/art3d/kit/sky';
import { setFog } from './fog';
import { makeSmoke, makeFlames, makeParticles, makeBeam } from './fx';
import { makeTerrain, makeTerrainMaterial, makeRockGeometry } from './terrain';
import { alienPlant, debris } from '../../game/art3d/kit/props';
import { characters, shade } from './figures';
import { makeSun, lap, type ShotDef } from './shot';

/** Ridge shelf (y=0) -> cliff -> burnt valley -> far mountains, with a gap where the sun sets. */
export function height1(x: number, z: number): number {
  const edge = -3.2 + (fbm(x * 0.03 + 5, 2.3, 4, 4096, 3) - 0.5) * 12 + Math.sin(x * 0.05) * 3.5;
  const t = clamp01((edge - z) / 32);
  const fall = t * t * (3 - 2 * t);
  let y = -18 * fall;
  // shelf: rough rock steps
  y += (fbm(x * 0.06, z * 0.06, 5, 4096, 8) - 0.5) * 3.5 * (1 - fall);
  y += (ridged(x * 0.045 + 9, z * 0.045 + 4, 4, 4096, 2) - 0.45) * 15 * fall * (1 - fall) * 3;
  // flatten the standing area
  const flat = Math.exp(-(x * x) / 140) * Math.exp(-((z - 1) * (z - 1)) / (z < 1 ? 10 : 90));
  y = y * (1 - flat);
  // the valley is a bowl: the far side climbs gently towards the colony hillside
  const far = smoothstep(-60, -175, z);
  y += far * (14 + (fbm(x * 0.02, z * 0.02, 4, 4096, 12) - 0.5) * 9) * (fall > 0.5 ? 1 : fall * 2);
  y += (fbm(x * 0.03, z * 0.03, 4, 4096, 21) - 0.5) * 3.5 * fall;
  // far mountains with a notch toward the setting sun
  const wall = smoothstep(185, 340, -z);
  const notch = 1 - 0.8 * Math.exp(-Math.pow((x + 105) / 60, 2));
  y += wall * (24 + 100 * ridged(x * 0.012 + 3, z * 0.012, 5, 4096, 6)) * notch;
  // flanking walls
  const side = smoothstep(95, 210, Math.abs(x)) * smoothstep(-15, -90, z);
  y += side * (30 + 60 * ridged(x * 0.015, z * 0.02 + 11, 4, 4096, 7));
  // foreground massifs framing the shot
  const blob = (cx: number, cz: number, r: number, h: number) => {
    const d2 = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r);
    return h * Math.exp(-d2) * (0.55 + 0.9 * ridged(x * 0.11 + cx, z * 0.11 + cz, 4, 4096, 5));
  };
  y += blob(-21, -1, 10, 13) + blob(24, 2, 11, 9) + blob(-13, 14, 7, 5) + blob(35, -14, 9, 12);
  return y;
}

export function buildShot1(renderer: THREE.WebGLRenderer): ShotDef {
  lap('start');
  const scene = new THREE.Scene();
  const sunDir = new THREE.Vector3(-0.5, 0.115, -0.86).normalize();

  // ---------- sky + environment ----------
  const sky = makeSky({
    zenith: 0x070e22,
    mid: 0x2c3a62,
    horizon: 0xe0703c,
    ground: 0x1d1110,
    sunDir,
    sunColor: 0xffa05a,
    sunIntensity: 120,
    glow: 2.6,
    cloudLit: 0xff9a64,
    cloudShade: 0x1c2036,
    cloudCover: 0.55,
    cloudScale: 2.1,
    cloudOpacity: 0.9,
    stars: 0.5,
  });
  scene.add(sky);
  scene.environment = bakeEnv(renderer, sky, 0.06);
  scene.environmentIntensity = 0.75;
  setFog(scene, 0x66505a, 0.003, 0.03);

  lap('sky+env');
  // ---------- lights ----------
  const hero = new THREE.Vector3(0, 1.2, 0);
  const sun = makeSun(0xffa468, 6.2, sunDir, hero, 26, 140, 4096);
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xff8a50, 0.55);
  fill.position.set(6, 3, 20);
  scene.add(fill);
  const cool = new THREE.DirectionalLight(0x5a7cc0, 0.5);
  cool.position.set(18, 25, -12);
  scene.add(cool);

  // ---------- terrain ----------
  const tmat = makeTerrainMaterial({
    dust: 0x8a6c52,
    ash: 0x2c2a2a,
    rockTint: 0xc8a48a,
    rockTile: 5,
    dustTile: 12,
  });
  const firePts: THREE.Vector3[] = [];
  const fireSeeds = [
    [-34, -104, 14],
    [-6, -112, 18],
    [22, -122, 12],
    [-52, -126, 10],
    [12, -140, 16],
    [-22, -150, 12],
    [38, -108, 9],
    [-70, -118, 8],
  ];
  for (const [x, z, h] of fireSeeds) firePts.push(new THREE.Vector3(x, height1(x, z) + h, z));
  const terrain = makeTerrain(
    {
      size: [560, 520],
      center: [0, -160],
      seg: [520, 480],
      height: height1,
      mask: (x, z, y, slope) => {
        const ash = clamp01(
          smoothstep(-4, -14, y) * 0.9 + (fbm(x * 0.03, z * 0.03, 3, 4096, 4) - 0.5) * 0.5,
        );
        let glowK = 0;
        for (const f of firePts)
          glowK = Math.max(glowK, smoothstep(26, 2, Math.hypot(x - f.x, z - f.z)));
        const scorch = clamp01(smoothstep(70, 10, Math.hypot(x + 10, z + 125)) * 0.9 + glowK);
        void slope;
        return [ash, scorch, glowK * 0.8];
      },
    },
    tmat,
  );
  scene.add(terrain);
  lap('terrain');

  // ---------- rocks on the ridge ----------
  const R = mulberry32(77);
  const rockGeos = [
    makeRockGeometry(1, 5),
    makeRockGeometry(2, 5),
    makeRockGeometry(3, 4),
    makeRockGeometry(4, 4),
  ];
  const addRock = (
    x: number,
    z: number,
    s: number,
    g = rockGeos[Math.floor(R() * 4)],
    yOff = 0,
  ) => {
    const m = new THREE.Mesh(g, tmat);
    const y = height1(x, z);
    m.position.set(x, y + s * 0.12 + yOff, z);
    m.rotation.set((R() - 0.5) * 0.4, R() * 6.28, (R() - 0.5) * 0.4);
    m.scale.set(s * (0.8 + R() * 0.6), s * (0.7 + R() * 0.7), s * (0.8 + R() * 0.6));
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  // hero outcrops
  addRock(-5.2, -1.6, 2.4);
  addRock(5.8, -2.8, 3.1);
  addRock(-9.5, 3.5, 1.8);
  addRock(9.8, 3.2, 1.5);
  addRock(-1.2, 2.3, 0.42);
  addRock(3.6, 1.1, 0.55);
  addRock(-3.0, 6.0, 0.9);
  addRock(2.0, 8.0, 0.6);
  addRock(7.0, 7.0, 1.0);
  addRock(-7, 9, 1.4);
  addRock(-24, 4, 6);
  addRock(27, 6, 5);
  addRock(-16, -8, 4);
  addRock(16, -9, 3.4);
  for (let i = 0; i < 70; i++) {
    const a = R() * Math.PI * 2;
    const r = 4 + Math.pow(R(), 0.7) * 38;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r * 0.8 + 2;
    if (z < -22) continue;
    addRock(x, z, 0.15 + R() * 0.9);
  }
  // scattered boulders on the valley slope and floor
  for (let i = 0; i < 90; i++) {
    const x = (R() - 0.5) * 220;
    const z = -30 - R() * 160;
    addRock(x, z, 1.2 + R() * 4.5);
  }

  lap('rocks');
  // ---------- foreground details ----------
  const plants: [number, number, number][] = [
    [-6.2, 2.4, 1.2],
    [-6.8, 3.0, 0.9],
    [7.0, 1.0, 1.1],
    [3.6, -3.7, 0.8],
    [-1.8, -3.9, 1.0],
    [8.2, 4.4, 0.7],
    [-8.6, 0.2, 1.1],
    [-3.4, 8.2, 0.7],
    [4.5, 7.2, 0.6],
  ];
  plants.forEach(([x, z, s], i) => {
    const p = alienPlant(i + 3, s * 0.9, i % 3 === 0 ? 0xff5ad0 : 0x3affd8);
    p.position.set(x, height1(x, z) - 0.02, z);
    scene.add(p);
  });
  const scrap = debris(5, 26, 22, pbr(rustSet(1024), { color: 0xa88a78, rough: 1, metal: 1 }));
  scrap.position.y = 0;
  for (const c of scrap.children) c.position.y = height1(c.position.x, c.position.z) + 0.03;
  scene.add(scrap);

  // ---------- colony ----------
  const concrete = pbr(concreteSet(), { color: 0x8a8078, rough: 1, metal: 1, normal: 1.2 });
  const panel = pbr(panelSet(), { color: 0x6c7a86, rough: 1, metal: 1, normal: 1.0 });
  const panelWarm = pbr(panelSet(), { color: 0x9a8a7a, rough: 1, metal: 1 });
  const rust = pbr(rustSet(1024), { color: 0xb09080, rough: 1, metal: 1 });
  const win = glow(0xffa040, 3.2);
  const winC = glow(0x70c8ff, 2.0);
  const b = new Builder();
  const rc = mulberry32(2024);
  const burn: { x: number; y: number; z: number; w: number }[] = [];
  const gridX = [-96, -76, -56, -36, -16, 4, 24, 44, 64];
  const gridZ = [-92, -108, -124, -140, -156];
  const Q = new THREE.Quaternion();
  const mk = (x: number, y: number, z: number, yaw = 0) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      Q.setFromEuler(new THREE.Euler(0, yaw, 0)),
      new THREE.Vector3(1, 1, 1),
    );
  for (const gx of gridX) {
    for (const gz of gridZ) {
      if (rc() < 0.16) continue;
      const w = 9 + rc() * 8;
      const d = 9 + rc() * 8;
      const h = rc() < 0.1 ? 34 + rc() * 24 : 5 + Math.pow(rc(), 1.6) * 20;
      const x = gx + (rc() - 0.5) * 6;
      const z = gz + (rc() - 0.5) * 6;
      const gy = height1(x, z);
      const yaw = (rc() - 0.5) * 0.15;
      const mat = rc() < 0.4 ? concrete : rc() < 0.5 ? panelWarm : panel;
      const damaged = rc() < 0.35;
      const hh = damaged ? h * 0.8 : h;
      // building with deep foundation so it never floats on the slope
      b.box(mat, w, hh + 6, d, mk(x, gy + hh / 2 - 3, z, yaw), 0.25);
      if (!damaged) b.box(panel, w * 0.5, 1.6, d * 0.4, mk(x + w * 0.1, gy + h + 0.8, z), 0.1);
      else {
        b.box(
          concrete,
          w * 0.45,
          h * 0.35,
          d * 0.5,
          new THREE.Matrix4().compose(
            new THREE.Vector3(x - w * 0.15, gy + h * 0.9, z),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, yaw + 0.4, 0.15)),
            new THREE.Vector3(1, 1, 1),
          ),
          0.2,
        );
        burn.push({ x, y: gy + h * 0.85, z, w });
      }
      const cols = Math.floor(w / 2.4);
      const rows = Math.floor(hh / 3.2);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rc() < 0.4) continue;
          const wx = x + (c - (cols - 1) / 2) * 2.4;
          const wy = gy + 2.4 + r * 3.2;
          const lit = rc() < 0.35;
          b.box(
            lit ? win : plain(0x0a0e14, 0.2, 0.4),
            1.2,
            1.7,
            0.12,
            mk(wx, wy, z + d / 2 + 0.05, yaw),
            0.03,
          );
        }
      }
      if (rc() < 0.3) b.box(winC, w * 0.7, 0.18, 0.12, mk(x, gy + h * 0.5, z + d / 2 + 0.07), 0.02);
    }
  }
  // fuel/water tanks for skyline variety
  for (let i = 0; i < 7; i++) {
    const x = -90 + i * 28 + rc() * 8;
    const z = -168 + rc() * 8;
    const gy = height1(x, z);
    b.add(rust, cyl(5, 5, 14, 20), mk(x, gy + 4, z));
    b.add(rust, cyl(5.2, 0.1, 2, 20), mk(x, gy + 12, z));
  }
  const colony = b.build();
  lap('colony merge');
  scene.add(colony);

  // fires, flames & smoke
  const flames = [] as { pos: THREE.Vector3; w: number; h: number }[];
  firePts.forEach((p, i) => {
    const n = 5;
    for (let k = 0; k < n; k++) {
      flames.push({
        pos: new THREE.Vector3(
          p.x + (k - 2) * 2.4 + Math.sin(i * 7 + k) * 2,
          p.y - 1.5,
          p.z + Math.cos(k * 3 + i) * 3,
        ),
        w: 5 + (k % 3) * 1.6,
        h: 9 + ((k * 7 + i) % 5) * 2.2,
      });
    }
  });
  burn.slice(0, 14).forEach((p, i) => {
    flames.push({ pos: new THREE.Vector3(p.x, p.y, p.z), w: 4, h: 7 + (i % 4) * 2 });
  });
  scene.add(makeFlames(flames, 1.5));
  const cam0 = new THREE.Vector3(2.4, 1.0, 9);
  const smokeCols = firePts.map((p, i) => ({
    base: p.clone().add(new THREE.Vector3(0, 2, 0)),
    height: 150 + (i % 3) * 40,
    wind: new THREE.Vector3(70 + (i % 4) * 14, 0, 18 - (i % 3) * 16),
    radius: 5.0 + (i % 3) * 1.2,
    grow: 5.0,
    count: i < 5 ? 46 : 28,
    speed: 0.9 + (i % 3) * 0.2,
    seed: 90 + i * 13,
    fireLit: 0xff6a20,
    body: 0x14100e,
    top: 0xb07a70,
    alpha: 0.5,
    spread: 1.4,
  }));
  // wide low haze of burnt air across the valley
  smokeCols.push({
    base: new THREE.Vector3(-10, height1(-10, -125) + 4, -125),
    height: 30,
    wind: new THREE.Vector3(40, 0, 0),
    radius: 24,
    grow: 2.5,
    count: 70,
    speed: 0.5,
    seed: 400,
    fireLit: 0xff5a10,
    body: 0x4a3030,
    top: 0x8a5a48,
    alpha: 0.3,
    spread: 4.5,
  });
  scene.add(makeSmoke(smokeCols, cam0));

  // glow lights (valley fires)
  firePts.slice(0, 6).forEach((p) => {
    const l = new THREE.PointLight(0xff6a22, 3200, 170, 2);
    l.position.copy(p).add(new THREE.Vector3(0, 6, 8));
    scene.add(l);
  });

  // embers rising from the colony + drifting ash near the camera
  const emb = makeParticles({
    count: 1400,
    center: new THREE.Vector3(-8, -4, -125),
    extent: new THREE.Vector3(80, 30, 40),
    rise: 90,
    drift: new THREE.Vector3(40, 0, 10),
    size: 0.5,
    life: 14,
    color: 0xff7a24,
    intensity: 6,
    seed: 7,
    flicker: 0.8,
  });
  scene.add(emb);
  const embNear = makeParticles({
    count: 260,
    center: new THREE.Vector3(0, 4, 0),
    extent: new THREE.Vector3(14, 5, 12),
    rise: 7,
    drift: new THREE.Vector3(6, 0, -4),
    size: 0.05,
    life: 9,
    color: 0xff8a40,
    intensity: 7,
    seed: 9,
    flicker: 0.6,
    turbulence: 0.8,
  });
  scene.add(embNear);
  const ash = makeParticles({
    count: 600,
    center: new THREE.Vector3(0, 4, 0),
    extent: new THREE.Vector3(26, 6, 22),
    rise: -2,
    drift: new THREE.Vector3(8, 0, -3),
    size: 0.045,
    life: 12,
    color: 0xb8a090,
    intensity: 0.7,
    seed: 12,
    additive: true,
    turbulence: 1.2,
  });
  scene.add(ash);

  // ---------- crashed frigate ----------
  const frig = buildFrigate(panel, rust);
  frig.position.set(34, height1(34, -140) + 11, -140);
  frig.rotation.set(0.0, 0.42, -0.2);
  frig.scale.setScalar(0.6);
  scene.add(frig);
  frig.updateMatrixWorld(true);
  const frigGlowPos = frig.localToWorld(new THREE.Vector3(-L_BREAK, 8, 6));
  const frigFire = new THREE.PointLight(0xff5a1a, 26000, 240, 2);
  frigFire.position.copy(frigGlowPos);
  scene.add(frigFire);
  scene.add(
    makeFlames(
      [0, 1, 2, 3, 4, 5].map((i) => ({
        pos: frig.localToWorld(
          new THREE.Vector3(-L_BREAK + (i - 3) * 2.2, 6 + (i % 2) * 3, 2 + (i % 3) * 3),
        ),
        w: 5,
        h: 12,
      })),
      1.8,
    ),
  );
  scene.add(
    makeSmoke(
      [
        {
          base: frigGlowPos.clone().add(new THREE.Vector3(0, 4, -4)),
          height: 170,
          wind: new THREE.Vector3(60, 0, -20),
          radius: 6,
          grow: 5.5,
          count: 90,
          speed: 0.8,
          seed: 555,
          fireLit: 0xff6020,
          body: 0x241d1c,
          top: 0xd89478,
          alpha: 0.6,
          spread: 1.8,
        },
      ],
      cam0,
    ),
  );

  // ---------- alien structure on the horizon ----------
  const alien = buildAlienSpire();
  alien.position.set(-148, 8, -318);
  alien.scale.setScalar(1.8);
  scene.add(alien);
  const beam = makeBeam(5, 600, 0xb868ff, 1.6);
  beam.position.set(-148, 15, -318);
  scene.add(beam);

  lap('fx/frigate/spire');
  // ---------- heroes ----------
  type Variant = 'assault' | 'heavy' | 'marksman' | 'medic';
  const heroes = new THREE.Group();
  const setup: {
    v: Variant;
    x: number;
    z: number;
    yaw: number;
    pose: 'idle' | 'aim' | 'crouch' | 'hero';
  }[] = [
    { v: 'assault', x: -0.15, z: -1.0, yaw: 0.55, pose: 'hero' },
    { v: 'heavy', x: -2.6, z: -1.6, yaw: Math.PI - 0.55, pose: 'aim' },
    { v: 'marksman', x: 1.9, z: -1.7, yaw: Math.PI + 0.05, pose: 'crouch' },
    { v: 'medic', x: -1.3, z: 0.5, yaw: Math.PI - 0.15, pose: 'idle' },
  ];
  setup.forEach((s, i) => {
    const g = shade(characters.buildArmoredTrooper(s.v, { seed: i + 1 }));
    characters.setPose(g, s.pose);
    g.position.set(s.x, height1(s.x, s.z), s.z);
    g.rotation.y = s.yaw;
    heroes.add(g);
  });
  scene.add(heroes);

  lap('heroes');
  const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.1, 1500);
  camera.position.set(1.9, 1.3, 3.9);
  const target = new THREE.Vector3(-0.3, 1.2, -10);
  camera.lookAt(target);

  const pulse = glow(0xffffff, 1);
  void pulse;
  return {
    id: 1,
    name: 'Halo key art',
    scene,
    camera,
    target,
    sun,
    sky,
    post: {
      exposure: 0.88,
      bloom: { strength: 0.5, radius: 0.7, threshold: 1.5 },
      ao: { radius: 0.9, intensity: 0.9 },
      godrays: {
        strength: 0.55,
        threshold: 1.6,
        decay: 0.965,
        density: 0.95,
        tint: new THREE.Color(1.0, 0.62, 0.34),
      },
      bokeh: { focus: 4.6, aperture: 0.00006, maxblur: 0.008 },
      sunDir,
      grade: {
        lift: [0.012, 0.012, 0.022],
        gamma: [1.02, 1.0, 0.98],
        gain: [1.04, 1.0, 0.97],
        shadowTint: [-0.01, 0.012, 0.03],
        highlightTint: [0.035, 0.012, -0.03],
        splitAmount: 1,
        contrast: 1.1,
        saturation: 1.08,
        vignette: 0.42,
        grain: 0.035,
        aberration: 0.0009,
      },
    },
    update(t) {
      frigFire.intensity = 26000 * (0.9 + 0.1 * Math.sin(t * 7));
      void sky;
    },
    orbit: { minDist: 2, maxDist: 120, maxPolar: Math.PI * 0.52 },
  };
}

const L_BREAK = 6;
function buildFrigate(hull: THREE.Material, rust: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const b = new Builder();
  const engine = glow(0x6ab8ff, 3);
  const ember = glow(0xff6a20, 6);
  const lights = glow(0xffe6b0, 3);
  const L = 150;
  // main hull profile (side view), nose at +x
  const prof: [number, number][] = [
    [-L / 2, -7],
    [-L / 2 - 4, 4],
    [-L / 2, 12],
    [-L * 0.15, 13],
    [L * 0.2, 10],
    [L * 0.46, 4],
    [L / 2, 0],
    [L * 0.42, -4],
    [L * 0.1, -9],
    [-L * 0.2, -10],
  ];
  b.add(hull, extrude(prof, 26, 0.6), new THREE.Matrix4());
  // dorsal spine / bridge
  b.add(
    hull,
    extrude(
      [
        [-L * 0.3, 12],
        [-L * 0.28, 19],
        [-L * 0.1, 21],
        [L * 0.04, 15],
        [L * 0.1, 11],
      ],
      10,
      0.4,
    ),
    new THREE.Matrix4(),
  );
  b.add(
    hull,
    extrude(
      [
        [L * 0.1, 10],
        [L * 0.26, 8],
        [L * 0.3, 14],
        [L * 0.2, 15],
      ],
      18,
      0.4,
    ),
    new THREE.Matrix4(),
  );
  // side sponsons
  for (const s of [-1, 1]) {
    b.add(
      hull,
      extrude(
        [
          [-L * 0.38, -5],
          [-L * 0.3, 4],
          [L * 0.22, 5],
          [L * 0.38, -2],
          [L * 0.2, -8],
          [-L * 0.3, -8],
        ],
        7,
        0.4,
      ),
      new THREE.Matrix4().makeTranslation(0, 0, s * 16),
    );
    // hangar slot
    b.box(
      plain(0x0a0c10, 0.9),
      22,
      5,
      0.6,
      new THREE.Matrix4().makeTranslation(L * 0.05, -2, s * 19.7),
      0.1,
    );
    // engine nacelles aft
    for (const k of [-6, 6]) {
      b.add(
        hull,
        cyl(4.6, 5.2, 24, 24),
        new THREE.Matrix4()
          .makeRotationZ(Math.PI / 2)
          .premultiply(new THREE.Matrix4().makeTranslation(-L / 2 - 6, k, s * 9)),
      );
      b.add(
        engine,
        cyl(3.4, 3.4, 1, 24),
        new THREE.Matrix4()
          .makeRotationZ(Math.PI / 2)
          .premultiply(new THREE.Matrix4().makeTranslation(-L / 2 - 18.4, k, s * 9)),
      );
    }
  }
  // rib bands
  for (let i = 0; i < 16; i++) {
    const x = -L * 0.35 + i * 7.2;
    b.box(hull, 1.4, 15, 28, new THREE.Matrix4().makeTranslation(x, 2, 0), 0.2);
  }
  // turrets
  for (let i = 0; i < 6; i++) {
    const x = -L * 0.25 + i * 16;
    b.add(
      hull,
      new THREE.SphereGeometry(2.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.Matrix4().makeTranslation(x, 12.2 - Math.abs(x) * 0.02, i % 2 ? 6 : -6),
    );
    b.box(hull, 0.6, 0.6, 7, new THREE.Matrix4().makeTranslation(x, 14, i % 2 ? 9 : -9), 0.1);
  }
  // window strips
  for (let i = 0; i < 40; i++) {
    const x = -L * 0.4 + i * 3.4;
    if (i % 5 === 4) continue;
    b.box(
      lights,
      1.6,
      0.35,
      0.3,
      new THREE.Matrix4().makeTranslation(x, 8.5 - (i % 3) * 1.7, 13.2),
      0.05,
    );
    b.box(
      lights,
      1.6,
      0.35,
      0.3,
      new THREE.Matrix4().makeTranslation(x + 1.2, 8.5 - (i % 3) * 1.7, -13.2),
      0.05,
    );
  }
  // antenna mast
  b.box(hull, 0.5, 30, 0.5, new THREE.Matrix4().makeTranslation(-L * 0.2, 31, 0), 0.05);
  // ragged break in the hull: exposed ribs & glowing core near the middle
  for (let i = 0; i < 9; i++) {
    b.box(
      rust,
      0.7,
      12 + (i % 3) * 3,
      0.7,
      new THREE.Matrix4()
        .makeTranslation(-L * 0.05 + i * 1.6, 8 + (i % 3), -10 + i * 2.5)
        .multiply(new THREE.Matrix4().makeRotationZ(((i % 4) - 1.5) * 0.12)),
      0.05,
    );
  }
  b.box(ember, 14, 4, 18, new THREE.Matrix4().makeTranslation(-L * 0.04, 4, 0), 0.2);
  const m = b.build();
  g.add(m);
  return g;
}

function buildAlienSpire(): THREE.Group {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1530, metalness: 0.9, roughness: 0.28 });
  const lum = glow(0xb870ff, 6);
  const lum2 = glow(0x5cf0ff, 5);
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    prof.push(
      new THREE.Vector2(
        Math.max(0.15, 7 * Math.pow(1 - t, 1.8) + 2.2 * Math.sin(t * 9) * (1 - t) + 0.4),
        t * 120,
      ),
    );
  }
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 32), dark));
  for (let i = 0; i < 9; i++) {
    const y = 14 + i * 11;
    const r = 7 * Math.pow(1 - y / 120, 1.8) + 2.2 * Math.sin((y / 120) * 9) * (1 - y / 120) + 0.4;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.2, 0.28, 8, 40), i % 2 ? lum : lum2);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    g.add(ring);
  }
  // crescent arms
  for (const s of [-1, 1]) {
    const crescent = new THREE.Mesh(new THREE.TorusGeometry(26, 2.2, 10, 48, Math.PI * 0.85), dark);
    crescent.rotation.set(0, s * 0.8, s * 0.5);
    crescent.position.set(s * 14, 40, 0);
    g.add(crescent);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(26, 0.35, 6, 48, Math.PI * 0.85), lum);
    edge.rotation.copy(crescent.rotation);
    edge.position.copy(crescent.position);
    edge.position.y += 0.2;
    g.add(edge);
    const spire2 = new THREE.Mesh(new THREE.ConeGeometry(2.6, 54, 10), dark);
    spire2.position.set(s * 34, 27, 12);
    g.add(spire2);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), lum2);
    tip.position.set(s * 34, 55, 12);
    g.add(tip);
  }
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(30, 38, 6, 40), dark);
  platform.position.y = 1;
  g.add(platform);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(31, 0.5, 6, 64), lum);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 4;
  g.add(rim);
  return g;
}
