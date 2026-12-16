/**
 * The Aegis answers, in 3D (M3d): drop pods coming down on a hex, the strike force on the ground, and the
 * interception card's actors (the shuttle and the Aegis orbital drones). The Aegis language is the features':
 * smooth pearl-violet shells with teal light seams, no hard edges; strikes carry hostile red (the marker
 * disc's rim, the pods' heat). The card is composed in 2D (./../../eden/aegisDecals: background, trails,
 * bolts and flashes) round a 3D render of the actors at the layout's positions, seen side-on with an
 * orthographic camera in card pixels, lit by the war table's rig (key from the upper left).
 */
import {
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  OrthographicCamera,
  Scene,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';
import { PALETTE } from '../../ui/theme';
import { CARD, MARKER, SHUTTLE, type InterceptOutcome } from '../../eden/art';
import {
  interceptLayout,
  paintCardBackground,
  paintCardOver,
  paintCardUnder,
  type CardDrone,
  type CardShuttle,
} from '../../eden/aegisDecals';
import type { Foundry } from '../foundry';
import { Parts } from '../colony/parts';
import type { EdenMats } from './mats';
import { renderModel, type ModelCtx } from './model';
import { HOSTILE, PRECURSOR } from './features';
import { EDEN_RENDER, disposeGeometry, lightScene } from './stage';
import { UTSC } from './human';

type V3 = [number, number, number];

function aegisMats(M: EdenMats) {
  return {
    pearl: M.gloss(PRECURSOR.pearl, 0.22, 0.35, 1.3),
    pearlLight: M.gloss(PRECURSOR.pearlLight, 0.2, 0.3, 1.3),
    shell: M.gloss(PRECURSOR.shell, 0.28, 0.45, 1.1),
    silver: M.gloss(PRECURSOR.silver, 0.18, 0.6, 1.4),
    teal: M.glow(PRECURSOR.teal, 3),
    red: M.glow(HOSTILE.red, 3),
    ember: M.glow(HOSTILE.ember, 2.6),
  };
}
type AegisMats = ReturnType<typeof aegisMats>;

/** A drop pod's teardrop shell (lathe), nose down at y 0, `h` tall. */
function podShell(h: number, r: number): LatheGeometry {
  const pts: Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    // Round heat shield at the bottom swelling to a shoulder, tapering to a point on top.
    const w = Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5) * (1 - Math.max(0, t - 0.45) * 1.6);
    pts.push(new Vector2(Math.max(0.0005, w * r), t * h));
  }
  return new LatheGeometry(pts, 14);
}

