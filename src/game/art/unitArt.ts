import { ctx2d, finishFigure, lin, makeCanvas, mix, rad } from './draw';
import { BATTLE_FRAME, FALLBACK_FACINGS, paintUnitFrame } from '../art2d/chibi/battle';

/**
 * Unit sprites of the 2D fallback (no WebGL, or `?art=2d`): the chibi soldiers and Vael of art2d/chibi, drawn
 * once at boot as four screen-diagonal facings (SE, SW, NW, NE). Every frame has the same anchor so the
 * renderer can swap frames freely.
 */

export const UNIT_SCALE = 3;
export const FRAME_W = 76;
export const FRAME_H = 96;
/** Feet anchor inside a frame, in logical px. */
export const ANCHOR_X = 38;
export const ANCHOR_Y = 78;

export const OLIVE = 0x6a7440;
export const OLIVE_D = 0x4b5432;
export const GUN = 0x454e58;
export const GUN_D = 0x2a3139;
export const WORN_WHITE = 0xd6d2c2;
export const TAN = 0x93845b;
export const MEDIC_GREEN = 0x3fae62;
export const ENGINEER_ORANGE = 0xe0742a;

export type ArtKind =
  | 'rifleman'
  | 'marksman'
  | 'heavy'
  | 'medic'
  | 'engineer'
  | 'scout'
  | 'mote'
  | 'skitter'
  | 'warden'
  /** Kel-Vas, Sentinel Prime: the Act I boss (enemy def id `kel_vas`, bible: Bosses). */
  | 'kel_vas'
  /** M4b Aegis units, by enemy def id: Lancer, Stalker, Bulwark, Breaker, Skiff, Castellan. */
  | 'sentry'
  | 'stalker'
  | 'colossus'
  | 'walker'
  | 'skiff'
  | 'hierarch'
  /** Looks the battle switches a unit to (see `artKindOfUnit`): cloaked, enraged, legs destroyed. */
  | 'stalker_cloak'
  | 'colossus_enraged'
  | 'walker_crippled'
  /** The squad's Field Turret and Turret Nest guns (unit def id `turret`). */
  | 'turret';

export const ART_KINDS: readonly ArtKind[] = [
  'rifleman',
  'marksman',
  'heavy',
  'medic',
  'engineer',
  'scout',
  'mote',
  'skitter',
  'warden',
  'kel_vas',
  'sentry',
  'stalker',
  'colossus',
  'walker',
  'skiff',
  'hierarch',
  'stalker_cloak',
  'colossus_enraged',
  'walker_crippled',
  'turret',
];

/** The look a unit kind switches to in a battle state (each has its own atlas; bake it with the base kind). */
export const ART_VARIANTS: Readonly<Partial<Record<ArtKind, ArtKind>>> = {
  stalker: 'stalker_cloak',
  colossus: 'colossus_enraged',
  walker: 'walker_crippled',
};

/** Every kind the battle may need for these base kinds: the kinds plus their state looks. */
export function withVariants(kinds: Iterable<ArtKind>): ArtKind[] {
  const out = new Set<ArtKind>();
  for (const k of kinds) {
    out.add(k);
    const v = ART_VARIANTS[k];
    if (v) out.add(v);
  }
  return [...out];
}

/**
 * The art kind for a unit as it stands now: a cloaked Stalker (`cloaked`, seen or `revealed`) wears the ghost look, a
 * Bulwark whose partner fell (`enraged`) its hot seams, a Breaker with its legs destroyed (`legsDown`) the slumped
 * one. Swap the sprite's art when the flag changes (the `enraged` and `legs_destroyed` events; a Scan's reveal).
 */
export function artKindOfUnit(u: {
  defId: string;
  team: 'player' | 'enemy';
  cloaked?: boolean;
  enraged?: boolean;
  legsDown?: boolean;
}): ArtKind {
  const k = artKindFor(u.defId, u.team);
  if (k === 'stalker' && u.cloaked) return 'stalker_cloak';
  if (k === 'colossus' && u.enraged) return 'colossus_enraged';
  if (k === 'walker' && u.legsDown) return 'walker_crippled';
  return k;
}

export function artKindFor(defId: string, team: 'player' | 'enemy'): ArtKind {
  if (defId === 'kel_vas') return 'warden'; // the boss wears a Warden's body until it has its own art
  // the fallback board's figures have no Plough: a Breaker stands in (the pixel board has its own, pixel/plough.ts)
  if (defId === 'plough_core' || defId === 'plough_leg') return 'walker';
  if ((ART_KINDS as readonly string[]).includes(defId)) return defId as ArtKind;
  return team === 'player' ? 'rifleman' : 'skitter';
}

