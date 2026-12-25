/**
 * M4i: the Store's art in the lab, DOM-free so the tests can paint it too: pixel-lab.html?only=store
 * [&s=2][&sec=packs|icons|header|contrast]. Everything is shown at 1x and 2x on the colours a sheet really has (its
 * panel, its lit row, an amber button), then the same in high contrast.
 */
import { PACK_STEPS, storeKeys } from '../store/art';
import { chrome } from '../ui/palettes';
import type { PixelBuffer } from './buffer';
import type { LabItem, LabSection } from './groundwarSections';
import { pixelArtFor } from './icons';

const art = (key: string): PixelBuffer => pixelArtFor(key)!;
const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** The surfaces the art sits on, plain or in high contrast. */
export function storeSurfaces(high: boolean): readonly { name: string; bg: string }[] {
  const c = chrome(high);
  return [
    { name: 'panel', bg: css(c.panel) },
    { name: 'lit row', bg: css(c.panelActive) },
    { name: 'amber button', bg: css(c.accent) },
  ];
}

/** The lab's own scale (its default), divided out where a true 1x or 2x is wanted. */
const LAB_SCALE = 2;

/** `keys` on each surface, at 1x and then at 2x. */
function onSurfaces(keys: readonly string[], high: boolean): LabItem[] {
  return [1, 2].flatMap((k) =>
    storeSurfaces(high).flatMap(({ name, bg }) =>
      keys.map((key) => ({ name: `${k}x ${name}`, buf: art(key), k: k / LAB_SCALE, bg })),
    ),
  );
}

const PACKS = PACK_STEPS.map((n) => storeKeys.pack(n));
const ICONS = [
  storeKeys.speed,
  storeKeys.ad,
  'colony.stock.cryo.bar',
  'colony.icon.region.call.time',
];

export function storeSections(only: string | null = null): LabSection[] {
  const by: Record<string, () => LabSection[]> = {
    packs: () => [
      {
        sec: 'the four Cryo-stock packs',
        items: PACK_STEPS.map((n) => ({
          name: `pack ${n}`,
          buf: art(storeKeys.pack(n)),
          k: 2,
          bg: storeSurfaces(false)[0]!.bg,
        })),
      },
      { sec: 'packs on a sheet', items: onSurfaces(PACKS, false) },
    ],
    icons: () => [
      {
        sec: 'speed-up and ad offer; beside them the canister and the calls hourglass they must not be taken for',
        items: ICONS.map((key) => ({ name: key, buf: art(key), k: 4 })),
      },
      { sec: 'icons on a sheet', items: onSurfaces(ICONS, false) },
    ],
    header: () => [
      {
        sec: 'the header: the cryo stores aboard the Ember',
        items: [2, 1].map((k) => ({ name: `${k * LAB_SCALE}x`, buf: art(storeKeys.header), k })),
      },
    ],
    contrast: () => [
      { sec: 'high contrast: packs', items: onSurfaces(PACKS, true) },
      { sec: 'high contrast: icons', items: onSurfaces(ICONS.slice(0, 2), true) },
    ],
  };
  return (only && by[only] ? [by[only]!] : Object.values(by)).flatMap((f) => f());
}
