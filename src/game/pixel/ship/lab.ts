/**
 * Dev lab for the ship cutaway's M4c art (pixel-lab.html?only=m4c[&s=2]): the Point Defense and Chapel rooms at every
 * tier and width with the starfield behind their windows, the Memorial Wall's fill states, the boarding party, the
 * clamped Skiff, flak and Covering fire, the defense icons and the armed crew. Labels are dev text, not game strings.
 */
import { PixelBuffer } from '../buffer';
import { toCanvas } from '../canvas';
import { spaceTile } from './space';
import { shipRoom, type ShipRoomType } from './rooms';
import {
  BOARDER_FRAMES,
  FLAK_FRAMES,
  KILL_FRAMES,
  MEMORIAL_FILL,
  SKIFF_FRAMES,
  boarders,
  flak,
  memorial,
  skiff,
  skiffDown,
} from './defense';
import { HULL, SPACE } from '../palette';
import { DEFENSE_ICON_IDS, defenseIcon } from '../icons/defenseIcons';
import { scaleUp } from '../icons/sheet';
import { COLONIST_W, colonistFrame, colonistLook, type ColonistPose } from './colonist';
import { coveringFire } from '../eden/markers';
import { runOrderIcon } from '../eden/ui';

function el(tag: string, css: string, txt = ''): HTMLElement {
  const e = document.createElement(tag);
  e.style.cssText = css;
  e.textContent = txt;
  return e;
}

/** A room as the colony shows it: the starfield behind the windows, the base, the foreground over it. */
export function composedRoom(type: ShipRoomType, tier: number, cells: number): PixelBuffer {
  const a = shipRoom(type, tier, cells);
  const out = new PixelBuffer(a.base.w, a.base.h);
  const sp = spaceTile();
  for (const r of a.windows)
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) out.set(x, y, sp.get(x % sp.w, (y + 40) % sp.h));
  out.blit(a.base, 0, 0);
  out.blit(a.fg, 0, 0);
  return out;
}

export interface LabItem {
  name: string;
  buf: PixelBuffer;
}

export function runShipLab(
  out: HTMLElement,
  q: URLSearchParams,
  extra: () => { sec: string; items: LabItem[] }[] = () => [],
): void {
  const k = Number(q.get('s') ?? 2);
  const sections: { sec: string; items: LabItem[] }[] = [];
  for (const [type, widths] of [
    ['point_defense', [1, 2]],
    ['chapel', [1]],
  ] as const) {
    const items: LabItem[] = [];
    for (const cells of widths)
      for (const tier of [1, 2, 3])
        items.push({ name: `${type} t${tier} w${cells}`, buf: composedRoom(type, tier, cells) });
    sections.push({ sec: type, items });
  }
  const chapelWith = (step: number) => {
    const r = composedRoom('chapel', 2, 1);
    r.blit(memorial(step), 0, 0);
    return r;
  };
  sections.push({
    sec: 'memorial wall (chapel t2 + steps)',
    items: [0, 3, 6, 9, 12, 15]
      .filter((s) => s < MEMORIAL_FILL.length)
      .map((s) => ({ name: `step ${s} (${MEMORIAL_FILL[s]})`, buf: chapelWith(s) })),
  });
  const inRoom = (type: ShipRoomType, f: number) => {
    const r = composedRoom(type, 2, 1);
    r.blit(boarders(f), 0, 0);
    return r;
  };
  sections.push({
    sec: 'boarders',
    items: [
      ...Array.from({ length: BOARDER_FRAMES }, (_, f) => ({
        name: `frame ${f}`,
        buf: boarders(f),
      })),
      { name: 'in quarters (idle)', buf: inRoom('quarters', 0) },
      { name: 'in point defense (attack)', buf: inRoom('point_defense', 2) },
    ],
  });
  // the hull band: a strip of her back with the Skiff clamped and flak over it
  const hull = (f: number, withFlak: boolean) => {
    const out = new PixelBuffer(420, 360);
    out.rect(0, 0, 420, 360, SPACE[1]!);
    out.rect(0, 300, 420, 60, HULL[2]!);
    out.rect(0, 300, 420, 2, HULL[4]!);
    if (withFlak) out.blit(flak(f), 120 - 96, 300 - 240);
    const sk = skiff(f % SKIFF_FRAMES);
    out.blit(sk, 300 - 80, 300 - 100);
    if (withFlak && f >= 0) out.blit(skiffDown(f % KILL_FRAMES), 160, 90);
    return out;
  };
  sections.push({
    sec: 'skiff, flak',
    items: [
      ...Array.from({ length: SKIFF_FRAMES }, (_, f) => ({ name: `skiff ${f}`, buf: skiff(f) })),
      ...Array.from({ length: FLAK_FRAMES }, (_, f) => ({ name: `flak ${f}`, buf: flak(f) })),
      ...Array.from({ length: KILL_FRAMES }, (_, f) => ({ name: `down ${f}`, buf: skiffDown(f) })),
      { name: 'hull scene 0', buf: hull(0, true) },
      { name: 'hull scene 1', buf: hull(1, true) },
    ],
  });
  sections.push({
    sec: 'icons (16 px, shown 2x more)',
    items: [
      ...DEFENSE_ICON_IDS.map((id) => ({ name: id, buf: scaleUp(defenseIcon(id), 2) })),
      { name: 'eden order covering', buf: runOrderIcon('covering') },
      { name: 'eden covering 0', buf: coveringFire(0) },
      { name: 'eden covering 1', buf: coveringFire(1) },
    ],
  });
  const crew: LabItem[] = [];
  for (const [id, outfit] of [
    ['c3', 'jumpsuit'],
    ['c8', 'casual'],
    ['c12', 'labcoat'],
  ] as const) {
    const frames: [ColonistPose, number][] = [
      ['idle', 0],
      ['walk', 1],
      ['walk', 3],
      ['work', 0],
      ['work', 1],
    ];
    const strip = new PixelBuffer(COLONIST_W * (frames.length + 1), 72);
    strip.blit(colonistFrame(colonistLook(id, outfit), 'idle', 0), 0, 0);
    frames.forEach(([p, f], i) =>
      strip.blit(
        colonistFrame(colonistLook(id, outfit, undefined, true), p, f),
        (i + 1) * COLONIST_W,
        0,
      ),
    );
    crew.push({ name: `${outfit}: unarmed, armed idle/walk/walk/aim/fire`, buf: strip });
  }
  sections.push({ sec: 'armed crew', items: crew });
  sections.push(...extra());
  const only = q.get('sec');
  for (const s of sections) {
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
