/**
 * Dev lab for the P7 prologue art (pixel-lab.html?only=prologue[&s=3][&sec=strip]): Steadfast and its fall, mock plot
 * strips for the three engagements (the Ember, the contacts, volleys and the Dawnbreaker over the starfield band), every
 * ship and effect key, the engagement icons, and the title's portrait and landscape layouts. Labels are dev text (DOM).
 */
import { PixelBuffer } from '../buffer';
import { toCanvas } from '../canvas';
import { ENGAGEMENT_ICONS, engagementIcon } from '../icons/engagementIcons';
import { titleScene } from '../title';
import { emberQuarter } from '../ember/quarter';
import { prologueKeys as K, prologueTextures } from './index';

export function runPrologueLab(out: HTMLElement, q: URLSearchParams): void {
  const t0 = performance.now();
  const k = Number(q.get('s') ?? 3);
  const only = q.get('sec');
  const want = (s: string): boolean => !only || only === s;
  const art = new Map(prologueTextures().map((t) => [t.key, t.make()]));
  const get = (key: string): PixelBuffer => art.get(key) ?? new PixelBuffer(1, 1);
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
    bg = '#0a0d1a',
  ): void => {
    const box = el('div', 'display:flex;flex-direction:column;font-size:10px;color:#8a93a6');
    const c = toCanvas(b, scale);
    c.style.background = bg;
    box.append(c, label);
    r.append(box);
  };

  /** A mock strip: the band tiled, the Ember at the left, contacts at the right, extras over them. */
  const strip = (
    contacts: { key: string; x: number; y: number }[],
    extra: (b: PixelBuffer) => void,
    ember = K.ember(1),
  ): PixelBuffer => {
    const W = 320;
    const H = 72;
    const b = new PixelBuffer(W, H);
    const band = get(K.band);
    for (let x = 0; x < W; x += band.w) for (let y = 0; y < H; y += band.h) b.blit(band, x, y);
    const e = get(ember);
    b.blit(e, 8, Math.round(H / 2 - e.h / 2));
    for (const c of contacts) b.blit(get(c.key), c.x, c.y);
    extra(b);
    return b;
  };
  const tile = (b: PixelBuffer, key: string, x0: number, x1: number, y: number): void => {
    const t = get(key);
    for (let x = x0; x < x1; x += t.w) b.blit(t, x, y - (t.h >> 1));
  };

  if (want('strip')) {
    const s = section(`the plot strip, mock-ups at ${k}x (320 x 72 art px)`, 'strip');
    cell(
      row(s),
      strip([{ key: K.contact('sparring_frigate', '1'), x: 236, y: 26 }], (b) => {
        b.blit(get(K.volley('drill', 0)), 150, 34);
        b.blit(get(K.volley('drill', 1)), 190, 38);
        b.blit(get(K.brace(0)), 0, 14);
      }),
      k,
      'the exercise: the sparring frigate (struck once), drill rounds, Brace up',
    );
    cell(
      row(s),
      strip(
        [{ key: K.contact('sparring_frigate', '2'), x: 236, y: 26 }],
        (b) => {
          b.blit(get(K.flare(1)), 98, 26);
          tile(b, K.beam(1), 108, 238, 36);
          b.blit(get(K.hit(1)), 240, 22);
        },
        K.ember(3),
      ),
      k,
      'the exercise: the Dawnbreaker fires (charge 3)',
    );
    cell(
      row(s),
      strip(
        [
          { key: K.contact('defense_fleet', '1'), x: 120, y: 2 },
          { key: K.contact('harvest_fleet', 'feeding'), x: 222, y: 0 },
        ],
        (b) => {
          b.blit(get(K.hit(2)), 150, 20);
          b.blit(get(K.hit(1)), 200, 44);
        },
      ),
      k,
      'the Fall: the defense fleet holds the harvest fleet',
    );
    cell(
      row(s),
      strip(
        [
          { key: K.contact('vigil', 'charging'), x: 230, y: 10 },
          { key: K.contact('swarm', '3.0'), x: 176, y: 2 },
          { key: K.wing(12, 0), x: 110, y: 22 },
        ],
        (b) => {
          b.blit(get(K.kindlingFall(0)), 150, 50);
          b.blit(get(K.volley('live', 0)), 160, 20);
        },
      ),
      k,
      'the ambush: the Vigil and a swarm, the wing (12 left) screening',
    );
    cell(
      row(s),
      strip(
        [
          { key: K.contact('vigil', 'firing'), x: 230, y: 10 },
          { key: K.contact('swarm', '1.1'), x: 176, y: 2 },
        ],
        (b) => {
          tile(b, K.lance(0), 108, 232, 36);
          b.blit(get(K.lanceImpact(1)), 96, 28);
        },
        K.ember(0),
      ),
      k,
      'the ambush: the last volley, a lance on the Ember',
    );
  }

  if (want('steadfast')) {
    const s = section('Steadfast and its fall: stages 0 to 4 (2x)', 'steadfast');
    const r = row(s);
    for (let i = 0; i < 5; i++) cell(r, get(K.steadfast(i)), 2, `stage ${i}`);
  }

  if (want('ships')) {
    const s = section(`every ship key (${k}x)`, 'ships');
    const r = row(s);
    for (const [key, b] of art)
      if (key.startsWith('prologue.strip.') && !key.includes('.wing.') && key !== K.band)
        cell(r, b, k, key.replace('prologue.strip.', ''));
    const w = row(s);
    for (const n of [16, 12, 8, 4, 1]) cell(w, get(K.wing(n, 0)), k, `wing ${n}`);
  }

  if (want('fx')) {
    const s = section(`effects (${k + 1}x)`, 'fx');
    const r = row(s);
    for (const [key, b] of art)
      if (key.startsWith('prologue.fx.')) cell(r, b, k + 1, key.replace('prologue.fx.', ''));
  }

  if (want('icons')) {
    const s = section('engagement icons: cards, pips, intent (6x)', 'icons');
    const r = row(s);
    for (const id of ENGAGEMENT_ICONS) cell(r, engagementIcon(id), 6, id, '#1b2030');
  }

  if (want('title')) {
    const s = section('the title: portrait 180 x 320 and landscape 400 x 225 (2x)', 'title');
    const r = row(s);
    cell(r, titleScene(180, 320), 2, 'portrait');
    cell(r, titleScene(400, 225), 2, 'landscape');
  }

  if (want('quarter')) {
    const s = section('the Ember, 3/4 view (2x)', 'quarter');
    cell(row(s), emberQuarter(0.8).buf, 2, 'quarter');
  }

  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}
