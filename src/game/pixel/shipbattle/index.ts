/**
 * K3: the ship battle's art as one small contract (bible: M4k part 2). Every picture has a key; `shipbattleArt(key)` paints
 * it, at native size, in the ship's own px. Nothing here touches the DOM or Phaser; src/game/shipbattle/battleArt.ts
 * packs keys into textures, and is meant to be loaded with a dynamic import when an opening or a battle starts.
 *
 *   enemies  `enemyDesign(id)`: size, room openings, muzzles, moving parts, idle bob; stack: parts behind, hull, five rooms
 *            (each at its spot less LIP), parts in front; marks and fires at the spot less MARK_PAD; the death alone,
 *            at the ship's corner less DEATH_PAD
 *   Ember    `emberBattleLayout({cells, layers})`: where the cutaway goes, muzzles, bells, Kindling doors;
 *            `emberPieces` and `emberWounds`: the hull in parts round the rooms, and what opens as she is hurt
 *   effects  `FX[name]`: size, anchor, frames, ms a frame, whether it cycles, still; `fxAt(name, ms, reduced)`
 *   timelines (pure): `wingPlace`, `jumpAt`, `slipLamps`, `shotArt`
 *
 * Whole px and whole scales only. The Ember's shots travel right; draw the enemy's flipped. Reduced motion: each table's
 * `still` frame stands for as long as the motion would have played.
 */
import type { PixelBuffer } from '../buffer';
import {
  BATTLE_ICONS,
  BATTLE_ICON_SIZES,
  battleIcon,
  type BattleIconId,
  type BattleIconSize,
} from '../icons/battleIcons';
import { CARD_IDS, cardArt, type CardId } from './cards';
import {
  DAWN_CHARGE_STEPS,
  dawnCharge,
  emberBattleHull,
  emberPiece,
  emberPieces,
  emberWound,
  emberWounds,
  type EmberGrid,
} from './emberHull';
import { ENEMY_ART_IDS, HULL_STAGES, type EnemyArtId, type EnemyDesign } from './enemy';
import {
  DEATH_FRAMES,
  ROOM_FIRE_FRAMES,
  TARGET_FRAMES,
  enemyDeath,
  roomFire,
  roomTarget,
} from './enemyState';
import { FX, FX_NAMES, fxFrame, paleFrame, type FxDef, type FxName } from './fx';
import { AEGIS_HARRIER } from './harrier';
import { JUMP_FRAMES, jumpFrame } from './jump';
import { PALE_CUTTER } from './paleCutter';
import { ROOM_LOOKS, roomArt, type EnemyRoomKind, type RoomLook, type RoomSpot } from './rooms';
import { FLARE_FRAMES, SCREEN_FRAMES, screenFlare, screenLayer, type ScreenKind } from './screens';
import {
  CLAMP_LOOKS,
  LAMP_LOOKS,
  TUG,
  YARD,
  slipClamp,
  slipLamp,
  slipTower,
  slipTruss,
  torchCut,
  tug,
  yardHand,
} from './slip';
import { AEGIS_VIGIL } from './vigil';
import { KINDLING_POSES, WING, kindlingSprite, type KindlingPose } from './wing';
import { EDEN_STAGES, FALL_STAGES, OUTER_STATIONS, edenReveal, steadfastBelow } from './worlds';

export * from './cards';
export * from './emberHull';
export * from './enemy';
export * from './enemyState';
export * from './fx';
export * from './jump';
export { LIP, ROOM_LOOKS, type EnemyRoomKind, type RoomLook, type RoomSpot } from './rooms';
export * from './screens';
export * from './slip';
export * from './wing';
export * from './worlds';

const DESIGNS: Readonly<Record<EnemyArtId, EnemyDesign>> = {
  pale_cutter: PALE_CUTTER,
  aegis_vigil: AEGIS_VIGIL,
  aegis_harrier: AEGIS_HARRIER,
};
/** An enemy ship's design by the rules' id. */
export const enemyDesign = (id: EnemyArtId): EnemyDesign => DESIGNS[id];
/** The kind of layer an enemy's screen is. */
export const enemyScreen = (id: EnemyArtId): ScreenKind =>
  id === 'pale_cutter' ? 'skin' : 'lattice';

