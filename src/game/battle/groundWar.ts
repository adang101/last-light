/**
 * The ground war's board (M4e, pure): the `war` tile set for a Sabotage, a Rescue or a Cinder drop, the Sabotage core and
 * the Rescue pen drawn on their sockets, the captives, and the drop pods coming down on the landing. The art is
 * `src/game/pixel/boardWar.ts`; `IsoRenderer` draws what this lists, like the crash site's sprites.
 */
import type { BattleState, Pos } from '../../shared/battle';
import type { MapDef } from '../../shared/battle';
import type { ColonyState } from '../../shared/colony';
import type { BattleSpec } from '../../shared/missions';
import type { BoardThemeId } from '../pixel/tileAtlas';
import type { BoardTheme, CallSprite, GroundWarSprite } from '../pixel/boardThemes';
import { callTheme } from './callBattle';
import { cinderKindOf, pixelKindFor, type PixelUnitKind } from '../pixel/atlas';
import { crashTheme } from './crashSite';

/** The ground war's part of a battle's looks (M4e): a Cinder drop and the squad's support unit. */
export interface GroundLook {
  drop?: boolean;
  supportId?: string | null;
  /** A call's second wave (M4k): enemies that arrive later. */
  wave?: readonly string[];
}

/** The pixel kind a support unit (a mission's `supportId`) is drawn as in battle. */
const SUPPORT_LOOK: Readonly<Record<string, PixelUnitKind>> = {
  drone: 'recon_drone',
  turret_kit: 'kit_turret',
  mule: 'mule',
  bulldog: 'bulldog',
};

/** The extra pixel kinds a ground-war battle loads: drop armour for each class on a drop, and the support unit's look. */
export function groundKinds(squadClasses: readonly string[], ground: GroundLook): PixelUnitKind[] {
  const out: PixelUnitKind[] = [];
  if (ground.drop) for (const c of squadClasses) out.push(cinderKindOf(pixelKindFor(c, 'player')));
  const support = SUPPORT_LOOK[ground.supportId ?? ''];
  if (support) out.push(support);
  return out;
}

/** One thing the ground war puts on the board: a sprite of the `war` set at a place, still or playing. */
export interface WarSprite {
  id: string;
  pos: Pos;
  /** A call's piece (M4k), of the `calls` set. */
  call?: { s: CallSprite; spent: boolean };
  war?: {
    s: GroundWarSprite;
    /** The core destroyed, or the pen opened. */
    spent?: boolean;
    /** A drop pod's landing, played from this time (ms) once. */
    introAt?: number;
  };
}

/** The theme option for `prepareBattleArt`: the crash site's where the map has a wreck, else the ground war's `war` set. */
export function missionTheme(
  map: MapDef,
  spec: Pick<BattleSpec, 'drop' | 'call'>,
): { theme?: { id: BoardThemeId; def: BoardTheme } } {
  // M4k: a call has its own dressing (and the ground war's pieces come with it).
  if (spec.call) return callTheme(map, spec.call);
  const crash = crashTheme(map);
  if (crash.theme) return crash;
  const war =
    spec.drop === true || (map.pois ?? []).some((p) => p.tag === 'pylon' || p.tag === 'captive');
  return war ? { theme: { id: 'ground_war', def: {} } } : {};
}

/** A drop pod's stages over time: falling, the impact, landed, open, then gone. Null before it falls and after it has opened. */
export function podStage(ms: number): { s: GroundWarSprite; frame: number } | null {
  if (ms < 0) return null;
  if (ms < 420) return { s: 'pod_fall', frame: Math.floor(ms / 140) };
  if (ms < 720) return { s: 'pod_impact', frame: Math.floor((ms - 420) / 100) };
  if (ms < 1000) return { s: 'pod_landed', frame: 0 };
  if (ms < 1700) return { s: 'pod_open', frame: 0 };
  return null;
}

/** The middle of a socket's tiles, as the (fractional) position a sprite is drawn at. */
function socketCentre(area: readonly Pos[], fallback: Pos): Pos {
  if (area.length === 0) return fallback;
  const minX = Math.min(...area.map((p) => p.x));
  const maxX = Math.max(...area.map((p) => p.x));
  const minY = Math.min(...area.map((p) => p.y));
  const maxY = Math.max(...area.map((p) => p.y));
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

/**
 * The ground war's sprites for a battle now: a Sabotage's core (the Foundry's or the pylon's, spent once the charge is set),
 * a Rescue's holding pen (open once it is) and the captives waiting or following, and, for a drop, the pods on the
 * soldiers' landing tiles while they come down (`introAt`, the time the battle began; none under reduced motion).
 */
export function groundWarSprites(
  state: BattleState,
  colony: Pick<ColonyState, 'missions' | 'eden'> | null,
  spec: Pick<BattleSpec, 'missionId' | 'drop'>,
  introAt: number | null,
): WarSprite[] {
  const out: WarSprite[] = [];
  const type = state.mission?.type;
  const done = state.objectiveDone === true;
  if (type === 'sabotage') {
    // a hard light's pylon (M4k) is a second one: the core is never that
    const poi = state.pois?.find((p) => p.tag === 'pylon' && p.id !== state.hardLight?.poiId);
    if (poi) {
      const m = colony?.missions.find((x) => x.id === spec.missionId);
      const feature = m
        ? colony?.eden.hexes.find((h) => `${h.q},${h.r}` === m.hex)?.feature
        : undefined;
      out.push({
        id: 'core',
        pos: socketCentre(poi.area, poi.pos),
        war: { s: feature === 'foundry' ? 'foundry_core' : 'pylon_core', spent: done },
      });
    }
  } else if (type === 'rescue') {
    const poi = state.pois?.find((p) => p.tag === 'captive');
    if (poi) {
      out.push({
        id: 'pen',
        pos: socketCentre(poi.area, poi.pos),
        war: { s: 'holding_pen', spent: done },
      });
    }
  }
  if (type === 'sabotage' || type === 'rescue') {
    for (const sv of state.survivors ?? []) {
      if (sv.status === 'out') continue;
      out.push({
        id: sv.id,
        pos: sv.pos,
        war: { s: sv.status === 'waiting' ? 'captive' : 'captive_free' },
      });
    }
  }
  if (spec.drop === true && introAt !== null && state.turn === 1) {
    for (const u of state.units) {
      if (u.team !== 'player' || u.classId === null) continue;
      out.push({ id: `pod:${u.id}`, pos: u.pos, war: { s: 'pod_fall', introAt } });
    }
  }
  return out;
}
