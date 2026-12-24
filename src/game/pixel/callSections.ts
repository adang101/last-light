/**
 * M4k: the calls lab's sections, DOM-free so the tests can paint them too: pixel-lab.html?only=calls
 * [&s=2][&sec=table|cards|icons|battle|pieces|probe].
 */
import {
  CALL_ARCHETYPES,
  CALL_LAST_HOURS,
  CALL_RING_LAST,
  CALL_RING_STEPS,
  PROBE_STATES,
  callRingKey,
  edenKeys,
} from '../eden/art';
import { CALL_REGIONS, CALL_TIMES } from '../calls/art';
import { bakeFrame, PIXEL_UNITS, unitShadow, type PixelUnitKind } from './atlas';
import { CALL_PROP_KINDS } from './boardCall';
import { propPiece, type PropKind } from './boardProps';
import { PixelBuffer } from './buffer';
import { pieceArt } from './eden/pieces';
import type { LabSection } from './groundwarSections';
import { CALL_DEFS } from './icons/callIcons';
import { regionIcon } from './icons/regionIcons';
import { statusIcon } from './icons/smallIcons';
import { GLASS, GRASS, ROCK, SHADOW, SOIL, type Ramp } from './palette';
import { DARKER, FOGGED } from './remap';
import { callPicture } from './story/callCards';

/** War-table pieces on one hex, back to front, the shadows shading what is under them. */
export function onTable(tile: string, keys: readonly string[]): PixelBuffer {
  const b = new PixelBuffer(76, 84);
  const base = pieceArt(tile);
  if (base) b.blit(base, 6, 2);
  for (const k of keys) {
    const p = pieceArt(k);
    if (!p) continue;
    const y0 = 2 + 52 - (p.h === 64 ? 44 : 28);
    for (let y = 0; y < p.h; y++)
      for (let x = 0; x < p.w; x++) {
        const c = p.get(x, y);
        if (c) b.set(x + 6, y + y0, c === SHADOW ? (FOGGED[b.get(x + 6, y + y0)] as number) : c);
      }
  }
  return b;
}

const GROUNDS = [
  edenKeys.terrain('flats', 0),
  edenKeys.site('ash'),
  edenKeys.lookSite('fused'),
  edenKeys.site('canyon'),
  edenKeys.look('farmland', 1),
];

function table(): LabSection[] {
  const at = (i: number): string => GROUNDS[i % GROUNDS.length]!;
  const HOUR = 60;
  return [
    {
      sec: 'calls on the table: marker and ring, the hours running out from one to the next',
      items: CALL_ARCHETYPES.map((id, i) => ({
        name: id,
        buf: onTable(at(i), [
          edenKeys.callRing(CALL_RING_STEPS - i),
          edenKeys.callMarker(id),
          ...(i === 1 || i === 6 ? [edenKeys.callLink] : []),
          ...(i === 3 ? [edenKeys.callLead] : []),
        ]),
        k: 2,
      })),
    },
    {
      sec: 'the pulse frame; then the last hours, both frames',
      items: [
        ...CALL_ARCHETYPES.map((id, i) => ({
          name: 'pulse',
          buf: onTable(at(i), [edenKeys.callRing(8), edenKeys.callMarker(id, 1)]),
          k: 2,
        })),
        ...Array.from({ length: CALL_RING_LAST }, (_, i) => i).flatMap((i) =>
          [0, 1].map((f) => ({
            name: `last ${i + 1} ${f}`,
            buf: onTable(at(i), [
              callRingKey(((i + 1) * CALL_LAST_HOURS * HOUR) / CALL_RING_LAST, 20 * HOUR, f),
              edenKeys.callMarker(CALL_ARCHETYPES[i * 2]!, f),
            ]),
            k: 2,
          })),
        ),
      ],
    },
    {
      sec: 'spent',
      items: CALL_ARCHETYPES.map((id, i) => ({
        name: id,
        buf: onTable(at(i), [edenKeys.callSpent(id)]),
        k: 2,
      })),
    },
  ];
}