const side = (f: 1 | -1): string => (f === 1 ? 'r' : 'l');
export const shipbattleKeys = {
  hull: (id: EnemyArtId, stage: number) => `shipbattle.enemy.${id}.hull.${stage}`,
  part: (id: EnemyArtId, name: string, frame: number, stage: number) =>
    `shipbattle.enemy.${id}.part.${name}.${frame}.${stage}`,
  room: (id: EnemyArtId, room: number, look: RoomLook) =>
    `shipbattle.enemy.${id}.room.${room}.${look}`,
  target: (id: EnemyArtId, room: number, frame: number) =>
    `shipbattle.enemy.${id}.target.${room}.${frame}`,
  fire: (id: EnemyArtId, room: number, frame: number) =>
    `shipbattle.enemy.${id}.fire.${room}.${frame}`,
  death: (id: EnemyArtId, frame: number) => `shipbattle.enemy.${id}.death.${frame}`,
  ember: (g: EmberGrid, stage: number, half = true) =>
    `shipbattle.ember.hull.${g.cells}.${g.layers}.${stage}.${half ? 'half' : 'whole'}`,
  /** One of `emberPieces`, unhurt. */
  piece: (g: EmberGrid, i: number, half: boolean) =>
    `shipbattle.ember.piece.${g.cells}.${g.layers}.${i}.${half ? 'half' : 'whole'}`,
  /** One of `emberWounds` as it looks at a stage. */
  wound: (g: EmberGrid, i: number, stage: number, half: boolean) =>
    `shipbattle.ember.wound.${g.cells}.${g.layers}.${i}.${half ? 'half' : 'whole'}.${stage}`,
  charge: (step: number, frame: number) => `shipbattle.ember.charge.${step}.${frame}`,
  fx: (name: FxName, frame: number) => `shipbattle.fx.${name}:${frame}`,
  screen: (kind: ScreenKind, h: number, frame: number, layer: number) =>
    `shipbattle.screen.${kind}.${h}.${frame}.${layer}`,
  /** Where a layer is struck. */
  flare: (kind: ScreenKind, frame: number) => `shipbattle.flare.${kind}.${frame}`,
  kindling: (i: number, pose: KindlingPose, facing: 1 | -1 = 1) =>
    `shipbattle.kindling.${i}.${pose}.${side(facing)}`,
  jump: (frame: number) => `shipbattle.jump.${frame}`,
  truss: 'shipbattle.slip.truss',
  lamp: (look: number) => `shipbattle.slip.lamp.${look}`,
  tower: (lit: boolean) => `shipbattle.slip.tower.${lit ? 1 : 0}`,
  clamp: (look: number, n: number) => `shipbattle.slip.clamp.${look}.${n}`,
  yard: (frame: number) => `shipbattle.slip.yard.${frame}`,
  tug: (frame: number, facing: 1 | -1 = 1) => `shipbattle.slip.tug.${frame}.${side(facing)}`,
  /** `step` 0..10: tenths of the cut. */
  cut: (step: number, frame: number) => `shipbattle.slip.cut.${step}.${frame}`,
  /** `pale` in tenths. */
  steadfast: (stage: number, stations: number, pale = 0) =>
    `shipbattle.world.steadfast.${stage}.${stations}.${pale}`,
  eden: (stage: number, lights = 0) => `shipbattle.world.eden.${stage}.${lights}`,
  card: (id: CardId) => `shipbattle.card.${id}`,
  icon: (id: BattleIconId, size: BattleIconSize) => `shipbattle.icon.${id}.${size}`,
} as const;

const whole = (s: string | undefined, max: number): number | null => {
  const n = Number(s);
  return s !== undefined && s !== '' && Number.isInteger(n) && n >= 0 && n <= max ? n : null;
};

