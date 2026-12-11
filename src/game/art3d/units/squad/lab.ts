/**
 * ?units=1 in art-lab.html: the squad beside kit cover at real in-game size (74 and 100 px per tile)
 * and enlarged. Params: kinds, poses, face (0..7 sprite facing), big=1 (3x sheet), z=std|close.
 */
import { bakeObject } from '../../board';
import { yawForGroundAngle } from '../../camera';
import { Foundry } from '../../foundry';
import { MaterialLib } from '../../materials';
import { UNIT_ANCHOR, UNIT_FRAME, UnitStage } from '../../stage';
import type { ArtKind } from '../../../art/unitArt';
import { makeSquadUnit } from './index';
import { borderAlpha } from '../labUtil';
import { triCount } from '../toy';

type Pose = 'idle' | 'aim' | 'downed';

export function squadLab(out: HTMLElement, params: URLSearchParams): void {
  const f = new Foundry();
  const lib = new MaterialLib();
  const t0 = performance.now();
  const kinds = (params.get('kinds') ?? 'rifleman,marksman,heavy,medic').split(',') as ArtKind[];
  const poses = (params.get('poses') ?? 'idle,aim,downed').split(',') as Pose[];
  const face = Number(params.get('face') ?? 1);
  const yawOf = (i: number): number => yawForGroundAngle(Math.PI / 2 + (i * Math.PI) / 4);
  const models = kinds.map((k) => makeSquadUnit(k));
  const BAKE = 2;

  const gameSheet = (zoom: number): HTMLCanvasElement => {
    const stages = models.map(
      (m) => new UnitStage(f, m.root, { scale: BAKE, bloom: false, ss: 1 }),
    );
    const cw = Math.round(86 * zoom);
    const rowH = Math.round(112 * zoom);
    const sheet = document.createElement('canvas');
    sheet.width = Math.round(cw * (kinds.length + 3.4) + 40);
    sheet.height = rowH * poses.length + 20;
    const g = sheet.getContext('2d') as CanvasRenderingContext2D;
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#6d675d';
    g.fillRect(0, 0, sheet.width, sheet.height);
    const objs = [
      bakeObject(f, lib, 'half', 0, false, 0, BAKE),
      bakeObject(f, lib, 'full', 1, false, 0, BAKE),
      bakeObject(f, lib, 'half', 1, true, 0, BAKE),
    ];
    const k = zoom / BAKE;
    poses.forEach((p, r) => {
      const fy = 20 + r * rowH + Math.round(78 * zoom);
      objs.forEach((o, j) => {
        const px = Math.round(40 + (kinds.length + 0.5 + j) * cw);
        g.drawImage(
          o.canvas,
          px - o.ox * k,
          fy - o.oy * k,
          o.canvas.width * k,
          o.canvas.height * k,
        );
      });
      models.forEach((m, i) => {
        m.pose(p);
        const c = stages[i]!.render(p === 'downed' ? yawOf((face % 4) * 2) : yawOf(face));
        const px = Math.round(40 + (i + 0.5) * cw);
        g.drawImage(
          c,
          px - UNIT_ANCHOR.x * zoom,
          fy - UNIT_ANCHOR.y * zoom,
          c.width * k,
          c.height * k,
        );
      });
    });
    stages.forEach((s) => s.dispose());
    return sheet;
  };

  const bigSheet = (): HTMLCanvasElement => {
    const S = Number(params.get('s') ?? 3);
    const nf = Number(params.get('facings') ?? 2);
    const fw = Math.ceil(UNIT_FRAME.w * S * (params.get('lineup') === '1' ? 0.85 : 0.62));
    const fh = Math.ceil(UNIT_FRAME.h * S * 0.9);
    const lineup = params.get('lineup') === '1';
    const cols = lineup ? kinds.length : poses.length * nf;
    const rows = lineup ? poses.length * nf : kinds.length;
    const sheet = document.createElement('canvas');
    sheet.width = fw * cols;
    sheet.height = fh * rows;
    const g = sheet.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#6d675d';
    g.fillRect(0, 0, sheet.width, sheet.height);
    models.forEach((m, row) => {
      const st = new UnitStage(f, m.root, { scale: S, bloom: false, ss: 2 });
      poses.forEach((p, pi) => {
        m.pose(p);
        for (let i = 0; i < nf; i++) {
          const fi = p === 'downed' ? (i % 4) * 2 : (face + i * Math.floor(8 / nf)) % 8;
          const c = st.render(yawOf(fi));
          const col = lineup ? row : pi * nf + i;
          const rr = lineup ? pi * nf + i : row;
          g.drawImage(
            c,
            col * fw + fw / 2 - UNIT_ANCHOR.x * S,
            rr * fh + fh - 18 * S - UNIT_ANCHOR.y * S,
          );
        }
      });
      st.dispose();
    });
    return sheet;
  };

  if (params.get('big') === '1') out.appendChild(bigSheet());
  else {
    const zs =
      params.get('z') === 'close'
        ? [100 / 64]
        : params.get('z') === 'std'
          ? [74 / 64]
          : [74 / 64, 100 / 64];
    for (const z of zs) out.appendChild(gameSheet(z));
  }
  const report: string[] = [];
  for (const [i, m] of models.entries()) {
    const { tris, meshes } = triCount(m.root);
    report.push(`${kinds[i]}: ${tris} tris, ${meshes} meshes`);
  }
  if (params.get('clip')) {
    const clipped: string[] = [];
    kinds.forEach((k, i) => {
      const stage = new UnitStage(f, models[i]!.root, { scale: 2, bloom: false, ss: 1 });
      for (const p of poses) {
        models[i]!.pose(p);
        for (let n = 0; n < (p === 'downed' ? 4 : 8); n++) {
          const e = borderAlpha(stage.render(yawOf(p === 'downed' ? n * 2 : n)));
          if (e) clipped.push(`${k}:${p}:${n}:${e}`);
        }
      }
      stage.dispose();
    });
    report.push(`clipped: ${clipped.length ? clipped.join(' ') : 'none'}`);
  }
  (window as unknown as Record<string, unknown>).labReport = report;
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}
