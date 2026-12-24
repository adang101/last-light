/**
 * Dev lab for the Signal's art (M4d), pixel-lab.html?only=signal[&s=2][&sec=core]: the Dampener Core and the Comms
 * Array at every tier with the starfield behind their windows and their working frames, the Dampener Pylon and its
 * field on a patch of the war table, the Signature pulse levels and quiet zones, the recon sweep and the Pale recon
 * craft, and the Signal icons. Labels are dev text, not game strings.
 */
import { PixelBuffer } from './buffer';
import { toCanvas } from './canvas';
import { composedRoom } from './ship/lab';
import { SIGNAL_ICON_IDS, signalIcon } from './icons/signalIcons';
import { scaleUp } from './icons/sheet';
import { HEX_DIRECTIONS } from '../../shared/eden/hex';
import { AF } from './eden/inks';
import { improvementModel, settlementModel } from './eden/models';
import { terrainTile } from './eden/terrain';
import { tableBackdrop } from './eden/ui';
import {
  FIELD_FRAMES,
  QUIET_LEVELS,
  RECON_FRAMES,
  SIGNAL_LEVELS,
  SWEEP_ART,
  SWEEP_FRAMES,
  field,
  pulse,
  quiet as signalQuiet,
  quietEdge,
  reconCraft,
  sweep,
} from './eden/signal';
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

/** A patch of the war table (radius 2 round (0,0)) with the Signal laid on it, `frame` for the animated pieces. */
function boardPatch(frame: number, withSweep: boolean): PixelBuffer {
  const W = 300;
  const H = 230;
  const b = new PixelBuffer(W, H);
  b.blit(tableBackdrop(), -250, -160);
  const ox = W / 2;
  const oy = H / 2 + 8;
  const hexW = 32 * Math.sqrt(3);
  const at = (q: number, r: number) => ({
    x: Math.round(ox + hexW * (q + r / 2)),
    y: Math.round(oy + 24 * r),
  });
  const hexes: { q: number; r: number }[] = [];
  for (let q = -2; q <= 2; q++)
    for (let r = -2; r <= 2; r++) if (Math.abs(q + r) <= 2) hexes.push({ q, r });
  hexes.sort((a, c) => a.r - c.r || a.q - c.q);
  const dist = (h: { q: number; r: number }) =>
    (Math.abs(h.q) + Math.abs(h.r) + Math.abs(h.q + h.r)) / 2;
  const models: Record<string, () => PixelBuffer> = {
    '0,0': () => improvementModel('dampener_pylon'),
    '1,0': () => improvementModel('habitat'),
    '2,-1': () => settlementModel(2),
    '-1,2': () => improvementModel('mine'),
    '-2,1': () => improvementModel('sensor_mast'),
  };
  const pulses: Record<string, number> = { '1,0': 1, '2,-1': 3, '-1,2': 2, '-2,1': 4 };
  const T = AF.tile;
  const D = AF.decal;
  const M = AF.model;
  for (const h of hexes) {
    const p = at(h.q, h.r);
    const key = `${h.q},${h.r}`;
    const terr = (['flats', 'forest', 'ash', 'flats', 'canyon'] as const)[
      (h.q * 3 + h.r * 7 + 20) % 5
    ]!;
    b.blit(terrainTile(terr, models[key] ? 'site' : (h.q + h.r + 6) % 3), p.x - T.ax, p.y - T.ay);
    const decal = (d: PixelBuffer) => b.blit(d, p.x - D.ax, p.y - D.ay);
    if (dist(h) <= 1) {
      decal(signalQuiet(h.q === 0 && h.r === 0 ? 2 : 1));
      HEX_DIRECTIONS.forEach((d, i) => {
        if (dist({ q: h.q + d.q, r: h.r + d.r }) > 1) decal(quietEdge(i));
      });
    }
    if (h.q === 0 && h.r === 0) decal(field(frame));
    if (pulses[key]) decal(pulse(pulses[key], frame));
    const m = models[key];
    if (m) b.blit(m(), p.x - M.ax, p.y - M.ay);
  }
  if (withSweep) {
    const sw = sweep(frame);
    b.blit(sw, Math.round(W * 0.35) - SWEEP_ART.ax, -6);
  }
  return b;
}

function board(): LabSection[] {
  const scale = (x: PixelBuffer, k: number) => scaleUp(x, k);
  return [
    {
      sec: 'pylon and the Signature on the table (art px)',
      items: [0, 1, 2].map((f) => ({ name: `frame ${f}`, buf: boardPatch(f, false) })),
    },
    {
      sec: 'pieces (2x more)',
      items: [
        { name: 'pylon', buf: scale(improvementModel('dampener_pylon'), 2) },
        { name: 'sensor mast (for contrast)', buf: scale(improvementModel('sensor_mast'), 2) },
        ...Array.from({ length: FIELD_FRAMES }, (_, f) => ({
          name: `field ${f}`,
          buf: scale(field(f), 2),
        })),
        ...Array.from({ length: QUIET_LEVELS }, (_, l) => ({
          name: `quiet ${l + 1}`,
          buf: scale(signalQuiet(l + 1), 2),
        })),
        { name: 'quiet edge 0', buf: scale(quietEdge(0), 2) },
        ...Array.from({ length: SIGNAL_LEVELS }, (_, l) => ({
          name: `pulse ${l + 1}`,
          buf: scale(pulse(l + 1, 0), 2),
        })),
        ...Array.from({ length: RECON_FRAMES }, (_, f) => ({
          name: `recon ${f}`,
          buf: scale(reconCraft(f), 3),
        })),
      ],
    },
    {
      sec: 'sweep over the table',
      items: Array.from({ length: SWEEP_FRAMES }, (_, f) => ({
        name: `frame ${f}`,
        buf: boardPatch(f, true),
      })),
    },
  ];
}

export function signalSections(): LabSection[] {
  return [
    ...rooms(),
    ...board(),
    {
      sec: 'icons (16 px, shown 3x more)',
      items: SIGNAL_ICON_IDS.map((id) => ({ name: id, buf: scaleUp(signalIcon(id), 3) })),
    },
  ];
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
      const c = el('div', 'display:flex;flex-direction:column;gap:3px;align-items:flex-start');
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