const cards = (): LabSection[] =>
  CALL_ARCHETYPES.map((id, i) => ({
    sec: id,
    items: CALL_TIMES.map((time, k) => {
      const region = id === 'storm_salvage' ? 'glass_flats' : CALL_REGIONS[(i + k) % 3]!;
      return { name: `${region} ${time}`, buf: callPicture(id, region, time), k: 1 };
    }),
  }));

const icons = (): LabSection[] => [
  {
    sec: 'the calls chip, time, pair, lead; twists; pays; costs; the guest and the courier in battle',
    items: [
      ...Object.keys(CALL_DEFS).flatMap((id) => [
        { name: id.replace('call.', ''), buf: regionIcon(id), k: 3 },
        { name: '', buf: regionIcon(id) },
      ]),
      ...['guest', 'courier'].map((id) => ({ name: id, buf: statusIcon(id), k: 3 })),
    ],
  },
];

/** What stands on a tile of a patch: a board piece or a unit. */
type Standing =
  | { piece: PropKind; at: readonly [number, number]; rot?: number }
  | { unit: PixelUnitKind; at: readonly [number, number]; facing?: number; mark?: string };

/** A 5 x 5 patch of the battle board with things standing on it, back to front as the battle stacks them. */
export function patch(soil: Ramp, things: readonly Standing[], burnt = false): PixelBuffer {
  const b = new PixelBuffer(340, 250);
  const [cx, cy] = [170, 152];
  for (let gx = -2; gx <= 2; gx++)
    for (let gy = -2; gy <= 2; gy++)
      for (let t = -32; t <= 32; t++) {
        const y = 16 - Math.floor(Math.abs(t) / 2);
        const [px, py] = [cx + (gx - gy) * 32 + t, cy + (gx + gy) * 16];
        const r = burnt && Math.abs(gx) + Math.abs(gy) < 2 ? SOIL : soil;
        for (let i = -y; i <= y; i++)
          b.set(px, py + i, r[Math.abs(i) === y ? 2 : r === soil ? 3 : 1] as number);
      }
  const depth = (s: Standing): number => s.at[0] + s.at[1];
  const order = [...things].sort((p, q) => depth(p) - depth(q));
  for (const s of order) {
    const x = cx + Math.round((s.at[0] - s.at[1]) * 32);
    const y = cy + Math.round((s.at[0] + s.at[1]) * 16);
    if ('piece' in s) {
      const p = propPiece(s.piece, s.rot ?? 0);
      b.blit(p.buf, x - p.ax, y - p.ay);
      continue;
    }
    const spec = PIXEL_UNITS[s.unit];
    const sh = unitShadow(spec);
    for (let j = 0; j < sh.buf.h; j++)
      for (let i = 0; i < sh.buf.w; i++)
        if (sh.buf.get(i, j)) {
          const [u, v] = [x - sh.ax + i, y - sh.ay + j];
          b.set(u, v, DARKER[b.get(u, v)] as number);
        }
    b.blit(bakeFrame(s.unit, 'idle', s.facing ?? 0, 0), x - spec.anchor.x, y - spec.anchor.y);
    if (s.mark) b.blit(statusIcon(s.mark), x - 4, y - 60);
  }
  return b;
}

