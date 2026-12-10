import {
  ctx2d,
  finishFigure,
  glowDot,
  lin,
  makeCanvas,
  mix,
  rad,
  rgb,
  shadeHex,
  stencilDigit,
  tracePath,
  type Pt,
} from './draw';

/**
 * Procedural unit sprites: hard-surface Colonial Defense Corps armour and smooth pearlescent Vael
 * shells, drawn once at boot as four screen-diagonal facings (SE, SW, NW, NE). Every frame has the
 * same anchor so the renderer can swap frames freely. Light comes from the low sun on the left and a
 * cool rim light from the right.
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
  | 'warden';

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
];

export function artKindFor(defId: string, team: 'player' | 'enemy'): ArtKind {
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
// Painter: lit-left shaded plates, limbs, seams
// ---------------------------------------------------------------------------------------------

class Painter {
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    /** +1 normal, -1 when the frame is mirrored (the lit side then sits on local +x). */
    readonly fs: 1 | -1,
  ) {}

  plate(
    pts: readonly Pt[],
    base: number,
    o: { hi?: number; lo?: number; line?: number } = {},
  ): void {
    const { ctx, fs } = this;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const p of pts) {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    }
    const a = fs > 0 ? x0 : x1;
    const b = fs > 0 ? x1 : x0;
    tracePath(ctx, pts);
    ctx.fillStyle = lin(ctx, a, 0, b, 0, [
      [0, rgb(shadeHex(base, 1 + (o.hi ?? 0.3)))],
      [0.4, rgb(base)],
      [1, rgb(shadeHex(base, o.lo ?? 0.55))],
    ]);
    ctx.fill();
    // Soft top light.
    ctx.fillStyle = lin(ctx, 0, y0, 0, y1, [
      [0, 'rgba(255,240,215,0.16)'],
      [0.5, 'rgba(255,240,215,0)'],
      [1, 'rgba(0,0,0,0.14)'],
    ]);
    ctx.fill();
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = rgb(shadeHex(base, o.line ?? 0.4), 0.9);
    ctx.stroke();
  }

  /** Thick round-capped limb or tube with a lit top edge. */
  limb(a: Pt, b: Pt, w: number, base: number): void {
    const { ctx } = this;
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgb(shadeHex(base, 0.45));
    ctx.lineWidth = w + 0.9;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.strokeStyle = rgb(base);
    ctx.lineWidth = w;
    ctx.stroke();
    ctx.strokeStyle = rgb(shadeHex(base, 1.3), 0.7);
    ctx.lineWidth = Math.max(0.5, w * 0.28);
    ctx.beginPath();
    ctx.moveTo(a[0] - this.fs * w * 0.18, a[1] - w * 0.18);
    ctx.lineTo(b[0] - this.fs * w * 0.18, b[1] - w * 0.18);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  chevron(x: number, y: number, s: number, color: number, a = 0.92): void {
    const { ctx } = this;
    ctx.strokeStyle = rgb(color, a);
    ctx.lineWidth = Math.max(0.6, s * 0.28);
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(x - s, y + s * 0.15);
    ctx.lineTo(x, y - s * 0.7);
    ctx.lineTo(x + s, y + s * 0.15);
    ctx.moveTo(x - s, y + s * 0.8);
    ctx.lineTo(x, y - s * 0.05);
    ctx.lineTo(x + s, y + s * 0.8);
    ctx.stroke();
    ctx.fillStyle = rgb(color, a);
    ctx.fillRect(x - s * 0.55, y + s * 1.15, s * 1.1, Math.max(0.6, s * 0.22));
  }

  /** Glowing teal seam along a curve (Vael light seams). */
  seam(pts: readonly Pt[], w = 1, glow = 5): void {
    const { ctx } = this;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = rgb(0x2fe0cc);
    ctx.shadowBlur = glow * UNIT_SCALE;
    ctx.strokeStyle = rgb(0x2fe0cc);
    ctx.lineWidth = w;
    tracePath(ctx, pts, false);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgb(0xdafff8, 0.95);
    ctx.lineWidth = w * 0.38;
    ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------------------------
// Soldiers
// ---------------------------------------------------------------------------------------------

interface SoldierSpec {
  kind: ArtKind;
  /** Horizontal / vertical body scale. */
  sx: number;
  sy: number;
  number: number;
  band?: number;
}

const SOLDIER_SPECS: Partial<Record<ArtKind, SoldierSpec>> = {
  rifleman: { kind: 'rifleman', sx: 1, sy: 1, number: 1 },
  marksman: { kind: 'marksman', sx: 0.92, sy: 1.04, number: 2 },
  heavy: { kind: 'heavy', sx: 1.3, sy: 1.03, number: 3 },
  medic: { kind: 'medic', sx: 1, sy: 1, number: 4, band: MEDIC_GREEN },
  engineer: { kind: 'engineer', sx: 1.05, sy: 1, number: 5, band: ENGINEER_ORANGE },
  scout: { kind: 'scout', sx: 0.86, sy: 1.02, number: 6 },
};

function visor(
  p: Painter,
  cx: number,
  cy: number,
  w: number,
  h: number,
  hue: 'amber' | 'cyan',
): void {
  const { ctx } = p;
  const top = hue === 'amber' ? '#ffe9a0' : '#c8f6ff';
  const mid = hue === 'amber' ? '#f0a02a' : '#43b8d8';
  const bot = hue === 'amber' ? '#5c2a06' : '#0e3a56';
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy);
  ctx.quadraticCurveTo(cx - w / 2 + 0.5, cy - h * 0.95, cx, cy - h);
  ctx.quadraticCurveTo(cx + w / 2 - 0.5, cy - h * 0.95, cx + w / 2, cy);
  ctx.quadraticCurveTo(cx + w * 0.25, cy + h * 0.28, cx, cy + h * 0.3);
  ctx.quadraticCurveTo(cx - w * 0.25, cy + h * 0.28, cx - w / 2, cy);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, 0, cy - h, 0, cy + h * 0.3, [
    [0, top],
    [0.45, mid],
    [1, bot],
  ]);
  ctx.fill();
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = 'rgba(10,8,4,0.9)';
  ctx.stroke();
  // Reflected horizon: a thin dark band, then the specular streak.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(70,24,4,0.35)';
  ctx.fillRect(cx - w, cy - h * 0.15, w * 2, h * 0.22);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  const sx = p.fs > 0 ? cx - w * 0.38 : cx + w * 0.1;
  ctx.moveTo(sx, cy - h * 0.82);
  ctx.lineTo(sx + w * 0.3, cy - h * 0.9);
  ctx.lineTo(sx + w * 0.12, cy - h * 0.15);
  ctx.lineTo(sx - w * 0.1, cy - h * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function weaponRifle(p: Painter, kind: ArtKind, back: boolean): void {
  const { ctx } = p;
  if (back) {
    // Seen from behind: the barrel points away, up and to the right.
    p.limb([-3, -31], [10, -39], 2.3, GUN_D);
    p.limb([8, -38], [17, -42.5], 1.4, GUN);
    return;
  }
  if (kind === 'heavy') {
    // Belt-fed support gun: fat receiver, shrouded barrel, ammo drum.
    p.plate(
      [
        [-6, -34],
        [10, -31],
        [11, -26],
        [-6, -27],
      ],
      GUN_D,
    );
    p.plate(
      [
        [10, -31],
        [26, -27.5],
        [26.5, -25.5],
        [11, -27.5],
      ],
      GUN,
      { hi: 0.4 },
    );
    p.limb([26, -26.5], [31, -25.4], 1.7, GUN_D);
    p.plate(
      [
        [-2, -28],
        [6, -26.5],
        [6, -20],
        [-2, -21.5],
      ],
      TAN,
      { hi: 0.2 },
    );
    ctx.strokeStyle = rgb(shadeHex(TAN, 0.55), 0.9);
    ctx.lineWidth = 0.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-1.5 + i * 2.7, -27.5 + i * 0.45);
      ctx.lineTo(-1.5 + i * 2.7, -21 + i * 0.45);
      ctx.stroke();
    }
    p.limb([16, -27], [14, -19], 1.4, GUN_D); // bipod
    return;
  }
  if (kind === 'marksman') {
    p.plate(
      [
        [-7, -32],
        [8, -29.5],
        [9, -27.5],
        [-6, -29.5],
      ],
      GUN_D,
    );
    p.limb([8, -28.8], [33, -22.6], 1.5, GUN);
    p.limb([32, -22.8], [37, -21.6], 2.1, GUN_D); // muzzle brake
    p.plate(
      [
        [2, -33.2],
        [13, -31],
        [13, -29.6],
        [2, -31.6],
      ],
      GUN_D,
    ); // scope tube
    ctx.fillStyle = 'rgba(120,230,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(13.2, -30.3, 0.9, 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Assault rifle (also scout / engineer carbine).
  p.plate(
    [
      [-6, -32],
      [9, -29],
      [10, -26.5],
      [-5, -28.5],
    ],
    GUN_D,
  );
  p.limb([9, -27.8], [21, -24.8], 1.6, GUN);
  p.plate(
    [
      [2, -28.6],
      [5, -28],
      [5.5, -23.5],
      [2.5, -23.7],
    ],
    GUN,
  ); // magazine
  p.plate(
    [
      [0, -33],
      [7, -31.5],
      [7, -30.2],
      [0, -31.6],
    ],
    GUN_D,
  ); // optic rail
  ctx.fillStyle = 'rgba(255,170,60,0.9)';
  ctx.fillRect(6.2, -31.4, 0.9, 1);
}

function drawSoldier(p: Painter, spec: SoldierSpec, view: 'front' | 'back'): void {
  const { ctx } = p;
  const kind = spec.kind;
  const back = view === 'back';
  ctx.save();
  ctx.scale(spec.sx, spec.sy);

  // Marksman cloak hangs behind everything.
  if (kind === 'marksman') {
    const cloak: Pt[] = back
      ? [
          [-10, -41],
          [10, -41],
          [14, -22],
          [12, -4],
          [7, -8],
          [3, -3],
          [-2, -8],
          [-8, -2],
          [-13, -7],
          [-13, -24],
        ]
      : [
          [-9, -41],
          [9, -41],
          [14, -20],
          [13, -6],
          [8, -10],
          [4, -4],
          [-3, -9],
          [-9, -3],
          [-14, -8],
          [-13, -26],
        ];
    p.plate(cloak, 0x6a6a46, { hi: 0.15, lo: 0.5 });
  }
  if (kind === 'medic' || kind === 'engineer') {
    // Pack peeks out above the shoulders.
    p.plate(
      [
        [7.5, -43],
        [14.5, -41.5],
        [15.5, -29],
        [8, -30],
      ],
      GUN,
    );
    p.plate(
      [
        [9, -42],
        [13, -41.2],
        [13.6, -37],
        [9.6, -37.5],
      ],
      spec.band ?? MEDIC_GREEN,
      { hi: 0.2 },
    );
  }
  if (back) weaponRifle(p, kind, true);

  // Legs and boots.
  p.plate(
    [
      [-7.4, -21],
      [-0.8, -21],
      [-1.4, -4.5],
      [-7.4, -4.5],
    ],
    OLIVE_D,
  );
  p.plate(
    [
      [0.8, -21],
      [7.4, -21],
      [7.6, -4.5],
      [1.4, -4.5],
    ],
    OLIVE_D,
  );
  p.plate(
    [
      [-7.3, -14],
      [-1.4, -14],
      [-1.6, -9.6],
      [-7.2, -9.6],
    ],
    GUN,
  ); // knee plates
  p.plate(
    [
      [1.5, -14],
      [7.4, -14],
      [7.4, -9.6],
      [1.7, -9.6],
    ],
    GUN,
  );
  p.plate(
    [
      [-8.6, -5.2],
      [-0.8, -5.2],
      [-0.3, 0],
      [-9.2, 0],
    ],
    GUN_D,
  );
  p.plate(
    [
      [0.8, -5.2],
      [8.8, -5.2],
      [9.6, 0],
      [0.3, 0],
    ],
    GUN_D,
  );
  if (!back) {
    stencilDigit(ctx, Math.floor(spec.number / 10), -6.6, -19.6, 4.2, rgb(WORN_WHITE, 0.85));
    stencilDigit(ctx, spec.number % 10, -3.5, -19.6, 4.2, rgb(WORN_WHITE, 0.85));
  }

  // Hips and belt.
  p.plate(
    [
      [-8.2, -25],
      [8.2, -25],
      [7.8, -20],
      [-7.8, -20],
    ],
    GUN_D,
  );
  p.plate(
    [
      [-8.4, -23],
      [-4.4, -23.4],
      [-4.4, -18.4],
      [-8.2, -18.4],
    ],
    TAN,
    { hi: 0.15 },
  );
  p.plate(
    [
      [4.4, -23.4],
      [8.4, -23],
      [8.2, -18.4],
      [4.4, -18.4],
    ],
    TAN,
    { hi: 0.15 },
  );

  // Torso.
  if (back) {
    p.plate(
      [
        [-10.5, -40],
        [10.5, -40],
        [8.6, -25.5],
        [-8.6, -25.5],
      ],
      OLIVE_D,
    );
    p.plate(
      [
        [-8, -39],
        [8, -39],
        [8, -27],
        [-8, -27],
      ],
      GUN,
    ); // pack
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-6, -36 + i * 2.4);
      ctx.lineTo(6, -36 + i * 2.4);
      ctx.stroke();
    }
    p.limb([5.5, -39], [7.5, -50], 0.7, GUN_D); // antenna
    stencilDigit(ctx, spec.number, -1.6, -33.5, 5, rgb(WORN_WHITE, 0.9));
    p.chevron(0, -29.2, 2, WORN_WHITE, 0.75);
  } else {
    p.plate(
      [
        [-8.4, -31],
        [8.4, -31],
        [8.2, -25],
        [-8.2, -25],
      ],
      GUN,
    ); // abdomen
    p.plate(
      [
        [-10.6, -40],
        [10.6, -40],
        [8.8, -29.5],
        [-8.8, -29.5],
      ],
      OLIVE,
    ); // chest
    p.plate(
      [
        [-4.4, -39],
        [4.4, -39],
        [3.6, -31],
        [-3.6, -31],
      ],
      shadeHex(OLIVE, 1.12),
      { hi: 0.2 },
    );
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, -39);
    ctx.lineTo(0, -31);
    ctx.stroke();
    p.chevron(-6, -36, 1.9, WORN_WHITE);
    if (kind === 'heavy') {
      // Cross-body ammo belt.
      ctx.strokeStyle = rgb(TAN);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-9, -39);
      ctx.lineTo(8, -27);
      ctx.stroke();
      ctx.strokeStyle = rgb(shadeHex(TAN, 0.5), 0.8);
      ctx.lineWidth = 0.5;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(-8 + i * 2.8, -38.4 + i * 1.95);
        ctx.lineTo(-7.2 + i * 2.8, -37 + i * 1.95);
        ctx.stroke();
      }
    }
  }
  p.plate(
    [
      [-2.8, -42.6],
      [2.8, -42.6],
      [3.4, -39.4],
      [-3.4, -39.4],
    ],
    GUN_D,
  ); // neck ring

  // Arms (front: both reach to the weapon).
  if (!back) {
    p.limb([-12, -36], [-10.5, -29], 3.5, GUN);
    p.limb([-10.5, -29], [1.5, -29.6], 3, OLIVE_D);
  }
  // Pauldrons: lit left, shadowed right, with a worn-white band.
  const L: Pt[] = [
    [-15.6, -40.5],
    [-9, -42.4],
    [-8.2, -34.4],
    [-14, -33.2],
    [-16, -36],
  ];
  const R: Pt[] = [
    [9, -42.4],
    [15.6, -40.5],
    [16, -36],
    [14, -33.2],
    [8.2, -34.4],
  ];
  p.plate(L, kind === 'medic' ? OLIVE : OLIVE, { hi: 0.4 });
  p.plate(R, OLIVE_D, { hi: 0.25 });
  ctx.fillStyle = rgb(spec.band ?? WORN_WHITE, 0.95);
  tracePath(ctx, [
    [-15.2, -38.4],
    [-8.9, -40.2],
    [-8.7, -38],
    [-15.4, -36.2],
  ]);
  ctx.fill();
  if (spec.band) {
    ctx.fillStyle = rgb(spec.band, 0.95);
    tracePath(ctx, [
      [9.6, -40.2],
      [15.2, -38.4],
      [15.4, -36.2],
      [9.4, -38],
    ]);
    ctx.fill();
  }
  if (!back) {
    p.chevron(12, -36.6, 1.5, WORN_WHITE, 0.8);
    weaponRifle(p, kind, false);
    // Trigger hand over the weapon.
    p.limb([12.5, -35], [13.5, -29], 3.3, GUN);
    p.limb([13.5, -29], [5, -28.2], 2.9, OLIVE_D);
  }

  // Head. Turned slightly toward the facing side.
  const hx = back ? 0 : 0.9;
  const hy = -47.2;
  ctx.beginPath();
  ctx.ellipse(hx, hy, 8.1, 8.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = rad(
    ctx,
    hx,
    hy,
    0,
    11,
    [
      [0, rgb(shadeHex(OLIVE, 1.5))],
      [0.45, rgb(OLIVE)],
      [1, rgb(shadeHex(OLIVE, 0.4))],
    ],
    hx - p.fs * 3.2,
    hy - 3.6,
  );
  ctx.fill();
  ctx.lineWidth = 0.55;
  ctx.strokeStyle = rgb(shadeHex(OLIVE, 0.35));
  ctx.stroke();
  // Helmet stripe and side vent.
  ctx.strokeStyle = rgb(WORN_WHITE, 0.9);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(hx - 5.4, hy - 4.6);
  ctx.quadraticCurveTo(hx, hy - 10.4, hx + 5.4, hy - 4.6);
  ctx.stroke();
  if (back) {
    p.plate(
      [
        [-5.5, -49],
        [5.5, -49],
        [4.6, -42.5],
        [-4.6, -42.5],
      ],
      GUN,
      { hi: 0.2 },
    );
    ctx.fillStyle = 'rgba(120,230,255,0.9)';
    ctx.fillRect(-2.2, -45.4, 4.4, 0.9);
  } else {
    // Chin guard then visor.
    p.plate(
      [
        [hx - 5.6, -45],
        [hx + 5.6, -45],
        [hx + 4.2, -40.6],
        [hx - 4.2, -40.6],
      ],
      GUN,
    );
    visor(p, hx + 0.7, -43.7, 12.4, 5.9, kind === 'scout' ? 'cyan' : 'amber');
    ctx.fillStyle = rgb(GUN_D);
    ctx.fillRect(hx - p.fs * 8.5, hy - 1, 1.6, 4.2);
  }
  if (kind === 'marksman') {
    // Hood over the helmet.
    ctx.beginPath();
    ctx.moveTo(hx - 9.6, -43);
    ctx.quadraticCurveTo(hx - 10.4, -57.6, hx, -57.8);
    ctx.quadraticCurveTo(hx + 10.4, -57.6, hx + 9.6, -43);
    ctx.quadraticCurveTo(hx + 7, -48, hx, -48.4);
    ctx.quadraticCurveTo(hx - 7, -48, hx - 9.6, -43);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, hx - p.fs * 10, 0, hx + p.fs * 10, 0, [
      [0, rgb(shadeHex(0x6a6a46, 1.35))],
      [0.5, rgb(0x6a6a46)],
      [1, rgb(shadeHex(0x6a6a46, 0.45))],
    ]);
    ctx.fill();
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = rgb(shadeHex(0x6a6a46, 0.3));
    ctx.stroke();
  }
  if (kind === 'scout') {
    p.limb([hx + 5, -50], [hx + 7.5, -58], 0.7, GUN_D);
  }
  if (kind === 'engineer') {
    // Tool rig: a wrench-and-bolt cluster on the shoulder pack.
    p.limb([10.5, -46], [10.5, -52], 1.1, GUN_D);
    glowDot(ctx, 10.5, -52.6, 1.8, 0xffb23e, 0.9);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Vael
// ---------------------------------------------------------------------------------------------

function pearl(ctx: CanvasRenderingContext2D, fs: 1 | -1, x0: number, x1: number): CanvasGradient {
  const a = fs > 0 ? x0 : x1;
  const b = fs > 0 ? x1 : x0;
  return lin(ctx, a, 0, b, 0, [
    [0, '#f3f1ff'],
    [0.22, '#cdbdf5'],
    [0.5, '#9072d8'],
    [0.78, '#654aba'],
    [1, '#33246e'],
  ]);
}

function shell(
  ctx: CanvasRenderingContext2D,
  fs: 1 | -1,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): void {
  ctx.fillStyle = pearl(ctx, fs, x0, x1);
  ctx.fill();
  // Iridescent sheen band and soft top light, clipped to the shape.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = lin(ctx, x0, y0, x1, y1, [
    [0, 'rgba(47,224,204,0)'],
    [0.5, 'rgba(120,255,230,0.18)'],
    [1, 'rgba(255,150,220,0.0)'],
  ]);
  ctx.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
  ctx.fillStyle = lin(ctx, 0, y0, 0, y1, [
    [0, 'rgba(255,255,255,0.28)'],
    [0.4, 'rgba(255,255,255,0)'],
    [1, 'rgba(10,0,40,0.3)'],
  ]);
  ctx.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
  ctx.restore();
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = 'rgba(28,16,64,0.85)';
  ctx.stroke();
}

