/**
 * The ground war lab's sections (M4e), DOM-free so the tests can paint them too: see groundwarLab.ts.
 */
import { SCREEN_FACING_NAMES, bakeFrame, type PixelUnitKind, type UnitPose } from './atlas';
import { SOLDIER_CLASSES } from './soldier';
import { propPiece } from './boardProps';
import { WAR_PROP_KINDS } from './boardWar';
import { pieceArt } from './eden/pieces';
import { CINDER_DROP_FRAMES, ORBITAL_FRAMES } from './eden/ground';
import { GROUND_ICON_IDS, groundIcon } from './icons/groundIcons';
import { PixelBuffer as Buf } from './buffer';
import { shipRoom, type ShipRoomType } from './ship/rooms';
import { spaceTile } from './ship/space';
import { DROP_BAY, capsAtTier } from './ship/groundRooms';
import { fullHangar, tallHangarRoom, type Load } from './ship/tallHangar';
import {
  CHARGE_FRAMES,
  FIRE_FRAMES,
  HANGAR_UNITS,
  TUBE_FRAMES,
  TUBE_STATES,
  TUBE_W,
  dropTube,
  hangarUnit,
  weaponsCharge,
  weaponsFire,
  type TubeState,
} from './ship/groundwar';
import type { PixelBuffer } from './buffer';

export interface LabItem {
  name: string;
  buf: PixelBuffer;
  /** Extra whole-number scale for this item (small pieces). */
  k?: number;
  /** The colour behind it (default: the lab's panel). */
  bg?: string;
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
        ...[0, 1, 2, 3, 4, 5].map((fr) => ({
          name: `walk ${fr}`,
          buf: bakeFrame(kind, 'walk', 7, fr),
        })),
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

function board(): LabSection[] {
  const pods = WAR_PROP_KINDS.filter((k) => k.startsWith('pod_'));
  const rest = WAR_PROP_KINDS.filter((k) => !k.startsWith('pod_'));
  return [
    {
      sec: 'drop pod: fall 0-2, impact 0-2, landed, open (rotation 0)',
      items: pods.map((k) => ({ name: k, buf: propPiece(k, 0).buf })),
    },
    {
      sec: 'objectives: cores, charge, pen, captives (rotation 0)',
      items: rest.map((k) => ({ name: k, buf: propPiece(k, 0).buf })),
    },
    {
      sec: 'every rotation',
      items: (
        ['pod_open', 'foundry_core', 'pylon_core', 'holding_pen', 'captive'] as const
      ).flatMap((k) => [0, 1, 2, 3].map((r) => ({ name: `${k} r${r}`, buf: propPiece(k, r).buf }))),
    },
  ];
}

/** A room as the colony shows it (stars behind the windows, the base, overlays, the foreground). */
function room(type: ShipRoomType, tier: number, over: (b: Buf) => void = () => {}): Buf {
  const a = shipRoom(type, tier, 2);
  const out = new Buf(a.base.w, a.base.h);
  const sp = spaceTile();
  for (const r of a.windows)
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) out.set(x, y, sp.get(x % sp.w, (y + 40) % sp.h));
  out.blit(a.base, 0, 0);
  over(out);
  out.blit(a.fg, 0, 0);
  return out;
}

const tubesOver =
  (tier: number, states: readonly TubeState[], frame = 0) =>
  (b: Buf): void =>
    DROP_BAY.tubes.forEach((t, i) => {
      if (i < tier) b.blit(dropTube(states[i] ?? 'racked', frame), t.cx - TUBE_W / 2, 0);
    });

