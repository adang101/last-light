/**
 * Tray icons: Rations (green ration pack), Alloys (grey ingot), Data (cyan chip), Cryo (pale blue vial); and the stock
 * icons (M4a), the same objects plus Precursor salvage (a pearl shell fragment with a teal seam on a steel clamp) at
 * the top bar's and the inline size.
 */
import { IcosahedronGeometry, Scene } from 'three';
import type { ResourceId, StockId } from '../../../shared/colony/types';
import type { Foundry } from '../foundry';
import { extrude } from '../kit/builder';
import type { Mats } from './mats';
import { Parts } from './parts';
import { U, disposeGeometry, lightScene, renderView } from './stage';

/** Layout size (px at zoom 1) of a tray icon texture. */
export const TRAY_ICON = 40;

function build(M: Mats, P: Parts, res: StockId): void {
  if (res === 'salvage') {
    // A steel clamp holding a curved, faceted fragment of an Aegis shell (pearl-violet), its seam lit teal.
    const shell = M.solid(0xbcaad8, { metal: 0.5, rough: 0.25, env: 1.2 });
    P.box(M.solid(0x3a424c, { metal: 0.6, rough: 0.45 }), 0, 0.0, 0, 0.66, 0.1, 0.32, {
      r: 0.03,
      ry: -0.3,
    });
    P.b.add(shell, new IcosahedronGeometry(0.34, 0), {
      p: [0, 0.4, 0],
      s: [1.05, 0.8, 0.45],
      r: [0.3, 0.5, 0.5],
    });
    P.box(M.glow(0x2fe0cc, 4.0), 0.0, 0.42, 0.2, 0.52, 0.05, 0.04, { rz: 0.45, r: 0 });
    P.blob(M.glow(0x9ff4ea, 3.0), 0.0, 0.42, 0.21, 0.05, 1, 0);
    for (const x of [-0.27, 0.27])
      P.box(M.solid(0x2a3038, { metal: 0.6 }), x, 0.08, 0.02, 0.08, 0.26, 0.34, {
        ry: -0.3,
        r: 0.01,
      });
    return;
  }
  if (res === 'rations') {
    const pack = M.solid(0x2f9a46, { rough: 0.6, env: 0.4 });
    P.box(pack, 0, 0.06, 0, 0.62, 0.7, 0.24, { r: 0.05, ry: -0.25 });
    P.box(M.solid(0x1f7a35), 0, 0.06, 0, 0.64, 0.07, 0.26, { r: 0.02, ry: -0.25 });
    P.box(M.solid(0x1f7a35), 0, 0.69, 0, 0.64, 0.07, 0.26, { r: 0.02, ry: -0.25 });
    P.box(M.solid(0xf3efd8, { rough: 0.5 }), 0, 0.28, 0.14, 0.44, 0.26, 0.03, { ry: -0.25 });
    P.box(M.solid(0x2f9a46), 0, 0.33, 0.16, 0.12, 0.14, 0.02, { ry: -0.25, rz: 0.8 });
  } else if (res === 'alloys') {
    const metal = M.solid(0x8896a6, { rough: 0.42, metal: 0.8, env: 0.9 });
    const ingot = (x: number, y: number, z: number, ry: number) =>
      P.b.add(
        metal,
        extrude(
          [
            [-0.38, 0],
            [0.38, 0],
            [0.26, 0.26],
            [-0.26, 0.26],
          ],
          0.34,
          0.025,
        ),
        { p: [x, y, z], r: [0, ry, 0] },
      );
    ingot(-0.05, 0.04, -0.1, 0.3);
    ingot(0.0, 0.3, -0.08, 0.3);
    P.box(M.solid(0xaab6c4, { metal: 0.8, rough: 0.35 }), 0.0, 0.56, 0.02, 0.4, 0.02, 0.2, {
      ry: 0.3,
    });
  } else if (res === 'data') {
    const base = M.solid(0x1c2a36, { rough: 0.4, metal: 0.4 });
    P.box(base, 0, 0.18, 0, 0.8, 0.12, 0.8, { r: 0.03, ry: 0.5 });
    const c = Math.cos(0.5);
    const sn = Math.sin(0.5);
    for (let k = 0; k < 5; k++) {
      const lx = -0.28 + k * 0.14;
      for (const lz of [0.43, -0.43])
        P.box(
          M.solid(0xe0b45a, { metal: 0.8, rough: 0.3 }),
          lx * c + lz * sn,
          0.18,
          -lx * sn + lz * c,
          0.07,
          0.06,
          0.1,
          { ry: 0.5 },
        );
    }
    P.box(M.glow(0x3fe0ff, 2.6), 0, 0.3, 0, 0.5, 0.04, 0.5, { ry: 0.5 });
    P.box(M.solid(0x10202c), 0, 0.33, 0, 0.2, 0.03, 0.2, { ry: 0.5 });
    P.box(M.glow(0xd8fbff, 3.0), 0, 0.36, 0, 0.09, 0.02, 0.09, { ry: 0.5 });
  } else {
    P.tube(M.glass(0xcfeaff, 0.35), 0, 0.05, 0, 0.2, 0.62, 10);
    P.tube(M.glow(0x6fb8f0, 1.3), 0, 0.08, 0, 0.15, 0.44, 8);
    P.tube(M.glow(0xcfeaff, 1.6), 0, 0.5, 0, 0.152, 0.03, 8);
    P.tube(M.solid(0x2c3a48, { metal: 0.7, rough: 0.4 }), 0, 0.66, 0, 0.17, 0.12, 8);
    P.tube(M.solid(0x2c3a48, { metal: 0.7 }), 0, 0.7, 0, 0.1, 0.1, 8);
    P.blob(M.glow(0xeaf8ff, 3), 0.05, 0.3, 0.1, 0.04, 1, 0);
  }
}

