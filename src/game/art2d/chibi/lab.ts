/**
 * Dev lab for the chibi kit (reach it with `art-lab.html?chibi=sheet`). Draws a character sheet: every
 * colonist in every colony pose at 1x and 2x, a mood row, a views row, a pose gallery and a lineup in a mock
 * room. Labels are plain dev text drawn on the canvas.
 *   chibi=sheet            the whole sheet (default)
 *   chibi=sheet&only=moods one section: colonists | moods | views | poses | lineup
 */
import { COLONIST_H, COLONIST_W } from '../../colony/art';
import { colonistVariantSpec, COLONIST_VARIANT_SPECS } from './colonist';
import { COLONIST_UNIT, DWELLER, paintChibi, solveRig } from './paint';
import { POSE_NAMES, makePose, poseAt, type Pose } from './pose';
import { COLONIST_VIEW, makeColonistSheet, colonistFrameNames, paintColonistFrame } from './sheet';
import { MOODS, VIEWS, type ChibiSpec } from './types';

const BG = '#25201d';
const PANEL = '#3a332e';
const TXT = '#d8cfc0';

type G = CanvasRenderingContext2D;

function label(g: G, text: string, x: number, y: number, size = 11): void {
  g.fillStyle = TXT;
  g.font = `${size}px monospace`;
  g.fillText(text, x, y);
}

function crop(g: G, x: number, y: number, w: number, h: number, draw: () => void): void {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  draw();
  g.restore();
}

const ROLES = [
  'engineer',
  'farmer',
  'cook',
  'medic',
  'miner',
  'technician',
  'quartermaster',
  'officer',
];

function colonistsSection(g: G, y0: number): number {
  const names = colonistFrameNames();
  label(g, 'colonists: idle x2, walk x4, work x2   (2x, then 1x)', 16, y0, 12);
  let y = y0 + 8;
  const fw2 = COLONIST_W * 2;
  const fh2 = COLONIST_H * 2;
  for (let v = 0; v < COLONIST_VARIANT_SPECS.length; v++) {
    g.fillStyle = PANEL;
    g.fillRect(8, y, 1260, fh2 + 6);
    label(g, `${v} ${ROLES[v]}`, 14, y + 14);
    const sheet2 = makeColonistSheet(v, 2);
    const sheet1 = makeColonistSheet(v, 1);
    g.drawImage(sheet2, 100, y + 3);
    g.drawImage(sheet1, 100 + names.length * fw2 + 24, y + 3 + (fh2 - COLONIST_H));
    y += fh2 + 8;
  }
  return y;
}

function moodsSection(g: G, y0: number): number {
  label(
    g,
    'moods: face close-ups in front-3/4, in the colony view, then full figures at 2x and 1x',
    16,
    y0,
    12,
  );
  let y = y0 + 8;
  const sc = 3.0;
  const cell = 148;
  const close = (spec: ChibiSpec, view: number | 'front3q', x: number, yy: number): void => {
    crop(g, x, yy, cell - 6, 126, () => {
      const rig = solveRig(spec, makePose({}), view, DWELLER);
      paintChibi(
        g,
        spec,
        makePose({}),
        view,
        x + (cell - 6) / 2 - rig.head.c.x * sc,
        yy + 63 - rig.head.c.y * sc,
        sc,
      );
    });
  };
  for (const v of [0, 3, 5, 6]) {
    const base = colonistVariantSpec(v);
    g.fillStyle = PANEL;
    g.fillRect(8, y, 1500, 126 * 2 + 160 + 36);
    MOODS.forEach((m, i) => {
      const s: ChibiSpec = { ...base, mood: m };
      const x = 14 + i * cell;
      close(s, 'front3q', x, y + 4);
      close(s, COLONIST_VIEW, x, y + 4 + 130);
      const fx = x + 50;
      paintChibi(g, s, makePose({}), COLONIST_VIEW, fx, y + 4 + 260 + 142, COLONIST_UNIT * 2);
      paintChibi(g, s, makePose({}), COLONIST_VIEW, fx + 66, y + 4 + 260 + 142, COLONIST_UNIT);
      label(g, `${m} (${ROLES[v]})`, x + 4, y + 4 + 260 + 156, 10);
    });
    y += 126 * 2 + 160 + 44;
  }
  return y;
}

function viewsSection(g: G, y0: number): number {
  label(
    g,
    'views (3x): side, front-3/4, front, back-3/4, back; then the mirrors of side, front-3/4, back-3/4',
    16,
    y0,
    12,
  );
  let y = y0 + 8;
  for (const v of [1, 4]) {
    const spec = colonistVariantSpec(v);
    g.fillStyle = PANEL;
    g.fillRect(8, y, 1500, 250);
    const all: Array<{ view: (typeof VIEWS)[number]; flip: boolean }> = [
      ...VIEWS.map((view) => ({ view, flip: false })),
      { view: 'back3q', flip: true },
      { view: 'front3q', flip: true },
      { view: 'side', flip: true },
    ];
    all.forEach((e, i) => {
      const cx = 90 + i * 178;
      g.save();
      g.translate(cx, y + 230);
      if (e.flip) g.scale(-1, 1);
      paintChibi(g, spec, poseAt('idle', 0), e.view, 0, 0, COLONIST_UNIT * 3);
      g.restore();
      label(g, `${e.view}${e.flip ? ' (mirror)' : ''}`, cx - 50, y + 246, 10);
    });
    y += 258;
  }
  return y;
}

