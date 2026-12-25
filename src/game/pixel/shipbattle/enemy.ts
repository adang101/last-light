/**
 * K3: what every enemy ship's art gives the battle screen (see ./index.ts for the keys). A ship is drawn bow to the left,
 * facing the Ember, as separate pictures the scene stacks at whole art px:
 *   parts behind the hull, the hull (4 stages of damage), the five rooms (3 looks each), parts in front.
 * Moving parts have a few frames; the whole ship bobs by `idle`. DOM-free.
 */
import type { PixelBuffer } from '../buffer';
import type { EnemyRoomKind, RoomSpot, RoomStyle } from './rooms';

export type EnemyArtId = 'pale_cutter' | 'aegis_vigil' | 'aegis_harrier';
export const ENEMY_ART_IDS: readonly EnemyArtId[] = ['pale_cutter', 'aegis_vigil', 'aegis_harrier'];

/** Hull looks: 0 fresh, 1 scarred, 2 holed, 3 coming apart. */
export const HULL_STAGES = 4;

export interface EnemyPart {
  name: string;
  frames: number;
  /** Time a frame stays, ms. */
  ms: number;
  behind: boolean;
  /** Top left of the picture in the ship's art px. */
  x: number;
  y: number;
  /** Frame to show with reduced motion. */
  still: number;
  /** `stage` is the hull's (0 .. 3): a hurt ship loses pieces of its moving parts too. */
  paint: (frame: number, stage: number) => PixelBuffer;
}

export interface EnemyDesign {
  id: EnemyArtId;
  w: number;
  h: number;
  /** In the rules' order: a line shot passes from one to the next. */
  rooms: readonly RoomSpot[];
  style: RoomStyle;
  hull: (stage: number) => PixelBuffer;
  parts: readonly EnemyPart[];
  /** Where a shot leaves the ship, by the room it is fired from (art px). */
  muzzles: Readonly<Partial<Record<EnemyRoomKind, readonly { x: number; y: number }[]>>>;
  /** Idle bob, whole art px. */
  idle: (ms: number) => { dx: number; dy: number };
}
