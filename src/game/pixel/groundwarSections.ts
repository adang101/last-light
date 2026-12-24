/**
 * The ground war lab's sections (M4e), DOM-free so the tests can paint them too: see groundwarLab.ts.
 */
import { SCREEN_FACING_NAMES, bakeFrame, type PixelUnitKind, type UnitPose } from './atlas';
import { SOLDIER_CLASSES } from './soldier';
import type { PixelBuffer } from './buffer';

export interface LabItem {
  name: string;
  buf: PixelBuffer;
  /** Extra whole-number scale for this item (small pieces). */
  k?: number;
}
export interface LabSection {
  sec: string;
  items: LabItem[];
}

const SUPPORT: readonly PixelUnitKind[] = ['recon_drone', 'kit_turret', 'mule', 'bulldog'];

function units(): LabSection[] {
  const out: LabSection[] = [];
  // Line trooper and Cinder side by side, idle facing the camera and three-quarter away, and aiming.
  for (const facing of [0, 7, 4]) {
    const items = SOLDIER_CLASSES.flatMap((c) => [
      { name: `${c} ${SCREEN_FACING_NAMES[facing]}`, buf: bakeFrame(c, 'idle', facing, 0) },
      {
        name: `cinder`,
        buf: bakeFrame(`cinder_${c}` as PixelUnitKind, 'idle', facing, 0),
      },
    ]);
    out.push({ sec: `cinders: idle facing ${SCREEN_FACING_NAMES[facing]}`, items });
  }
  out.push({
    sec: 'cinders: aim, shoot, hit, downed (SE)',
    items: SOLDIER_CLASSES.flatMap((c) =>
      (['aim', 'shoot', 'hit', 'downed'] as UnitPose[]).map((p) => ({
        name: `${c} ${p}`,
        buf: bakeFrame(`cinder_${c}` as PixelUnitKind, p, 7, 0),
      })),
    ),
  });
  for (const kind of SUPPORT) {
    out.push({
      sec: `${kind}: idle, 8 facings`,
      items: SCREEN_FACING_NAMES.map((n, f) => ({ name: n, buf: bakeFrame(kind, 'idle', f, 0) })),
    });
    out.push({
      sec: `${kind}: idle frames, walk, aim, shoot, hit, downed (SE)`,
      items: [
        ...[0, 1, 2, 3].map((fr) => ({ name: `idle ${fr}`, buf: bakeFrame(kind, 'idle', 7, fr) })),
        ...[0, 1, 2, 3].map((fr) => ({ name: `walk ${fr}`, buf: bakeFrame(kind, 'walk', 7, fr) })),
        { name: 'aim', buf: bakeFrame(kind, 'aim', 7, 0) },
        { name: 'shoot 0', buf: bakeFrame(kind, 'shoot', 7, 0) },
        { name: 'shoot 1', buf: bakeFrame(kind, 'shoot', 7, 1) },
        { name: 'hit', buf: bakeFrame(kind, 'hit', 7, 0) },
        { name: 'downed', buf: bakeFrame(kind, 'downed', 7, 0) },
      ],
    });
  }
  return out;
}

const ALL: Record<string, () => LabSection[]> = {
  units,
};

export function groundwarSections(only?: string | null): LabSection[] {
  const out: LabSection[] = [];
  for (const [name, make] of Object.entries(ALL)) if (!only || only === name) out.push(...make());
  return out;
}
