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

// --- P1: the class kits (appended so earlier indices never move) -----------------------------------
// Each class keeps the Marine's suit, pouches and rifle steel and swaps its plate and accent ramps, so the
// squad reads as one corps and each class by its colour as well as its silhouette (bible: class palettes).
/** Scout plates: drop-trooper charcoal, warm-neutral. */
export const CHARCOAL = ramp('#121214', '#1f2024', '#2f3036', '#44454c', '#62636b', '#8a8b92');
/** Scout accent: worn gold (the Rifleman's UI accent). */
export const GOLD = ramp('#3a2a0c', '#6e5114', '#a97f1f', '#dcb03a', '#f6dc86');
/** Heavy plates: gunmetal olive. */
export const OLIVE_PLATE = ramp('#14160f', '#23271a', '#363c27', '#4e5638', '#6c7650', '#97a073');
/** Heavy accent: signal red. */
export const RED = ramp('#2c0a0c', '#5e1418', '#9a2222', '#d23a2c', '#ff7a5c');
/** Marksman duster: ranger brown leather. */
export const DUSTER = ramp('#1c120c', '#311f14', '#4a301d', '#67452a', '#8a6038');
/** Medic plates: field white, cool shadows. */
export const IVORY = ramp('#2a2c34', '#4a4e5a', '#7a7f8a', '#a9adb4', '#d4d6d6', '#f2f1ea');
/** Medic accent: med green (never a red cross). */
export const GREEN = ramp('#0b2414', '#13482a', '#1f7a43', '#34b062', '#7fe59c');
/** Engineer plates: khaki. */
export const KHAKI = ramp('#1f1a10', '#3a311d', '#5a4c2c', '#7c6a40', '#a08b58', '#c6b37e');
/** Engineer accent: work orange. */
export const ORANGE = ramp('#341406', '#6c2a0a', '#ab4812', '#e8701f', '#ffb066');
/** Muzzle flash and tracer heat: warm white to orange (emissive only). */
export const FLASH = ramp('#a8481a', '#f08a2a', '#ffd25a', '#fff6d0');

// --- P1: Aegis states ------------------------------------------------------------------------------
/** An enraged Bulwark's seams run hot. */
export const EMBER = ramp('#3a0c08', '#8a2410', '#e0561e', '#ffa040', '#ffe2a0');
/** A cloaked Stalker: a translucent shimmer (alpha in the palette, so the board shows through). */
export const GHOST = ramp('#0a2a2a66', '#1f6e6a55', '#58c8b844', '#b8fff066');

// --- P1: the Pale -----------------------------------------------------------------------------------
// Cold, industrial and organic: bone-white carapace over a grey, a dried-blood sinew under it, and a pale
// chartreuse "drain" glow, so they share no hue with the Marines' blue-cyan or the Aegis's violet-teal.
/** Carapace: ash grey to cold bone white. */
export const BONE = ramp('#1d1c1e', '#343236', '#55525a', '#7f7c82', '#b4b0b2', '#e6e3dc');
/** Sinew and inner flesh: desiccated oxblood. */
export const SINEW = ramp('#1a0c10', '#2e141a', '#4a2026', '#6c3236', '#8e4c4a');
/** Drain glow: sickly pale chartreuse. */
export const BILE = ramp('#2c3410', '#56661c', '#9cb436', '#d4ec7a', '#f6ffd8');

/** Unit contact shadow: the outline colour at half opacity (drawn under a unit, over the ground). */
export const SHADOW = ramp('#0b0d1680')[0] as number;

// --- P2: the battle board ----------------------------------------------------------------------------
// The map recedes (bible: colour hierarchy): greys, rust and earth browns, muted olive, never a saturated hue
// except the hazards' and the Aegis seams' emissives.
/** Asphalt and tar: cool dark grey. */
export const ASPHALT = ramp('#15161b', '#1e2027', '#292c34', '#363942', '#474a53');
/** Corrugated steel gone to rust: containers, sheds, the van's body. */
export const RUST = ramp('#25140f', '#3e2218', '#5b3222', '#7a462d', '#97603d');
/** Vael fused glass: black glass with a violet sheen. */
export const GLASS = ramp('#0c0b12', '#14121c', '#1d1a29', '#2a263a', '#3d3854', '#5a5478');
/** Painted metal of the colony's prefabs: a faded dusty teal-grey (muted; the one painted accent). */
export const PAINT = ramp('#141b1c', '#1f2a2b', '#2e3d3d', '#425553', '#5c706b');

// --- P3: portraits -----------------------------------------------------------------------------------------
// Faces need the full range of skin: SKIN (above) is the middle, SOIL doubles as a warm tan; these two are the light
// and the deep ends, hue-shifted like every ramp (cool, rosy shadows on light skin; warm umber on deep skin).
/** Light skin: rosy shadows to a warm peach light. */
export const SKIN_LIGHT = ramp('#5a3028', '#9a5e4c', '#cf9479', '#f0c3a2');
/** Deep skin: umber shadows to a warm brown light. */
export const SKIN_DEEP = ramp('#1f1210', '#3b221a', '#5d3a28', '#82573c');

// --- P4: the Eden war table ---------------------------------------------------------------------------------
// The table's overlays are holographic UI laid over the terrain (bible: "The board's look"): held land washes in
// clean blue, an Aegis zone in a violet hatch, a Contested hex in red. These four are the palette's only other
// translucent entries (like the unit shadow); everything else on the table is opaque. Water reuses ACCENT and
// SCREEN (see src/game/pixel/eden/inks.ts), so the war table adds no other colour.
/** Translucent washes: held land (blue), an Aegis zone (violet fill, then its denser hatch), Contested (red). */
export const WASH = ramp('#4aa0ff30', '#a070ff2c', '#b48cff66', '#ff3a2a3c');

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
