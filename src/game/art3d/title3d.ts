/**
 * Title key art, rendered in 3D on a TRANSPARENT background (the page sky is drawn behind it): a grounded
 * scene at a colony perimeter at dusk. The squad of four stands by a sandbag emplacement with a canvas-top
 * truck behind them; utility poles and sagging cables, chain-link fence, tents, a satellite dish and a
 * container stack recede into dusty haze. The Meridian hangs far off as a small, long industrial ship and a
 * Vael spire glows teal on the horizon. The left ~40% of the frame is kept calm for the UI. The far
 * ground fades out to transparent so it melts into the sky behind it.
 * Baked once per viewport size class (see cache.viewportClass) and used as the page backdrop.
 */
import {
  AdditiveBlending,
  DoubleSide,
  AmbientLight,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  PointLight,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type Material,
} from 'three';
import type { Foundry } from './foundry';
import { fbm, groundTextures, type MaterialLib } from './materials';
import { paintSoldier, soldierHeight, type SoldierKind } from '../art2d/chibi/soldier';
import { at, box, cyl, lathe, rock, shell, sphere } from './models/prims';
import { KS, gameMats, kitDecor, kitFull, kitHalf } from './kit/gameKit';
import { decalMaterial, wornTexture } from './kit/decals';

/** The title is staged in its own larger world: kit pieces and soldiers keep the size they had before the battle world rescale. */
const TK = 0.62 / KS;

/** Canonical render size per class label (the backdrop uses object-fit: cover to fit any aspect). */
export function titleSize(cls: string): { w: number; h: number } {
  const [orient, bucket] = cls.split('-');
  const long = bucket === 'S' ? 900 : bucket === 'M' ? 1152 : 1760;
  const short = Math.round((long * 9) / 16);
  return orient === 'portrait' ? { w: short, h: long } : { w: long, h: short };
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
      const warm = Math.max(0, dx * -0.4 + 0.1) * (1 - r) * 0.5;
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
    base: 0x6c737e,
    bare: 0xbcc2ca,
    wear: 0.5,
    grime: 0.5,
    seed: 61,
    rough: 0.8,
  });
  const hullDark = lib.plate('ark_hull_dark', {
    base: 0x3a3f48,
    bare: 0x8a929c,
    wear: 0.5,
    grime: 0.5,
    seed: 63,
    rough: 0.8,
  });
  const orange = lib.plate('ark_orange', {
    base: 0xa5622f,
    wear: 0.5,
    grime: 0.5,
    seed: 65,
    rough: 0.8,
  });
  const win = lib.glow('ark_win', 0xffc88a, 2.6);
  const red = lib.glow('ark_red', 0xff3030, 5);
  const green = lib.glow('ark_green', 0x40ff80, 4.6);
  const white = lib.glow('ark_white', 0xffffff, 6);
  const engine = lib.glow('ark_engine', 0xbfe4ff, 3.6);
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