/** One drop pod at p, falling (heat glow and trail) or landed (split open in three petals). */
function pod(c: ModelCtx, m: AegisMats, p: V3, h: number, falling: boolean, ry = 0): void {
  const r = h * 0.34;
  if (falling) {
    c.P.b.add(m.pearl, podShell(h, r), { p });
    for (const t of [0.32, 0.55])
      c.P.b.add(m.teal, new TorusGeometry(r * (t < 0.4 ? 0.98 : 0.86), r * 0.06, 4, 16), {
        p: [p[0], p[1] + h * t, p[2]],
        r: [Math.PI / 2, 0, 0],
      });
    // The heat shield glowing red-hot and a trail of heat above.
    c.P.b.add(
      m.ember,
      new SphereGeometry(r * 0.72, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      {
        p: [p[0], p[1] + r * 0.32, p[2]],
      },
    );
    c.P.b.add(c.M.beam(0xff6a4a, 0.4), new ConeGeometry(r * 0.8, h * 1.6, 12, 1, true), {
      p: [p[0], p[1] + h * 1.5, p[2]],
    });
    return;
  }
  // Landed: a scorched base, the core with a teal heart, three petals splayed outward.
  c.P.b.add(m.shell, new CylinderGeometry(r * 0.75, r * 0.9, h * 0.22, 12), {
    p: [p[0], p[1] + h * 0.11, p[2]],
  });
  c.P.b.add(m.teal, new SphereGeometry(r * 0.38, 10, 8), { p: [p[0], p[1] + h * 0.28, p[2]] });
  const petal = new SphereGeometry(r, 10, 8, 0, Math.PI * 0.62, 0, Math.PI * 0.62);
  for (let i = 0; i < 3; i++) {
    const a = ry + (i / 3) * Math.PI * 2;
    c.P.b.add(i % 2 ? m.shell : m.pearl, petal, {
      p: [p[0] + Math.cos(a) * r * 0.5, p[1] + h * 0.12, p[2] + Math.sin(a) * r * 0.5],
      r: [0, -a + Math.PI * 0.69, -1.1],
      s: [1, 1.5, 1],
    });
  }
}

/** A small Aegis drone (in the strike force): a pearl lens with a teal eye ring and two swept fins. */
function forceDrone(c: ModelCtx, m: AegisMats, p: V3, k: number, ry: number): void {
  c.P.b.add(m.pearl, new SphereGeometry(0.05 * k, 12, 8), { p, s: [1.4, 0.7, 1.1] });
  c.P.b.add(m.shell, new SphereGeometry(0.03 * k, 10, 6), {
    p: [p[0], p[1] + 0.022 * k, p[2]],
    s: [1.5, 0.6, 1.1],
  });
  c.P.b.add(m.teal, new TorusGeometry(0.032 * k, 0.006 * k, 4, 14), {
    p: [p[0] + Math.cos(ry) * 0.05 * k, p[1], p[2] - Math.sin(ry) * 0.05 * k],
    r: [0, ry + Math.PI / 2, 0],
  });
  c.P.b.add(m.teal, new SphereGeometry(0.014 * k, 8, 6), {
    p: [p[0] + Math.cos(ry) * 0.066 * k, p[1], p[2] - Math.sin(ry) * 0.066 * k],
  });
  for (const s of [-1, 1])
    c.P.b.add(m.silver, new ConeGeometry(0.012 * k, 0.09 * k, 4), {
      p: [p[0] - Math.cos(ry) * 0.04 * k, p[1] + 0.03 * k, p[2] + s * 0.03 * k],
      r: [s * 0.5, ry, 0.9],
    });
}

// --- board pieces -------------------------------------------------------------------------------------------
/** SHUTTLE. Three drop pods coming down, red-hot, trailing heat. */
function inbound(c: ModelCtx): void {
  const m = aegisMats(c.M);
  pod(c, m, [0.02, 0.36, 0.04], 0.28, true);
  pod(c, m, [-0.2, 0.6, -0.08], 0.22, true);
  pod(c, m, [0.2, 0.68, -0.12], 0.2, true);
  c.points.push({ color: HOSTILE.red, intensity: 0.6, pos: [0, 0.2, 0.3] });
  c.points.push({ color: PRECURSOR.teal, intensity: 0.4, pos: [0, 0.6, 0.3] });
}

/** MARKER. The strike force landed: a red-rimmed holo disc, two opened pods and three hovering drones. */
function force(c: ModelCtx): void {
  const m = aegisMats(c.M);
  const red = PALETTE.vael;
  c.P.b.add(
    c.M.solid(0x1d1622, { rough: 0.5, metal: 0.5 }),
    new CylinderGeometry(0.3, 0.31, 0.03, 28),
    { p: [0, 0.015, 0] },
  );
  c.P.b.add(c.M.glow(red, 2.4), new TorusGeometry(0.3, 0.011, 4, 36), {
    p: [0, 0.03, 0],
    r: [Math.PI / 2, 0, 0],
  });
  // Six short ticks round the rim: a hostile reticle, not the squad's plain ring.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    c.P.box(c.M.glow(red, 1.6), Math.cos(a) * 0.24, 0.03, Math.sin(a) * 0.24, 0.05, 0.004, 0.012, {
      ry: -a,
    });
  }
  pod(c, m, [-0.1, 0.03, -0.06], 0.22, false, 0.3);
  pod(c, m, [0.12, 0.03, 0.06], 0.18, false, 1.2);
  forceDrone(c, m, [-0.12, 0.34, 0.12], 1.4, -0.6);
  forceDrone(c, m, [0.14, 0.42, -0.1], 1.3, 0.4);
  forceDrone(c, m, [0.02, 0.56, 0.0], 1.5, 0);
  c.points.push({ color: 0xfff2e0, intensity: 0.5, pos: [0, 0.4, 0.45] });
  c.points.push({ color: red, intensity: 0.3, pos: [0, 0.15, 0.3] });
}

export function bakeAegisInbound(f: Foundry, M: EdenMats, scale: number): HTMLCanvasElement {
  return renderModel(f, M, SHUTTLE, scale, inbound, {
    seed: 41,
    blob: [0.46, 0.34],
    catcher: false,
    size: 1.35,
  });
}

export function bakeAegisForce(f: Foundry, M: EdenMats, scale: number): HTMLCanvasElement {
  return renderModel(f, M, MARKER, scale, force, {
    seed: 43,
    blob: [0.62, 0.5],
    catcher: false,
    size: 1.15,
  });
}

