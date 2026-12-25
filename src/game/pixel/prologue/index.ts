/**
 * P7: the prologue's art contract (bible: Steadfast and the prologue's ships; Ship engagements). Every key the plot
 * strip and the prologue's screens can draw, with its native size in art px; screens show them at ART nominal px an
 * art px (whole-number scales, NEAREST), as the war table does. `prologueArt(key)` paints one key, `prologueTextures()`
 * lists them all in a fixed order. The order cards' icons and the pips are P3 icons (`colony.icon.engagement.*`,
 * icons/engagementIcons.ts).
 *
 * What the strip shows for `engagementView` (src/shared/engagement/view.ts):
 *   the Ember          `ember(charge)` for the gun's charge 0..chargeNeeded (`emberDocked` before the wing launches);
 *   each contact       `contact(id, state)`: its look for the hull left (CONTACT_STATES; `contactState` picks it);
 *   the wing           `wing(count, frame)` for `wing` 0..wingSize, `kindlingFall` as numbers wink out;
 *   a volley           `volley(kind, frame)` tracers (drill rounds in the exercise), `hit` where they land,
 *                      `lance`/`lanceImpact` for the Vigil (the ambush's last volley);
 *   the Dawnbreaker    `beam` tiles and the muzzle `flare`;
 *   brace              `brace(frame)` over the Ember while `brace` is set;
 *   the stage          `band` (the starfield strip, tiled) and `steadfast(stage)` behind the Fall.
 * DOM-free and deterministic.
 */
import type { PixelBuffer } from '../buffer';
import { emberSide } from '../ember/side';
import { crop } from './kit';
import {
  BRACE_FRAMES,
  DAWNBREAKER_FRAMES,
  HIT_FRAMES,
  LANCE_FRAMES,
  VOLLEY_FRAMES,
  braceShield,
  dawnbreakerBeam,
  dawnbreakerFlare,
  hitFlash,
  lanceBeam,
  lanceImpact,
  stripBand,
  volleyTracer,
  type VolleyKind,
} from './fx';
import {
  DEFENSE_HULLS,
  PALE_HULLS,
  SWARM_FRAMES,
  defenseFleet,
  defenseShip,
  harvestFleet,
  kindlingFalling,
  kindlingWing,
  paleShip,
  sparringFrigate,
  swarmCloud,
  vigilShip,
  type DefenseHull,
  type PaleHull,
  type VigilState,
} from './ships';
import { STEADFAST_STAGES, steadfastBackdrop } from './steadfast';

/** Nominal px an art px. */
export const PROLOGUE_ART = 2;
/** The Ember's length on the strip (bible: 96 px). */
export const STRIP_EMBER_LEN = 96;
/** The Dawnbreaker's charge steps the strip shows (DAWNBREAKER_FIRES_AT, src/data/engagement/scripts.ts). */
export const EMBER_CHARGE_STEPS = 4;
/** The wing's craft (WING_SIZE). */
export const WING_COUNT = 16;
export const WING_FRAMES = 2;
export const FALL_FRAMES = 2;

/** Each contact's looks, in order of the hull it has left (the last one is the hull struck down). */
export const CONTACT_STATES: Readonly<Record<string, readonly string[]>> = {
  sparring_frigate: ['0', '1', '2'],
  defense_fleet: ['0', '1', '2'],
  harvest_fleet: ['idle', 'feeding'],
  vigil: ['watching', 'charging', 'firing'],
  swarm: ['1.0', '1.1', '2.0', '2.1', '3.0', '3.1', '4.0', '4.1'],
};

export const prologueKeys = {
  steadfast: (stage: number) => `prologue.steadfast.${stage}`,
  band: 'prologue.strip.band',
  ember: (charge: number) => `prologue.strip.ember.${charge}`,
  emberDocked: 'prologue.strip.ember.docked',
  contact: (id: string, state: string) => `prologue.strip.contact.${id}.${state}`,
  defenseShip: (h: DefenseHull, damage: number) => `prologue.strip.ship.${h}.${damage}`,
  paleShip: (h: PaleHull, feeding: boolean) => `prologue.strip.ship.${h}.${feeding ? 1 : 0}`,
  wing: (count: number, frame: number) => `prologue.strip.wing.${count}.${frame}`,
  kindlingFall: (frame: number) => `prologue.strip.kindling.fall.${frame}`,
  volley: (kind: VolleyKind, frame: number) => `prologue.fx.volley.${kind}.${frame}`,
  lance: (frame: number) => `prologue.fx.lance.${frame}`,
  lanceImpact: (frame: number) => `prologue.fx.lance.impact.${frame}`,
  beam: (frame: number) => `prologue.fx.dawnbreaker.${frame}`,
  flare: (frame: number) => `prologue.fx.dawnbreaker.flare.${frame}`,
  brace: (frame: number) => `prologue.fx.brace.${frame}`,
  hit: (frame: number) => `prologue.fx.hit.${frame}`,
} as const;

