/**
 * Dev lab for the P7 Ember and Kindling art (pixel-lab.html?only=ember[&s=2]): the Ember side-on at hero size and down
 * the size ladder (title, plot strip, war table), the Dawnbreaker's charge, the 3/4 view, the Undying Flame, the
 * Kindling in flight (K-03 and K-12), the swarm sprite, the war table's wreck markers for all sixteen and the beacon
 * fix, the crash site at the 4 camera rotations, and the cutaway's outer hull. Labels are dev text (DOM).
 */
import { PixelBuffer } from '../buffer';
import { toCanvas } from '../canvas';
import { SPACE } from '../palette';
import { backdrop } from '../ship/cells';
import {
  KINDLING_NAMES,
  KINDLING_VIEWS,
  kindlingBeaconFix,
  kindlingCrashSite,
  kindlingFlight,
  kindlingLabel,
  kindlingSwarm,
  kindlingWreckMarker,
} from './kindling';
import { undyingFlame } from './marks';
import { emberQuarter } from './quarter';
import { emberSide } from './side';

const CSS_BG = ['#0a0d1a', '#5e3a2a'];

export function runEmberLab(out: HTMLElement, q: URLSearchParams): void {
  const t0 = performance.now();
  const k = Number(q.get('s') ?? 2);
  const el = (tag: string, css: string, txt = ''): HTMLElement => {
    const e = document.createElement(tag);
    e.style.cssText = css;
    e.textContent = txt;
    return e;
  };
  const section = (name: string, id: string): HTMLElement => {
    const d = el('div', 'padding:10px 14px');
    d.id = id;
    d.append(el('div', 'margin:0 0 6px;font-size:13px;color:#e6ebf5', name));
    out.append(d);
    return d;
  };
  const row = (parent: HTMLElement): HTMLElement => {
    const r = el('div', 'display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end');
    parent.append(r);
    return r;
  };
  const cell = (
    r: HTMLElement,
    b: PixelBuffer,
    scale: number,
    label: string,
    ground = false,
  ): void => {
    const box = el('div', 'display:flex;flex-direction:column;font-size:10px;color:#8a93a6');
    const c = toCanvas(b, scale);
    c.style.background = ground ? (CSS_BG[1] as string) : (CSS_BG[0] as string);
    box.append(c, label);
    r.append(box);
  };

  const hero = section(`UTSC Ember in the Dark, CV-77: side view, 440 px (${k}x)`, 'ember-side');
  cell(row(hero), emberSide(440, { charge: 0.8 }).buf, k, 'hero, Dawnbreaker charged');
  const ladder = section(
    'the size ladder: title 300 / 200, plot strip 96, 48, war table 24 (2x)',
    'ember-ladder',
  );
  const lr = row(ladder);
  for (const len of [300, 200, 96, 48, 24]) cell(lr, emberSide(len).buf, 2, `${len} px`);
  const charge = section('the Dawnbreaker: dark, charging, charged (bow, 4x)', 'ember-charge');
  const cr = row(charge);
  for (const c of [0, 0.5, 1]) {
    const e = emberSide(440, { charge: c, plume: false });
    const crop = new PixelBuffer(110, 60);
    for (let y = 0; y < 60; y++)
      for (let x = 0; x < 110; x++) crop.set(x, y, e.buf.get(e.bow.x - 100 + x, e.bow.y - 30 + y));
    cell(cr, crop, 4, `charge ${c}`);
  }
  const quarter = section('3/4 view, starboard bow quarter (rig)', 'ember-quarter');
  cell(row(quarter), emberQuarter(0.8).buf, k, 'quarter, 0.8 px a unit');
  const flame = section('the Undying Flame: 7, 9, 11, 15, 19 px (6x)', 'ember-flame');
  const fr = row(flame);
  for (const n of [7, 9, 11, 15, 19]) {
    const b = new PixelBuffer(n + 4, n + 4);
    b.px.fill(SPACE[2] as number);
    undyingFlame(b, 2, 2, n);
    cell(fr, b, 6, `${n} px`);
  }

  const kin = section(
    'Kindlings in flight: K-03 and K-12, every view (4x), the 16 x 8 swarm sprite',
    'kindling',
  );
  for (const n of [3, 12]) {
    const r = row(kin);
    for (const v of KINDLING_VIEWS) cell(r, kindlingFlight(n, v), 4, `${kindlingLabel(n)} ${v}`);
  }
  const sr = row(kin);
  cell(sr, kindlingSwarm(), 6, 'swarm 16x8');
  const wing = new PixelBuffer(130, 50);
  for (let i = 0; i < 16; i++)
    wing.blit(kindlingSwarm(), 4 + ((i * 53) % 7) * 16 + (i % 2) * 6, 3 + ((i * 29) % 5) * 9);
  cell(sr, wing, 4, 'the wing (16)');

  const marks = section(
    'war table: wreck markers K-01 to K-16 (name in the log), beacon fix (3x)',
    'kindling-table',
  );
  const mr = row(marks);
  for (let n = 1; n <= 16; n++)
    cell(
      mr,
      kindlingWreckMarker(n, n % 2),
      3,
      `${kindlingLabel(n)} ${KINDLING_NAMES[n - 1] ?? ''}`,
      true,
    );
  cell(mr, kindlingBeaconFix(), 3, 'beacon fix', true);

  const crash = section(
    'battle: the crash site landmark, K-03, at the 4 camera rotations (3x)',
    'kindling-crash',
  );
  const kr = row(crash);
  for (let r = 0; r < 4; r++) cell(kr, kindlingCrashSite(3, r).buf, 3, `rotation ${r}`, true);

  const hull = section(
    'the cutaway: the outer hull over the decks (1x and the tower at 3x)',
    'ember-hull',
  );
  const bd = backdrop(1100);
  const strip = new PixelBuffer(1100, 260);
  for (let y = 0; y < 260; y++) for (let x = 0; x < 1100; x++) strip.set(x, y, bd.get(x, y + 140));
  cell(row(hull), strip, 1, 'backdrop band');
  const tower = new PixelBuffer(360, 230);
  for (let y = 0; y < 230; y++) for (let x = 0; x < 360; x++) tower.set(x, y, bd.get(x, y + 140));
  cell(row(hull), tower, 3, 'tower and cradles');

  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}