// --- the interception card ----------------------------------------------------------------------------------
/** Side profile of the shuttle's hull (x along the length, nose +x), whole or one half of a broken hull. */
function hullShape(part: 'whole' | 'front' | 'rear'): Shape {
  const pts: [number, number][] =
    part === 'whole'
      ? [
          [-0.2, 0],
          [0.12, 0],
          [0.22, 0.03],
          [0.2, 0.06],
          [0.08, 0.09],
          [-0.16, 0.09],
          [-0.22, 0.06],
        ]
      : part === 'front'
        ? [
            [0.0, 0],
            [0.12, 0],
            [0.22, 0.03],
            [0.2, 0.06],
            [0.08, 0.09],
            [0.02, 0.09],
            [-0.02, 0.055],
            [0.015, 0.03],
          ]
        : [
            [-0.2, 0],
            [-0.015, 0],
            [-0.035, 0.035],
            [0.0, 0.06],
            [-0.02, 0.09],
            [-0.16, 0.09],
            [-0.22, 0.06],
          ];
  const s = new Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}

/** The shuttle in flight, local: nose +x, up +y, width z, centred on its hull. */
function cardShuttle(M: EdenMats, part: 'whole' | 'front' | 'rear', damaged: boolean): Group {
  const P = new Parts();
  const panel = M.textured('panel', UTSC.panel, 0.25, { rough: 0.6, metal: 0.4 });
  const dark = M.solid(0x2a3038, { rough: 0.6, metal: 0.4 });
  const scorch = M.solid(0x1a1614, { rough: 0.9 });
  const hull = new ExtrudeGeometry(hullShape(part), {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 3,
  });
  hull.translate(0, -0.045, -0.06);
  hull.scale(1, 1, 0.8);
  P.b.add(panel, hull);
  const front = part !== 'rear';
  const rear = part !== 'front';
  if (front) {
    P.b.add(M.glass(0x2a3a48, 0.8), new SphereGeometry(0.05, 12, 8), {
      p: [0.13, 0.02, 0],
      s: [1.4, 0.6, 1],
    });
    P.box(M.solid(UTSC.orange, { rough: 0.6 }), 0.04, 0.046, 0, 0.14, 0.006, 0.02);
    P.b.add(M.glow(0x6aff9a, 2.5), new SphereGeometry(0.008, 6, 4), { p: [0.2, -0.005, 0.07] });
  }
  if (rear) {
    // Wings and the engine pods along the hull, nozzles aft.
    P.box(M.solid(0x434c57, { rough: 0.6, metal: 0.4 }), -0.07, -0.02, 0, 0.16, 0.014, 0.4);
    for (const z of [-0.17, 0.17]) {
      P.b.add(dark, new CylinderGeometry(0.034, 0.04, 0.12, 12), {
        p: [-0.09, -0.012, z],
        r: [0, 0, Math.PI / 2],
      });
      const lit = part === 'whole' && !(damaged && z > 0);
      if (lit) {
        P.b.add(M.glow(0xbfe4ff, 3.2), new CylinderGeometry(0.03, 0.03, 0.006, 12), {
          p: [-0.152, -0.012, z],
          r: [0, 0, Math.PI / 2],
        });
      } else {
        P.b.add(M.glow(HOSTILE.ember, 2.4), new CylinderGeometry(0.024, 0.024, 0.006, 10), {
          p: [-0.152, -0.012, z],
          r: [0, 0, Math.PI / 2],
        });
      }
    }
    P.b.add(M.glow(0xff4a3a, 3), new SphereGeometry(0.008, 6, 4), { p: [-0.06, -0.012, -0.2] });
  }
  if (damaged) {
    // Scorched plating and a glowing tear on the near side.
    P.box(scorch, -0.04, -0.03, 0.065, 0.1, 0.06, 0.006, { r: 0.002 });
    P.box(M.glow(HOSTILE.ember, 2.6), -0.04, 0.0, 0.07, 0.05, 0.006, 0.004, { rz: 0.4 });
  }
  if (part !== 'whole') {
    // The broken edge: scorched and hot.
    const x = part === 'front' ? 0.0 : -0.015;
    P.box(scorch, x, -0.045, 0, 0.02, 0.09, 0.13, { r: 0.002 });
    P.b.add(M.glow(HOSTILE.ember, 3), new SphereGeometry(0.03, 8, 6), {
      p: [x, 0, 0],
      s: [0.5, 1, 1.6],
    });
  }
  return P.build(false);
}

