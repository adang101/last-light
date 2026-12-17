/**
 * Portraits of Act I's recurring cast (./art: PORTRAIT). The four humans are the chibi kit's people, painted
 * close (a head-and-shoulders crop of the colony figure in front-3/4), so they read as the same world as the
 * crew in the vault; each has a look of their own (bible: "The story"):
 *
 *  - Sgt. Kestrel Hale: the first Cinder. Close-cropped hair, a square jaw, a plate carrier over olive
 *    fatigues, a comms headset and the squad-blue armband.
 *  - Cmdr. Adaeze Okafor-Reyes: the executive officer. Hair in a long braid, going grey, a navy
 *    duty jacket with gold trim.
 *  - Dr. Imani Takeda: chief of life sciences. A neat bob, glasses, a lab coat over a teal sweater.
 *  - Dax Moreau: chief engineer. Curly auburn hair, stubble, goggles pushed up, a worn bomber over a tee.
 *
 * Wren, the ship's AI, has no face: a luminous lens in nested, broken rings with a voice trace under it.
 * Her expressions are states of the rings (calm, alert, open, dim). No randomness.
 */
import { makePose, paintChibi, solveRig, type ChibiSpec, type Mood } from '../art2d/chibi';
import { DWELLER } from '../art2d/chibi/paint';
import { CLOTH, HAIR_COLORS } from '../art2d/chibi/palette';
import { CAST_COLOR, PORTRAIT, type PortraitExpression, type StoryCast } from './art';
import { rgba } from './paintKit';

type Ctx = CanvasRenderingContext2D;

const MOOD: Readonly<Record<PortraitExpression, Mood>> = {
  neutral: 'neutral',
  stern: 'focused',
  warm: 'happy',
  grave: 'sad',
};

const BASE: Omit<ChibiSpec, 'skin' | 'hair' | 'hairColor' | 'outfit' | 'accent'> = {
  build: 'average',
  stature: 1,
  age: 'adult',
  jaw: 'soft',
  eyes: 'round',
  eyeColor: 0x2a1c14,
  brows: 'thick',
  nose: 'round',
  facialHair: 'none',
  freckles: false,
  headgear: 'none',
  headgearColor: 0x2e2f33,
  accessories: [],
  tool: 'none',
  mood: 'neutral',
};

/** The humans of the cast, as chibi specs (mood set per expression). */
export const CAST_SPECS: Readonly<Record<Exclude<StoryCast, 'wren'>, ChibiSpec>> = {
  hale: {
    ...BASE,
    skin: 0xc48c62,
    build: 'sturdy',
    jaw: 'square',
    eyes: 'narrow',
    eyeColor: 0x3a5a3a,
    brows: 'thick',
    nose: 'long',
    hair: 'buzz',
    hairColor: HAIR_COLORS.darkBrown,
    outfit: {
      base: 'tee',
      top: CLOTH.olive,
      bottom: CLOTH.olive,
      layer: 'vest',
      outer: 0x3b4450,
      sleeves: 'rolled',
      boots: 0x2e2f33,
    },
    headgear: 'headset',
    headgearColor: 0x2e3238,
    accessories: ['armband', 'gloves'],
    accent: CAST_COLOR.hale,
  },
  okafor_reyes: {
    ...BASE,
    skin: 0x6a432b,
    age: 'old',
    jaw: 'soft',
    eyes: 'narrow',
    brows: 'thin',
    nose: 'round',
    hair: 'braid',
    hairColor: 0x4a4440,
    outfit: {
      base: 'shirt',
      top: CLOTH.cream,
      bottom: CLOTH.navy,
      layer: 'jacket',
      outer: 0x26324a,
      sleeves: 'long',
      boots: 0x2e2f33,
      stripe: true,
    },
    accent: CAST_COLOR.okafor_reyes,
  },
  takeda: {
    ...BASE,
    skin: 0xbd8458,
    build: 'slim',
    jaw: 'pointed',
    eyes: 'wide',
    eyeColor: 0x2a1c14,
    brows: 'thin',
    nose: 'button',
    hair: 'bob',
    hairColor: HAIR_COLORS.black,
    outfit: {
      base: 'sweater',
      top: CLOTH.teal,
      bottom: CLOTH.charcoal,
      layer: 'labcoat',
      outer: CLOTH.white,
      sleeves: 'long',
      boots: 0x3a2e28,
    },
    accessories: ['glasses'],
    accent: CAST_COLOR.takeda,
  },
  moreau: {
    ...BASE,
    skin: 0xe6b48f,
    jaw: 'round',
    eyes: 'wide',
    eyeColor: 0x2c4a5e,
    brows: 'bushy',
    nose: 'button',
    facialHair: 'stubble',
    freckles: true,
    hair: 'curly',
    hairColor: HAIR_COLORS.auburn,
    outfit: {
      base: 'tee',
      top: CLOTH.charcoal,
      bottom: CLOTH.khaki,
      layer: 'bomber',
      outer: 0x6a4a34,
      sleeves: 'rolled',
      boots: 0x4a3a2c,
    },
    accessories: ['goggles'],
    accent: CAST_COLOR.moreau,
  },
};

