/**
 * Palette remaps for the board: a colour index to another index of the same ramp, so a darkened tile stays in the
 * master palette (no alpha overlays, no new colours). Used for the fog of war over tiles the squad cannot see, the
 * cover's contact shadows and kerb lines, and the light moods (dusk and night are palette swaps of the day art).
 * Emissive ramps (hazard glow, Aegis seams, lamps, flames) keep their tones in every mood.
 */
import * as P from './palette';
import type { LightMood } from '../../shared/battle/types';

const EMISSIVE = new Set<P.Ramp>([P.TEAL, P.FLASH, P.EMBER, P.LAMP, P.VISOR, P.SCREEN, P.BILE]);

interface Place {
  ramp: P.Ramp;
  tone: number;
}

/** Every colour's ramp and tone (the first ramp that lists it). */
const PLACE: (Place | null)[] = (() => {
  const out: (Place | null)[] = new Array(P.PALETTE.length).fill(null);
  for (const v of Object.values(P)) {
    if (!Array.isArray(v) || v === P.PALETTE) continue;
    const ramp = v as unknown as P.Ramp;
    if (!ramp.every((c) => typeof c === 'number')) continue;
    ramp.forEach((c, t) => {
      if (!out[c]) out[c] = { ramp, tone: t };
    });
  }
  return out;
})();

/** A lookup table moving every colour `k` tones down its ramp (never below tone `floor`, emissives kept). */
export function shiftTable(k: number, floor = 1, keepEmissive = true): Uint8Array {
  const t = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const p = PLACE[i];
    if (!p || k === 0 || (keepEmissive && EMISSIVE.has(p.ramp)) || p.tone < floor) {
      t[i] = i;
      continue;
    }
    t[i] = p.ramp[Math.max(floor, p.tone - k)] as number;
  }
  return t;
}

/** One tone darker (shadows, kerbs, grid lines). */
export const DARKER = shiftTable(1, 0, false);
/** Two tones darker, emissives too (tiles out of the squad's sight). */
export const FOGGED = shiftTable(2, 0, false);

/** The light mood as a palette swap of the board: day as painted, dusk a tone down, night two. */
export function moodTable(m: LightMood): Uint8Array {
  return shiftTable(m === 'night' ? 2 : m === 'dusk' ? 1 : 0, 1, true);
}
