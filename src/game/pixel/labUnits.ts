/**
 * P1 sections of the pixel lab (pixel-lab.html), loaded on demand by lab.ts:
 *   ?only=roster                every battle unit, facing the camera, idle at 3x and 1x
 *   ?only=unit&kind=<k>[&s=2]   a unit's full atlas sheet, labelled (8 screen facings x 17 pose rows)
 *   ?only=classes               the six Marine classes side by side: idle, aim and a walk frame
 *   ?only=enemies               the Aegis and the Pale: idle, aim, shoot, hit and destroyed
 *   ?only=mock                  a squad against mixed enemies on an Eden patch, at 3x
 *   ?only=timing                bakes every atlas and reports the time a kind (also in body data-timing)
 * Labels are dev text (DOM), not game strings.
 */
import {
  PIXEL_UNITS,
  PIXEL_UNIT_KINDS,
  POSE_FRAMES,
  SCREEN_FACING_GRID,
  SCREEN_FACING_NAMES,
  UNIT_POSES,
  atlasCanvas,
  bakeAtlas,
  bakeFrame,
  frameName,
  type PixelUnitKind,
  type UnitPose,
} from './atlas';
import { PixelBuffer } from './buffer';
import { toCanvas } from './canvas';
import { SOLDIER_CLASSES } from './soldier';
import { gridPx, paintGround, propSprite, shadow, type PropKind } from './tiles';
import { unitFrame } from './units';

type Q = URLSearchParams;

function el(tag: string, css: string, txt = ''): HTMLElement {
  const e = document.createElement(tag);
  e.style.cssText = css;
  e.textContent = txt;
  return e;
}

function section(out: HTMLElement, name: string, id: string): HTMLElement {
  const d = el('div', 'padding:14px 18px;display:inline-block;vertical-align:top');
  d.id = id;
  d.append(el('div', 'margin:0 0 10px;font-size:13px;color:#e6ebf5', name));
  out.append(d);
  return d;
}

function cell(b: PixelBuffer, scale: number, bg = '#1d212c'): HTMLCanvasElement {
  const c = toCanvas(b, scale);
  c.style.background = bg;
  c.style.display = 'block';
  return c;
}

function captioned(c: HTMLElement, caption: string): HTMLElement {
  const d = el('div', 'display:flex;flex-direction:column;align-items:center;gap:3px');
  d.append(c, el('div', 'color:#8a93a6;font-size:11px', caption));
  return d;
}

const FACTIONS = [
  ['The squad', 'squad'],
  ['The Aegis', 'aegis'],
  ['The Pale', 'pale'],
] as const;

function roster(out: HTMLElement): void {
  const s = section(
    out,
    'P1 roster: every battle unit, facing the camera, idle (3x, then 1x)',
    'roster',
  );
  for (const [title, faction] of FACTIONS) {
    s.append(el('div', 'color:#c9cfdb;margin:10px 0 6px', title));
    const r = el(
      'div',
      'display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;max-width:1960px',
    );
    for (const k of PIXEL_UNIT_KINDS) {
      if (PIXEL_UNITS[k].faction !== faction) continue;
      r.append(captioned(cell(bakeFrame(k, 'idle', 0, 0), 3), k));
    }
    s.append(r);
  }
  s.append(el('div', 'color:#c9cfdb;margin:14px 0 6px', '1x'));
  const r1 = el(
    'div',
    'display:flex;gap:6px;align-items:flex-end;flex-wrap:wrap;background:#1d212c;padding:8px',
  );
  for (const k of PIXEL_UNIT_KINDS) r1.append(cell(bakeFrame(k, 'idle', 0, 0), 1, 'transparent'));
  s.append(r1);
}

