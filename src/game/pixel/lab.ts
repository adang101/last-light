/**
 * Dev lab for the pixel-art style test (pixel-lab.html). Everything is painted at 1x into indexed
 * buffers and shown with whole-number nearest-neighbour scaling. Sections:
 *   ?only=sheet   the Rifleman: 8 facings x (idle 4 frames, aim, downed 2 frames) at 3x, then 1x
 *   ?only=aegis   the Aegis Sentinel: 8 facings x 4 idle frames at 3x, then 1x
 *   ?only=battle  the mock battle: a 6 x 6 Eden patch with cover and units, at 3x (animated)
 *   ?only=room    the Quarters cutaway at 3x, then at 2x with the parallax layers shifted
 *   ?only=one&f=SE&pose=aim&s=8   one pose blown up, for close review
 * With no `only`, every section in turn. Labels are dev text (DOM), not game strings.
 */
import { SENTINEL_FRAMES, sentinelFrame } from './aegis';
import { battlePatch } from './battle';
import type { PixelBuffer } from './buffer';
import { toCanvas } from './canvas';
import { PALETTE } from './palette';
import { quartersRoom } from './room';
import { FACINGS, SOLDIER_FRAMES, SOLDIER_POSES, soldierFrame, type SoldierPose } from './soldier';

const out = document.getElementById('out') as HTMLElement;
const q = new URLSearchParams(location.search);
const only = q.get('only');

function el(tag: string, css: string, txt = ''): HTMLElement {
  const e = document.createElement(tag);
  e.style.cssText = css;
  e.textContent = txt;
  return e;
}

function section(name: string, id: string): HTMLElement {
  const d = el('div', 'padding:14px 18px;display:inline-block;vertical-align:top');
  d.id = id;
  d.append(el('div', 'margin:0 0 10px;font-size:13px;color:#e6ebf5', name));
  out.append(d);
  return d;
}

function row(parent: HTMLElement, name: string, w: number): HTMLElement {
  const r = el('div', 'display:flex;gap:4px;align-items:flex-end;margin-bottom:4px');
  r.append(el('div', `width:${w}px;color:#8a93a6;align-self:center`, name));
  parent.append(r);
  return r;
}

function cell(b: PixelBuffer, scale: number, bg = '#1d212c'): HTMLElement {
  const c = toCanvas(b, scale);
  c.style.background = bg;
  return c;
}

function colours(bs: PixelBuffer[]): number {
  const s = new Set<number>();
  for (const b of bs) for (const c of b.colours()) s.add(c);
  return s.size;
}

function sheet(scale: number): void {
  const s = section(
    `UTSC Marine, rifleman  ${scale}x  (80x80 cells, feet at 40,66)`,
    `sheet${scale}`,
  );
  const head = row(s, '', 64);
  for (const f of FACINGS)
    head.append(el('div', `width:${64 * scale}px;text-align:center;color:#8a93a6`, f));
  const all: PixelBuffer[] = [];
  for (const pose of SOLDIER_POSES)
    for (let fr = 0; fr < SOLDIER_FRAMES[pose]; fr++) {
      const r = row(s, `${pose} ${fr}`, 64);
      for (const f of FACINGS) {
        const b = soldierFrame(f, pose, fr);
        all.push(b);
        r.append(cell(b, scale));
      }
    }
  s.append(el('div', 'color:#8a93a6;margin-top:6px', `${colours(all)} colours across the sheet`));
}

function aegis(scale: number): void {
  const s = section(`Aegis Sentinel  ${scale}x  (64x80 cells)`, `aegis${scale}`);
  const head = row(s, '', 64);
  for (const f of FACINGS)
    head.append(el('div', `width:${64 * scale}px;text-align:center;color:#8a93a6`, f));
  const all: PixelBuffer[] = [];
  for (let fr = 0; fr < SENTINEL_FRAMES; fr++) {
    const r = row(s, `idle ${fr}`, 64);
    for (const f of FACINGS) {
      const b = sentinelFrame(f, fr);
      all.push(b);
      r.append(cell(b, scale));
    }
  }
  s.append(el('div', 'color:#8a93a6;margin-top:6px', `${colours(all)} colours across the sheet`));
}

function battle(): void {
  const s = section('Eden battle patch  3x  (64x32 tiles, 6x6)', 'battle');
  const frames = [0, 1, 2, 3].map((f) => toCanvas(battlePatch(f), 3));
  const host = el('div', '');
  host.append(frames[0] as HTMLCanvasElement);
  s.append(host);
  let i = 0;
  if (!q.has('still'))
    setInterval(() => {
      i = (i + 1) % frames.length;
      host.replaceChildren(frames[i] as HTMLCanvasElement);
    }, 320);
}

function room(): void {
  const s = section('Quarters (2 cells, 352x148)  3x', 'room');
  s.append(toCanvas(quartersRoom(2, 0, 0), 3));
  const s2 = section('parallax: camera panned left / right (2x)', 'parallax');
  const r = el('div', 'display:flex;gap:12px');
  r.append(toCanvas(quartersRoom(2, -12, 1), 2), toCanvas(quartersRoom(2, 12, 1), 2));
  s2.append(r);
}