function enemyKey(rest: string): PixelBuffer | null {
  const [id = '', what = '', a, b, c] = rest.split('.');
  if (!(id in DESIGNS)) return null;
  const d = DESIGNS[id as EnemyArtId];
  if (what === 'part') {
    const p = d.parts.find((x) => x.name === a);
    const f = whole(b, (p?.frames ?? 0) - 1);
    const s = whole(c, HULL_STAGES - 1);
    return p && f !== null && s !== null ? p.paint(f, s) : null;
  }
  const n = whole(
    a,
    what === 'hull' ? HULL_STAGES - 1 : what === 'death' ? DEATH_FRAMES - 1 : d.rooms.length - 1,
  );
  if (n === null) return null;
  if (what === 'hull') return d.hull(n);
  if (what === 'death') return enemyDeath(d, n);
  const r = d.rooms[n] as RoomSpot;
  if (what === 'room')
    return (ROOM_LOOKS as readonly string[]).includes(b ?? '')
      ? roomArt(r, d.style, b as RoomLook)
      : null;
  const f = whole(b, (what === 'target' ? TARGET_FRAMES : ROOM_FIRE_FRAMES) - 1);
  if (f === null) return null;
  return what === 'target' ? roomTarget(r, f) : what === 'fire' ? roomFire(r, f) : null;
}

function slipKey(what: string, a?: string, b?: string): PixelBuffer | null {
  const n = whole(a, 99);
  if (what === 'truss') return slipTruss();
  if (n === null) return null;
  if (what === 'lamp') return n < LAMP_LOOKS ? slipLamp(n) : null;
  if (what === 'tower') return n < 2 ? slipTower(n === 1) : null;
  if (what === 'yard') return n < YARD.frames ? yardHand(n) : null;
  if (what === 'tug')
    return n < TUG.frames && (b === 'r' || b === 'l') ? tug(n, b === 'r' ? 1 : -1) : null;
  const m = whole(b, 99);
  if (m === null) return null;
  if (what === 'clamp') return n < CLAMP_LOOKS ? slipClamp(n, m) : null;
  if (what === 'cut') return n <= 10 ? torchCut(n / 10, m) : null;
  return null;
}

/** The picture of one key, or null for a key the contract does not have. */
export function shipbattleArt(key: string): PixelBuffer | null {
  const m = /^shipbattle\.([a-z]+)\.(.+)$/.exec(key);
  if (!m) return null;
  const kind = m[1] as string;
  const rest = m[2] as string;
  const [a, b, c, d, e] = rest.split('.');
  switch (kind) {
    case 'enemy':
      return enemyKey(rest);
    case 'ember': {
      if (a === 'charge') {
        const step = whole(b, DAWN_CHARGE_STEPS - 1);
        const f = whole(c, 1);
        return step === null || f === null ? null : dawnCharge(step, f);
      }
      const cells = whole(b, 24);
      const layers = whole(c, 24);
      if (cells && layers && (a === 'piece' || a === 'wound')) {
        const i = whole(d, 99);
        const s = whole(rest.split('.')[5], HULL_STAGES - 1);
        if (i === null || (e !== 'half' && e !== 'whole')) return null;
        if (a === 'piece') return emberPiece({ cells, layers }, e === 'half', i);
        return s === null ? null : emberWound({ cells, layers }, e === 'half', i, s);
      }
      const stage = whole(d, HULL_STAGES - 1);
      return a === 'hull' && cells && layers && stage !== null
        ? emberBattleHull({ cells, layers, stage, half: e === 'half' })
        : null;
    }
    case 'fx': {
      const [name = '', f] = rest.split(':');
      if (!Object.hasOwn(FX, name)) return null;
      const n = whole(f, FX[name as FxName].frames - 1);
      return n === null ? null : fxFrame(name as FxName, n);
    }
    case 'screen': {
      const h = whole(b, 4096);
      const f = whole(c, SCREEN_FRAMES - 1);
      const l = whole(d, 9);
      return ['flak', 'lattice', 'skin'].includes(a ?? '') && h && f !== null && l !== null
        ? screenLayer(a as ScreenKind, h, f, l)
        : null;
    }
    case 'flare': {
      const f = whole(b, FLARE_FRAMES - 1);
      return (a === 'lattice' || a === 'skin') && f !== null ? screenFlare(a, f) : null;
    }
    case 'kindling': {
      const i = whole(a, WING - 1);
      return i !== null &&
        (KINDLING_POSES as readonly string[]).includes(b ?? '') &&
        (c === 'r' || c === 'l')
        ? kindlingSprite(i, b as KindlingPose, c === 'r' ? 1 : -1)
        : null;
    }
    case 'jump': {
      const f = whole(a, JUMP_FRAMES - 1);
      return f === null ? null : jumpFrame(f);
    }
    case 'slip':
      return slipKey(a ?? '', b, c);
    case 'world': {
      if (a === 'eden') {
        const s = whole(b, EDEN_STAGES - 1);
        const l = whole(c, 31);
        return s === null || l === null ? null : edenReveal({ stage: s, lights: l });
      }
      const s = whole(b, FALL_STAGES - 1);
      const n = whole(c, OUTER_STATIONS);
      const p = whole(d, 10);
      return a === 'steadfast' && s !== null && n !== null && p !== null
        ? steadfastBelow({ stage: s, stations: n, pale: p / 10 })
        : null;
    }
    case 'card':
      return (CARD_IDS as readonly string[]).includes(rest) ? cardArt(rest as CardId) : null;
    case 'icon': {
      const cut = rest.lastIndexOf('.');
      const id = rest.slice(0, cut);
      const size = Number(rest.slice(cut + 1));
      return (BATTLE_ICONS as readonly string[]).includes(id) &&
        (BATTLE_ICON_SIZES as readonly number[]).includes(size)
        ? battleIcon(id as BattleIconId, size as BattleIconSize)
        : null;
    }
    default:
      return null;
  }
}

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** What an enemy needs to stand, move and be hit; its death apart (`enemyDeathKeys`), for later. */
export function enemyKeys(id: EnemyArtId): string[] {
  const d = DESIGNS[id];
  const K = shipbattleKeys;
  return [
    ...range(HULL_STAGES).map((s) => K.hull(id, s)),
    ...d.rooms.flatMap((_, r) => [
      ...ROOM_LOOKS.map((l) => K.room(id, r, l)),
      ...range(TARGET_FRAMES).map((f) => K.target(id, r, f)),
      ...range(ROOM_FIRE_FRAMES).map((f) => K.fire(id, r, f)),
    ]),
    ...d.parts.flatMap((p) =>
      range(HULL_STAGES).flatMap((s) => range(p.frames).map((f) => K.part(id, p.name, f, s))),
    ),
  ];
}
export const enemyDeathKeys = (id: EnemyArtId): string[] =>
  range(DEATH_FRAMES).map((f) => shipbattleKeys.death(id, f));