function unitSheet(out: HTMLElement, q: Q): void {
  const kind = (q.get('kind') ?? 'rifleman') as PixelUnitKind;
  const sc = Number(q.get('s') ?? 2);
  const a = bakeAtlas(kind);
  const colours = a.sheet.colours().size;
  const s = section(
    out,
    `${kind}: ${a.cell.w}x${a.cell.h} cells, feet at ${a.anchor.x},${a.anchor.y}; ${a.frames.length} frames, ${colours} colours, baked in ${Math.round(a.ms)} ms  (${sc}x)`,
    'unit',
  );
  const grid = el(
    'div',
    `display:grid;grid-template-columns:64px repeat(8, ${a.cell.w * sc}px);gap:2px`,
  );
  grid.append(el('div', ''));
  for (const n of SCREEN_FACING_NAMES) grid.append(el('div', 'text-align:center;color:#8a93a6', n));
  for (const pose of UNIT_POSES)
    for (let fr = 0; fr < POSE_FRAMES[pose]; fr++) {
      grid.append(el('div', 'color:#8a93a6;align-self:center', `${pose} ${fr}`));
      for (let f = 0; f < 8; f++) {
        const fm = a.frames.find((x) => x.name === frameName(pose, f, fr));
        if (!fm) continue;
        const b = new PixelBuffer(fm.w, fm.h);
        for (let y = 0; y < fm.h; y++)
          for (let x = 0; x < fm.w; x++) b.set(x, y, a.sheet.get(fm.x + x, fm.y + y));
        grid.append(cell(b, sc));
      }
    }
  s.append(grid);
  const raw = section(out, 'the sheet itself (1x)', 'raw');
  const c = atlasCanvas(a, 1);
  c.style.background = '#1d212c';
  raw.append(c);
}

function classes(out: HTMLElement): void {
  const s = section(
    out,
    'The six classes: idle, aim, walk (contact frame), facing the camera and three-quarter (3x)',
    'classes',
  );
  const poses: readonly [UnitPose, number, number][] = [
    ['idle', 0, 0],
    ['aim', 0, 7],
    ['walk', 0, 1],
    ['idle', 1, 7],
  ];
  const r = el('div', 'display:flex;gap:18px');
  for (const k of SOLDIER_CLASSES) {
    const col = el('div', 'display:flex;flex-direction:column;gap:4px;align-items:center');
    col.append(el('div', 'color:#e6ebf5', k));
    for (const [pose, fr, facing] of poses) col.append(cell(bakeFrame(k, pose, facing, fr), 3));
    const one = el('div', 'display:flex;gap:2px;background:#1d212c;padding:4px');
    for (const [pose, fr, facing] of poses)
      one.append(cell(bakeFrame(k, pose, facing, fr), 1, 'transparent'));
    col.append(one);
    r.append(col);
  }
  s.append(r);
}

function enemies(out: HTMLElement): void {
  const s = section(
    out,
    'The enemy roster: idle, aim, shoot (flash), hit, destroyed; three-quarter view (2x)',
    'enemies',
  );
  const poses: readonly [UnitPose, number][] = [
    ['idle', 0],
    ['walk', 0],
    ['aim', 0],
    ['shoot', 0],
    ['hit', 0],
    ['downed', 0],
  ];
  for (const [title, faction] of FACTIONS.slice(1)) {
    s.append(el('div', 'color:#c9cfdb;margin:10px 0 6px', title));
    const wrap = el('div', 'display:flex;flex-wrap:wrap;gap:16px;max-width:2200px');
    for (const k of PIXEL_UNIT_KINDS) {
      if (PIXEL_UNITS[k].faction !== faction) continue;
      const box = el('div', 'display:flex;flex-direction:column;gap:3px');
      box.append(el('div', 'color:#e6ebf5', k));
      const r = el('div', 'display:flex;gap:2px;align-items:flex-end');
      for (const [pose, fr] of poses) r.append(cell(bakeFrame(k, pose, 7, fr), 2));
      box.append(r);
      wrap.append(box);
    }
    s.append(wrap);
  }
}

interface Placed {
  depth: number;
  draw: (b: PixelBuffer, ox: number, oy: number) => void;
}

