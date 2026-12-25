/**
 * Dev lab for the accessibility options (M4h), pixel-lab.html?only=access[&s=2][&sec=groups|contrast|fonts]. `groups`
 * shows every semantic group for each kind of colour vision three ways: as designed (normal vision, standard colours),
 * as that player sees the standard colours, and as they see their own palette; the number under a picture is the
 * closest pair of the group (CIEDE2000). `contrast` shows the panels and text plain and in high contrast, `fonts` the
 * standard fonts over the legible ones. Labels are dev text, not game strings.
 */
import { PALETTES, type PaletteId } from '../settings';
import { distance, simulate, type Vision } from '../ui/colourVision';
import { hatchStripes } from '../ui/hatch';
import { chrome, panelScheme, semantics, type PanelVariant, type Semantics } from '../ui/palettes';
import { cssColor } from '../ui/theme';
import { edenKeys } from '../eden/art';
import { toCanvas } from './canvas';
import { pieceArt } from './eden/pieces';
import { edenSwap } from './eden/swap';

type Ctx = CanvasRenderingContext2D;
const DARK = '#05080d';

function el(tag: string, css: string, txt = ''): HTMLElement {
  const e = document.createElement(tag);
  e.style.cssText = css;
  e.textContent = txt;
  return e;
}

function sheet(w: number, h: number, k: number, draw: (g: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w * k;
  c.height = h * k;
  c.style.width = `${w * k}px`;
  const g = c.getContext('2d') as Ctx;
  g.imageSmoothingEnabled = false;
  g.scale(k, k);
  g.fillStyle = cssColor(chrome(false).panel);
  g.fillRect(0, 0, w, h);
  draw(g);
  return c;
}

/** The picture as `vision` sees it. */
function seen(c: HTMLCanvasElement, vision: Vision | null): HTMLCanvasElement {
  if (!vision) return c;
  const g = c.getContext('2d') as Ctx;
  const img = g.getImageData(0, 0, c.width, c.height);
  const memo = new Map<number, number>();
  for (let i = 0; i < img.data.length; i += 4) {
    const rgb = (img.data[i]! << 16) | (img.data[i + 1]! << 8) | img.data[i + 2]!;
    let to = memo.get(rgb);
    if (to === undefined) memo.set(rgb, (to = simulate(rgb, vision)));
    img.data[i] = (to >> 16) & 255;
    img.data[i + 1] = (to >> 8) & 255;
    img.data[i + 2] = to & 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function bar(g: Ctx, y: number, frac: number, colour: number, hatched: boolean): void {
  g.fillStyle = DARK;
  g.fillRect(8, y, 84, 8);
  g.fillStyle = cssColor(colour);
  g.fillRect(8, y, 84 * frac, 8);
  if (!hatched) return;
  g.strokeStyle = 'rgba(5,8,13,0.75)';
  g.lineWidth = 2;
  for (const l of hatchStripes(84 * frac, 8)) {
    g.beginPath();
    g.moveTo(8 + l.x1, y + l.y1);
    g.lineTo(8 + l.x2, y + l.y2);
    g.stroke();
  }
}

function words(g: Ctx, x: number, y: number, txt: string, colour: number, size = 9): void {
  g.font = `${size}px "IBM Plex Mono", monospace`;
  g.fillStyle = cssColor(colour);
  g.fillText(txt, x, y);
}

/** Eden pieces stacked on one hex, bottom left of the frame at (x, y). */
function hex(g: Ctx, x: number, y: number, p: PaletteId, keys: readonly string[]): void {
  const theme = { palette: p, sem: semantics(p, false) };
  g.drawImage(toCanvas(pieceArt(edenKeys.terrain('flats', 0))!), x, y - 24);
  for (const k of keys) g.drawImage(toCanvas(pieceArt(k)!, 1, undefined, edenSwap(k, theme)), x, y);
}
const EDGES = [0, 1, 2, 3, 4, 5];

interface Group {
  name: string;
  w: number;
  h: number;
  of: (s: Semantics) => readonly number[];
  draw: (g: Ctx, s: Semantics, p: PaletteId) => void;
}

const GROUPS: readonly Group[] = [
  {
    name: 'odds, health, Detection, trust, room lights',
    w: 150,
    h: 48,
    of: (s) => [s.good, s.mid, s.bad],
    draw: (g, s) => {
      bar(g, 7, 0.9, s.good, false);
      words(g, 97, 14, '82% good', s.goodCss);
      bar(g, 21, 0.55, s.mid, false);
      words(g, 97, 28, '55% fair', s.midCss);
      bar(g, 35, 0.32, s.bad, true);
      words(g, 97, 42, '32% poor', s.badCss);
    },
  },
  {
    name: 'squad, Aegis, waiting, heal',
    w: 150,
    h: 34,
    of: (s) => [s.squad, s.vael, s.attention, s.heal],
    draw: (g, s) => {
      const strip = (y: number, colour: number, side: 'flag' | 'diamond', hp: number) => {
        g.fillStyle = DARK;
        g.fillRect(7, y - 1, 58, 8);
        g.fillStyle = cssColor(colour);
        g.beginPath();
        if (side === 'flag')
          [
            [8, y],
            [8, y + 6],
            [14, y + 3],
          ].forEach(([a, b]) => g.lineTo(a!, b!));
        else
          [
            [8, y + 3],
            [11, y],
            [14, y + 3],
            [11, y + 6],
          ].forEach(([a, b]) => g.lineTo(a!, b!));
        g.fill();
        for (let i = 0; i < hp; i++) g.fillRect(17 + i * 6, y, 5, 6);
      };
      strip(7, s.squad, 'flag', 8);
      strip(21, s.vael, 'diamond', 5);
      g.lineWidth = 2;
      g.strokeStyle = cssColor(s.attention);
      g.strokeRect(80, 9, 18, 16);
      g.fillStyle = cssColor(s.heal);
      g.fillRect(119, 9, 6, 18);
      g.fillRect(113, 15, 18, 6);
    },
  },
  {
    name: 'Alert tiers',
    w: 150,
    h: 42,
    of: (s) => s.tiers,
    draw: (g, s, p) => {
      for (const t of [1, 2, 3, 4, 5] as const) {
        const key = edenKeys.alertTier(t);
        const swap = edenSwap(key, { palette: p, sem: s });
        g.drawImage(toCanvas(pieceArt(key)!, 1, undefined, swap), 3 + (t - 1) * 29, 3);
        words(g, 11 + (t - 1) * 29, 38, String(t), s.tiers[t - 1]!, 10);
      }
    },
  },
  {
    name: 'war table: held, Aegis zone, Signature, Contested',
    w: 212,
    h: 116,
    of: (s) => [s.held, s.zone, s.signature, s.contested],
    draw: (g, _s, p) => {
      hex(g, 4, 6, p, [edenKeys.borderFill, ...EDGES.map(edenKeys.border)]);
      hex(g, 72, 6, p, [edenKeys.zoneFill, ...EDGES.map(edenKeys.zone)]);
      hex(g, 38, 58, p, [edenKeys.signalPulse(3, 1)]);
      hex(g, 106, 58, p, [edenKeys.contested(0)]);
    },
  },
  {
    name: 'intel: partial, full; a route and a strike lane',
    w: 212,
    h: 64,
    of: (s) => [s.intelPartial, s.intelFull],
    draw: (g, s, p) => {
      hex(g, 2, 6, p, [edenKeys.intel('partial')]);
      hex(g, 68, 6, p, [edenKeys.intel('full')]);
      hex(g, 136, 6, p, []);
      const lane = (key: string, tint: number) => {
        const c = toCanvas(pieceArt(key)!);
        const t = c.getContext('2d') as Ctx;
        t.globalCompositeOperation = 'multiply';
        t.fillStyle = cssColor(tint);
        t.fillRect(0, 0, c.width, c.height);
        t.globalCompositeOperation = 'destination-in';
        t.drawImage(toCanvas(pieceArt(key)!), 0, 0);
        g.drawImage(c, 136, 6);
      };
      for (const d of [1, 3]) lane(edenKeys.route(d), s.squad);
      for (const d of [2, 0]) lane(edenKeys.strikeRoute(d), s.strike);
    },
  },
];

const least = (list: readonly number[], v: Vision | null): string =>
  Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((b) => distance(a, b, v)))).toFixed(0);

function groups(out: HTMLElement, k: number): void {
  const visions = PALETTES.filter((p): p is Vision => p !== 'off');
  for (const v of visions) {
    const box = el('div', 'padding:10px 14px');
    box.id = `access-${v}`;
    box.append(el('div', 'margin:0 0 8px;font-size:14px;color:#e6ebf5', v));
    const grid = el('div', 'display:grid;grid-template-columns:repeat(3,max-content);gap:8px 14px');
    for (const h of ['normal vision', 'simulated, option off', 'simulated, option on'])
      grid.append(el('div', 'color:#c9cfdb', h));
    for (const group of GROUPS)
      for (const [p, eye] of [
        ['off', null],
        ['off', v],
        [v, v],
      ] as const) {
        const s = semantics(p, false);
        const cell = el('div', '');
        cell.append(
          seen(
            sheet(group.w, group.h, k, (g) => group.draw(g, s, p)),
            eye,
          ),
          el('div', 'color:#8a93a6', `${group.name}: ${least(group.of(s), eye)}`),
        );
        grid.append(cell);
      }
    box.append(grid);
    out.append(box);
  }
}

const VARIANTS: PanelVariant[] = ['panel', 'button', 'active', 'primary', 'alert', 'danger'];

function contrastSheet(out: HTMLElement, k: number): void {
  const box = el('div', 'padding:10px 14px;display:flex;gap:16px');
  box.id = 'access-contrast';
  for (const high of [false, true])
    for (const p of PALETTES) {
      const s = semantics(p, high);
      const c = chrome(high);
      const cell = el('div', '');
      cell.append(
        sheet(150, 30 * VARIANTS.length + 4, k, (g) => {
          g.fillStyle = '#bb8a5e'; // pale ground behind the panels
          g.fillRect(0, 0, 150, 400);
          VARIANTS.forEach((v, i) => {
            const look = panelScheme(v, s, high);
            const y = 4 + i * 30;
            g.beginPath();
            g.roundRect(4 + look.line / 2, y + look.line / 2, 142 - look.line, 26 - look.line, 2);
            g.fillStyle = look.fill;
            g.fill();
            if (look.bar) {
              g.fillStyle = look.bar;
              g.fillRect(4, y, look.barW ?? 3, 26);
            }
            g.strokeStyle = look.edge;
            g.lineWidth = look.line;
            g.stroke();
            if (v === 'primary') return words(g, 14, y + 16, 'Launch', c.textOnAccent);
            words(g, 14, y + 11, 'Text', c.text);
            words(g, 42, y + 11, 'dim words', c.textDim);
            words(g, 100, y + 11, 'picked', c.holo);
            words(g, 14, y + 22, 'good', s.goodCss);
            words(g, 42, y + 22, 'warn', s.midCss);
            words(g, 70, y + 22, 'danger', s.badCss);
          });
        }),
        el('div', 'color:#8a93a6', `${p}${high ? ', high contrast' : ''}`),
      );
      box.append(cell);
    }
  out.append(box);
}

function fontSheet(out: HTMLElement): void {
  const box = el(
    'div',
    'padding:10px 14px;display:grid;grid-template-columns:repeat(2,max-content);gap:6px 28px;color:#e6e8ea',
  );
  box.id = 'access-fonts';
  const lines: [string, string, string, string][] = [
    ['700 24px', 'Barlow Condensed', 'Legible Display', 'Harrow Station  4 / 8 beds'],
    ['500 15px', 'Barlow Condensed', 'Legible Display', 'Il1 O0 rn m: chance of success 72%'],
    ['700 19px', 'Barlow Condensed', 'Legible Display', 'Aegis Alert: Mobilized'],
    ['400 12px', 'IBM Plex Mono', 'Legible Text', 'Alloys 1,280/2,000 · +45 per hour'],
    ['400 11px', 'IBM Plex Mono', 'Legible Text', 'Il1 O0 B8 S5 “Hold the line.” … −3 × 2'],
  ];
  for (const [size, a, b, txt] of lines)
    for (const f of [a, b]) box.append(el('div', `font:${size} "${f}"`, txt));
  out.append(box);
}

export async function runAccessLab(out: HTMLElement, q: URLSearchParams): Promise<void> {
  const k = Number(q.get('s') ?? 2);
  const sec = q.get('sec');
  await Promise.all([
    import('@fontsource/barlow-condensed/latin-500.css'),
    import('@fontsource/barlow-condensed/latin-700.css'),
    import('@fontsource/ibm-plex-mono/latin-400.css'),
    import('../ui/fonts/legible.css'),
  ]);
  await document.fonts.load('16px "IBM Plex Mono"');
  if (!sec || sec === 'groups') groups(out, k);
  if (!sec || sec === 'contrast') contrastSheet(out, k);
  if (!sec || sec === 'fonts') fontSheet(out);
  await document.fonts.ready;
  (window as unknown as Record<string, unknown>).labDone = true;
}