function drawMote(p: Painter, view: 'front' | 'back'): void {
  const { ctx, fs } = p;
  const back = view === 'back';
  const cx = 0;
  const cy = -26;
  // Under-pod and fins.
  ctx.beginPath();
  ctx.ellipse(cx, cy + 10.5, 4.2, 2.6, 0, 0, Math.PI * 2);
  shell(ctx, fs, -5, 5, cy + 8, cy + 13);
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 8, cy - 1);
    ctx.quadraticCurveTo(cx + s * 17, cy - 8, cx + s * 14.5, cy + 3);
    ctx.quadraticCurveTo(cx + s * 12, cy + 1, cx + s * 8, cy + 2.5);
    ctx.closePath();
    shell(ctx, fs, cx - 17, cx + 17, cy - 8, cy + 3);
  }
  // Sphere.
  ctx.beginPath();
  ctx.arc(cx, cy, 10.2, 0, Math.PI * 2);
  ctx.fillStyle = rad(
    ctx,
    cx,
    cy,
    0,
    13,
    [
      [0, '#ffffff'],
      [0.22, '#ded3ff'],
      [0.55, '#8d6dd6'],
      [1, '#2c1d66'],
    ],
    cx - fs * 4,
    cy - 4.5,
  );
  ctx.fill();
  ctx.lineWidth = 0.55;
  ctx.strokeStyle = 'rgba(28,16,64,0.9)';
  ctx.stroke();
  // Equator seam.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 10.2, 0, Math.PI * 2);
  ctx.clip();
  const seamPts: Pt[] = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * Math.PI;
    seamPts.push([cx + Math.cos(a) * 10.4, cy + 1.2 + Math.sin(a) * 3.6]);
  }
  p.seam(seamPts, 1.2, 4);
  ctx.restore();
  if (!back) {
    const ex = cx + 3;
    const ey = cy - 1.2;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 4.4, 3.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = rad(ctx, ex, ey, 0, 5, [
      [0, '#eafffb'],
      [0.35, '#2fe0cc'],
      [0.75, '#0c4f5a'],
      [1, '#07242c'],
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,22,40,0.9)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(ex - 1.4, ey - 1.2, 1, 0.6, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    glowDot(ctx, cx - 1, cy - 2, 5, 0x2fe0cc, 0.8);
  }
}

function drawSkitter(p: Painter, view: 'front' | 'back'): void {
  const { ctx, fs } = p;
  const back = view === 'back';
  // Rear legs (digitigrade).
  for (const [dx, dz] of [
    [0, 0],
    [5, -1.5],
  ] as const) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const pts: Pt[] = [
      [-5 + dx, -13 + dz],
      [-11 + dx, -15 + dz],
      [-8 + dx, -6 + dz],
      [-3 + dx, 0 + dz],
    ];
    ctx.strokeStyle = 'rgba(28,16,64,0.95)';
    ctx.lineWidth = 4.4;
    tracePath(ctx, pts, false);
    ctx.stroke();
    ctx.strokeStyle = rgb(dx ? 0x6a4cba : 0xa88fe8);
    ctx.lineWidth = 3.3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.9;
    ctx.translate(-0.6, -0.8);
    ctx.stroke();
    ctx.translate(0.6, 0.8);
  }
  // Torso: hunched arch.
  ctx.beginPath();
  ctx.moveTo(-10, -9);
  ctx.bezierCurveTo(-13, -18, -3, -25, 5, -21);
  ctx.bezierCurveTo(11, -19, 11, -13, 5, -9);
  ctx.bezierCurveTo(1, -6.5, -6, -6.5, -10, -9);
  ctx.closePath();
  shell(ctx, fs, -13, 11, -25, -6);
  p.seam(
    [
      [-9, -13],
      [-5, -19],
      [0, -21.6],
      [5, -19.6],
    ],
    1,
    4,
  );
  // Fore claws.
  for (const [dx, a] of [
    [0, 1],
    [3, 0.8],
  ] as const) {
    p.limb([4 + dx, -12], [10 + dx, -7], 2.2, dx ? 0x6a4cba : 0xa88fe8);
    p.limb([10 + dx, -7], [13 + dx, -1.8 * a], 1.3, 0xe9e4ff);
  }
  // Head: low wedge with crest.
  const hx = 10;
  const hy = -17.5;
  ctx.beginPath();
  ctx.moveTo(hx - 4, hy - 3);
  ctx.bezierCurveTo(hx, hy - 6.5, hx + 7, hy - 3.5, hx + 9, hy + 0.5);
  ctx.bezierCurveTo(hx + 6, hy + 3.8, hx + 1, hy + 3.5, hx - 4, hy + 2);
  ctx.closePath();
  shell(ctx, fs, hx - 4, hx + 9, hy - 6, hy + 4);
  ctx.beginPath();
  ctx.moveTo(hx - 3, hy - 3.5);
  ctx.quadraticCurveTo(hx - 9, hy - 10, hx - 15, hy - 7);
  ctx.quadraticCurveTo(hx - 9, hy - 6.5, hx - 2, hy - 1);
  ctx.closePath();
  shell(ctx, fs, hx - 15, hx - 2, hy - 10, hy);
  if (!back) {
    ctx.fillStyle = '#eafffb';
    ctx.shadowColor = rgb(0x2fe0cc);
    ctx.shadowBlur = 4 * UNIT_SCALE;
    ctx.beginPath();
    ctx.moveTo(hx + 1.6, hy - 1.7);
    ctx.lineTo(hx + 6.2, hy - 0.4);
    ctx.lineTo(hx + 1.8, hy + 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    p.seam(
      [
        [hx - 4, hy - 2],
        [hx + 3, hy - 3],
      ],
      0.9,
      3,
    );
  }
}

function drawWarden(p: Painter, view: 'front' | 'back'): void {
  const { ctx, fs } = p;
  const back = view === 'back';
  // Legs.
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(s * 2, -24);
    ctx.bezierCurveTo(s * 9, -22, s * 8, -11, s * 6.5, -5);
    ctx.lineTo(s * 8.8, 0);
    ctx.lineTo(s * 3, 0);
    ctx.bezierCurveTo(s * 2.4, -9, s * 1, -15, s * 1.5, -22);
    ctx.closePath();
    shell(ctx, fs, -9, 9, -24, 0);
  }
  p.seam(
    [
      [-5.5, -18],
      [-6.8, -9],
    ],
    0.9,
    3,
  );
  p.seam(
    [
      [5.5, -18],
      [6.8, -9],
    ],
    0.9,
    3,
  );
  // Torso: tall, tapered.
  ctx.beginPath();
  ctx.moveTo(-8, -46);
  ctx.bezierCurveTo(-12, -38, -8.5, -28, -6.5, -24);
  ctx.lineTo(6.5, -24);
  ctx.bezierCurveTo(8.5, -28, 12, -38, 8, -46);
  ctx.bezierCurveTo(3, -49, -3, -49, -8, -46);
  ctx.closePath();
  shell(ctx, fs, -12, 12, -49, -24);
  if (back) {
    p.seam(
      [
        [0, -47],
        [0, -26],
      ],
      1,
      4,
    );
    for (let i = 0; i < 4; i++)
      p.seam(
        [
          [-4, -43 + i * 5.2],
          [4, -43 + i * 5.2],
        ],
        0.7,
        2,
      );
  } else {
    p.seam(
      [
        [0, -45],
        [0, -27],
      ],
      1,
      4,
    );
    p.seam(
      [
        [-5.5, -41],
        [0, -37.5],
        [5.5, -41],
      ],
      0.9,
      3,
    );
  }
  // Shoulder shells.
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.ellipse(s * 11, -43, 5.4, 4.6, s * 0.25, 0, Math.PI * 2);
    shell(ctx, fs, -17, 17, -48, -38);
  }
  // Head: tall smooth helm with swept crest.
  const hx = back ? 0 : 1;
  ctx.beginPath();
  ctx.moveTo(hx - 4.6, -50);
  ctx.bezierCurveTo(hx - 5.4, -60, hx + 5, -62, hx + 5.6, -52);
  ctx.bezierCurveTo(hx + 4.8, -47, hx - 3.4, -47, hx - 4.6, -50);
  ctx.closePath();
  shell(ctx, fs, hx - 6, hx + 6, -62, -47);
  ctx.beginPath();
  ctx.moveTo(hx - 3, -59);
  ctx.quadraticCurveTo(hx - 11, -66, hx - 16, -60);
  ctx.quadraticCurveTo(hx - 9, -60, hx - 2.5, -54);
  ctx.closePath();
  shell(ctx, fs, hx - 16, hx - 2, -66, -54);
  if (!back) {
    ctx.fillStyle = '#eafffb';
    ctx.shadowColor = rgb(0x2fe0cc);
    ctx.shadowBlur = 5 * UNIT_SCALE;
    ctx.beginPath();
    ctx.moveTo(hx - 1, -54.6);
    ctx.quadraticCurveTo(hx + 3, -55.8, hx + 5, -53.6);
    ctx.quadraticCurveTo(hx + 2, -53.2, hx - 1, -54.6);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    p.seam(
      [
        [hx, -60],
        [hx, -50],
      ],
      0.9,
      3,
    );
  }
  // Shield arm: tall crescent plate with a glowing edge, held toward the camera on the lit side.
  const sx = back ? 12 : -13;
  ctx.beginPath();
  ctx.moveTo(sx, -50);
  ctx.bezierCurveTo(sx + (back ? 7 : -7), -44, sx + (back ? 7 : -7), -20, sx, -9);
  ctx.bezierCurveTo(sx + (back ? -3.5 : 3.5), -20, sx + (back ? -3.5 : 3.5), -44, sx, -50);
  ctx.closePath();
  shell(ctx, fs, sx - 8, sx + 8, -50, -9);
  p.seam(
    [
      [sx, -50],
      [sx + (back ? 6.2 : -6.2), -42],
      [sx + (back ? 6.2 : -6.2), -22],
      [sx, -9.5],
    ],
    1.3,
    6,
  );
  if (!back) {
    // Rod in the free hand.
    p.limb([12, -34], [17, -14], 1.5, 0xb7a6ee);
    glowDot(ctx, 17.2, -13, 3.2, 0x2fe0cc, 0.9);
  }
}

