/**
 * Dev lab for the ground war's art (M4e), pixel-lab.html?only=groundwar[&s=2][&sec=units]: the Cinders beside the
 * line troopers, the support units in battle at every facing, the drop pod's fall, impact and open frames, the
 * Sabotage and Rescue objective sprites on a patch of the board, the Drop Bay, Weapons Deck and Hangar at every tier
 * with their state overlays, the war table's pylon, strike and drop markers, and the icons. Labels are dev text, not
 * game strings.
 */
import { toCanvas } from './canvas';
import { groundwarSections, type LabSection } from './groundwarSections';

function el(tag: string, css: string, txt = ''): HTMLElement {
  const e = document.createElement(tag);
  e.style.cssText = css;
  e.textContent = txt;
  return e;
}

export function runGroundwarLab(out: HTMLElement, q: URLSearchParams): void {
  runSections(out, q, groundwarSections);
}

/** Lay a DOM-free list of sections out on the lab page (also the M4f regions lab's). */
export function runSections(
  out: HTMLElement,
  q: URLSearchParams,
  sections: (only: string | null) => LabSection[],
): void {
  const k = Number(q.get('s') ?? 2);
  const only = q.get('sec');
  for (const s of sections(only)) {
    const d = el('div', 'padding:10px 14px');
    d.append(el('div', 'margin:0 0 8px;font-size:13px;color:#e6ebf5', s.sec));
    const row = el('div', 'display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end');
    for (const it of s.items) {
      const c = el('div', 'display:flex;flex-direction:column;gap:3px;align-items:flex-start');
      const cv = toCanvas(it.buf, k * (it.k ?? 1));
      cv.style.background = it.bg ?? '#1d212c';
      c.append(cv, el('div', 'color:#8a93a6', it.name));
      row.append(c);
    }
    d.append(row);
    out.append(d);
  }
  (window as unknown as Record<string, unknown>).labDone = true;
}
