/**
 * Colonists: `colonistSpec(seedOrId, opts)` builds a believable civilian from a seed (coherent combinations
 * per role, not random noise), and `COLONIST_VARIANTS_SPECS` are the eight designed colony looks.
 * Colonist clothing is muted work colours with ONE hi-vis or role accent; faces and hair carry the warmth.
 */
import { ACCENT, BOOT_COLORS, CLOTH, EYE_COLORS, HAIR_COLORS, SKIN_TONES, SUIT } from './palette';
import type {
  Accessory,
  Age,
  BaseGarment,
  Build,
  ChibiSpec,
  FacialHair,
  HairStyle,
  Headgear,
  JawShape,
  OuterLayer,
  Tool,
} from './types';

export type ColonistRole =
  'engineer' | 'farmer' | 'cook' | 'medic' | 'miner' | 'technician' | 'quartermaster' | 'officer';
export const COLONIST_ROLES: readonly ColonistRole[] = [
  'engineer',
  'farmer',
  'cook',
  'medic',
  'miner',
  'technician',
  'quartermaster',
  'officer',
];

/** A seeded random generator (mulberry32); deterministic. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(seed: number | string): number {
  if (typeof seed === 'number') return seed >>> 0;
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

interface RoleDef {
  base: readonly BaseGarment[];
  layer: readonly OuterLayer[];
  tops: readonly number[];
  bottoms: readonly number[];
  outers: readonly number[];
  accent: number;
  headgear: readonly Headgear[];
  headgearColors: readonly number[];
  accessories: readonly (readonly Accessory[])[];
  tool: Tool;
  reflective?: boolean;
  stripe?: boolean;
}

const C = CLOTH;
const ROLE_DEFS: Readonly<Record<ColonistRole, RoleDef>> = {
  engineer: {
    base: ['coveralls'],
    layer: ['none'],
    tops: [C.olive, C.khaki, C.slate],
    bottoms: [C.charcoal],
    outers: [C.olive],
    accent: ACCENT.orange,
    headgear: ['hardhat'],
    headgearColors: [ACCENT.orange],
    accessories: [['toolbelt', 'goggles'], ['toolbelt']],
    tool: 'wrench',
    reflective: true,
  },
  farmer: {
    base: ['sweater', 'shirt'],
    layer: ['none'],
    tops: [C.moss, C.sand, C.rust],
    bottoms: [C.denim, C.brown],
    outers: [C.brown],
    accent: ACCENT.yellow,
    headgear: ['bandana', 'cap', 'none'],
    headgearColors: [ACCENT.yellow],
    accessories: [['gloves'], []],
    tool: 'trowel',
    stripe: true,
  },
  cook: {
    base: ['shirt'],
    layer: ['apron'],
    tops: [C.grey, C.olive, C.slate],
    bottoms: [C.charcoal, C.brown],
    outers: [C.cream],
    accent: ACCENT.orange,
    headgear: ['cap', 'bandana', 'none'],
    headgearColors: [C.cream],
    accessories: [['scarf'], []],
    tool: 'ladle',
  },
  medic: {
    base: ['shirt'],
    layer: ['labcoat'],
    tops: [C.teal, C.slate],
    bottoms: [C.slate, C.charcoal],
    outers: [C.white],
    accent: ACCENT.green,
    headgear: ['none'],
    headgearColors: [C.white],
    accessories: [['armband']],
    tool: 'clipboard',
  },
  miner: {
    base: ['coveralls'],
    layer: ['vest'],
    tops: [C.charcoal, C.denim],
    bottoms: [C.charcoal],
    outers: [ACCENT.yellow],
    accent: ACCENT.yellow,
    headgear: ['hardhat'],
    headgearColors: [0x8c939b, C.grey],
    accessories: [['lamp', 'gloves']],
    tool: 'pick',
  },
  technician: {
    base: ['shirt'],
    layer: ['jacket'],
    tops: [C.grey, C.cream],
    bottoms: [C.charcoal, C.slate],
    outers: [C.denim, C.slate],
    accent: ACCENT.cyan,
    headgear: ['headset'],
    headgearColors: [ACCENT.cyan],
    accessories: [['toolbelt'], []],
    tool: 'tablet',
  },
  quartermaster: {
    base: ['sweater'],
    layer: ['none', 'vest'],
    tops: [C.moss, C.slate, C.grey],
    bottoms: [C.brown, C.charcoal],
    outers: [C.khaki],
    accent: ACCENT.orange,
    headgear: ['cap'],
    headgearColors: [C.brown, C.charcoal],
    accessories: [['glasses'], []],
    tool: 'clipboard',
    stripe: true,
  },
  officer: {
    base: ['shirt'],
    layer: ['jacket'],
    tops: [C.cream, C.grey],
    bottoms: [C.charcoal],
    outers: [C.navy, C.charcoal],
    accent: ACCENT.red,
    headgear: ['cap', 'none'],
    headgearColors: [C.navy, C.charcoal],
    accessories: [['scarf']],
    tool: 'tablet',
  },
};

/** Everyone wears the colony jumpsuit; the role adds one layer on top. */
const ROLE_LAYER: Readonly<Record<ColonistRole, OuterLayer>> = {
  engineer: 'none',
  farmer: 'apron',
  cook: 'apron',
  medic: 'labcoat',
  miner: 'vest',
  technician: 'none',
  quartermaster: 'jacket',
  officer: 'jacket',
};
const ROLE_OUTER: Readonly<Record<ColonistRole, number>> = {
  engineer: CLOTH.olive,
  farmer: CLOTH.sand,
  cook: CLOTH.cream,
  medic: CLOTH.white,
  miner: ACCENT.yellow,
  technician: CLOTH.denim,
  quartermaster: CLOTH.brown,
  officer: 0x34486a,
};