function rooms(): LabSection[] {
  return [
    {
      sec: 'drop bay: tiers 1-3 (all tubes racked)',
      items: [1, 2, 3].map((t) => ({
        name: `t${t}`,
        buf: room('drop_bay', t, tubesOver(t, ['racked', 'racked', 'racked'])),
      })),
    },
    {
      sec: 'drop bay t3: racked / arming / launch 0-3 / empty (middle tube)',
      items: TUBE_STATES.flatMap((st) =>
        Array.from({ length: TUBE_FRAMES[st] }, (_, f) => ({
          name: `${st} ${f}`,
          buf: room('drop_bay', 3, tubesOver(3, ['racked', st, 'empty'], f)),
        })),
      ),
    },
    {
      sec: 'weapons deck: tiers 1-3, full charge',
      items: [1, 2, 3].map((t) => ({
        name: `t${t} charge ${capsAtTier(t)}`,
        buf: room('weapons_deck', t, (b) => b.blit(weaponsCharge(capsAtTier(t), 0), 0, 0)),
      })),
    },
    {
      sec: 'weapons deck t3: charge 0-5 (frames), firing',
      items: [
        ...[0, 1, 2, 3, 4, 5].flatMap((lv) =>
          Array.from({ length: lv === 5 ? CHARGE_FRAMES : 1 }, (_, f) => ({
            name: `charge ${lv} f${f}`,
            buf: room('weapons_deck', 3, (b) => b.blit(weaponsCharge(lv, f), 0, 0)),
          })),
        ),
        ...Array.from({ length: FIRE_FRAMES }, (_, f) => ({
          name: `fire ${f}`,
          buf: room('weapons_deck', 3, (b) => b.blit(weaponsFire(f), 0, 0)),
        })),
      ],
    },
    {
      sec: 'hangar: tiers 1-3, four long, two decks',
      items: [1, 2, 3].map((t) => ({ name: `t${t}`, buf: tallHangarRoom(t).base })),
    },
    {
      sec: 'hangar units (2x more)',
      items: HANGAR_UNITS.map((u) => ({ name: u, buf: hangarUnit(u), k: 2 })),
    },
    {
      sec: 'hangar: what stands in it, ready and in repair',
      items: HANGAR_LOADS.map(([name, tier, loads], i) => ({
        name,
        buf: fullHangar(String(i + 1), tier, loads),
      })),
    },
  ];
}

const HANGAR_LOADS: readonly (readonly [string, number, readonly Load[]])[] = [
  ['K-01 ready', 2, [{ kind: 'kindling', n: 1, state: 'whole' }]],
  ['K-02 in repair, a Lantern', 3, [{ kind: 'kindling', n: 2, state: 'repair' }, { kind: 'lantern' }]], // prettier-ignore
  ['small craft', 3, [{ kind: 'lantern', repair: true }, { kind: 'lantern' }, { kind: 'flint', repair: true }, { kind: 'flint', look: 1 }]], // prettier-ignore
  ['units', 2, HANGAR_UNITS.map((kind) => ({ kind }))],
  ['units in repair', 2, HANGAR_UNITS.map((kind) => ({ kind, repair: true }))],
];

function icons(): LabSection[] {
  const up = (b: Buf, k: number): Buf => {
    const o = new Buf(b.w * k, b.h * k);
    for (let y = 0; y < o.h; y++)
      for (let x = 0; x < o.w; x++) o.set(x, y, b.get((x / k) | 0, (y / k) | 0));
    return o;
  };
  return [
    {
      sec: 'ground war icons (16 px, 3x)',
      items: GROUND_ICON_IDS.map((id) => ({ name: id, buf: up(groundIcon(id), 3) })),
    },
  ];
}

function table(): LabSection[] {
  const piece = (key: string): Buf => {
    const t = pieceArt('eden.terrain.flats.site') ?? new Buf(64, 80);
    const m = pieceArt(key) ?? new Buf(64, 64);
    const out = new Buf(64, 80);
    out.blit(t, 0, 0);
    out.blit(m, 0, 52 - 44);
    return out;
  };
  return [
    {
      sec: 'war table: Aegis pylon (vs relay), Foundry and its ruin (3x)',
      items: [
        'eden.feature.pylon',
        'eden.feature.relay',
        'eden.feature.foundry',
        'eden.ground.foundry_ruin',
      ].map((k) => ({ name: k.slice(5), buf: piece(k), k: 3 })),
    },
    {
      sec: 'orbital strike frames, Cinder drop frames (3x)',
      items: [
        ...Array.from({ length: ORBITAL_FRAMES }, (_, f) => ({
          name: `strike ${f}`,
          buf: piece(`eden.ground.strike.${f}`),
          k: 3,
        })),
        ...Array.from({ length: CINDER_DROP_FRAMES }, (_, f) => ({
          name: `drop ${f}`,
          buf: piece(`eden.ground.drop.${f}`),
          k: 3,
        })),
      ],
    },
  ];
}

const ALL: Record<string, () => LabSection[]> = {
  rooms,
  table,
  icons,
  units,
  board,
};

export function groundwarSections(only?: string | null): LabSection[] {
  const out: LabSection[] = [];
  for (const [name, make] of Object.entries(ALL)) if (!only || only === name) out.push(...make());
  return out;
}