/** Soft dark outline so a small icon separates from any room. */
export function outlined(src: HTMLCanvasElement, r: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const g = out.getContext('2d') as CanvasRenderingContext2D;
  const tint = document.createElement('canvas');
  tint.width = src.width;
  tint.height = src.height;
  const t = tint.getContext('2d') as CanvasRenderingContext2D;
  t.drawImage(src, 0, 0);
  t.globalCompositeOperation = 'source-in';
  t.fillStyle = '#10141a';
  t.fillRect(0, 0, tint.width, tint.height);
  g.globalAlpha = 0.9;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    g.drawImage(tint, Math.cos(a) * r, Math.sin(a) * r);
  }
  g.globalAlpha = 1;
  g.drawImage(src, 0, 0);
  return out;
}

export function bakeTrayIcon(
  f: Foundry,
  M: Mats,
  res: ResourceId,
  scale: number,
): HTMLCanvasElement {
  return bakeStockIcon(f, M, res, TRAY_ICON, scale);
}

/** A stock icon `px` nominal px square: the tray icon's framing, rendered at that size. */
export function bakeStockIcon(
  f: Foundry,
  M: Mats,
  res: StockId,
  px: number,
  scale: number,
): HTMLCanvasElement {
  const k = px / TRAY_ICON;
  const scene = new Scene();
  const P = new Parts();
  build(M, P, res);
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: 0,
    cy: 0.4,
    cz: 0,
    rx: 0.8,
    ry: 0.8,
    key: 3.4,
    fill: 2.2,
    ambient: 1.4,
    shadowMap: 512,
  });
  const half = TRAY_ICON / 2 / U;
  const img = renderView(
    f,
    scene,
    { x0: -half, x1: half, y0: 0, y1: TRAY_ICON / U, shear: { x: 0.12, y: 0.22 } },
    scale * k,
    {
      ss: k < 0.6 ? 4 : 2,
      shadows: false,
      envIntensity: 0.9,
      bloom: { strength: 0.5, radius: 0.4, threshold: 0.6 },
    },
  );
  rig.dispose();
  disposeGeometry(scene);
  return outlined(img, Math.max(1, 1.1 * scale * Math.max(0.6, k)));
}
