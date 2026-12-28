/**
 * Dev lab for the P7 Ember and Kindling art (pixel-lab.html?only=ember[&s=2]): the Ember side-on at hero size and down
 * the size ladder (title, plot strip, war table), the Dawnbreaker's charge, the Undying Flame, the
 * Kindling (K-03), the war table's wreck markers for all sixteen and the beacon
 * fix, the crash site at the 4 camera rotations, and the cutaway's outer hull. Labels are dev text (DOM).
 */
import { PixelBuffer } from '../buffer';
import { toCanvas } from '../canvas';
import { SPACE } from '../palette';
import {
  KINDLING_NAMES,
  kindlingBeaconFix,
  kindlingCrashSite,
  kindlingLabel,
  kindlingWreckMarker,
} from './kindling';
import { frigate, smallFrigate } from '../ship/frigate';
import { undyingFlame } from './marks';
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
  const flame = section('the Undying Flame: 7, 9, 11, 15, 19 px (6x)', 'ember-flame');
  const fr = row(flame);
  for (const n of [7, 9, 11, 15, 19]) {
    const b = new PixelBuffer(n + 4, n + 4);
    b.px.fill(SPACE[2] as number);
    undyingFlame(b, 2, 2, n);
    cell(fr, b, 6, `${n} px`);
  }

  const kin = section(
    'the Kindling: under way, as the fight left her, and small (pictures, cards, maps)',
    'kindling',
  );
  const kw = row(kin);
  for (const state of ['fly0', 'burnt'] as const) cell(kw, frigate(3, state), 1, `K-03 ${state}`);
  const sr = row(kin);
  for (const w of [220, 122, 60, 40]) cell(sr, smallFrigate(w), 2, `${w} px`);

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

  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}
