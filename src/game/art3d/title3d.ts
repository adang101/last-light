/**
 * Title key art, rendered in 3D: a low-angle hero shot of a four-soldier CDC squad on a ridge at dusk,
 * smoke columns, the Meridian ark hanging in the sky and a distant Vael structure glowing teal.
 * Baked once per viewport size class (see cache.viewportClass) and used as the page backdrop.
 */
import {
  AmbientLight,
  BackSide,
  CanvasTexture,
  Color,
  DoubleSide,
  ConeGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
} from 'three';
import type { Foundry } from './foundry';
import { fbm, groundTextures, type MaterialLib } from './materials';
import { SoldierModel, type SoldierClass } from './models/soldier';
import { at, box, cyl, lathe, sphere } from './models/prims';

/** Canonical render size per class label (the backdrop uses object-fit: cover to fit any aspect). */
export function titleSize(cls: string): { w: number; h: number } {
  const [orient, bucket] = cls.split('-');
  const long = bucket === 'S' ? 960 : bucket === 'M' ? 1440 : 1920;
  const short = Math.round((long * 9) / 16);
  return orient === 'portrait' ? { w: short, h: long } : { w: long, h: short };
}

function skyTexture(w: number, h: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#0a0c24');
  grad.addColorStop(0.3, '#2b1f4e');
  grad.addColorStop(0.5, '#6a3560');
  grad.addColorStop(0.62, '#c0584a');
  grad.addColorStop(0.72, '#f08a4a');
  grad.addColorStop(0.78, '#ffc27a');
  grad.addColorStop(1, '#3a1e2a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);
  // Stars in the upper sky.
  for (let i = 0; i < 160; i++) {
    const y = Math.pow(Math.random(), 1.6) * 230;
    g.fillStyle = `rgba(230,236,255,${0.2 + Math.random() * 0.6 * (1 - y / 260)})`;
    g.fillRect(Math.random() * 1024, y, 1.2, 1.2);
  }
  // Sun glow on the horizon, left of centre.
  const sun = g.createRadialGradient(300, 370, 0, 300, 370, 260);
  sun.addColorStop(0, 'rgba(255,230,170,0.95)');
  sun.addColorStop(0.15, 'rgba(255,170,90,0.6)');
  sun.addColorStop(1, 'rgba(255,120,60,0)');
  g.fillStyle = sun;
  g.fillRect(0, 100, 1024, 412);
  // Streaky high cloud bands, warm underlit.
  for (let i = 0; i < 26; i++) {
    const y = 180 + Math.random() * 190;
    const x = Math.random() * 1024;
    const len = 120 + Math.random() * 300;
    const a = 0.05 + Math.random() * 0.1;
    g.fillStyle = y > 300 ? `rgba(255,170,120,${a})` : `rgba(90,60,120,${a})`;
    g.beginPath();
    g.ellipse(x, y, len, 3 + Math.random() * 7, 0, 0, Math.PI * 2);
    g.fill();
  }
  void w;
  void h;
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function smokeTexture(seed: number): CanvasTexture {
  const W = 128;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const id = g.createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = y / H; // 0 = top
      const width = 0.12 + 0.3 * v; // column widens toward the top of the sky... narrower at the base
      const cx = 0.5 + Math.sin(v * 6 + seed) * 0.06;
      const d = Math.abs(x / W - cx) / (0.5 * (0.35 + 0.65 * (1 - v)));
      const n = fbm(x / W, y / H, 4, 4, seed);
      const a =
        Math.max(0, 1 - d) * (0.35 + n * 0.9) * Math.min(1, (1 - v) * 4) * Math.min(1, v * 6 + 0.1);
      void width;
      const i = (y * W + x) * 4;
      id.data[i] = 70 + n * 40;
      id.data[i + 1] = 52 + n * 26;
      id.data[i + 2] = 54 + n * 24;
      id.data[i + 3] = Math.min(255, a * 230);
    }
  g.putImageData(id, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The Meridian: a long brutalist ark, lit from below by the sun, with a blue-white engine glow. */
function buildArk(lib: MaterialLib): Group {
  const g = new Group();
  const hull = lib.gunmetal();
  const dark = lib.gunDark();
  g.add(at(box(70, 3.2, 5, 0.3, hull), 0, 0, 0));
  g.add(at(box(34, 2.4, 6.4, 0.3, dark), 8, 2.6, 0));
  g.add(at(box(14, 1.8, 4, 0.3, hull), -22, 2.4, 0));
  g.add(at(box(22, 1.2, 8.5, 0.3, hull), 18, -2.0, 0));
  g.add(at(box(8, 5, 3, 0.3, dark), -34, 0, 0));
  for (let i = 0; i < 14; i++)
    g.add(
      at(box(0.9, 0.18, 5.2, 0.05, lib.glow('ark_win', 0xffc88a, 1.6)), -28 + i * 4.1, 1.62, 0),
    );
  for (let i = 0; i < 9; i++)
    g.add(
      at(box(1.2, 0.15, 6.6, 0.05, lib.glow('ark_warn', 0xff8a22, 1.8)), -4 + i * 3.6, 3.85, 0),
    );
  for (const z of [-1.6, 0, 1.6])
    g
      .add(at(cyl(0.9, 1.1, 2.4, lib.glow('ark_engine', 0xbfe4ff, 3.2), 14), 36.5, z * 0.5, z))
      .children.at(-1)!.rotation.z = Math.PI / 2;
  return g;
}

/** Distant Vael spires: smooth tapered shards with teal seams. */
function buildSpires(lib: MaterialLib): Group {
  const g = new Group();
  const mat = lib.monolith();
  const glow = lib.glow('vael_seam', 0x2fe0cc, 2.4);
  const defs: [number, number, number][] = [
    [0, 14, 2.4],
    [-4.5, 9, 1.8],
    [4, 10.5, 2.0],
    [8.5, 6, 1.4],
    [-8, 6.5, 1.5],
  ];
  for (const [x, h, r] of defs) {
    const s = lathe(
      [
        [0, 0],
        [r, 0],
        [r * 0.8, h * 0.4],
        [r * 0.42, h * 0.85],
        [0, h],
      ],
      mat,
      7,
    );
    s.position.x = x;
    g.add(s);
    for (const y of [0.25, 0.5, 0.75]) {
      const ring = new Mesh(new SphereGeometry(1, 12, 6), glow);
      ring.scale.set(r * (1 - y * 0.6) * 1.02, 0.07, r * (1 - y * 0.6) * 1.02);
      ring.position.set(x, h * y, 0);
      g.add(ring);
    }
  }
  g.add(at(sphere(2.6, glow, 1.2, 0.2, 1.2), 0, 0.2, 0));
  return g;
}

export function bakeTitle(f: Foundry, lib: MaterialLib, cls: string): HTMLCanvasElement {
  const { w, h } = titleSize(cls);
  const portrait = h > w;
  const scene = new Scene();
  scene.fog = new Fog(0x9a5a60, 60, 520);

  // Sky dome.
  const sky = new Mesh(
    new SphereGeometry(400, 32, 16),
    new MeshBasicMaterial({ map: skyTexture(w, h), side: BackSide, fog: false }),
  );
  sky.position.y = 0;
  sky.rotation.y = portrait ? 0.9 : 0.0;
  scene.add(sky);

  // Light: low warm sun behind-left, cool fill, bounce.
  const sun = new DirectionalLight(0xffb070, 6.5);
  sun.position.set(-34, 14, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -14;
  sun.shadow.camera.right = 14;
  sun.shadow.camera.top = 10;
  sun.shadow.camera.bottom = -10;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  sun.target.position.set(0, 0, 9);
  scene.add(sun, sun.target);
  const fill = new DirectionalLight(0x7f9cff, 1.4);
  fill.position.set(14, 8, -6);
  scene.add(fill);
  scene.add(new HemisphereLight(0xffc9a0, 0x3a2430, 0.7));
  scene.add(new AmbientLight(0x5a5070, 0.4));

  // Ground: a ridge rising behind the squad, with plains and mesas beyond.
  const tex = groundTextures(512, 31);
  for (const t of [tex.map, tex.bump]) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(10, 10);
  }
  const terrain = new PlaneGeometry(260, 240, 130, 120);
  terrain.rotateX(-Math.PI / 2);
  const pos = terrain.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + 100; // world z: terrain spans -20..220
    const near = Math.max(0, 1 - Math.abs(z - 8) / 6);
    let y = fbm((x + 130) / 260, z / 240, 5, 4, 3) * 5 - 2.4;
    // A flat shelf for the squad; ridges fall away behind and to the sides.
    y =
      y * (0.15 + 0.85 * Math.min(1, Math.abs(z - 8) / 10)) * (0.4 + Math.min(1, Math.abs(x) / 25));
    y += near * 0.0;
    if (z > 14) y -= (z - 14) * 0.045;
    y += Math.max(0, (Math.abs(x) - 18) * 0.12);
    pos.setY(i, y);
  }
  terrain.computeVertexNormals();
  const ground = new Mesh(
    terrain,
    new MeshStandardMaterial({
      map: tex.map,
      bumpMap: tex.bump,
      bumpScale: 6,
      roughness: 1,
      metalness: 0,
      color: new Color(0xdba98a),
    }),
  );
  ground.position.set(0, 0, -100);
  ground.receiveShadow = true;
  scene.add(ground);

  // Far mesas (dark silhouettes in the haze).
  const rockDark = new MeshStandardMaterial({ color: 0x40262e, roughness: 1 });
  for (let i = 0; i < 9; i++) {
    const m = new Mesh(new ConeGeometry(10 + (i % 3) * 5, 14 + (i % 4) * 4, 5), rockDark);
    m.position.set(-120 + i * 30 + (i % 2) * 8, 3, 150 + (i % 3) * 14);
    m.scale.set(3.2, 0.55, 0.8);
    scene.add(m);
  }

  // Smoke columns rising from burning wrecks.
  const smokes: [number, number, number, number][] = portrait
    ? [
        [-26, 110, 40, 60],
        [30, 150, 50, 80],
      ]
    : [
        [-70, 130, 50, 56],
        [-20, 170, 60, 70],
        [75, 150, 56, 64],
      ];
  smokes.forEach(([x, z, wd, ht], i) => {
    const mat = new MeshBasicMaterial({
      map: smokeTexture(i * 7 + 3),
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      opacity: 1,
      fog: false,
      color: new Color(0xffd0b8),
    });
    const m = new Mesh(new PlaneGeometry(wd, ht), mat);
    m.position.set(x, ht / 2 - 6, z);
    scene.add(m);
  });

  // The Meridian in the sky, and the Vael spires on the horizon.
  const ark = buildArk(lib);
  ark.position.set(portrait ? 4 : 30, portrait ? 80 : 74, 230);
  ark.rotation.set(0.0, portrait ? -0.5 : -0.35, portrait ? 0.14 : 0.1);
  ark.scale.setScalar(1.6);
  scene.add(ark);
  const spires = buildSpires(lib);
  spires.position.set(portrait ? 20 : 62, -3, portrait ? 110 : 120);
  spires.scale.setScalar(portrait ? 1.2 : 1.5);
  scene.add(spires);

  // The squad.
  const classes: SoldierClass[] = ['heavy', 'rifleman', 'marksman', 'medic'];
  const squad = new Group();
  const spread = portrait ? 0.8 : 1.45;
  const poses: ('idle' | 'aim')[] = ['idle', 'idle', 'aim', 'idle'];
  classes.forEach((c, i) => {
    const m = new SoldierModel(c, lib);
    m.pose(poses[i] as 'idle' | 'aim');
    const slot = i - 1.5;
    const g = new Group();
    g.add(m.root);
    m.root.scale.setScalar(1.18);
    g.position.set(slot * spread - 0.3, 0.05, 8 - Math.abs(slot) * 0.5 + (i % 2) * 0.35);
    g.rotation.y = Math.PI * (0.78 - slot * 0.06);
    squad.add(g);
  });
  scene.add(squad);

  // Camera: low, looking up slightly, so the squad towers against the dusk sky.
  const cam = new PerspectiveCamera(portrait ? 48 : 44, w / h, 0.1, 800);
  cam.position.set(portrait ? 0.4 : 0.4, 0.35, portrait ? -1.5 : 1.2);
  cam.lookAt(portrait ? 0.0 : 0.3, portrait ? 3.4 : 2.7, 8);

  return f.render(scene, cam, {
    width: w,
    height: h,
    ss: 1,
    bloom: { strength: 0.7, radius: 0.9, threshold: 0.4 },
    exposure: 1.15,
    grain: 0.035,
    shadows: true,
    seed: 5,
  });
}
