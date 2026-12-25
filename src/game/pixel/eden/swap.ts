/**
 * The colour-blind palettes on the war table (M4h). Which pixel pieces carry a semantic colour, and the colours a
 * variant gives their ramps when they are turned into textures. The art and its palette stay as they are: the swap is
 * colour only, per piece, so it costs no palette entry and with the option off nothing changes. DOM-free.
 */
import type { PaletteId } from '../../settings';
import { composite } from '../../ui/colourVision';
import type { Semantics } from '../../ui/palettes';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  BILE,
  ORANGE,
  RED,
  TEAL,
  VIOLET,
  WASH,
  rgba,
} from '../palette';
import type { Ramp } from '../palette';
import type { Swap } from '../canvas';

/** The pieces that are drawn again when the option changes. */
export const SWAPPED_KEYS =
  /^eden\.(border|zone|intel|contested|attack|alert)\.|^eden\.signal\.pulse\.|^eden\.(squad|aegis\.force)$/;

type Rgba = [number, number, number, number];
type Table = Map<number, Rgba>;

/** `ramp` rebuilt around `colour` at tone `at`: darker below it, lighter above. */
function reramp(out: Table, ramp: Ramp, colour: number, at: number): void {
  ramp.forEach((index, t) => {
    const k = (t - at) / Math.max(1, t < at ? at : ramp.length - 1 - at);
    const c =
      k < 0 ? composite(colour, 1 + k * 0.75, 0x0b0d16) : composite(0xffffff, k * 0.4, colour);
    out.set(index, [(c >> 16) & 255, (c >> 8) & 255, c & 255, rgba(index)[3]]);
  });
}

/** One translucent wash in `colour`, at its own opacity. */
function wash(out: Table, tone: number, colour: number): void {
  reramp(out, [WASH[tone] as number], colour, 0);
}

/** The Alert icon's ramp for each tier (ui.ts). */
const TIER_RAMPS: readonly Ramp[] = [TEAL, ARMOR.slice(1), VIOLET, ORANGE, ALERT];

/** The colours a piece takes under `theme`, or null when it keeps its own. */
export function edenSwap(key: string, theme: { palette: PaletteId; sem: Semantics }): Swap | null {
  if (theme.palette === 'off' || !SWAPPED_KEYS.test(key)) return null;
  const s = theme.sem;
  const [, kind, a] = key.split('.');
  const out: Table = new Map();
  switch (kind) {
    case 'border':
      reramp(out, ACCENT, s.held, 4);
      wash(out, 0, s.held);
      break;
    case 'zone':
      reramp(out, VIOLET, s.zone, 4);
      wash(out, 1, s.zone);
      wash(out, 2, composite(0xffffff, 0.5, s.zone)); // the hatch
      break;
    case 'intel': {
      const c = a === 'full' ? s.intelFull : s.intelPartial;
      reramp(out, ACCENT, c, 4);
      wash(out, 0, c);
      break;
    }
    case 'contested':
      reramp(out, ALERT, s.contested, 2);
      reramp(out, AMBER, s.attention, 1);
      wash(out, 3, s.contested);
      break;
    case 'attack':
      reramp(out, ALERT, s.contested, 2);
      break;
    case 'signal':
      reramp(out, BILE, s.signature, 3);
      break;
    case 'squad':
      reramp(out, ACCENT, s.squad, 4);
      break;
    case 'aegis':
      reramp(out, RED, s.vael, 3);
      break;
    case 'alert': {
      const tier = Number(a);
      const ramp = TIER_RAMPS[tier - 1];
      const colour = s.tiers[tier - 1];
      if (ramp && colour !== undefined) reramp(out, ramp, colour, ramp.length - 2);
      break;
    }
  }
  return out;
}