function mock(out: HTMLElement, q: Q): void {
  const N = 9;
  const g = paintGround(N, 5);
  const items: Placed[] = [];
  const prop = (kind: PropKind, gx: number, gy: number): void => {
    items.push({
      depth: gx + gy,
      draw(b, ox, oy) {
        const sp = propSprite(kind);
        const p = gridPx(gx, gy);
        b.blit(sp.buf, Math.round(ox + p.x - sp.ax), Math.round(oy + p.y - sp.ay));
      },
    });
  };
  const put = (
    k: PixelUnitKind,
    gx: number,
    gy: number,
    facing: number,
    pose: UnitPose,
    fr = 0,
  ): void => {
    const spec = PIXEL_UNITS[k];
    items.push({
      depth: gx + gy + 0.01,
      draw(b, ox, oy) {
        const p = gridPx(gx, gy);
        const x = Math.round(ox + p.x);
        const y = Math.round(oy + p.y);
        const lift = pose === 'downed' ? spec.downedLift : 0;
        shadow(
          b,
          x + 0.5,
          y + 0.5 - lift * 0.4,
          spec.shadow.rx * (pose === 'downed' ? 1.4 : 1),
          spec.shadow.ry,
        );
        const f = SCREEN_FACING_GRID[facing] ?? 'SE';
        b.blit(unitFrame(spec, f, pose, fr), x - spec.anchor.x, y - spec.anchor.y);
      },
    });
  };
  // Cover.
  prop('wall', 4, 4.2);
  prop('barrier', 2.6, 5.4);
  prop('crates', 6.2, 5);
  prop('rocks', 1.2, 2.2);
  prop('pylon', 7.5, 1.2);
  prop('crates', 3.6, 1.5);
  prop('barrier', 5.6, 3.2);
  // The squad (lower right, facing up-left toward the enemy: screen NW / N / W).
  put('heavy', 4.5, 6.5, 4, 'shoot', 0);
  put('rifleman', 3.2, 6.6, 4, 'aim');
  put('marksman', 2.2, 7.8, 4, 'aim');
  put('medic', 5.6, 7.6, 3, 'idle', 1);
  put('engineer', 6.8, 6.4, 5, 'walk', 0);
  put('scout', 7.6, 4.6, 4, 'idle', 2);
  put('turret', 6.6, 7.6, 4, 'idle', 0);
  put('rifleman', 4.8, 8.4, 3, 'downed', 0);
  // The enemy (upper left, facing down-right toward the squad: screen S / SE / E).
  put('warden', 2.5, 2.5, 0, 'aim');
  put('sentry', 4.5, 1.5, 7, 'shoot', 0);
  put('colossus', 1.6, 4.2, 7, 'idle', 1);
  put('mote', 5.6, 2.4, 0, 'idle', 2);
  put('mote', 6.4, 1.6, 0, 'idle', 0);
  put('skitter', 3.2, 3.6, 7, 'walk', 1);
  put('gleaner', 0.8, 0.9, 0, 'idle', 3);
  put('hush', 2.2, 0.6, 0, 'idle', 1);
  put('stalker', 5.3, 4.6, 6, 'hit');
  items.sort((a, b) => a.depth - b.depth);
  for (const it of items) it.draw(g.buf, g.ox, g.oy);
  const sc = Number(q.get('s') ?? 3);
  const s = section(
    out,
    `Battle mock: the squad against the Aegis and the Pale (${sc}x, 64x32 tiles)`,
    'mock',
  );
  s.append(cell(g.buf, sc, 'transparent'));
}

function timing(out: HTMLElement): void {
  const s = section(out, 'Bake timing (every atlas, synchronously, this browser)', 'timing');
  const rows: string[] = [];
  let total = 0;
  for (const k of PIXEL_UNIT_KINDS) {
    const a = bakeAtlas(k);
    total += a.ms;
    rows.push(
      `${k.padEnd(18)} ${String(Math.round(a.ms)).padStart(6)} ms  ${a.sheet.w}x${a.sheet.h}`,
    );
  }
  rows.push(`${'total'.padEnd(18)} ${String(Math.round(total)).padStart(6)} ms`);
  s.append(el('pre', 'color:#c9cfdb', rows.join('\n')));
  document.body.dataset.timing = rows.join(' | ');
}

export function runUnitLab(only: string, q: Q, out: HTMLElement): void {
  if (only === 'roster') roster(out);
  else if (only === 'unit') unitSheet(out, q);
  else if (only === 'classes') classes(out);
  else if (only === 'enemies') enemies(out);
  else if (only === 'mock') mock(out, q);
  else if (only === 'timing') timing(out);
  document.body.dataset.ready = '1';
}