/** The effects a battle with this enemy can call for. */
export function battleFxNames(id: EnemyArtId): FxName[] {
  const pale: readonly string[] = ['pale.fly', 'spine.fly', 'hit.cold', 'chip.bone'];
  const aegis: readonly string[] = [
    'bolt.fly',
    'dart.fly',
    'pod.fly',
    'swarm.fly',
    'hit.light',
    'chip.shell',
  ];
  return FX_NAMES.filter(
    (n) =>
      (id === 'pale_cutter' ? !aegis.includes(n) : !pale.includes(n)) &&
      (id === 'aegis_vigil' || !n.startsWith('lance.')),
  );
}

export interface BattleArtNeed extends EmberGrid {
  enemy: EnemyArtId;
  /** Half built, as in the opening. */
  half: boolean;
  /** Layers the Flak and the enemy's screen can have, and the height they are drawn at. */
  flak: number;
  screen: number;
  layerHeight: number;
}

/** Every key of one battle but the death and the jump. */
export function battleKeys(o: BattleArtNeed): string[] {
  const K = shipbattleKeys;
  return [
    ...enemyKeys(o.enemy),
    ...emberPieces(o).map((_, i) => K.piece(o, i, o.half)),
    ...emberWounds(o).flatMap((w, i) =>
      range(HULL_STAGES)
        .filter((s) => s >= w.stage)
        .map((s) => K.wound(o, i, s, o.half)),
    ),
    ...range(DAWN_CHARGE_STEPS).flatMap((s) => range(2).map((f) => K.charge(s, f))),
    ...battleFxNames(o.enemy).flatMap((n) => range(FX[n].frames).map((f) => K.fx(n, f))),
    ...range(o.flak).flatMap((l) =>
      range(SCREEN_FRAMES).map((f) => K.screen('flak', o.layerHeight, f, l)),
    ),
    ...range(FLARE_FRAMES).map((f) => K.flare(enemyScreen(o.enemy), f)),
    ...range(o.screen).flatMap((l) =>
      range(SCREEN_FRAMES).map((f) => K.screen(enemyScreen(o.enemy), o.layerHeight, f, l)),
    ),
    ...range(WING).flatMap((i) =>
      KINDLING_POSES.flatMap((p) => [
        K.kindling(i, p, 1),
        ...(p.startsWith('fall') || p === 'hit' ? [] : [K.kindling(i, p, -1)]),
      ]),
    ),
  ];
}
export const jumpKeys = (): string[] => range(JUMP_FRAMES).map((f) => shipbattleKeys.jump(f));
/** The slip's pieces (not the worlds behind it, which are painted one at a time as they change). */
export function slipKeys(clamps = 8): string[] {
  const K = shipbattleKeys;
  return [
    K.truss,
    ...range(LAMP_LOOKS).map((l) => K.lamp(l)),
    K.tower(true),
    K.tower(false),
    ...range(clamps).flatMap((n) => range(CLAMP_LOOKS).map((l) => K.clamp(l, n + 1))),
    ...range(YARD.frames).map((f) => K.yard(f)),
    ...range(TUG.frames).flatMap((f) => [K.tug(f, 1), K.tug(f, -1)]),
    ...range(11).flatMap((s) => range(2).map((f) => K.cut(s, f))),
  ];
}
export const iconKeys = (): string[] =>
  BATTLE_ICONS.flatMap((i) => BATTLE_ICON_SIZES.map((s) => shipbattleKeys.icon(i, s)));