export const unitTextureKey = (kind: ArtKind): string => `unit_${kind}`;

/** Facing index from a screen-space direction (dx right, dy down): 0 SE, 1 SW, 2 NW, 3 NE. */
export function facingFromScreen(dx: number, dy: number): 0 | 1 | 2 | 3 {
  if (dx >= 0 && dy >= 0) return 0;
  if (dx < 0 && dy >= 0) return 1;
  if (dx < 0 && dy < 0) return 2;
  return 3;
}

// ---------------------------------------------------------------------------------------------
// Sheet generation (the chibi figures of art2d/chibi, four diagonal facings)
// ---------------------------------------------------------------------------------------------

function renderFrame(kind: ArtKind, facing: 0 | 1 | 2 | 3): HTMLCanvasElement {
  const S = UNIT_SCALE;
  const c = makeCanvas(FRAME_W * S, FRAME_H * S);
  const ctx = ctx2d(c);
  // The fallback's four facings are board facings 7 (SE), 1 (SW), 3 (NW) and 5 (NE); the unit frame is the
  // same 80 x 88 world px as the 3D atlas, placed so the feet land on this frame's anchor.
  const board = FALLBACK_FACINGS[facing] as number;
  paintUnitFrame(
    ctx,
    kind,
    'idle',
    board,
    ANCHOR_X * S + BATTLE_FRAME.x * S,
    ANCHOR_Y * S + BATTLE_FRAME.y * S,
    S,
    { noShadow: true },
  );
  return finishFigure(c, S, 0x7fd8ff);
}

/** A sheet of four facing frames side by side for one unit kind. */
export function renderUnitSheet(kind: ArtKind): HTMLCanvasElement {
  const S = UNIT_SCALE;
  const fw = FRAME_W * S;
  const sheet = makeCanvas(fw * 4, FRAME_H * S);
  const sc = ctx2d(sheet);
  for (let f = 0; f < 4; f++) sc.drawImage(renderFrame(kind, f as 0 | 1 | 2 | 3), f * fw, 0);
  return sheet;
}

/** Soft ground shadow (an ellipse that fades out). */
export function renderShadow(): HTMLCanvasElement {
  const c = makeCanvas(96, 48);
  const ctx = ctx2d(c);
  ctx.translate(48, 24);
  ctx.scale(1, 0.5);
  ctx.fillStyle = rad(ctx, 0, 0, 0, 46, [
    [0, 'rgba(0,0,0,0.7)'],
    [0.55, 'rgba(0,0,0,0.4)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  ctx.fillRect(-48, -48, 96, 96);
  return c;
}

/** Faint hex-patterned energy bubble for shielded units. */
export function renderShieldBubble(): HTMLCanvasElement {
  const S = 3;
  const W = 64 * S;
  const H = 76 * S;
  const c = makeCanvas(W, H);
  const ctx = ctx2d(c);
  ctx.translate(W / 2, H / 2);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, W / 2 - 3, H / 2 - 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = rad(ctx, 0, 0, 0, W / 2, [
    [0, 'rgba(47,224,204,0.0)'],
    [0.62, 'rgba(47,224,204,0.07)'],
    [0.9, 'rgba(120,255,235,0.3)'],
    [1, 'rgba(190,255,245,0.5)'],
  ]);
  ctx.fill();
  ctx.clip();
  // Hex lattice.
  ctx.strokeStyle = 'rgba(160,255,240,0.22)';
  ctx.lineWidth = 1.2;
  const r = 9 * S;
  for (let row = -4; row <= 4; row++) {
    for (let col = -4; col <= 4; col++) {
      const x = col * r * 1.5;
      const y = row * r * 1.732 + (col % 2 ? r * 0.866 : 0);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  // Specular sweep.
  ctx.fillStyle = lin(ctx, -W / 2, -H / 2, W / 2, H / 2, [
    [0, 'rgba(255,255,255,0)'],
    [0.28, 'rgba(255,255,255,0.18)'],
    [0.34, 'rgba(255,255,255,0)'],
  ]);
  ctx.fillRect(-W / 2, -H / 2, W, H);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(0, 0, W / 2 - 3, H / 2 - 3, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(190,255,245,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  return c;
}

/** White radial glow for additive sprites (tint it in code). */
export function renderGlow(size = 128): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const ctx = ctx2d(c);
  const r = size / 2;
  ctx.fillStyle = rad(ctx, r, r, 0, r, [
    [0, 'rgba(255,255,255,1)'],
    [0.25, 'rgba(255,255,255,0.45)'],
    [0.6, 'rgba(255,255,255,0.12)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  ctx.fillRect(0, 0, size, size);
  return c;
}

export { mix };
