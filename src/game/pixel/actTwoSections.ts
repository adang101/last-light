/**
 * The Act II story lab's sections (M4g), DOM-free so the tests can paint them too: pixel-lab.html?only=act2
 * [&s=2][&sec=plough]. The Plough put together on a patch of ground, whole and hurt, with soldiers round it.
 */
import { PIXEL_UNITS, bakeFrame, unitShadow, type PixelUnitKind, type UnitPose } from './atlas';
import { PixelBuffer } from './buffer';
import {
  ACT_TWO_SITE_ART,
  CONVOY_LOOKS,
  CONVOY_ROUTE_ART,
  PROBE_STATES,
  edenKeys,
} from '../eden/art';
import { pieceArt } from './eden/pieces';
import type { LabSection } from './groundwarSections';
import { ACT_TWO_DEFS } from './icons/actTwoIcons';
import { CAST, EXPRESSIONS, castPortrait } from './icons/portraits';
import { regionIcon } from './icons/regionIcons';
import { ACT_ONE_PICTURES } from './story/actOneCards';
import { ACT_TWO_PICTURES } from './story/actTwoCards';
import { GRASS } from './palette';
import { facingOf, ploughFacing } from './plough';

/** One figure on the patch, at a tile offset from the core. */
interface Figure {
  kind: PixelUnitKind;
  x: number;
  y: number;
  facing: number;
  pose: UnitPose;
  frame: number;
}

export interface MachineLook {
  /** The legs' tiles round the core, each whole, damaged or a wreck. */
  legs: readonly (readonly [number, number, ('hurt' | 'down')?])[];
  core?: 'shut' | 'open' | 'down';
  /** Screen facing of the hull (0 toward the camera). */
  facing?: number;
  pose?: UnitPose;
  frame?: number;
  men?: readonly (readonly [number, number])[];
}

export { facingOf };

/** The machine's parts on their tiles, back to front, as the battle stacks them. */
export function machine(look: MachineLook): PixelBuffer {
  const b = new PixelBuffer(232, 280);
  const [cx, cy] = [116, 192];
  for (let gx = -2; gx <= 2; gx++)
    for (let gy = -2; gy <= 2; gy++)
      for (let t = -32; t <= 32; t++) {
        const y = 16 - Math.floor(Math.abs(t) / 2);
        const [px, py] = [cx + (gx - gy) * 32 + t, cy + (gx + gy) * 16];
        for (let i = -y; i <= y; i++)
          b.set(px, py + i, (Math.abs(i) === y ? GRASS[2] : GRASS[3]) as number);
      }
  const pose = look.pose ?? 'idle';
  const frame = look.frame ?? 0;
  const parts: Figure[] = [
    {
      kind: look.core === 'open' ? 'plough_core_open' : 'plough_core',
      x: 0,
      y: 0,
      facing: look.facing ?? 0,
      pose: look.core === 'down' ? 'downed' : pose,
      frame,
    },
    ...look.legs.map(([x, y, state]): Figure => ({
      kind: state === 'hurt' ? 'plough_leg_damaged' : 'plough_leg',
      x,
      y,
      facing: facingOf(ploughFacing({ x, y }, { x: 0, y: 0 })),
      pose: state === 'down' ? 'downed' : pose === 'walk' ? 'walk' : 'idle',
      frame,
    })),
    ...(look.men ?? []).map(([x, y]): Figure => ({
      kind: 'rifleman',
      x,
      y,
      facing: 4,
      pose: 'idle',
      frame: 0,
    })),
  ];
  const at = (f: Figure) => ({ x: cx + (f.x - f.y) * 32, y: cy + (f.x + f.y) * 16 });
  for (const f of parts) {
    const { buf, ax, ay } = unitShadow(PIXEL_UNITS[f.kind]);
    const p = at(f);
    for (let y = 0; y < buf.h; y++)
      for (let x = 0; x < buf.w; x++)
        if (buf.get(x, y)) b.set(p.x - ax + x, p.y - ay + y, GRASS[1] as number);
  }
  const depth = (f: Figure): number => f.x + f.y + (f.pose === 'downed' ? -0.3 : 0);
  for (const f of parts.sort((p, q) => depth(p) - depth(q))) {
    const { anchor } = PIXEL_UNITS[f.kind];
    const p = at(f);
    b.blit(bakeFrame(f.kind, f.pose, f.facing, f.frame), p.x - anchor.x, p.y - anchor.y);
  }
  return b;
}

const LEGS = [
  [-1, 1],
  [1, -1],
  [-1, -1],
] as const;