function battle(): LabSection[] {
  const item = (name: string, buf: PixelBuffer) => ({ name, buf });
  return [
    {
      sec: 'the calls on the board',
      items: [
        item(
          'pod_beacon (and a guest)',
          patch(
            ROCK,
            [
              { piece: 'call_pod0', at: [0, 0] },
              { piece: 'call_berm', at: [-1, 0] },
              { piece: 'call_berm', at: [-1, -1], rot: 1 },
              { piece: 'call_berm_low', at: [0, -1] },
              { piece: 'survivor_wave', at: [1, 0] },
              { piece: 'survivor', at: [0, 1] },
              { unit: 'rifleman', at: [2, -1], facing: 3, mark: 'guest' },
            ],
            true,
          ),
        ),
        item(
          'supply_column',
          patch(GRASS, [
            { piece: 'call_carrier', at: [-1, -1] },
            { piece: 'call_carrier', at: [0, -1] },
            { piece: 'call_carrier_spent', at: [2, -1] },
            { unit: 'warden', at: [0, 1] },
            { unit: 'mote', at: [-1, 1] },
          ]),
        ),
        item(
          'downed_drone',
          patch(SOIL, [
            { piece: 'call_drone0', at: [0, 0] },
            { unit: 'skitter', at: [-1, 1] },
            { unit: 'engineer', at: [1, 0], facing: 3 },
          ]),
        ),
        item(
          'precursor_cache, hard_light',
          patch(GLASS, [
            { piece: 'call_cache0', at: [1, 0] },
            { piece: 'hard_light0', at: [-1, 1] },
            { unit: 'warden', at: [-1, -1] },
            { unit: 'skitter', at: [1, 2] },
          ]),
        ),
        item(
          'listening_post',
          patch(GRASS, [
            { piece: 'listening_core0', at: [0.5, 0.5] },
            { piece: 'charge0', at: [2, 0] },
            { unit: 'scout', at: [2, 1], facing: 3 },
            { unit: 'skitter', at: [-1, 1] },
          ]),
        ),
        item(
          'cut_off_crew',
          patch(SOIL, [
            { piece: 'captive', at: [0.05, 0.05] },
            { piece: 'holding_pen', at: [0, 0] },
            { piece: 'captive_free', at: [1, 1] },
            { unit: 'warden', at: [-1, 1] },
          ]),
        ),
        item(
          'courier_hunt, no_dropship',
          patch(ROCK, [
            { unit: 'stalker', at: [0, 0], facing: 1, mark: 'courier' },
            { piece: 'walk_out', at: [2, 0] },
            { unit: 'marksman', at: [1, 1], facing: 4 },
          ]),
        ),
        item(
          'storm_salvage',
          patch(GLASS, [
            { piece: 'call_salvage', at: [-1, 0] },
            { piece: 'call_salvage', at: [-1, -1] },
            { piece: 'call_salvage_b', at: [1, 0] },
            { unit: 'heavy', at: [1, 1], facing: 4 },
          ]),
        ),
        item(
          'quiet_ground',
          patch(GRASS, [
            { piece: 'call_console0', at: [0, 0] },
            { unit: 'skitter', at: [-1, 1] },
            { unit: 'mote', at: [1, -1] },
          ]),
        ),
      ],
    },
  ];
}

const pieces = (): LabSection[] => [
  {
    sec: 'every piece of the calls set (rotation 0)',
    items: CALL_PROP_KINDS.map((k) => ({ name: k, buf: propPiece(k, 0).buf })),
  },
  {
    sec: 'every rotation',
    items: (
      [
        'hard_light0',
        'call_pod0',
        'call_drone0',
        'call_cache0',
        'listening_core0',
        'call_carrier',
      ] as const
    ).flatMap((k) => [0, 1, 2, 3].map((r) => ({ name: `${k} r${r}`, buf: propPiece(k, r).buf }))),
  },
];

const probe = (): LabSection[] => [
  {
    sec: 'the probe wreck, and what the story does to it',
    items: [
      ...[edenKeys.feature('probe'), ...PROBE_STATES.map((p) => edenKeys.probe(p))].map((k) => ({
        name: k,
        buf: onTable(edenKeys.lookSite('fused'), [k]),
        k: 3,
      })),
      ...['wreck.strip', 'wreck.bury', 'wreck.skiff'].map((id) => ({
        name: id,
        buf: regionIcon(id),
        k: 3,
      })),
    ],
  },
];

const ALL: Record<string, () => LabSection[]> = { table, cards, icons, battle, pieces, probe };

export function callSections(only?: string | null): LabSection[] {
  return Object.entries(ALL).flatMap(([name, make]) => (!only || only === name ? make() : []));
}