/** Chain-link mesh texture: a fine diamond lattice on transparent. */
function linkTexture(): CanvasTexture {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.strokeStyle = 'rgba(150,154,150,0.95)';
  g.lineWidth = 3;
  for (let i = -1; i <= 1; i++) {
    g.beginPath();
    g.moveTo(0, i * S);
    g.lineTo(S, i * S + S);
    g.moveTo(0, i * S + S);
    g.lineTo(S, i * S);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(S / 2, 0);
  g.lineTo(S, S / 2);
  g.lineTo(S / 2, S);
  g.lineTo(0, S / 2);
  g.closePath();
  g.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** A sagging cable between two points. */
function cable(a: Vector3, b: Vector3, sag: number, mat: Material): Mesh {
  const mid = a.clone().lerp(b, 0.5);
  mid.y -= sag;
  const curve = new CatmullRomCurve3([a, mid, b]);
  const m = new Mesh(new TubeGeometry(curve, 14, 0.018, 4, false), mat);
  m.castShadow = false;
  return m;
}

/** Wooden utility pole with two crossarms, insulators and (optionally) a pole transformer. */
function utilityPole(
  lib: MaterialLib,
  h: number,
  transformer = false,
): { g: Group; tips: Vector3[] } {
  const g = new Group();
  const wood = lib.wood(0x4f3d2b, 13);
  g.add(at(cyl(0.1, 0.14, h, wood, 8), 0, h / 2, 0));
  const tips: Vector3[] = [];
  for (const [dy, w] of [
    [0.35, 2.0],
    [1.15, 1.4],
  ] as const) {
    g.add(at(box(w, 0.12, 0.12, 0.01, wood), 0, h - dy, 0));
    for (const sx of [-1, -0.35, 0.35, 1]) {
      if (w < 1.5 && Math.abs(sx) < 0.5) continue;
      const x = (sx * w) / 2 - sx * 0.08;
      g.add(
        at(cyl(0.035, 0.05, 0.14, lib.solid(0x8a8c88, { rough: 0.5 }), 6), x, h - dy + 0.12, 0),
      );
      tips.push(new Vector3(x, h - dy + 0.2, 0));
    }
  }
  g.add(at(box(0.05, 0.9, 0.05, 0.005, lib.steel()), 0.2, h - 1.2, 0.13).rotateZ(0.0)); // brace
  if (transformer) {
    g.add(
      at(
        cyl(0.24, 0.24, 0.55, lib.paint(0x6b7068, { seed: 9, streaks: 2 }), 8),
        0.0,
        h - 1.9,
        0.38,
      ),
    );
    g.add(at(cyl(0.05, 0.05, 0.1, lib.blackMetal(), 6), 0.0, h - 1.55, 0.38));
  }
  return { g, tips };
}

/** A chain-link fence run with posts, a top rail and mesh. */
function fence(lib: MaterialLib, len: number, h: number, link: CanvasTexture): Group {
  const g = new Group();
  const steel = lib.solid(0x7a7f7c, { rough: 0.5, metal: 0.7, env: 0.8 });
  const n = Math.max(2, Math.round(len / 2.4));
  for (let i = 0; i <= n; i++)
    g.add(at(cyl(0.045, 0.045, h + 0.1, steel, 6), (i / n - 0.5) * len, h / 2, 0));
  g.add(at(box(len, 0.05, 0.05, 0.005, steel), 0, h, 0));
  g.add(at(box(len, 0.04, 0.04, 0.005, steel), 0, 0.12, 0));
  link.repeat.set(len * 1.6, h * 1.6);
  const mesh = new Mesh(
    new PlaneGeometry(len, h * 0.92),
    new MeshStandardMaterial({
      map: link,
      transparent: true,
      alphaTest: 0.35,
      side: DoubleSide,
      roughness: 0.6,
      metalness: 0.6,
    }),
  );
  mesh.position.y = h * 0.5 + 0.04;
  g.add(mesh);
  return g;
}

/** A canvas tent: gable cloth over a ridge pole, door flap and guy lines on stakes. */
function tent(lib: MaterialLib, color: number): Group {
  const g = new Group();
  const cloth = lib.cloth(`tent${color.toString(16)}`, color, 33);
  const W = 3.2;
  const L = 4.4;
  const Hh = 2.2;
  const sideL = new Mesh(new PlaneGeometry(L, Math.hypot(W / 2, Hh)), cloth);
  const ang = Math.atan2(Hh, W / 2);
  sideL.rotation.set(0, Math.PI / 2, 0);
  const left = new Group();
  left.add(sideL);
  sideL.position.set(0, Math.hypot(W / 2, Hh) / 2, 0);
  sideL.rotation.set(0, Math.PI / 2, 0);
  const wrapL = new Group();
  wrapL.add(left);
  wrapL.rotation.z = -ang + Math.PI / 2;
  wrapL.position.set(-W / 2, 0, 0);
  const wrapR = new Group();
  const sideR = sideL.clone();
  wrapR.add(sideR);
  wrapR.rotation.z = ang - Math.PI / 2;
  wrapR.position.set(W / 2, 0, 0);
  g.add(wrapL, wrapR);
  // Gable end walls (triangles) in a slightly darker cloth.
  const end = lib.cloth(
    `tentend${color.toString(16)}`,
    (Math.round(((color >> 16) & 255) * 0.86) << 16) |
      (Math.round(((color >> 8) & 255) * 0.86) << 8) |
      Math.round((color & 255) * 0.86),
    35,
  );
  for (const sz of [-1, 1]) {
    const tri = new Mesh(new PlaneGeometry(W, Hh), end);
    tri.position.set(0, Hh / 2, (sz * L) / 2);
    tri.scale.set(1, 1, 1);
    g.add(tri);
  }
  g.add(at(cyl(0.05, 0.05, L + 0.6, lib.wood(0x5a4630, 8), 6), 0, Hh, 0).rotateX(Math.PI / 2));
  return g;
}

/** A satellite dish on a mast: faceted offset dish, feed arm and a concrete base. */
function dish(lib: MaterialLib): Group {
  const g = new Group();
  const white = lib.paint(0xc9c6b8, { seed: 41, streaks: 3, wear: 0.7 });
  g.add(at(box(1.1, 0.35, 1.1, 0.04, lib.concrete()), 0, 0.17, 0));
  g.add(at(cyl(0.11, 0.14, 3.4, lib.paint(0x6c7068, { seed: 5 }), 8), 0, 1.9, 0));
  const bowl = shell(1.35, white, { thetaLen: 0.62, sx: 1, sy: 0.55, sz: 1 });
  bowl.rotation.set(-2.1, 0.5, 0);
  bowl.position.set(0, 3.7, 0.0);
  g.add(bowl);
  const arm = at(cyl(0.025, 0.025, 1.25, lib.blackMetal(), 5), 0, 3.95, 0.5);
  arm.rotation.set(-0.35, 0.5, 0);
  g.add(arm);
  g.add(at(box(0.12, 0.12, 0.2, 0.02, lib.blackMetal()), 0.3, 4.4, 0.94));
  g.add(at(box(0.5, 0.4, 0.3, 0.03, lib.paint(0x555b4a, { seed: 3 })), 0.0, 0.5, 0.8)); // equipment box
  return g;
}

/**
 * The squad of the title: four chibi soldiers (the 2D art of the battle board) drawn over the baked 3D scene,
 * large and crisp, standing in front of the sandbag emplacement and turned three-quarter to the camera.
 */
function compositeSquad(art: HTMLCanvasElement, portrait: boolean): void {
  const g = art.getContext('2d');
  if (!g) return;
  const w = art.width;
  const h = art.height;
  const lineup: Array<{
    k: SoldierKind;
    x: number;
    dy: number;
    aim?: boolean;
    flip?: boolean;
    s: number;
  }> = portrait
    ? [
        { k: 'heavy', x: 0.2, dy: 0.01, s: 1.04 },
        { k: 'rifleman', x: 0.4, dy: -0.01, s: 1 },
        { k: 'marksman', x: 0.6, dy: 0.01, s: 1 },
        { k: 'medic', x: 0.8, dy: -0.01, flip: true, s: 1 },
      ]
    : [
        { k: 'heavy', x: 0.5, dy: 0.02, s: 1.06 },
        { k: 'rifleman', x: 0.615, dy: -0.01, s: 1 },
        { k: 'marksman', x: 0.725, dy: 0.02, s: 1 },
        { k: 'medic', x: 0.83, dy: -0.01, flip: true, s: 1 },
      ];
  const feet = portrait ? 0.9 : 0.84;
  const tall = portrait ? 0.2 : 0.36;
  for (const e of lineup) {
    const k = ((h * tall) / soldierHeight(e.k)) * e.s;
    g.save();
    g.translate(w * e.x, h * (feet + e.dy));
    if (e.flip) g.scale(-1, 1);
    paintSoldier(g, e.k, e.aim ? 'aim' : 'idle', 'front3q', 0, 0, k);
    g.restore();
  }
}

export function bakeTitle(f: Foundry, lib: MaterialLib, cls: string): HTMLCanvasElement {
  const { w, h } = titleSize(cls);
  const portrait = h > w;
  const scene = new Scene();
  const haze = new Color(0xa8998a);
  scene.fog = new Fog(haze, 90, 1500);
  // Stage coordinates: u = screen right, d = depth away from the camera. World x = -u.
  const X = (u: number) => -u;
  const P = (o: { position: Vector3 }, u: number, y: number, d: number) =>
    o.position.set(X(u), y, d);

  // Light: low sun from the left (warm, near white balance), cool sky fill, a faint rim from behind.
  const sun = new DirectionalLight(0xffdcb4, 5.2);
  sun.position.set(X(-13), 8.5, -4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  const sc = sun.shadow.camera;
  sc.left = -16;
  sc.right = 16;
  sc.top = 12;
  sc.bottom = -12;
  sc.near = 1;
  sc.far = 90;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  sun.target.position.set(X(4), 1, 9);
  scene.add(sun, sun.target);
  const fill = new DirectionalLight(0xa9bddb, 1.5);
  fill.position.set(X(10), 6, -6);
  scene.add(fill);
  const rimL = new DirectionalLight(0xe6eefa, 2.2);
  rimL.position.set(X(8), 5, 30);
  scene.add(rimL);
  scene.add(new HemisphereLight(0xbdcbe0, 0x7d6a56, 0.65));
  scene.add(new AmbientLight(0x8c8c88, 0.2));

  // Ground: dusty rust-tan earth with low ridges; fades to transparent with distance.
  const tex = groundTextures(256, 31);
  for (const t of [tex.map, tex.bump]) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(26, 26);
  }
  const terrain = new PlaneGeometry(520, 520, 90, 90);
  terrain.rotateX(-Math.PI / 2);
  const pos = terrain.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + 240; // world z: -20..500
    const near = Math.max(0, 1 - Math.abs(z - 9) / 22);
    let y = (fbm((x + 260) / 520, z / 520, 6, 4, 3) - 0.45) * 5.5;
    y *= 1 - near * 0.9; // flat shelf where the squad stands
    pos.setY(i, y);
  }
  terrain.computeVertexNormals();
  const groundMat = new MeshStandardMaterial({
    map: tex.map,
    bumpMap: tex.bump,
    bumpScale: 1.5,
    roughness: 1,
    metalness: 0,
    color: new Color(0xb8b0a0),
    flatShading: true,
    transparent: true,
  });
  groundMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        float fa = smoothstep(60.0, 520.0, vFogDepth);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fa * 0.7);
        gl_FragColor.a *= 1.0 - smoothstep(210.0, 540.0, vFogDepth);
      #endif`,
    );
  };
  groundMat.customProgramCacheKey = () => 'titleground';
  const ground = new Mesh(terrain, groundMat);
  ground.position.set(0, 0, -240);
  ground.receiveShadow = true;
  scene.add(ground);

  // Smoke columns from burning wrecks far away.
  const smokes: [number, number, number, number][] = portrait
    ? [[-40, 170, 50, 16]]
    : [[-80, 250, 60, 18]];
  smokes.forEach(([x, z, ht, wd], i) => scene.add(buildSmoke(x, z, ht, wd, i + 2)));

  // The Meridian: a small, long industrial ship far off and high, bow turned slightly toward us.
  const ark = buildArk(lib);
  const ad = 520;
  ark.position.set(X(portrait ? 40 : 96), portrait ? 160 : 150, ad);
  ark.rotation.set(0.04, portrait ? 0.7 : 0.3, 0.07);
  ark.scale.setScalar(portrait ? 1.6 : 1.7);
  scene.add(ark);
  // A Vael spire cluster glowing on the far horizon.
  const spires = buildSpires(lib);
  P(spires, portrait ? -14 : -34, -2, portrait ? 220 : 260);
  spires.scale.setScalar(portrait ? 1.6 : 2.0);
  scene.add(spires);

  // Colony perimeter. Utility poles recede along a diagonal with cables strung between them.
  const cableMat = lib.solid(0x1c1d1c, { rough: 0.6, dust: false });
  const link = linkTexture();
  const poleA = { u: -3, d: 14 };
  const poleB = { u: 30, d: 120 };
  const poles: { g: Group; tips: Vector3[] }[] = [];
  const PN = 7;
  for (let i = 0; i < PN; i++) {
    const t = Math.pow(i / (PN - 1), 1.35);
    const pole = utilityPole(lib, 6.6, i === 2);
    P(pole.g, poleA.u + (poleB.u - poleA.u) * t, 0, poleA.d + (poleB.d - poleA.d) * t);
    pole.g.rotation.y = -0.2 + (i % 2) * 0.06;
    pole.g.updateMatrixWorld(true);
    scene.add(pole.g);
    poles.push(pole);
  }
  for (let i = 0; i < PN - 1; i++) {
    const a = poles[i]!;
    const b = poles[i + 1]!;
    for (let k = 0; k < Math.min(a.tips.length, b.tips.length); k++) {
      const pa = a.tips[k]!.clone().applyMatrix4(a.g.matrixWorld);
      const pb = b.tips[k]!.clone().applyMatrix4(b.g.matrixWorld);
      scene.add(cable(pa, pb, pa.distanceTo(pb) * 0.035, cableMat));
    }
  }
  // Perimeter fence running across the middle distance, with a gap for a gate.
  const f1 = fence(lib, 26, 2.2, link);
  P(f1, -2, 0, 27);
  f1.rotation.y = -0.12;
  scene.add(f1);
  const f2 = fence(lib, 20, 2.2, link);
  P(f2, 24, 0, 33);
  f2.rotation.y = -0.12;
  scene.add(f2);
  // Tents, a prefab hut, a container stack and the dish.
  const t1 = tent(lib, 0x6a6c52);
  P(t1, 12, 0, 22);
  t1.rotation.y = 0.5;
  scene.add(t1);
  const t2 = tent(lib, 0x7a7258);
  P(t2, 19, 0, 30);
  t2.rotation.y = 0.2;
  scene.add(t2);
  // The street the squad holds: a concrete sidewalk under their feet, asphalt with lane paint behind
  // them, burning wrecks and a collapsed prefab down the road (the kit's textures, at the game's scale).
  const km = gameMats();
  const slab = (mat: Material, u0: number, u1: number, d0: number, d1: number, y: number): void => {
    const tile = (mat.userData.tile as number | undefined) ?? 4;
    const geo = new PlaneGeometry(Math.abs(u1 - u0), d1 - d0);
    geo.rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv!;
    const k = 1 / KS / tile;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * Math.abs(u1 - u0) * k, uv.getY(i) * (d1 - d0) * k);
    const m = new Mesh(geo, mat);
    m.position.set(X((u0 + u1) / 2), y, (d0 + d1) / 2);
    m.receiveShadow = true;
    scene.add(m);
  };
  const walk = portrait ? [-26, 30] : [-30, 40];
  slab(km.sidewalk, walk[0]!, walk[1]!, -8, 9.2, 0.05);
  slab(km.concrete, walk[0]!, walk[1]!, 9.2, 9.5, 0.07);
  slab(km.asphalt, -120, 140, 9.5, 17.5, 0.0);
  slab(km.sidewalk, walk[0]!, walk[1]!, 17.5, 21, 0.05);
  const paint = (mat: Material, u: number, d: number, w: number, dd: number): void => {
    const m = new Mesh(new PlaneGeometry(w, dd), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(X(u), 0.012, d);
    scene.add(m);
  };
  const worn = wornTexture();
  const yellow = decalMaterial(worn, 0xb89c4c, 0.95, 0.6);
  const white = decalMaterial(worn, 0xcdcbc0, 0.95, 0.6);
  for (let i = -20; i < 24; i++) paint(yellow, i * 1.6, 13.5, 0.7, 0.07);
  for (let i = -8; i < 30; i++) paint(white, i * 1.4 - 10, 9.9, 1.0, 0.07);
  for (const d of [-4, 0, 3, 6])
    for (let k = 0; k < 6; k++) paint(white, 20 + d * 0.6 + k * 0.0, 10 + k * 1.2, 0.5, 0.7);
  // Cracks and oil on the road; street furniture along the sidewalk edge.
  const oil = decalMaterial(wornTexture(), 0x07080a, 0.4, 0.4);
  for (let i = 0; i < 7; i++) paint(oil, -8 + i * 6.5, 11 + (i % 3) * 2.2, 1.8, 1.0);
  const furniture: [string, number, number][] = [
    ['hydrant', 7.2, 8.4],
    ['trash', -3.8, 8.6],
    ['bench', 12.5, 19.2],
    ['bollards', -9, 9.0],
    ['planter', 15, 8.4],
  ];
  furniture.forEach(([k, u, d], i) => {
    const o = kitDecor(k as never, i + 3, true);
    o.scale.setScalar(1.25 * TK);
    P(o, u, 0.05, d);
    o.rotation.y = i * 0.7;
    scene.add(o);
  });
  // Street lamps, lit: the warm pool they throw is the key detail of the dusk.
  for (const [u, d] of [
    [portrait ? -2 : -6, 17.8],
    [portrait ? 12 : 18, 17.8],
  ] as const) {
    const l = kitDecor('lamp', 9, true);
    l.scale.setScalar(1.5 * TK);
    P(l, u, 0.05, d);
    l.rotation.y = Math.PI;
    scene.add(l);
    const pl = new PointLight(0xffc27a, 90, 22, 2);
    pl.position.set(X(u) - 1.4, 7.4, d - 1.9);
    scene.add(pl);
  }
  // Colony buildings along the far side, one of them torn open and burning.
  const hutG = kitFull(1, 'other', true);
  P(hutG, portrait ? -4 : -12, 0.05, 24);
  hutG.scale.setScalar(2.6 * TK);
  hutG.rotation.y = 0.9;
  scene.add(hutG);
  const burning = kitFull(2, 'other', true);
  P(burning, portrait ? 8 : 24, 0.05, 25);
  burning.scale.setScalar(2.6 * TK);
  burning.rotation.y = -0.4;
  scene.add(burning);
  const fireGlow = new PointLight(0xff7a2a, 160, 26, 2);
  fireGlow.position.set(X(portrait ? 8 : 24), 2.2, 22);
  scene.add(fireGlow);
  scene.add(buildSmoke(X(portrait ? 8 : 24), 24.5, 38, 9, 7));
  const cont = kitFull(0, 'other', true);
  P(cont, 14.5, 0.05, 22);
  cont.scale.setScalar(2.4 * TK);
  cont.rotation.y = -0.4;
  scene.add(cont);
  const cont2 = kitFull(0, 'other', false);
  P(cont2, 17.4, 0.05, 23.5);
  cont2.scale.setScalar(2.4 * TK);
  cont2.rotation.y = -0.55;
  scene.add(cont2);
  const dishG = dish(lib);
  P(dishG, portrait ? 7 : 13, 0, 24.5);
  dishG.rotation.y = 0.5;
  scene.add(dishG);
  // Vehicles on the road behind the squad: a box truck, and a wrecked car still burning.
  const truckG = kitFull(2, 'road', true);
  P(truckG, portrait ? 4.6 : 9.2, 0, 14.8);
  truckG.scale.setScalar(2.0 * TK);
  truckG.rotation.y = 0.18;
  scene.add(truckG);
  const wreck = kitHalf(2, 'road', true);
  P(wreck, portrait ? -4 : -3.5, 0, 15.2);
  wreck.scale.setScalar(2.6 * TK);
  wreck.rotation.y = 0.6;
  scene.add(wreck);
  const carFire = new PointLight(0xff8a30, 60, 14, 2);
  carFire.position.set(X(portrait ? -4 : -3.5), 1.4, 14.4);
  scene.add(carFire);
  // Fuel drums and crates by the truck.
  const stash = kitHalf(1, 'other', true);
  P(stash, portrait ? 2.2 : 6.3, 0.05, 8.2);
  stash.scale.setScalar(1.5 * TK);
  stash.rotation.y = 0.7;
  scene.add(stash);

  // Sandbag emplacement: flank walls and a back wall around the squad, open toward the camera.
  const bagWall = (u: number, d: number, ry: number, sc = 1.5): void => {
    const c = kitHalf(0, 'other', true);
    P(c, u, 0.05, d);
    c.scale.set(sc * TK, sc * TK * 0.62, sc * TK);
    c.rotation.y = ry;
    scene.add(c);
  };
  const su = portrait ? -3.1 : 0;
  bagWall(0.55 + su, 5.6, -0.1 + Math.PI / 2); // left flank
  bagWall(0.75 + su, 7.0, -0.2 + Math.PI / 2);
  bagWall(2.5 + su, 8.0, 0.08); // back wall
  bagWall(4.1 + su, 8.2, -0.06);
  bagWall(5.5 + su, 7.4, 0.35 + Math.PI / 2);

  const rm = lib.rock();
  for (let i = 0; i < 18; i++) {
    const a = Math.sin(i * 12.9898) * 43758.5453;
    const f1 = a - Math.floor(a);
    const b2 = Math.sin(i * 78.233) * 12345.6789;
    const f2 = b2 - Math.floor(b2);
    const r = rock(0.2 + f1 * 0.5, rm, i);
    P(r, (f1 - 0.2) * 40, 0.05, 23 + f2 * 35);
    r.scale.y = 0.55;
    r.rotation.y = f2 * 6;
    scene.add(r);
  }

  // Camera: low and slightly looking up, so the squad stands against the sky; squad in the right 60%.
  const cam = new PerspectiveCamera(portrait ? 64 : 40, w / h, 0.1, 1600);
  cam.position.set(X(portrait ? 0.1 : 1.2), 0.85, -1.1);
  cam.lookAt(X(portrait ? 0.1 : 1.5), portrait ? 2.4 : 1.7, 6.0);

  const art = f.render(scene, cam, {
    width: w,
    height: h,
    ss: 1,
    bloom: { strength: 0.45, radius: 0.7, threshold: 0.5 },
    exposure: 1.05,
    grain: 0.02,
    shadows: true,
    seed: 5,
  });
  compositeSquad(art, portrait);
  return art;
}