/** The comms-panel backdrop: a dark vertical gradient in the speaker's colour, a halo and scan lines. */
function backdrop(g: Ctx, who: StoryCast, expr: PortraitExpression): void {
  const { w, h } = PORTRAIT;
  const col = CAST_COLOR[who];
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#141a24');
  bg.addColorStop(1, '#0a0d13');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const halo = g.createRadialGradient(w / 2, h * 0.42, 6, w / 2, h * 0.42, w * 0.7);
  halo.addColorStop(0, rgba(col, expr === 'grave' ? 0.2 : 0.32));
  halo.addColorStop(1, rgba(col, 0));
  g.fillStyle = halo;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 1; y < h; y += 3) g.fillRect(0, y, w, 1);
  // A thin trim line along the bottom and two corner ticks, in the speaker's colour.
  g.fillStyle = rgba(col, 0.75);
  g.fillRect(0, h - 2, w, 2);
  g.fillRect(4, 4, 10, 1.5);
  g.fillRect(4, 4, 1.5, 10);
  g.fillRect(w - 14, 4, 10, 1.5);
  g.fillRect(w - 5.5, 4, 1.5, 10);
}

/** Paints a human bust: the chibi figure scaled so its head sits at (64, 56), cropped to the frame. */
function human(g: Ctx, who: Exclude<StoryCast, 'wren'>, expr: PortraitExpression): void {
  const spec: ChibiSpec = { ...CAST_SPECS[who], mood: MOOD[expr] };
  const pose = makePose({});
  const sc = 2.35;
  const rig = solveRig(spec, pose, 'front3q', DWELLER);
  const k = sc * spec.stature;
  g.save();
  g.beginPath();
  g.rect(0, 0, PORTRAIT.w, PORTRAIT.h);
  g.clip();
  paintChibi(g, spec, pose, 'front3q', 64 - rig.head.c.x * k, 56 - rig.head.c.y * k, sc);
  g.restore();
  // Rim light in the speaker's colour from behind, and a soft dark fade at the bottom for a name plate.
  const fade = g.createLinearGradient(0, PORTRAIT.h - 34, 0, PORTRAIT.h);
  fade.addColorStop(0, 'rgba(8,10,14,0)');
  fade.addColorStop(1, 'rgba(8,10,14,0.65)');
  g.fillStyle = fade;
  g.fillRect(0, PORTRAIT.h - 34, PORTRAIT.w, 34);
}

/** Wren's look per expression: ring colour, lens colour, ring spread, gaps, the trace's shape. */
const WREN = {
  neutral: { ring: 0x8fe3ff, lens: 0xe6fbff, open: 1, broken: 0.12, alpha: 1, trace: 'calm' },
  stern: { ring: 0xffc46a, lens: 0xfff1d6, open: 0.82, broken: 0.08, alpha: 1, trace: 'sharp' },
  warm: { ring: 0xa8f0ff, lens: 0xffffff, open: 1.14, broken: 0.04, alpha: 1, trace: 'rise' },
  grave: { ring: 0x5f8fb8, lens: 0xa8c8e0, open: 0.92, broken: 0.34, alpha: 0.7, trace: 'flat' },
} as const;