function posesSection(g: G, y0: number): number {
  label(g, 'poses (2x, colony view): idle walk work carry cheer slump aim downed', 16, y0, 12);
  let y = y0 + 8;
  for (const v of [2, 7]) {
    const spec: ChibiSpec =
      v === 2
        ? { ...colonistVariantSpec(v), tool: 'crate' }
        : { ...colonistVariantSpec(v), tool: 'rifle' };
    g.fillStyle = PANEL;
    g.fillRect(8, y, 1500, 170);
    let x = 50;
    for (const name of POSE_NAMES) {
      const x0 = x;
      const frames =
        name === 'walk' ? 4 : name === 'idle' || name === 'work' || name === 'cheer' ? 2 : 1;
      for (let f = 0; f < frames; f++) {
        const pose: Pose = poseAt(name, f);
        const s =
          name === 'carry'
            ? spec
            : name === 'aim'
              ? { ...spec, tool: 'rifle' as const }
              : { ...spec, tool: v === 2 ? ('ladle' as const) : ('tablet' as const) };
        paintChibi(
          g,
          s,
          pose,
          COLONIST_VIEW,
          name === 'downed' ? x + 110 : x,
          y + 140,
          COLONIST_UNIT * 2,
        );
        x += name === 'downed' ? 100 : name === 'aim' ? 90 : 66;
      }
      label(g, name, name === 'downed' ? x0 + 100 : x0 - 20, y + 164, 10);
      x += name === 'downed' ? 0 : 10;
    }
    y += 176;
  }
  return y;
}

function lineupSection(g: G, y0: number): number {
  label(g, 'lineup in a mock room (1x and 0.5x); frames used as in the colony', 16, y0, 12);
  const y = y0 + 8;
  const w = 1260;
  const h = 250;
  g.fillStyle = '#6a6458';
  g.fillRect(8, y, w, h);
  g.fillStyle = '#7b7466';
  g.fillRect(8, y, w, 20);
  g.fillStyle = '#4a443c';
  g.fillRect(8, y + 150, w, h - 150);
  g.fillStyle = '#2f2b27';
  g.fillRect(8, y + 150, w, 3);
  // props: a bench and a crate to give some context
  g.fillStyle = '#8b6a3e';
  g.fillRect(900, y + 108, 90, 10);
  g.fillRect(906, y + 118, 6, 32);
  g.fillRect(978, y + 118, 6, 32);
  // 1x at the floor line, a second row 2x
  for (let v = 0; v < 8; v++) {
    const spec = colonistVariantSpec(v);
    const pose = (['idle', 'walk', 'idle', 'work', 'walk', 'idle', 'work', 'idle'] as const)[v]!;
    const idx = [1, 2, 0, 1, 0, 1, 0, 0][v]!;
    paintColonistFrame(g, spec, pose, idx, 30 + v * 58, y + 150 - COLONIST_H + 3);
  }
  for (let v = 0; v < 8; v++) {
    const spec = colonistVariantSpec(v);
    g.save();
    g.translate(520 + v * 90, y + 232);
    g.scale(2, 2);
    paintColonistFrame(g, spec, 'idle', v % 2, -COLONIST_W / 2, -COLONIST_H + 3);
    g.restore();
  }
  // half zoom row
  for (let v = 0; v < 8; v++) {
    const spec = colonistVariantSpec(v);
    g.save();
    g.translate(30 + v * 30, y + 232);
    g.scale(0.5, 0.5);
    paintColonistFrame(g, spec, 'walk', (v + 1) % 4, 0, -COLONIST_H + 3);
    g.restore();
  }
  return y + h + 10;
}

function soloSection(
  g: G,
  y0: number,
  v: number,
  unit: number,
  over: Partial<ChibiSpec> = {},
): number {
  const spec = { ...colonistVariantSpec(v), ...over };
  g.fillStyle = PANEL;
  g.fillRect(8, y0, 1500, unit * 124 + 20);
  VIEWS.forEach((view, i) => {
    paintChibi(g, spec, poseAt('idle', 0), view, 150 + i * 280, y0 + unit * 120, unit);
  });
  return y0 + unit * 124 + 30;
}

export function chibiLab(out: HTMLElement, params: URLSearchParams): void {
  const t0 = performance.now();
  if (params.get('chibi') === 'squad' || params.get('chibi') === 'vael') {
    void import('./squadLab').then((m) => m.squadLab(out, params));
    return;
  }
  const only = params.get('only');
  const canvas = document.createElement('canvas');
  canvas.width = 1520;
  canvas.height = 3900;
  const g = canvas.getContext('2d') as G;
  g.fillStyle = BG;
  g.fillRect(0, 0, canvas.width, canvas.height);
  let y = 22;
  const want = (n: string): boolean => !only || only === n;
  if (only === 'solo') canvas.height = 3000;
  if (want('colonists')) y = colonistsSection(g, y) + 14;
  if (want('moods')) y = moodsSection(g, y) + 14;
  if (want('views')) y = viewsSection(g, y) + 14;
  if (want('poses')) y = posesSection(g, y) + 14;
  if (want('lineup')) y = lineupSection(g, y) + 14;
  if (only === 'solo') {
    for (const v of (params.get('v') ?? '0').split(',').map(Number))
      y = soloSection(
        g,
        y,
        v,
        Number(params.get('unit') ?? 5),
        JSON.parse(params.get('over') ?? '{}'),
      );
  }
  const cut = document.createElement('canvas');
  cut.width = canvas.width;
  cut.height = y;
  (cut.getContext('2d') as G).drawImage(canvas, 0, 0);
  out.appendChild(cut);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}