const MALE_HAIR: readonly HairStyle[] = [
  'buzz',
  'short',
  'sidepart',
  'receding',
  'curly',
  'afro',
  'bald',
];
const FEMALE_HAIR: readonly HairStyle[] = [
  'bob',
  'long',
  'ponytail',
  'bun',
  'braid',
  'puffs',
  'short',
  'curly',
];
const JAWS: readonly JawShape[] = ['round', 'soft', 'square', 'pointed'];
const BUILDS: readonly Build[] = ['slim', 'average', 'sturdy'];

function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length) % list.length]!;
}

export interface ColonistOpts {
  role?: ColonistRole;
  gender?: 'm' | 'f';
}

/** A varied, coherent colonist from a seed or an id. The same input always gives the same spec. */
export function colonistSpec(seed: number | string, opts: ColonistOpts = {}): ChibiSpec {
  const rng = seededRng(hashSeed(seed) ^ 0x9e3779b9);
  const role = opts.role ?? pick(rng, COLONIST_ROLES);
  const def = ROLE_DEFS[role];
  const female = (opts.gender ?? (rng() < 0.5 ? 'f' : 'm')) === 'f';
  const ar = rng();
  const age: Age = ar < 0.3 ? 'young' : ar < 0.78 ? 'adult' : 'old';
  const build: Build = female
    ? pick(rng, ['slim', 'average', 'average', 'sturdy'] as const)
    : pick(rng, BUILDS);
  const skin = pick(rng, SKIN_TONES);
  let hair = pick(rng, female ? FEMALE_HAIR : MALE_HAIR);
  const colors = Object.values(HAIR_COLORS).slice(0, 7);
  let hairColor = pick(rng, colors);
  if (age === 'old') hairColor = rng() < 0.6 ? HAIR_COLORS.grey : HAIR_COLORS.white;
  if (skin < 0x7a5030 && hairColor !== HAIR_COLORS.grey && hairColor !== HAIR_COLORS.white)
    hairColor = pick(rng, [HAIR_COLORS.black, HAIR_COLORS.darkBrown]);
  const headgear = pick(rng, def.headgear);
  if (
    headgear !== 'none' &&
    (hair === 'afro' || hair === 'puffs' || hair === 'bun' || hair === 'highpony') &&
    headgear !== 'bandana'
  )
    hair = female ? 'ponytail' : 'short';
  let facialHair: FacialHair = 'none';
  if (!female && age !== 'young' && rng() < 0.55)
    facialHair = pick(rng, ['stubble', 'moustache', 'goatee', 'beard'] as const);
  void def.base;
  const layer = ROLE_LAYER[role];
  const accessories = pick(rng, def.accessories);
  return {
    skin,
    build,
    stature: 0.96 + rng() * 0.08,
    age,
    jaw: pick(rng, JAWS),
    eyes: pick(rng, ['round', 'wide', 'narrow'] as const),
    eyeColor: pick(rng, EYE_COLORS),
    brows: female
      ? pick(rng, ['thin', 'thick'] as const)
      : pick(rng, ['thick', 'bushy', 'thin'] as const),
    nose: pick(rng, ['button', 'round', 'long'] as const),
    facialHair,
    freckles: skin > 0xd0a080 && rng() < 0.3,
    hair,
    hairColor,
    outfit: {
      base: 'coveralls',
      top: SUIT.cloth,
      bottom: SUIT.cloth,
      suit: true,
      layer,
      outer: ROLE_OUTER[role],
      sleeves: pick(rng, ['long', 'rolled', 'long'] as const),
      boots: pick(rng, BOOT_COLORS),
    },
    headgear,
    headgearColor: pick(rng, def.headgearColors),
    accessories,
    tool: def.tool,
    accent: def.accent,
    mood: 'neutral',
  };
}