/**
 * The look of a contact for its hull pips: the frigate and the defense fleet scorch as they are struck, the swarm thins
 * (with an animation `frame`), the Vigil shows its lance cycle (`vigilState`), the harvest fleet feeds during the Fall.
 */
export function contactState(
  id: string,
  hull: number,
  maxHull: number,
  o: { frame?: number; vigil?: VigilState; feeding?: boolean } = {},
): string {
  const lost = maxHull > 0 ? 1 - hull / maxHull : 0;
  if (id === 'swarm') return `${Math.max(1, Math.ceil(hull))}.${(o.frame ?? 0) % SWARM_FRAMES}`;
  if (id === 'vigil') return o.vigil ?? 'watching';
  if (id === 'harvest_fleet') return o.feeding ? 'feeding' : 'idle';
  return String(lost > 0.6 ? 2 : lost > 0.2 ? 1 : 0);
}

function contactArt(id: string, state: string): PixelBuffer | null {
  switch (id) {
    case 'sparring_frigate':
      return sparringFrigate(Number(state) || 0);
    case 'defense_fleet':
      return defenseFleet(Number(state) || 0);
    case 'harvest_fleet':
      return harvestFleet(state === 'feeding');
    case 'vigil':
      return vigilShip(state as VigilState);
    case 'swarm': {
      const [s, f] = state.split('.');
      return swarmCloud((Number(s) || 1) / 4, Number(f) || 0);
    }
    default:
      return null;
  }
}

export interface PrologueTexture {
  key: string;
  make: () => PixelBuffer;
}

/** Every key of the contract, in a fixed order. */
export function prologueTextures(): PrologueTexture[] {
  const out: PrologueTexture[] = [];
  const add = (key: string, make: () => PixelBuffer): void => {
    out.push({ key, make });
  };
  for (let s = 0; s < STEADFAST_STAGES; s++)
    add(prologueKeys.steadfast(s), () => steadfastBackdrop(s));
  add(prologueKeys.band, stripBand);
  for (let c = 0; c < EMBER_CHARGE_STEPS; c++)
    add(prologueKeys.ember(c), () =>
      crop(emberSide(STRIP_EMBER_LEN, { charge: c / (EMBER_CHARGE_STEPS - 1) }).buf, 0),
    );
  add(prologueKeys.emberDocked, () =>
    crop(emberSide(STRIP_EMBER_LEN, { charge: 0.3, docked: 8 }).buf, 0),
  );
  for (const [id, states] of Object.entries(CONTACT_STATES))
    for (const st of states)
      add(prologueKeys.contact(id, st), () => contactArt(id, st) as PixelBuffer);
  for (const h of DEFENSE_HULLS)
    for (let d = 0; d < 3; d++) add(prologueKeys.defenseShip(h, d), () => defenseShip(h, d));
  for (const h of PALE_HULLS)
    for (const f of [false, true]) add(prologueKeys.paleShip(h, f), () => paleShip(h, f));
  for (let n = 0; n <= WING_COUNT; n++)
    for (let f = 0; f < WING_FRAMES; f++) add(prologueKeys.wing(n, f), () => kindlingWing(n, f));
  for (let f = 0; f < FALL_FRAMES; f++) add(prologueKeys.kindlingFall(f), () => kindlingFalling(f));
  for (const k of ['drill', 'live'] as const)
    for (let f = 0; f < VOLLEY_FRAMES; f++)
      add(prologueKeys.volley(k, f), () => volleyTracer(k, f));
  for (let f = 0; f < LANCE_FRAMES; f++) {
    add(prologueKeys.lance(f), () => lanceBeam(f));
    add(prologueKeys.lanceImpact(f), () => lanceImpact(f));
  }
  for (let f = 0; f < DAWNBREAKER_FRAMES; f++) {
    add(prologueKeys.beam(f), () => dawnbreakerBeam(f));
    add(prologueKeys.flare(f), () => dawnbreakerFlare(f));
  }
  for (let f = 0; f < BRACE_FRAMES; f++) add(prologueKeys.brace(f), () => braceShield(f));
  for (let f = 0; f < HIT_FRAMES; f++) add(prologueKeys.hit(f), () => hitFlash(f));
  return out;
}

/** The pixel art of one prologue key, or null for a key the contract does not have. */
export function prologueArt(key: string): PixelBuffer | null {
  return (
    prologueTextures()
      .find((t) => t.key === key)
      ?.make() ?? null
  );
}