/** An Aegis orbital drone, local: nose +x. A pearl lens, a teal eye in a silver ring, two swept blade fins. */
function cardDrone(M: EdenMats): Group {
  const P = new Parts();
  const m = aegisMats(M);
  P.b.add(m.pearl, new SphereGeometry(0.1, 16, 10), { s: [1.5, 0.55, 1] });
  P.b.add(m.shell, new SphereGeometry(0.06, 12, 8), { p: [-0.04, 0.035, 0], s: [1.6, 0.6, 1] });
  P.b.add(m.silver, new TorusGeometry(0.05, 0.012, 6, 18), {
    p: [0.13, 0, 0],
    r: [0, Math.PI / 2, 0],
  });
  P.b.add(m.teal, new SphereGeometry(0.035, 10, 8), { p: [0.14, 0, 0] });
  for (const t of [-0.04, 0.03])
    P.b.add(m.teal, new TorusGeometry(0.1 * (1 - Math.abs(t) * 2), 0.004, 4, 20, Math.PI), {
      p: [t, 0, 0],
      r: [0, Math.PI / 2, Math.PI / 2],
      s: [1, 0.55, 1],
    });
  const fin = new Shape();
  fin.moveTo(0, 0);
  fin.quadraticCurveTo(-0.08, 0.04, -0.2, 0.12);
  fin.quadraticCurveTo(-0.1, 0.02, -0.06, -0.01);
  fin.closePath();
  const finGeo = new ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: false, curveSegments: 6 });
  finGeo.translate(0, 0, -0.006);
  for (const s of [-1, 1])
    P.b.add(m.pearlLight, finGeo, { p: [-0.02, 0.01, s * 0.06], r: [s * 0.5, 0, 0] });
  return P.build(false);
}

/** Card px to the card scene's world (x right, y up, origin at the card centre). */
const toWorld = (x: number, y: number): V3 => [x - CARD.anchor.x, CARD.anchor.y - y, 0];

function placeShuttle(scene: Scene, M: EdenMats, sh: CardShuttle): void {
  const k = sh.len / 0.46;
  const parts: [part: 'whole' | 'front' | 'rear', dx: number, dy: number, twist: number][] =
    sh.state === 'broken'
      ? [
          ['rear', -12, -6, -0.55],
          ['front', 12, 6, 0.35],
        ]
      : [['whole', 0, 0, 0]];
  for (const [part, dx, dy, twist] of parts) {
    const g = cardShuttle(M, part, sh.state === 'damaged');
    g.scale.setScalar(k);
    g.position.set(...toWorld(sh.x + dx, sh.y + dy));
    // Roll the top towards the camera, then pitch to the heading on screen (y down: negative).
    g.rotation.set(
      part === 'rear' ? 1.0 : 0.5,
      part === 'front' ? 0.3 : 0,
      -(sh.heading + twist),
      'ZYX',
    );
    scene.add(g);
  }
}

function placeDrone(scene: Scene, M: EdenMats, d: CardDrone): void {
  const g = cardDrone(M);
  g.scale.setScalar(d.size / 0.3);
  g.position.set(...toWorld(d.x, d.y));
  g.position.z = 40;
  g.rotation.set(0.45, 0, -d.heading, 'ZYX');
  scene.add(g);
}

/** CARD. The interception outcome: painted background and effects round the 3D shuttle and drones. */
export function bakeInterceptCard(
  f: Foundry,
  M: EdenMats,
  outcome: InterceptOutcome,
  scale: number,
): HTMLCanvasElement {
  const L = interceptLayout(outcome);
  const scene = new Scene();
  for (const d of L.drones) placeDrone(scene, M, d);
  placeShuttle(scene, M, L.shuttle);
  const rig = lightScene(scene, { extent: 200 });
  const cam = new OrthographicCamera(
    -CARD.anchor.x,
    CARD.w - CARD.anchor.x,
    CARD.anchor.y,
    -(CARD.h - CARD.anchor.y),
    1,
    4000,
  );
  cam.position.set(0, 0, 2000);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const actors = f.render(scene, cam, {
    ...EDEN_RENDER,
    width: Math.round(CARD.w * scale),
    height: Math.round(CARD.h * scale),
    shadows: false,
  });
  rig.dispose();
  disposeGeometry(scene);
  const out = document.createElement('canvas');
  out.width = actors.width;
  out.height = actors.height;
  const g = out.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  paintCardBackground(g, scale, outcome);
  paintCardUnder(g, scale, outcome);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(actors, 0, 0);
  paintCardOver(g, scale, outcome);
  return out;
}
