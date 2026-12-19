/**
 * Dev lab for the P4 war-table pixel art (pixel-lab.html?only=eden[&frame=tile|model|decal|...][&s=4]): every key
 * of the Eden art contract as a contact sheet at a whole-number scale. The composed map is in the art lab
 * (art-lab.html?eden=map&art=pixel). Labels are dev text (DOM), not game strings.
 */
import { edenTextures } from '../../eden/art';
import { toCanvas } from '../canvas';
import { edenPixelArt } from './index';

export function runEdenLab(out: HTMLElement, q: URLSearchParams): void {
  const t0 = performance.now();
  const art = edenPixelArt();
  const ms = performance.now() - t0;
  const k = Number(q.get('s') ?? 4);
  const only = q.get('frame');
  const head = document.createElement('div');
  head.style.cssText = 'padding:8px 14px;color:#e6ebf5';
  head.textContent = `P4 Eden war table: ${art.size} keys in ${Math.round(ms)} ms, ${k}x`;
  out.append(head);
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;padding:0 14px;align-items:flex-end';
  out.append(wrap);
  for (const t of edenTextures()) {
    if (only && t.frame !== only) continue;
    if (!only && t.frame === 'backdrop') continue;
    const b = art.get(t.key);
    if (!b) continue;
    const box = document.createElement('div');
    box.style.cssText = 'display:flex;flex-direction:column;font-size:10px;color:#8a93a6';
    const c = toCanvas(b, k);
    c.style.background = q.get('bg') ?? '#0d141b';
    box.append(c, t.key.replace(/^eden\./, ''));
    wrap.append(box);
  }
  (window as unknown as Record<string, unknown>).labDone = ms;
}