// --- the rules' shots as pictures ------------------------------------------------------------------------------------------
/** What flies for each weapon of the rules, and what it does where it lands. `beam` weapons are not carried: they are drawn. */
export const SHOT_ART: Readonly<Record<string, { fly?: FxName; beam?: FxName; hit: FxName }>> = {
  gun_port: { fly: 'shell.fly', hit: 'hit.shell' },
  gun_star: { fly: 'shell.fly', hit: 'hit.shell' },
  missiles: { fly: 'missile.fly', hit: 'hit.shell' },
  dawnbreaker: { beam: 'dawn.beam', hit: 'dawn.hit' },
  shard_fore: { fly: 'pale.fly', hit: 'hit.cold' },
  shard_aft: { fly: 'pale.fly', hit: 'hit.cold' },
  cold_spine: { fly: 'spine.fly', hit: 'hit.cold' },
  swarm_left: { fly: 'swarm.fly', hit: 'hit.light' },
  swarm_right: { fly: 'swarm.fly', hit: 'hit.light' },
  vigil_gun: { fly: 'bolt.fly', hit: 'hit.light' },
  lance: { beam: 'lance.beam', hit: 'hit.light' },
  pulse_left: { fly: 'bolt.fly', hit: 'hit.light' },
  pulse_right: { fly: 'bolt.fly', hit: 'hit.light' },
  harrier_dart: { fly: 'dart.fly', hit: 'hit.light' },
  boarding_pod: { fly: 'pod.fly', hit: 'sparks' },
};
/** A shot in flight: which effect and frame, or null for a beam and for a weapon this art does not know. */
export function shotArt(
  weapon: string,
  progress: number,
  ms: number,
  reduced = false,
): { name: FxName; frame: number } | null {
  const name = SHOT_ART[weapon]?.fly;
  if (!name) return null;
  if (name === 'pale.fly' || name === 'spine.fly') return { name, frame: paleFrame(progress) };
  const d: FxDef = FX[name];
  return { name, frame: reduced ? d.still : Math.floor(ms / d.ms) % d.frames };
}

/** The hull stage for a share of the hull left, 0..1. */
export const hullStage = (left: number): number =>
  left > 0.75 ? 0 : left > 0.5 ? 1 : left > 0.25 ? 2 : 3;
/** A room's look for its integrity, 0..1 (half working at a half, as the rules have it). */
export const roomLook = (integrity: number): RoomLook =>
  integrity <= 0 ? 'wrecked' : integrity <= 0.5 ? 'damaged' : 'whole';
export { ENEMY_ART_IDS };
export type { EnemyRoomKind as BattleRoomKind };