function plough(): LabSection[] {
  const item = (name: string, look: MachineLook) => ({ name, buf: machine(look) });
  return [
    {
      sec: 'the Plough: whole, from every side',
      items: [0, 1, 2, 3, 4, 5, 6, 7].map((facing) =>
        item(`hull ${facing}`, { legs: LEGS, facing, men: [[-2, 0]] }),
      ),
    },
    {
      sec: 'the Plough: walk, mortar laid, mortar fired, legs in other places',
      items: [
        ...[0, 1, 3, 4].map((frame) =>
          item(`walk ${frame}`, { legs: LEGS, pose: 'walk', frame, facing: 7 }),
        ),
        item('laid', { legs: LEGS, pose: 'aim', facing: 7 }),
        item('fired', { legs: LEGS, pose: 'shoot', facing: 7 }),
        item('legs bunched', {
          legs: [
            [-1, 0],
            [0, -1],
            [-1, -1],
          ],
        }),
        item('legs in front', {
          legs: [
            [1, 0],
            [0, 1],
            [1, 1],
          ],
          facing: 1,
        }),
      ],
    },
    {
      sec: 'the Plough: a leg hurt, a leg down, the core open, the end',
      items: [
        item('hurt', { legs: [[-1, 1, 'hurt'], LEGS[1], LEGS[2]], facing: 7 }),
        item('one down', { legs: [[-1, 1, 'down'], [1, -1, 'hurt'], LEGS[2]], facing: 7 }),
        item('open', { legs: [[-1, 1, 'down'], LEGS[1], [-1, -1, 'down']], core: 'open' }),
        item('open, laid', {
          legs: [
            [-1, 1, 'down'],
            [1, -1, 'hurt'],
            [-1, -1, 'down'],
          ],
          core: 'open',
          pose: 'aim',
          facing: 7,
        }),
        item('down', {
          legs: [
            [-1, 1, 'down'],
            [1, -1, 'down'],
            [-1, -1, 'down'],
          ],
          core: 'down',
          facing: 7,
        }),
      ],
    },
  ];
}

/** A war-table piece on its hex. */
function onHex(tile: string, keys: readonly string[]): PixelBuffer {
  const b = new PixelBuffer(68, 84);
  const base = pieceArt(tile);
  if (base) b.blit(base, 2, 2);
  for (const k of keys) {
    const p = pieceArt(k);
    // tile, model and decal frames share the hex centre: (32, 52), (32, 44) and (32, 28)
    if (p) b.blit(p, 2, 2 + 52 - (p.h === 64 ? 44 : 28));
  }
  return b;
}

function table(): LabSection[] {
  const farm = edenKeys.look('farmland', 1);
  const fused = edenKeys.lookSite('fused');
  const lanes = (dirs: readonly number[]): string[] =>
    CONVOY_ROUTE_ART.flatMap((r) => dirs.map((d) => edenKeys.convoyRoute(r, d)));
  const item = (name: string, tile: string, ...keys: string[]) => ({
    name,
    buf: onHex(tile, keys),
    k: 3,
  });
  return [
    {
      sec: 'The probe wreck and the story sites',
      items: [
        item('probe', fused, edenKeys.feature('probe')),
        ...PROBE_STATES.map((p) => item(p, fused, edenKeys.probe(p))),
        ...ACT_TWO_SITE_ART.map((id) =>
          item(
            id,
            id === 'survey_team' ? fused : edenKeys.lookSite('farmland'),
            edenKeys.actTwoSite(id),
          ),
        ),
      ],
    },
    {
      sec: 'The Long Convoy',
      items: [
        ...CONVOY_LOOKS.map((l) => item(l, farm, edenKeys.convoy(l))),
        item('moving west', farm, edenKeys.convoy('moving', 1, true)),
        item('routes', farm, ...lanes([0, 3])),
        item('routes, a bend', farm, ...lanes([2, 5])),
      ],
    },
  ];
}

const icons = (): LabSection[] => [
  {
    sec: 'Act II story icons',
    items: Object.keys(ACT_TWO_DEFS).flatMap((id) => [
      { name: id, buf: regionIcon(id), k: 4 },
      { name: '', buf: regionIcon(id) },
    ]),
  },
];

const cards = (): LabSection[] => [
  {
    sec: 'Act I cards and ending',
    items: Object.entries(ACT_ONE_PICTURES).map(([name, make]) => ({ name, buf: make(), k: 2 })),
  },
  {
    sec: 'Act II cards and endings',
    items: Object.entries(ACT_TWO_PICTURES).map(([name, make]) => ({ name, buf: make(), k: 2 })),
  },
];

const portraits = (): LabSection[] =>
  CAST.map((who) => ({
    sec: `${who}: Act I, then Act II`,
    items: [1, 2].flatMap((act) =>
      EXPRESSIONS.map((e) => ({ name: e, buf: castPortrait(who, e, act as 1 | 2), k: 2 })),
    ),
  }));

const ALL: Record<string, () => LabSection[]> = { plough, table, cards, portraits, icons };

export function actTwoSections(only?: string | null): LabSection[] {
  return Object.entries(ALL).flatMap(([name, make]) => (!only || only === name ? make() : []));
}