function palette(): void {
  const s = section(`palette (${PALETTE.length - 1} colours)`, 'palette');
  const r = el('div', 'display:flex;flex-wrap:wrap;width:640px;gap:2px');
  PALETTE.slice(1).forEach((c) => r.append(el('div', `width:18px;height:18px;background:${c}`)));
  s.append(r);
}

if (only === 'one') {
  const s = section('zoom', 'one');
  const r = row(s, '', 0);
  for (const f of FACINGS)
    if (!q.get('f') || q.get('f') === f)
      r.append(
        cell(soldierFrame(f, (q.get('pose') ?? 'idle') as SoldierPose, 0), Number(q.get('s') ?? 6)),
      );
} else {
  if (!only || only === 'sheet') {
    sheet(3);
    sheet(1);
  }
  if (!only || only === 'aegis') {
    aegis(3);
    aegis(1);
  }
  if (!only || only === 'battle') battle();
  if (!only || only === 'room') room();
  if (!only || only === 'palette') palette();
}

// P3 portraits and icons (labSheets.ts): ?only=p3 for all, or one sheet by name; &s= the scale (default 4).
const P3 = ['portraits', 'soldiers', 'soldierIcons', 'researchIcons', 'small'];
if (only === 'p3' || (only && P3.includes(only)))
  void import('./icons/labSheets').then((m) => {
    const t0 = performance.now();
    const k = Number(q.get('s') ?? 4);
    for (const name of only === 'p3' ? P3 : [only]) {
      const b = m.LAB_SHEETS[name]!();
      section(`P3 ${name}  ${k}x`, `p3-${name}`).append(cell(b, k));
    }
    (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
  });

// P1 battle-unit sections live in labUnits.ts (loaded only when asked for: they bake whole atlases).
if (only && ['roster', 'unit', 'classes', 'enemies', 'mock', 'timing'].includes(only))
  void import('./labUnits').then((m) => m.runUnitLab(only, q, out));

// P4 war table (eden/lab.ts): ?only=eden[&frame=tile][&s=4]
if (only === 'eden') void import('./eden/lab').then((m) => m.runEdenLab(out, q));

// M4c ship defense art (ship/lab.ts): ?only=m4c[&s=2][&sec=chapel]
if (only === 'm4c') void import('./ship/lab').then((m) => m.runShipLab(out, q));

// P7 the Ember and the Kindlings (ember/lab.ts): ?only=ember[&s=2]
if (only === 'ember') void import('./ember/lab').then((m) => m.runEmberLab(out, q));

// P7 the prologue: Steadfast, the plot strip's ships and effects, the engagement icons (prologue/lab.ts):
// ?only=prologue[&s=3][&sec=strip|steadfast|ships|fx|icons|title|quarter]
if (only === 'prologue') void import('./prologue/lab').then((m) => m.runPrologueLab(out, q));

// M4d the Signal (signalLab.ts): ?only=signal[&s=2][&sec=dampener_core|comms_array|pylon|pulse|sweep|icons]
if (only === 'signal') void import('./signalLab').then((m) => m.runSignalLab(out, q));

// M4e the ground war (groundwarLab.ts): ?only=groundwar[&s=2][&sec=units|pods|board|rooms|table|icons]
if (only === 'groundwar') void import('./groundwarLab').then((m) => m.runGroundwarLab(out, q));

// M4f the Act II regions (regionsSections.ts): ?only=regions[&s=2][&sec=table|rooms|bays|icons]
if (only === 'regions')
  void Promise.all([import('./groundwarLab'), import('./regionsSections')]).then(([m, r]) =>
    m.runSections(out, q, r.regionsSections),
  );

// M4g Act II's story (actTwoSections.ts): ?only=act2[&s=2][&sec=plough|table|cards|portraits|icons]
if (only === 'act2')
  void Promise.all([import('./groundwarLab'), import('./actTwoSections')]).then(([m, r]) =>
    m.runSections(out, q, r.actTwoSections),
  );

// M4k the calls from Eden (callSections.ts): ?only=calls[&s=2][&sec=table|cards|icons|battle|pieces|probe]
if (only === 'calls')
  void Promise.all([import('./groundwarLab'), import('./callSections')]).then(([m, r]) =>
    m.runSections(out, q, r.callSections),
  );

// M4h the accessibility options (accessLab.ts): ?only=access[&s=2][&sec=groups|contrast|fonts]
if (only === 'access') void import('./accessLab').then((m) => m.runAccessLab(out, q));

// M4i the Store (storeSections.ts): ?only=store[&s=2][&sec=packs|icons|header|contrast]
if (only === 'store')
  void Promise.all([import('./groundwarLab'), import('./storeSections')]).then(([m, r]) =>
    m.runSections(out, q, r.storeSections),
  );

// K3 the ship battle, everything moving (shipbattle/gallery.ts): ?only=shipbattle[&sec=battle|enemies|rooms|deaths|hull|fx|
// screens|wing|jump|slip|worlds|cards|crew|work|icons|deck][&s=2][&reduced=1][&t=1200][&mock=desktop|phone|phone1]
if (only === 'shipbattle')
  void import('./shipbattle/gallery').then((m) => m.runBattleGallery(out, q));
