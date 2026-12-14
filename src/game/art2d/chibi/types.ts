/** Shared types of the chibi kit: the character spec and its part vocabularies. */

/** Camera-facing of a figure. Five are drawn; the other three of the 8 board facings are these mirrored. */
export type View = 'side' | 'front3q' | 'front' | 'back3q' | 'back';
/** Facing angle in radians: 0 = faces right (side), PI/2 = faces the camera, negative = faces away. */
export const VIEW_ANGLE: Readonly<Record<View, number>> = {
  side: 0,
  front3q: Math.PI / 4,
  front: Math.PI / 2,
  back3q: -Math.PI / 4,
  back: -Math.PI / 2,
};
export const VIEWS: readonly View[] = ['side', 'front3q', 'front', 'back3q', 'back'];

export type Mood = 'neutral' | 'happy' | 'tired' | 'angry' | 'focused' | 'sad' | 'hurt';
export const MOODS: readonly Mood[] = [
  'neutral',
  'happy',
  'tired',
  'angry',
  'focused',
  'sad',
  'hurt',
];

export type Build = 'slim' | 'average' | 'sturdy';
export type JawShape = 'round' | 'soft' | 'square' | 'pointed';
export type EyeStyle = 'round' | 'wide' | 'narrow';
export type BrowStyle = 'thin' | 'thick' | 'bushy';
export type NoseStyle = 'button' | 'round' | 'long';
export type FacialHair = 'none' | 'stubble' | 'moustache' | 'goatee' | 'beard';
export type Age = 'young' | 'adult' | 'old';

export type HairStyle =
  | 'bald'
  | 'buzz'
  | 'short'
  | 'sidepart'
  | 'receding'
  | 'curly'
  | 'afro'
  | 'puffs'
  | 'highpony'
  | 'bob'
  | 'long'
  | 'ponytail'
  | 'bun'
  | 'braid';
export const HAIR_STYLES: readonly HairStyle[] = [
  'bald',
  'buzz',
  'short',
  'sidepart',
  'receding',
  'curly',
  'afro',
  'puffs',
  'highpony',
  'bob',
  'long',
  'ponytail',
  'bun',
  'braid',
];

export type Headgear = 'none' | 'hardhat' | 'beanie' | 'cap' | 'headset' | 'bandana';
export const HEADGEARS: readonly Headgear[] = [
  'none',
  'hardhat',
  'beanie',
  'cap',
  'headset',
  'bandana',
];

export type BaseGarment = 'coveralls' | 'shirt' | 'sweater' | 'tee';
export type OuterLayer =
  'none' | 'jacket' | 'apron' | 'labcoat' | 'vest' | 'sweatervest' | 'overalls' | 'bomber';
export type Sleeves = 'long' | 'rolled' | 'short';

export type Accessory =
  'scarf' | 'toolbelt' | 'goggles' | 'gloves' | 'armband' | 'lamp' | 'glasses';
export type Tool =
  'none' | 'wrench' | 'clipboard' | 'ladle' | 'trowel' | 'pick' | 'tablet' | 'crate' | 'rifle';

export interface Outfit {
  base: BaseGarment;
  /** Shirt / suit / sweater colour. */
  top: number;
  /** Trouser colour (coveralls use `top`). */
  bottom: number;
  layer: OuterLayer;
  /** Colour of the outer layer (jacket, apron, coat, vest). */
  outer: number;
  sleeves: Sleeves;
  /** Boots. */
  boots: number;
  /** The colony utility jumpsuit: rust-orange collar, cuffs and belt, and the chevron patch (coveralls only). */
  suit?: boolean;
  /** Reflective bands on coveralls (in the accent colour). */
  reflective?: boolean;
  /** Chest stripe on a sweater (accent colour). */
  stripe?: boolean;
}

export interface ChibiSpec {
  /** Skin colour (hex). */
  skin: number;
  build: Build;
  /** Overall stature, 1 = standard (0.94 to 1.06 in practice). */
  stature: number;
  age: Age;
  jaw: JawShape;
  eyes: EyeStyle;
  eyeColor: number;
  brows: BrowStyle;
  nose: NoseStyle;
  facialHair: FacialHair;
  freckles: boolean;
  hair: HairStyle;
  hairColor: number;
  outfit: Outfit;
  headgear: Headgear;
  headgearColor: number;
  accessories: readonly Accessory[];
  tool: Tool;
  /** The one hi-vis or role accent colour (vest, band, scarf, hat trim, stripe). */
  accent: number;
  mood: Mood;
}