// ---------------------------------------------------------------------------------------------
// Sheet generation
// ---------------------------------------------------------------------------------------------

type DrawView = (p: Painter, view: 'front' | 'back') => void;

function renderFrame(draw: DrawView, facing: 0 | 1 | 2 | 3): HTMLCanvasElement {
  const S = UNIT_SCALE;
  const c = makeCanvas(FRAME_W * S, FRAME_H * S);
  const ctx = ctx2d(c);
  ctx.scale(S, S);
  ctx.translate(ANCHOR_X, ANCHOR_Y);
  // SE and NE are drawn as authored; SW and NW are their mirror images.
  const flip = facing === 1 || facing === 2;
  // Mirroring flips the figure about its anchor; lit side stays on screen-left via Painter.fs.
  if (flip) ctx.scale(-1, 1);
  draw(new Painter(ctx, flip ? -1 : 1), facing <= 1 ? 'front' : 'back');
  return finishFigure(c, S, 0x7fd8ff);
}

const DRAWERS: Record<ArtKind, DrawView> = {
  rifleman: (p, v) => drawSoldier(p, SOLDIER_SPECS.rifleman as SoldierSpec, v),
  marksman: (p, v) => drawSoldier(p, SOLDIER_SPECS.marksman as SoldierSpec, v),
  heavy: (p, v) => drawSoldier(p, SOLDIER_SPECS.heavy as SoldierSpec, v),
  medic: (p, v) => drawSoldier(p, SOLDIER_SPECS.medic as SoldierSpec, v),
  engineer: (p, v) => drawSoldier(p, SOLDIER_SPECS.engineer as SoldierSpec, v),
  scout: (p, v) => drawSoldier(p, SOLDIER_SPECS.scout as SoldierSpec, v),
  mote: drawMote,
  skitter: drawSkitter,
  warden: drawWarden,
};

/** A sheet of four facing frames side by side for one unit kind. */
export function renderUnitSheet(kind: ArtKind): HTMLCanvasElement {
  const S = UNIT_SCALE;
  const fw = FRAME_W * S;
  const sheet = makeCanvas(fw * 4, FRAME_H * S);
  const sc = ctx2d(sheet);
  for (let f = 0; f < 4; f++)
    sc.drawImage(renderFrame(DRAWERS[kind], f as 0 | 1 | 2 | 3), f * fw, 0);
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
