/**
 * The pixel-art style test's master palette (see pixel-lab.html). Every sprite, tile and room is
 * painted with indices into PALETTE; index 0 is transparent. Colours are grouped into short ramps
 * (dark to light) so shading stays limited and readable: 3 to 5 tones a material, hue-shifted (cool
 * shadows, warmer lights), never pure black.
 */

export const TRANSPARENT = 0;

/** A ramp is a list of palette indices, darkest first. Tone 0 doubles as the material's line colour. */
export type Ramp = readonly number[];

const COLOURS: string[] = ['#00000000'];

function ramp(...hex: string[]): Ramp {
  return hex.map((h) => {
    COLOURS.push(h);
    return COLOURS.length - 1;
  });
}

/** Shared dark outline: a deep blue-black, not pure black. */
export const OUTLINE = ramp('#0b0d16')[0] as number;

// --- UTSC Marine ---------------------------------------------------------------------------------
/** Armour plates: cool gunmetal with a slate-blue cast. */
export const ARMOR = ramp('#151a26', '#252d3e', '#3b4659', '#5a6880', '#8b9ab3', '#c3cedd');
/** Under-suit, joints and webbing: charcoal. */
export const SUIT = ramp('#101219', '#1b1f2a', '#272c3a', '#363d4f');
/** UTSC blue: pauldrons, helmet stripe, knee plates. */
export const ACCENT = ramp('#101c36', '#183462', '#22559a', '#3478cc', '#68a9ef');
/** Visor glow: cyan. The two brightest tones alternate in the idle loop. */
export const VISOR = ramp('#0c3448', '#0f6f8c', '#25b9dd', '#78ecff', '#d8fdff');
/** Rifle: dark gunmetal. */
export const GUN = ramp('#0c0d12', '#16181f', '#22262f', '#343a47', '#58606f');
/** Pouches and straps: muted olive drab. */
export const POUCH = ramp('#1f2016', '#363624', '#525034', '#73704a');
/** Small warning lights: amber, red. */
export const AMBER = ramp('#7a3f12', '#e0912e', '#ffd27a');
export const ALERT = ramp('#5c1018', '#c4283a', '#ff7a7a');

// --- The Aegis (precursor constructs) ----------------------------------------------------------------
/** Pearl shell: pale lavender-white with violet shadows. */
export const PEARL = ramp('#241d33', '#3f3657', '#6a6189', '#9d97b9', '#cdcadf', '#f1f0f7');
/** Violet under-shell and joints. */
export const VIOLET = ramp('#170d2a', '#2c1850', '#47297c', '#6a3fae', '#9670d8');
/** Teal emissive seams and eye. */
export const TEAL = ramp('#0a3a3a', '#138778', '#2fd2b0', '#8afbe0', '#e4fff6');

// --- Eden ground ---------------------------------------------------------------------------------
/** Rust regolith and dust. */
export const SOIL = ramp('#2a1914', '#432820', '#5e3a2a', '#7c5036', '#9c6a46', '#bb8a5e');
/** Scrub grass: muted olive-green. */
export const GRASS = ramp('#1a2216', '#26331d', '#354726', '#4a5e30', '#647a3c', '#86984e');
/** Grey stone and boulders. */
export const ROCK = ramp('#1b1c22', '#2b2d36', '#40434e', '#5a5e69', '#7d818b', '#a6a9ae');
/** Crate and barrier steel: weathered olive-khaki. */
export const CRATE = ramp('#1d1d15', '#33331f', '#4d4b2c', '#6a663b', '#8e8752', '#b0a86f');
/** Concrete barrier and wall. */
export const CONCRETE = ramp('#24232a', '#38373f', '#4f4e56', '#6a6870', '#8a8890', '#aeacb0');
/** Hazard paint on cover. */
export const HAZARD = ramp('#6b4a10', '#c99a2a', '#ecc85a');

// --- The Ember (ship interiors) ------------------------------------------------------------------
/** Bulkhead steel, deep and cool. */
export const HULL = ramp('#0e1119', '#161b27', '#212837', '#2e3748', '#404b5f', '#5a6880');
/** Deck plating and grating. */
export const DECK = ramp('#13151b', '#1e222b', '#2b303b', '#3a404c', '#4f5663');
/** Olive bulkhead frames (bible: "angular gunmetal and olive bulkhead frames"). */
export const OLIVE = ramp('#1b1d14', '#2b2e1f', '#40442d', '#5a5f3d', '#777d51');
/** Bunk fabric and blankets: muted UTSC blue-grey. */
export const FABRIC = ramp('#1a2232', '#25324a', '#334767', '#486088', '#6a82a8');
/** Lights: the habitat family colour (warm white) and screen glow. */
export const LAMP = ramp('#6b5a3a', '#c9b080', '#f5e6c0', '#fffaf0');
export const SCREEN = ramp('#0b2a33', '#11505f', '#1f8aa0', '#5fd0e0');
/** Lamp-lit bulkhead and deck: the warm habitat light falling on cool steel. */
export const WARM = ramp('#2c2a31', '#423a3a', '#5f4f45', '#86694e', '#b48d5e');
/** Wood and warm fabric: table tops, a footlocker, a rust-red blanket. */
export const WOOD = ramp('#2a1a16', '#48291f', '#6c3c2a', '#925638');
/** Space and Eden through a viewport. */
export const SPACE = ramp('#05060c', '#0a0d1a', '#121a30', '#1f2c4a');
export const PLANET = ramp('#1c2a24', '#2f4a36', '#4b6c46', '#7a9a5c', '#c6d39a');
export const STAR = ramp('#4a5577', '#9aa6c8', '#e8ecff');
/** Skin for the crew in the cutaway. */
export const SKIN = ramp('#3d2418', '#6b4330', '#9a6a4c', '#c49372');

/** Every colour of the test, as CSS hex (index 0 is transparent). */
export const PALETTE: readonly string[] = COLOURS;

/** RGBA bytes for palette index `i` (used when writing ImageData). */
export function rgba(i: number): [number, number, number, number] {
  const h = PALETTE[i] ?? '#00000000';
  const n = parseInt(h.slice(1, 7), 16);
  const a = h.length > 7 ? parseInt(h.slice(7, 9), 16) : 255;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}

/** Tone `t` of a ramp, clamped to the ramp's range. */
export function tone(r: Ramp, t: number): number {
  const i = Math.max(0, Math.min(r.length - 1, Math.round(t)));
  return r[i] as number;
}
