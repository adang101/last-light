/**
 * Dev lab for the Signal's art (M4d), pixel-lab.html?only=signal[&s=2][&sec=core]: the Dampener Core and the Comms
 * Array at every tier with the starfield behind their windows and their working frames, the Dampener Pylon and its
 * field on a patch of the war table, the Signature pulse levels and quiet zones, the recon sweep and the Pale recon
 * craft, and the Signal icons. Labels are dev text, not game strings.
 */
import { PixelBuffer } from './buffer';
import { toCanvas } from './canvas';
import { composedRoom } from './ship/lab';
import { COMMS_FRAMES, CORE_FRAMES, coreActive, commsActive } from './ship/signal';

export interface LabItem {
  name: string;
  buf: PixelBuffer;
}
export interface LabSection {
  sec: string;
  items: LabItem[];
}

function el(tag: string, css: string, txt = ''): HTMLElement {
  const e = document.createElement(tag);
  e.style.cssText = css;
  e.textContent = txt;
  return e;
}

function rooms(): LabSection[] {
  const out: LabSection[] = [];
  for (const [type, cells] of [
    ['dampener_core', 2],
    ['comms_array', 1],
  ] as const) {
    const items: LabItem[] = [];
    for (const tier of [1, 2, 3])
      items.push({ name: `${type} t${tier}`, buf: composedRoom(type, tier, cells) });
    out.push({ sec: type, items });
  }
  const over = (base: PixelBuffer, o: PixelBuffer) => {
    base.blit(o, 0, 0);
    return base;
  };
  out.push({
    sec: 'dampener_core working',
    items: Array.from({ length: CORE_FRAMES }, (_, f) => ({
      name: `t${(f % 3) + 1} frame ${f}`,
      buf: over(composedRoom('dampener_core', (f % 3) + 1, 2), coreActive(f)),
    })),
  });
  const comms: LabItem[] = [];
  for (const mode of ['broadcast', 'tight'] as const)
    for (let f = 0; f < COMMS_FRAMES; f++)
      comms.push({
        name: `${mode} t${f + 1} frame ${f}`,
        buf: over(composedRoom('comms_array', f + 1, 1), commsActive(mode, f)),
      });
  out.push({ sec: 'comms_array on the air', items: comms });
  return out;
}

export function signalSections(): LabSection[] {
  return [...rooms()];
}

export function runSignalLab(out: HTMLElement, q: URLSearchParams): void {
  const k = Number(q.get('s') ?? 2);
  const only = q.get('sec');
  for (const s of signalSections()) {
    if (only && !s.sec.startsWith(only)) continue;
    const d = el('div', 'padding:10px 14px');
    d.append(el('div', 'margin:0 0 8px;font-size:13px;color:#e6ebf5', s.sec));
    const row = el('div', 'display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end');
    for (const it of s.items) {
      const c = el('div', 'display:flex;flex-direction:column;gap:3px');
      const cv = toCanvas(it.buf, k);
      cv.style.background = '#1d212c';
      c.append(cv, el('div', 'color:#8a93a6', it.name));
      row.append(c);
    }
    d.append(row);
    out.append(d);
  }
  (window as unknown as Record<string, unknown>).labDone = true;
}
