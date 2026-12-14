/** Shared staging for Eden's models: a shadow catcher and contact blob on the hex, the rig and the render. */
import { CircleGeometry, Mesh, PlaneGeometry, Scene } from 'three';
import type { Frame } from '../../eden/art';
import type { Foundry } from '../foundry';
import { mulberry32 } from '../kit/noise';
import { Parts } from '../colony/parts';
import type { EdenMats } from './mats';
import { PR, disposeGeometry, lightScene, renderFrame, type Rig } from './stage';

export interface ModelCtx {
  P: Parts;
  M: EdenMats;
  /** Glowing parts with a point light each (two at most are lit). */
  points: NonNullable<Rig['points']>;
  rnd: () => number;
}

export function renderModel(
  f: Foundry,
  M: EdenMats,
  frame: Frame,
  scale: number,
  build: (c: ModelCtx) => void,
  o: {
    blob?: [number, number];
    blobZ?: number;
    seed?: number;
    key?: number;
    catcher?: boolean;
    size?: number;
  } = {},
): HTMLCanvasElement {
  const scene = new Scene();
  const catcher = new Mesh(new CircleGeometry(PR * 1.1, 24), M.shadowCatcher(0.45));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = 0.001;
  catcher.receiveShadow = true;
  if (o.catcher !== false) scene.add(catcher);
  const [bw, bd] = o.blob ?? [0.9, 0.7];
  const blob = new Mesh(new PlaneGeometry(bw * (o.size ?? 1), bd * (o.size ?? 1)), M.blob(0.5));
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(0.03, 0.002, o.blobZ ?? 0.02);
  scene.add(blob);
  const rnd = mulberry32(o.seed ?? 1);
  const ctx: ModelCtx = { P: new Parts(), M, points: [], rnd };
  build(ctx);
  const group = ctx.P.build();
  group.scale.setScalar(o.size ?? 1);
  scene.add(group);
  for (const p of ctx.points)
    p.pos = [p.pos[0] * (o.size ?? 1), p.pos[1] * (o.size ?? 1), p.pos[2] * (o.size ?? 1)];
  const rig = lightScene(scene, { extent: 1.3, points: ctx.points, key: o.key });
  const out = renderFrame(f, scene, frame, scale);
  rig.dispose();
  disposeGeometry(scene);
  return out;
}
