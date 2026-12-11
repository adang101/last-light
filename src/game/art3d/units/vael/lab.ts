/** Lab view for the Vael: art-lab.html?vael=1 (strip beside kit props) | vael=big (3x lineup) | vael=shield. */
import { Box3, type Mesh } from 'three';
import { Foundry } from '../../foundry';
import { MaterialLib } from '../../materials';
import { renderUnitFrame, UNIT_FRAME } from '../../stage';
import { yawForGroundAngle } from '../../camera';
import { bakeObject, OBJECT_FRAME } from '../../board';
import { makeVaelUnit, VAEL_KINDS } from './index';

const facing = (i: number, n = 8): number => yawForGroundAngle(Math.PI / 2 + (i * Math.PI * 2) / n);

/** Number of visible pixels on the outer border of a rendered frame (non-zero means the model is clipped). */
function borderAlpha(im: HTMLCanvasElement): string {
  const t = document.createElement('canvas');
  t.width = im.width;
  t.height = im.height;
  const g = t.getContext('2d') as CanvasRenderingContext2D;
  g.drawImage(im, 0, 0);
  const px = g.getImageData(0, 0, im.width, im.height).data;
  const at = (x: number, y: number) => px[(y * im.width + x) * 4 + 3]! > 160;
  let top = 0;
  let bot = 0;
  let left = 0;
  let right = 0;
  for (let x = 0; x < im.width; x++) {
    if (at(x, 0)) top++;
    if (at(x, im.height - 1)) bot++;
  }
  for (let y = 0; y < im.height; y++) {
    if (at(0, y)) left++;
    if (at(im.width - 1, y)) right++;
  }
  return top + bot + left + right > 0 ? `T${top}B${bot}L${left}R${right}` : '';
}

export async function vaelLab(out: HTMLElement, params: URLSearchParams): Promise<void> {
  const f = new Foundry();
  const lib = new MaterialLib();
  const mode = params.get('vael') ?? '1';
  const t0 = performance.now();
  const g2 = (w: number, h: number, bg: string) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    return { c, g };
  };
  const poses = ['idle', 'aim', 'downed'] as const;
  const units = new Map(VAEL_KINDS.map((k) => [k, makeVaelUnit(k)]));
  const info: Record<string, unknown> = {};
  for (const [k, u] of units)
    for (const p of poses) {
      u.pose(p);
      const b = new Box3().setFromObject(u.root, true);
      let tris = 0;
      u.root.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh)
          tris +=
            (m.geometry.index
              ? m.geometry.index.count
              : m.geometry.getAttribute('position').count) / 3;
      });
      info[k + ':' + p] = {
        min: b.min.toArray().map((v) => +v.toFixed(2)),
        max: b.max.toArray().map((v) => +v.toFixed(2)),
        tris,
      };
    }
  (window as unknown as Record<string, unknown>).labInfo = info;
  if (mode === 'shield') {
    const { bakeShield, shieldSize, SHIELD_FRAME } = await import('../../bake');
    const scale = Number(params.get('scale') ?? 2);
    const { c, g } = g2(Math.ceil(520 * scale), Math.ceil(170 * scale), '#5b5148');
    VAEL_KINDS.forEach((k, i) => {
      const u = units.get(k)!;
      u.pose('idle');
      const x = (80 + i * 160) * scale;
      const y = 130 * scale;
      g.drawImage(
        renderUnitFrame(f, u.root, { scale, yaw: facing(1) }),
        x + UNIT_FRAME.x * scale,
        y + UNIT_FRAME.y * scale,
      );
      g.drawImage(
        bakeShield(f, shieldSize(k), scale),
        x + SHIELD_FRAME.x * scale,
        y + SHIELD_FRAME.y * scale,
      );
    });
    out.appendChild(c);
  } else if (mode === 'big') {
    const scale = Number(params.get('scale') ?? 3);
    const nf = Number(params.get('facings') ?? 4);
    const kinds = (params.get('kinds') ?? VAEL_KINDS.join(',')).split(
      ',',
    ) as (typeof VAEL_KINDS)[number][];
    const fp = params.get('frame')?.split(',').map(Number);
    const frame = fp ? { x: fp[0]!, y: fp[1]!, w: fp[2]!, h: fp[3]! } : UNIT_FRAME;
    const fw = Math.ceil(frame.w * scale);
    const fh = Math.ceil(frame.h * scale);
    const { c, g } = g2(
      fw * nf,
      fh * kinds.length * (params.get('poses')?.split(',').length ?? poses.length),
      '#5a4a58',
    );
    const only = params.get('poses')?.split(',');
    let row = 0;
    const clipped: string[] = [];
    (window as unknown as Record<string, unknown>).clipped = clipped;
    for (const k of kinds) {
      for (const p of poses) {
        if (only && !only.includes(p)) continue;
        const u = units.get(k)!;
        u.pose(p);
        for (let i = 0; i < nf; i++) {
          const im = renderUnitFrame(f, u.root, { scale, yaw: facing(i, nf), frame });
          g.drawImage(im, i * fw, row * fh);
          if (params.get('clip')) {
            const edge = borderAlpha(im);
            if (edge) clipped.push(`${k}:${p}:${i}:${edge}`);
          }
        }
        row++;
      }
    }
    out.appendChild(c);
  } else {
    // Strip: cover - Warden - cover - Mote - Skitter, three poses, two facings; at game scale.
    const scale = Number(params.get('scale') ?? 1.16);
    const fi = (params.get('face') ?? '1,4').split(',').map(Number);
    const tile = 76 * scale;
    const cols = 6;
    const rowH = Math.ceil(165 * scale);
    const { c, g } = g2(Math.ceil(cols * tile + 40), rowH * poses.length * fi.length, '#7b715f');
    const cover = (t: 'half' | 'full', v: number) => bakeObject(f, lib, t, v, false, 0, scale);
    const objs = [cover('full', 0), cover('half', 1), cover('full', 2)];
    let row = 0;
    for (const face of fi)
      for (const p of poses) {
        const y = row * rowH + 118 * scale;
        const drawObj = (o: ReturnType<typeof cover>, x: number) =>
          g.drawImage(o.canvas, x - o.ox, y - o.oy);
        const drawUnit = (k: (typeof VAEL_KINDS)[number], x: number) => {
          const u = units.get(k)!;
          u.pose(p);
          const im = renderUnitFrame(f, u.root, { scale, yaw: facing(face), frame: UNIT_FRAME });
          g.drawImage(im, x + UNIT_FRAME.x * scale, y + UNIT_FRAME.y * scale);
        };
        drawObj(objs[0]!, 0.7 * tile);
        drawUnit('warden', 1.8 * tile);
        drawObj(objs[1]!, 2.8 * tile);
        drawUnit('mote', 3.7 * tile);
        drawUnit('skitter', 4.7 * tile);
        drawObj(objs[2]!, 5.7 * tile);
        row++;
      }
    out.appendChild(c);
  }
  void OBJECT_FRAME;
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}
