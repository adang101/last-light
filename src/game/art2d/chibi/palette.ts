/** Colour vocabularies of the kit. Colonists get muted work colours, one accent, and warm faces. */

/** A natural range of skin tones, light to deep. */
export const SKIN_TONES: readonly number[] = [
  0xf0c8a8, 0xe6b48f, 0xd49c72, 0xbd8458, 0xa06a42, 0x80502f, 0x6a432b, 0x55362a,
];

export const HAIR_COLORS = {
  black: 0x2e2623,
  darkBrown: 0x45302a,
  brown: 0x5a3a24,
  chestnut: 0x7a4a2a,
  auburn: 0x8c3f24,
  blond: 0xc19a52,
  sandy: 0x9c7b48,
  grey: 0x9a9894,
  white: 0xd2cfc8,
} as const;

export const EYE_COLORS: readonly number[] = [0x2a1c14, 0x4a3020, 0x2c4a5e, 0x3a5a3a, 0x59616a];

/** Muted workwear colours (cloth). */
export const CLOTH = {
  olive: 0x6b6f45,
  khaki: 0x9b8a5c,
  sand: 0xb4a57c,
  rust: 0x8c5a3c,
  brown: 0x6a4a34,
  slate: 0x4f5d6b,
  denim: 0x4a5f78,
  charcoal: 0x3c4046,
  grey: 0x7c8084,
  moss: 0x56664a,
  teal: 0x3f6a6a,
  navy: 0x2f3e55,
  cream: 0xd8d0bc,
  white: 0xe6e2d6,
  plum: 0x5e4458,
  wine: 0x70363a,
} as const;

/** The hi-vis or role accents: saturated, used once per colonist. */
export const ACCENT = {
  orange: 0xff7a18,
  yellow: 0xf2cf1e,
  lime: 0xa6d82a,
  green: 0x33b868,
  cyan: 0x27c4d6,
  red: 0xe5493a,
  pink: 0xf06a9a,
} as const;

export const BOOT_COLORS: readonly number[] = [0x3a2e28, 0x2e2f33, 0x4a3a2c, 0x5a4636];
export const LEATHER = 0x6a4630;
export const STEEL = 0x8c939b;
export const WHITE_TEETH = 0xf0ece0;

/** The colony utility jumpsuit: slate blue-grey with rust-orange trim. */
export const SUIT = { cloth: 0x5d6e84, trim: 0xb8612c, patch: 0xe9dcc0 } as const;
