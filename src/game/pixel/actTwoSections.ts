/**
 * The Act II story lab's sections (M4g), DOM-free so the tests can paint them too: pixel-lab.html?only=act2
 * [&s=2][&sec=plough]. The Plough put together on a patch of ground, whole and hurt, with soldiers round it.
 */
import { PIXEL_UNITS, bakeFrame, unitShadow, type PixelUnitKind, type UnitPose } from './atlas';
import { PixelBuffer } from './buffer';
import type { LabSection } from './groundwarSections';
import { GRASS } from './palette';
import { ploughFacing } from './plough';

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

/** The screen facing (0 = toward the camera, clockwise) of a grid direction. */
export const facingOf = (d: { x: number; y: number }): number =>
  (Math.round((Math.atan2(d.x + d.y, d.x - d.y) - Math.PI / 2) / (Math.PI / 4)) + 8) % 8;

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
        ...[0, 1, 2, 3].map((frame) =>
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

const ALL: Record<string, () => LabSection[]> = { plough };

export function actTwoSections(only?: string | null): LabSection[] {
  return Object.entries(ALL).flatMap(([name, make]) => (!only || only === name ? make() : []));
}