const S = SKIN_TONES;
const H = HAIR_COLORS;

/** The eight designed colony looks, in variant order (4 men, 4 women). */
export const COLONIST_VARIANT_SPECS: readonly ChibiSpec[] = [
  // 0 Engineer: a sturdy man in his forties, stubble, orange hard hat, goggles, tool belt.
  {
    skin: S[3]!,
    build: 'sturdy',
    stature: 1.0,
    age: 'adult',
    jaw: 'square',
    eyes: 'round',
    eyeColor: EYE_COLORS[0]!,
    brows: 'thick',
    nose: 'round',
    facialHair: 'stubble',
    freckles: false,
    hair: 'short',
    hairColor: H.darkBrown,
    outfit: {
      base: 'coveralls',
      top: SUIT.cloth,
      bottom: SUIT.cloth,
      suit: true,
      layer: 'none',
      outer: CLOTH.olive,
      sleeves: 'rolled',
      boots: BOOT_COLORS[0]!,
    },
    headgear: 'hardhat',
    headgearColor: ACCENT.orange,
    accessories: ['toolbelt', 'goggles'],
    tool: 'wrench',
    accent: ACCENT.orange,
    mood: 'neutral',
  },
  // 1 Farmer: a woman in her fifties, freckles, grey braid, yellow bandana, green sweater.
  {
    skin: S[1]!,
    build: 'average',
    stature: 0.97,
    age: 'adult',
    jaw: 'soft',
    eyes: 'round',
    eyeColor: EYE_COLORS[3]!,
    brows: 'thin',
    nose: 'button',
    facialHair: 'none',
    freckles: true,
    hair: 'braid',
    hairColor: mix2(H.chestnut, H.grey),
    outfit: {
      base: 'coveralls',
      top: SUIT.cloth,
      bottom: SUIT.cloth,
      suit: true,
      layer: 'apron',
      outer: CLOTH.sand,
      sleeves: 'long',
      boots: BOOT_COLORS[2]!,
    },
    headgear: 'bandana',
    headgearColor: ACCENT.yellow,
    accessories: ['gloves'],
    tool: 'trowel',
    accent: ACCENT.yellow,
    mood: 'neutral',
  },
  // 2 Cook: a big man in his thirties, moustache, cream cap and apron, orange scarf.
  {
    skin: S[6]!,
    build: 'sturdy',
    stature: 1.02,
    age: 'adult',
    jaw: 'round',
    eyes: 'wide',
    eyeColor: EYE_COLORS[1]!,
    brows: 'bushy',
    nose: 'round',
    facialHair: 'moustache',
    freckles: false,
    hair: 'buzz',
    hairColor: H.black,
    outfit: {
      base: 'coveralls',
      top: SUIT.cloth,
      bottom: SUIT.cloth,
      suit: true,
      layer: 'apron',
      outer: CLOTH.cream,
      sleeves: 'rolled',
      boots: BOOT_COLORS[1]!,
    },
    headgear: 'cap',
    headgearColor: CLOTH.cream,
    accessories: [],
    tool: 'ladle',
    accent: ACCENT.orange,
    mood: 'neutral',
  },
  // 3 Medic: a slim woman in her thirties, black bob, white coat, green armband.
  {
    skin: S[2]!,
    build: 'slim',
    stature: 0.97,
    age: 'adult',
    jaw: 'soft',
    eyes: 'narrow',
    eyeColor: EYE_COLORS[0]!,
    brows: 'thin',
    nose: 'button',
    facialHair: 'none',
    freckles: false,
    hair: 'bob',
    hairColor: H.black,
    outfit: {
      base: 'coveralls',
      top: SUIT.cloth,
      bottom: SUIT.cloth,
      suit: true,
      layer: 'labcoat',
      outer: CLOTH.white,
      sleeves: 'long',
      boots: BOOT_COLORS[1]!,
    },
    headgear: 'none',
    headgearColor: CLOTH.white,
    accessories: ['armband'],
    tool: 'clipboard',
    accent: ACCENT.green,
    mood: 'neutral',
  },
  // 4 Miner: a young, ruddy man, sandy hair, grey hard hat with a lamp, yellow vest.
  {
    skin: S[0]!,
    build: 'average',
    stature: 1.03,
    age: 'young',
    jaw: 'round',
    eyes: 'round',
    eyeColor: EYE_COLORS[2]!,
    brows: 'thick',
    nose: 'button',
    facialHair: 'none',
    freckles: true,
    hair: 'curly',
    hairColor: H.sandy,
    outfit: {
      base: 'coveralls',
      top: SUIT.cloth,
      bottom: SUIT.cloth,
      suit: true,
      layer: 'vest',
      outer: ACCENT.yellow,
      sleeves: 'long',
      boots: BOOT_COLORS[0]!,
    },
    headgear: 'hardhat',
    headgearColor: 0x9aa1a8,
    accessories: ['lamp', 'gloves'],
    tool: 'pick',
    accent: ACCENT.yellow,
    mood: 'neutral',
  },
  // 5 Technician: a slim young woman, dark skin, black hair puffs, cyan headset, denim jacket.
  {
    skin: S[7]!,
    build: 'slim',
    stature: 0.95,
    age: 'young',
    jaw: 'pointed',
    eyes: 'wide',
    eyeColor: EYE_COLORS[0]!,
    brows: 'thin',
    nose: 'button',
    facialHair: 'none',
    freckles: false,
    hair: 'highpony',
    hairColor: H.black,
    outfit: {
      base: 'coveralls',
      top: SUIT.cloth,
      bottom: SUIT.cloth,
      suit: true,
      layer: 'none',
      outer: CLOTH.denim,
      sleeves: 'long',
      boots: BOOT_COLORS[3]!,
    },
    headgear: 'headset',
    headgearColor: ACCENT.cyan,
    accessories: ['toolbelt'],
    tool: 'tablet',
    accent: ACCENT.cyan,
    mood: 'neutral',
  },
  // 6 Quartermaster: an older man, white beard, balding, glasses, brown cap, sweater with an orange stripe.
  {
    skin: S[4]!,
    build: 'sturdy',
    stature: 0.98,
    age: 'old',
    jaw: 'soft',
    eyes: 'narrow',
    eyeColor: EYE_COLORS[1]!,
    brows: 'bushy',
    nose: 'long',
    facialHair: 'beard',
    freckles: false,
    hair: 'receding',
    hairColor: H.white,
    outfit: {
      base: 'coveralls',
      top: SUIT.cloth,
      bottom: SUIT.cloth,
      suit: true,
      layer: 'jacket',
      outer: CLOTH.brown,
      sleeves: 'long',
      boots: BOOT_COLORS[2]!,
    },
    headgear: 'cap',
    headgearColor: CLOTH.brown,
    accessories: ['glasses'],
    tool: 'clipboard',
    accent: ACCENT.orange,
    mood: 'neutral',
  },
  // 7 Officer: a woman in her forties, hair in a bun, navy jacket, red scarf.
  {
    skin: S[5]!,
    build: 'average',
    stature: 1.0,
    age: 'adult',
    jaw: 'square',
    eyes: 'narrow',
    eyeColor: EYE_COLORS[4]!,
    brows: 'thick',
    nose: 'button',
    facialHair: 'none',
    freckles: false,
    hair: 'bun',
    hairColor: H.darkBrown,
    outfit: {
      base: 'coveralls',
      top: SUIT.cloth,
      bottom: SUIT.cloth,
      suit: true,
      layer: 'jacket',
      outer: 0x34486a,
      sleeves: 'long',
      boots: BOOT_COLORS[1]!,
    },
    headgear: 'none',
    headgearColor: 0x3d5272,
    accessories: ['scarf'],
    tool: 'tablet',
    accent: ACCENT.red,
    mood: 'neutral',
  },
];

function mix2(a: number, b: number): number {
  const r = (((a >> 16) & 255) + ((b >> 16) & 255)) >> 1;
  const g = (((a >> 8) & 255) + ((b >> 8) & 255)) >> 1;
  const bl = ((a & 255) + (b & 255)) >> 1;
  return (r << 16) | (g << 8) | bl;
}

/** The designed spec of a colony variant (0..7); other numbers wrap. */
export function colonistVariantSpec(variant: number): ChibiSpec {
  const n = COLONIST_VARIANT_SPECS.length;
  return COLONIST_VARIANT_SPECS[((variant % n) + n) % n]!;
}
