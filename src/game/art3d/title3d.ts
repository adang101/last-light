/**
 * Title key art, rendered in 3D: a low-angle hero shot of a four-soldier CDC squad on a ridge at dusk,
 * smoke columns, the Meridian ark hanging in the sky and a distant Vael structure glowing teal.
 * Baked once per viewport size class (see cache.viewportClass) and used as the page backdrop.
 */
import {
  AdditiveBlending,
  DoubleSide,
  AmbientLight,
  BackSide,
  CanvasTexture,
  Color,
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
  TorusGeometry,
  type Material,
} from 'three';
import type { Foundry } from './foundry';
import { fbm, groundTextures, type MaterialLib } from './materials';
import { SoldierModel, type SoldierClass } from './models/soldier';
import { at, box, cyl, lathe, rock, sphere } from './models/prims';
import { buildCover } from './models/props';

/** Canonical render size per class label (the backdrop uses object-fit: cover to fit any aspect). */
export function titleSize(cls: string): { w: number; h: number } {
  const [orient, bucket] = cls.split('-');
  const long = bucket === 'S' ? 900 : bucket === 'M' ? 1152 : 1760;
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

/** A soft smoke puff: dark soot with a warm underlit edge and a noisy, rolling outline. */
function puffTexture(seed: number): CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const id = g.createImageData(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = (x / S - 0.5) * 2;
      const dy = (y / S - 0.5) * 2;
      const r = Math.hypot(dx, dy);
      const n = fbm(x / S, y / S, 3, 4, seed);
      const a = Math.max(0, 1 - r * (0.85 + n * 0.5)) ** 0.7;
      const warm = Math.max(0, dx * -0.4 + 0.1) * (1 - r);
      const i = (y * S + x) * 4;
      id.data[i] = 34 + n * 30 + warm * 70;
      id.data[i + 1] = 24 + n * 20 + warm * 34;
      id.data[i + 2] = 26 + n * 18 + warm * 20;
      id.data[i + 3] = Math.min(255, a * 255);
    }
  g.putImageData(id, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function glowTexture(): CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255,240,190,1)');
  grad.addColorStop(0.25, 'rgba(255,150,50,0.8)');
  grad.addColorStop(1, 'rgba(255,80,10,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A dark smoke column rising from a burning wreck: stacked rolling puffs over a glowing fire base. */
function buildSmoke(x: number, z: number, height: number, width: number, seed: number): Group {
  const g = new Group();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const w = width * (0.35 + t * 1.15);
    const mat = new MeshBasicMaterial({
      map: puffTexture(seed * 11 + i),
      transparent: true,
      depthWrite: false,
      opacity: 0.92 - t * 0.35,
      fog: false,
      side: DoubleSide,
      color: new Color().setRGB(1.0 + t * 0.35, 0.92 + t * 0.2, 0.9 + t * 0.2),
    });
    const m = new Mesh(new PlaneGeometry(w, w * 0.85), mat);
    m.position.set(
      x + Math.sin(i * 1.7 + seed) * width * 0.16 + t * width * 0.25,
      -5 + t * height,
      z,
    );
    m.rotation.z = i * 0.9 + seed;
    g.add(m);
  }
  const fire = new Mesh(
    new PlaneGeometry(width * 1.1, width * 0.7),
    new MeshBasicMaterial({
      map: glowTexture(),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
      side: DoubleSide,
      color: new Color(1.6, 1.0, 0.6),
    }),
  );
  fire.material.userData.glow = true;
  fire.position.set(x, -3, z - 1);
  g.add(fire);
  const core = new Mesh(
    new SphereGeometry(1, 10, 6),
    new MeshBasicMaterial({ color: new Color(3.2, 1.6, 0.6), fog: false }),
  );
  core.material.userData.glow = true;
  core.scale.set(width * 0.16, width * 0.07, 1);
  core.position.set(x, -4, z - 1.5);
  g.add(core);
  return g;
}

/**
 * The Meridian: a long brutalist ark. Layered hull sections along a heavy spine, a bridge tower, hab
 * rings with lit windows, ribbed aft sections, a huge engine block with glowing nozzles, warning-orange
 * accents and running lights. Bow at +x, engines at -x. Roughly 100 units long.
 */
function buildArk(lib: MaterialLib): Group {
  const g = new Group();
  const hull = lib.plate('ark_hull', {
    base: 0x6a7280,
    bare: 0xaab0b8,
    wear: 0.5,
    grime: 0.5,
    seed: 61,
    rough: 0.8,
  });
  const hullDark = lib.plate('ark_hull_dark', {
    base: 0x3c424c,
    bare: 0x7a828c,
    wear: 0.5,
    grime: 0.5,
    seed: 63,
    rough: 0.8,
  });
  const orange = lib.plate('ark_orange', {
    base: 0xc8601c,
    wear: 0.5,
    grime: 0.5,
    seed: 65,
    rough: 0.8,
  });
  const win = lib.glow('ark_win', 0xffc88a, 2.2);
  const red = lib.glow('ark_red', 0xff3030, 3.4);
  const green = lib.glow('ark_green', 0x40ff80, 3.0);
  const white = lib.glow('ark_white', 0xffffff, 4);
  const engine = lib.glow('ark_engine', 0xbfe4ff, 4.2);
  // Spine.
  g.add(at(box(92, 2.6, 2.6, 0.5, hullDark, 3), 0, 0, 0));
  // Layered hull sections, staggered in size so the silhouette steps like poured concrete.
  const sections: [number, number, number, number, number, number][] = [
    // x, length, height, depth, y offset, material (0 hull, 1 dark)
    [34, 14, 5.2, 7.5, 0.4, 0],
    [20, 18, 7.4, 9.5, 0.0, 1],
    [4, 16, 6.2, 8.2, 0.9, 0],
    [-10, 18, 8.8, 10.5, 0.0, 1],
    [-24, 14, 6.8, 8.8, 0.6, 0],
  ];
  sections.forEach(([x, l, hgt, d, y, m], i) => {
    g.add(at(box(l, hgt, d, 0.8, m ? hullDark : hull, 3), x, y, 0));
    // A stepped cap plate on each section and a warning-orange stripe band.
    g.add(
      at(box(l * 0.8, 0.8, d * 0.82, 0.3, i % 2 ? hull : hullDark, 2), x, y + hgt / 2 + 0.4, 0),
    );
    g.add(at(box(l * 0.9, 0.5, d + 0.2, 0.15, orange, 2), x, y - hgt * 0.18, 0));
    // Window strips along both flanks.
    for (let k = 0; k < Math.floor(l / 2.2); k++)
      for (const side of [-1, 1])
        g.add(
          at(
            box(0.9, 0.22, 0.1, 0.04, win),
            x - l / 2 + 1.2 + k * 2.2,
            y + hgt * 0.1,
            (d / 2 + 0.05) * side,
          ),
        );
  });
  // Bow: a tapered prow with a sensor spike.
  const prow = lathe(
    [
      [0, 0],
      [4.2, 0],
      [3.4, 6],
      [1.6, 12],
      [0.3, 18],
      [0, 19],
    ],
    hull,
    4,
  );
  prow.rotation.z = -Math.PI / 2;
  prow.position.set(41, 0.3, 0);
  g.add(prow);
  // Bridge tower on top of the forward section, with a lit command deck.
  g.add(at(box(6, 6, 5, 0.6, hullDark, 3), 24, 8, 0));
  g.add(at(box(7.4, 1.2, 6.2, 0.3, hull, 2), 24, 11.4, 0));
  for (let k = 0; k < 4; k++) g.add(at(box(1.2, 0.5, 0.1, 0.05, win), 22.6 + k * 1.4, 8.4, 2.55));
  g.add(at(cyl(0.12, 0.12, 6, hullDark, 6), 23, 15, 0));
  // Hab rings: wide torus rings around the middle sections, studded with lit portholes.
  for (const x of [16, 2, -14]) {
    const ring = new Mesh(new TorusGeometry(8.2, 0.9, 4, 12), hull);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(x, 0, 0);
    ring.castShadow = true;
    g.add(ring);
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      g.add(at(box(0.5, 0.35, 0.5, 0.08, win), x, Math.sin(a) * 8.2, Math.cos(a) * 8.2));
    }
    // Struts joining the ring to the hull.
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      const strut = box(1.0, 1.0, 6.4, 0.2, hullDark, 2);
      strut.position.set(x, Math.sin(a) * 4.6, Math.cos(a) * 4.6);
      strut.rotation.x = -a + Math.PI / 2;
      g.add(strut);
    }
  }
  // Aft ribbing: stacked thin ribs round the engine neck.
  for (let k = 0; k < 7; k++) {
    const rib = new Mesh(new TorusGeometry(5.2 - k * 0.1, 0.45, 4, 8), hullDark);
    rib.rotation.y = Math.PI / 2;
    rib.position.set(-34 - k * 1.5, 0, 0);
    g.add(rib);
  }
  // Engine block with nozzles.
  g.add(at(box(14, 12, 12, 1.2, hullDark, 3), -50, 0, 0));
  g.add(at(box(14.4, 1.4, 12.4, 0.3, orange, 2), -50, 4.4, 0));
  const nozzles: [number, number][] = [
    [0, 0],
    [0, 3.4],
    [0, -3.4],
    [3.4, 0],
    [-3.4, 0],
  ];
  for (const [y, z] of nozzles) {
    const bell = lathe(
      [
        [0.9, 0],
        [1.4, 1.2],
        [2.1, 3.2],
        [2.3, 4],
      ],
      hullDark,
      14,
    );
    bell.rotation.z = Math.PI / 2;
    bell.position.set(-57, y, z);
    g.add(bell);
    g.add(at(cyl(2.0, 1.4, 1.2, engine, 14), -58.3, y, z)).rotation.z = Math.PI / 2;
    g.add(at(sphere(2.6, engine, 1.8, 1, 1, 12), -61, y, z));
  }
  // Running lights and strobes along the hull.
  for (const [x, y, z, m] of [
    [38, 2.8, 3.7, green],
    [38, 2.8, -3.7, red],
    [20, 3.9, 4.9, red],
    [-10, 5.0, -5.4, green],
    [-24, 3.6, 4.5, white],
    [30, 5, 0, white],
    [24, 15.2, 0, red],
  ] as [number, number, number, Material][])
    g.add(at(sphere(0.35, m, 1, 1, 1, 8), x, y, z));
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
      5,
    );
    s.position.x = x;
    g.add(s);
    for (const y of [0.25, 0.5, 0.75]) {
      const ring = cyl(1, 1, 1, glow, 5);
      ring.scale.set(r * (1 - y * 0.6) * 1.06, 0.07, r * (1 - y * 0.6) * 1.06);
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
  sun.shadow.mapSize.set(1024, 1024);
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
  // A warm key from the camera side so faces and visors catch the sunset.
  const front = new DirectionalLight(0xffb878, 3.2);
  front.position.set(10, 6, -18);
  front.target.position.set(0, 1.4, 8);
  scene.add(front, front.target);
  scene.add(new HemisphereLight(0xffc9a0, 0x3a2430, 0.7));
  scene.add(new AmbientLight(0x5a5070, 0.4));

  // Ground: a ridge rising behind the squad, with plains and mesas beyond.
  const tex = groundTextures(256, 31);
  for (const t of [tex.map, tex.bump]) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(10, 10);
  }
  const terrain = new PlaneGeometry(260, 240, 64, 60);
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
      flatShading: true,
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

  // Smoke columns rising from burning wrecks on the horizon.
  const smokes: [number, number, number, number][] = portrait
    ? [
        [-34, 105, 70, 26],
        [34, 140, 90, 32],
      ]
    : [
        [-90, 120, 70, 26],
        [-30, 165, 90, 34],
        [20, 130, 60, 22],
        [92, 150, 80, 30],
      ];
  smokes.forEach(([x, z, ht, wd], i) => scene.add(buildSmoke(x, z, ht, wd, i + 2)));

  // The Meridian in the sky, bow swung toward the camera so the hull foreshortens dramatically.
  const ark = buildArk(lib);
  ark.position.set(portrait ? 10 : -22, portrait ? 84 : 70, portrait ? 170 : 175);
  ark.rotation.set(0.08, portrait ? 0.85 : 0.72, portrait ? 0.12 : 0.1);
  ark.scale.setScalar(portrait ? 1.1 : 1.9);
  scene.add(ark);
  const spires = buildSpires(lib);
  spires.position.set(portrait ? 20 : 62, -3, portrait ? 110 : 120);
  spires.scale.setScalar(portrait ? 1.2 : 1.5);
  scene.add(spires);

  // The squad.
  const classes: SoldierClass[] = ['heavy', 'rifleman', 'marksman', 'medic'];
  const squad = new Group();
  const spread = portrait ? 0.78 : 1.05;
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

  // Foreground debris: wrecked barriers and sandbags flank the squad, faceted rocks and scrap strew the ridge.
  const cover = (type: 'half', v: number, x: number, z: number, ry: number, sc = 1.7): void => {
    const c = buildCover(type, v, lib, true);
    c.position.set(x, 0.05, z);
    c.rotation.y = ry;
    c.scale.setScalar(sc);
    scene.add(c);
  };
  cover('half', 2, portrait ? -2.3 : -4.2, 8.8, 0.5);
  cover('half', 1, portrait ? 2.1 : 3.1, 9.6, -0.3);
  cover('half', 0, portrait ? 3.4 : 5.0, 12, 0.9, 2.1);
  const rm = lib.rock();
  for (let i = 0; i < 26; i++) {
    const a = Math.sin(i * 12.9898) * 43758.5453;
    const f1 = a - Math.floor(a);
    const b2 = Math.sin(i * 78.233) * 12345.6789;
    const f2 = b2 - Math.floor(b2);
    const r = rock(0.12 + f1 * 0.4, rm, i);
    r.position.set((f1 - 0.5) * 14 + 0.4, 0.04, 3.2 + f2 * 9);
    r.scale.y = 0.55;
    r.rotation.y = f2 * 6;
    scene.add(r);
  }

  // Camera: low, looking up slightly, so the squad towers against the dusk sky.
  const cam = new PerspectiveCamera(portrait ? 48 : 44, w / h, 0.1, 800);
  cam.position.set(portrait ? 0.4 : 0.9, 0.3, portrait ? -1.5 : 1.2);
  cam.lookAt(portrait ? 0.0 : 0.7, portrait ? 3.4 : 2.9, 8);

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