/** Wren: a lens of light in nested, partly broken rings, with satellites and a voice trace beneath. */
function wren(g: Ctx, expr: PortraitExpression): void {
  const L = WREN[expr];
  const cx = PORTRAIT.w / 2;
  const cy = 60;
  g.save();
  g.lineCap = 'round';
  // The bloom behind the lens.
  const bloom = g.createRadialGradient(cx, cy, 2, cx, cy, 54 * L.open);
  bloom.addColorStop(0, rgba(L.ring, 0.45 * L.alpha));
  bloom.addColorStop(1, rgba(L.ring, 0));
  g.fillStyle = bloom;
  g.fillRect(0, 0, PORTRAIT.w, PORTRAIT.h);
  // Three rings, each a set of arcs with gaps, tilted like an iris seen at an angle.
  const rings: [number, number, number, number][] = [
    // radius, squash, start angle, line width
    [44, 0.92, 0.4, 1.4],
    [33, 0.96, 2.1, 2.2],
    [22, 1, 4.0, 2.8],
  ];
  rings.forEach(([r0, sq, a0, lw], i) => {
    const r = r0 * L.open;
    const segs = 5 + i * 2;
    const gap = (Math.PI * 2 * L.broken) / segs + 0.08;
    for (let k = 0; k < segs; k++) {
      const a = a0 + (k / segs) * Math.PI * 2;
      g.beginPath();
      g.ellipse(cx, cy, r, r * sq, 0, a + gap, a + (Math.PI * 2) / segs - gap);
      g.strokeStyle = rgba(L.ring, (0.35 + i * 0.22) * L.alpha);
      g.lineWidth = lw;
      g.stroke();
    }
    // A satellite node on each ring.
    const sa = a0 + 0.9;
    g.beginPath();
    g.arc(cx + Math.cos(sa) * r, cy + Math.sin(sa) * r * sq, 2 + i * 0.4, 0, Math.PI * 2);
    g.fillStyle = rgba(L.lens, 0.9 * L.alpha);
    g.fill();
  });
  // Tick marks round the outer ring, like a dial.
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const r1 = 50 * L.open;
    const r2 = r1 + (k % 6 === 0 ? 5 : 2.5);
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    g.strokeStyle = rgba(L.ring, 0.3 * L.alpha);
    g.lineWidth = 1;
    g.stroke();
  }
  // The lens: a soft disc with a bright pupil; alert narrows it to a slit, grave dims it.
  const lr = 12 * L.open;
  const lens = g.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, lr);
  lens.addColorStop(0, rgba(0xffffff, L.alpha));
  lens.addColorStop(0.45, rgba(L.lens, 0.9 * L.alpha));
  lens.addColorStop(1, rgba(L.ring, 0.15 * L.alpha));
  g.fillStyle = lens;
  g.beginPath();
  g.ellipse(cx, cy, lr, expr === 'stern' ? lr * 0.45 : lr, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(cx, cy, 3.2, expr === 'stern' ? 1.6 : 3.2, 0, 0, Math.PI * 2);
  g.fillStyle = rgba(0xffffff, L.alpha);
  g.fill();
  // The voice trace: a waveform line under the lens.
  const ty = 122;
  g.beginPath();
  for (let i = 0; i <= 60; i++) {
    const x = 18 + (i / 60) * 92;
    const t = i / 60;
    const env = Math.sin(t * Math.PI);
    const y =
      L.trace === 'calm'
        ? Math.sin(t * 22) * 4 * env
        : L.trace === 'sharp'
          ? (i % 4 < 2 ? -1 : 1) * 6 * env * (0.5 + ((i * 7) % 5) / 8)
          : L.trace === 'rise'
            ? -Math.sin(t * 16) * 5 * env - env * 3
            : Math.sin(t * 40) * 0.8 * env;
    if (i === 0) g.moveTo(x, ty + y);
    else g.lineTo(x, ty + y);
  }
  g.strokeStyle = rgba(L.ring, 0.9 * L.alpha);
  g.lineWidth = 1.6;
  g.stroke();
  g.restore();
}

/** PORTRAIT. One speaker with one expression, at `s` px per nominal px (identity transform on entry). */
export function paintPortrait(g: Ctx, s: number, who: StoryCast, expr: PortraitExpression): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  backdrop(g, who, expr);
  if (who === 'wren') wren(g, expr);
  else human(g, who, expr);
  g.restore();
}
