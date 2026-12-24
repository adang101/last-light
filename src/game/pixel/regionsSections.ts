/**
 * The Act II regions lab's sections (M4f), DOM-free so the tests can paint them too: see regionsLab.ts.
 */
import { edenKeys, LOOK_VARIANTS, RESTORE_STAGES, TERRAIN_LOOKS } from '../eden/art';
import { PixelBuffer } from './buffer';
import { pieceArt } from './eden/pieces';
import { REGION_ICON_IDS, regionIcon } from './icons/regionIcons';
import { shipRoom, type ShipRoomType } from './ship/rooms';
import {
  CRYO_THAW_FRAMES,
  VAULT_SURGE_FRAMES,
  cryoModule,
  shuttleBay,
  vaultSurge,
} from './ship/regions';
import type { LabSection } from './groundwarSections';

const TIERS = [1, 2, 3] as const;
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** Decals and models over a terrain tile, as the war table stacks them. */
function onTile(terrain: string, ...keys: string[]): PixelBuffer {
  const out = new PixelBuffer(64, 80);
  const t = pieceArt(terrain);
  if (t) out.blit(t, 0, 0);
  for (const k of keys) {
    const m = pieceArt(k);
    if (m)
      out.blit(
        m,
        32 - (m.w >> 1),
        k.includes('.feature.') || k.includes('uplink') ? 8 : 52 - (m.h >> 1),
      );
  }
  return out;
}

function table(): LabSection[] {
  const flats = edenKeys.look('farmland', 0);
  const ash = edenKeys.terrain('ash', 0);
  const item = (name: string, buf: PixelBuffer) => ({ name, buf, k: 2 });
  return [
    ...TERRAIN_LOOKS.map((l) => ({
      sec: `war table: ${l}`,
      items: [
        ...range(LOOK_VARIANTS[l]).map((v) => item(`${l} ${v}`, onTile(edenKeys.look(l, v)))),
        item('site', onTile(edenKeys.lookSite(l))),
      ],
    })),
    {
      sec: 'war table: the Silverrun, road round a building, ash open and under restoration',
      items: [
        ...[0, 1, 2].map((d) =>
          item(`river ${d}`, onTile(flats, edenKeys.broadRiver(d), edenKeys.broadRiver(d + 3))),
        ),
        item('road loop', onTile(flats, edenKeys.road(0), edenKeys.road(3), edenKeys.roadLoop)),
        item('restorable', onTile(ash, edenKeys.restorable)),
        ...range(RESTORE_STAGES).map((s) => item(`work ${s}`, onTile(ash, edenKeys.restoring(s)))),
      ],
    },
    {
      sec: 'war table: probe, Uplink live and silenced, the second shuttle',
      items: [
        item('probe', onTile(edenKeys.lookSite('fused'), edenKeys.feature('probe'))),
        item('uplink', onTile(edenKeys.lookSite('meadow'), edenKeys.feature('uplink'))),
        item('uplink silent', onTile(edenKeys.lookSite('meadow'), edenKeys.uplinkSilent)),
        item('first', pieceArt(edenKeys.shuttle) ?? new PixelBuffer(1, 1)),
        item('second', pieceArt(edenKeys.shuttleSecond) ?? new PixelBuffer(1, 1)),
      ],
    },
  ];
}

function room(type: ShipRoomType, tier: number, over?: PixelBuffer): PixelBuffer {
  const a = shipRoom(type, tier, 2);
  const out = new PixelBuffer(a.base.w, a.base.h);
  out.blit(a.base, 0, 0);
  if (over) out.blit(over, 0, 0);
  out.blit(a.fg, 0, 0);
  return out;
}

function rooms(): LabSection[] {
  return [
    ...(['rec_deck', 'precursor_vault'] as const).map((type) => ({
      sec: `${type}: tiers 1-3`,
      items: TIERS.map((t) => ({ name: `t${t}`, buf: room(type, t) })),
    })),
    {
      sec: 'precursor vault t3: the reactivation surge',
      items: range(VAULT_SURGE_FRAMES).map((f) => ({
        name: `surge ${f}`,
        buf: room('precursor_vault', 3, vaultSurge(f)),
      })),
    },
  ];
}

function bays(): LabSection[] {
  return [
    {
      sec: 'cryo bay: idle and thawing, tiers 1-3',
      items: TIERS.flatMap((t) => [
        { name: `t${t} idle`, buf: cryoModule(t, 'idle', 0) },
        ...range(CRYO_THAW_FRAMES).map((f) => ({
          name: `t${t} thaw ${f}`,
          buf: cryoModule(t, 'thaw', f),
        })),
      ]),
    },
    {
      sec: 'shuttle bay: tiers 1-3, shuttle home and lost',
      items: TIERS.flatMap((t) => [
        { name: `t${t} home`, buf: shuttleBay(t) },
        { name: `t${t} lost`, buf: shuttleBay(t, false) },
      ]),
    },
  ];
}

const icons = (): LabSection[] => [
  {
    sec: 'icons (16 px, 3x and 1x)',
    items: REGION_ICON_IDS.flatMap((id) => [
      { name: id, buf: regionIcon(id), k: 3 },
      { name: '', buf: regionIcon(id) },
    ]),
  },
];

const ALL: Record<string, () => LabSection[]> = { table, rooms, bays, icons };

export function regionsSections(only?: string | null): LabSection[] {
  return Object.entries(ALL).flatMap(([name, make]) => (!only || only === name ? make() : []));
}
