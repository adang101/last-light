/**
 * Paints the battle effects contract (./fxArt): status markers, tile decals, aura rings, the shield dome, the scan
 * pulse, the splash, the call-in beam, build sparks, a shield shattering, leg sparks and the cast flash. Canvas 2D,
 * deterministic (a fixed hash stands in for randomness), no text.
 */
import { PALETTE } from '../ui/theme';
import { CLASS_COLOR, COMMAND_COLOR } from '../soldiers/art';
import {
  INK as K,
  arrow,
  chevron,
  circle,
  css,
  disc,
  flag,
  hexPath,
  line,
  plus,
  poly,
  rect,
  ring,
  seg,
  shield,
  solid,
  star,
  syringe,
} from '../soldiers/glyphs';
import {
  AURA_RING,
  CALL_IN,
  DOME,
  DOME_ORIGIN_Y,
  SPLASH,
  SPLASH_ORIGIN_Y,
  TILE_DECAL,
  type AuraId,
  type DecalId,
  type StatusId,
} from './fxArt';

type Ctx = CanvasRenderingContext2D;
const TEAL = PALETTE.vaelTeal;
const HOT = 0xff7a3a;

/** A fixed pseudo-random value in [0, 1) for an index (no Math.random: the art is deterministic). */
const h01 = (i: number): number => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// --- status markers (28 x 28) -----------------------------------------------------------------------------------------
function backing(g: Ctx, rim: number): void {
  circle(g, 14, 14, 12.5);
  g.fillStyle = css(PALETTE.backing, 0.82);
  g.fill();
  g.strokeStyle = css(rim);
  g.lineWidth = 1.4;
  g.stroke();
}

const STATUS: Readonly<Record<StatusId, (g: Ctx) => void>> = {
  suppressed: (g) => {
    backing(g, PALETTE.amber);
    for (const [i, y] of [8, 11.5, 15].entries())
      seg(
        g,
        [
          [6 + i, y],
          [21 - i, y],
        ],
        1.4,
        PALETTE.amber,
      );
    chevron(g, 14, 19, 10, 1, 2.2, K.ink);
  },
  marked: (g) => {
    backing(g, PALETTE.vael);
    poly(g, [
      [14, 5],
      [23, 14],
      [14, 23],
      [5, 14],
    ]);
    line(g, 2, PALETTE.vael);
    for (const [x0, y0, x1, y1] of [
      [14, 2],
      [14, 26],
      [2, 14],
      [26, 14],
    ].map(([x, y]) => [x, y, 14 + (x - 14) * 0.55, 14 + (y - 14) * 0.55]))
      seg(
        g,
        [
          [x0!, y0!],
          [x1!, y1!],
        ],
        1.6,
        PALETTE.vael,
      );
    disc(g, 14, 14, 2, K.ink, 0.4);
  },
  revealed: (g) => {
    backing(g, TEAL);
    for (const [x, y, dx, dy] of [
      [5, 5, 1, 1],
      [23, 5, -1, 1],
      [5, 23, 1, -1],
      [23, 23, -1, -1],
    ] as const)
      seg(
        g,
        [
          [x + dx * 5, y],
          [x, y],
          [x, y + dy * 5],
        ],
        1.6,
        TEAL,
      );
    poly(g, [
      [7, 14],
      [11, 10.5],
      [17, 10.5],
      [21, 14],
      [17, 17.5],
      [11, 17.5],
    ]);
    solid(g, K.steelLight, 1);
    disc(g, 14, 14, 2.6, TEAL, 0.5);
  },
  cloaked: (g) => {
    backing(g, TEAL);
    g.save();
    g.setLineDash([2.2, 1.8]);
    circle(g, 14, 9, 3.4);
    line(g, 1.3, TEAL);
    poly(
      g,
      [
        [9, 23],
        [10, 14],
        [18, 14],
        [19, 23],
      ],
      false,
    );
    line(g, 1.3, TEAL);
    g.restore();
  },
  stim: (g) => {
    backing(g, PALETTE.heal);
    syringe(g, 12, 16, 14, PALETTE.heal);
    chevron(g, 21, 9, 7, -1, 1.8, K.ink);
  },
  enraged: (g) => {
    backing(g, HOT);
    chevron(g, 14, 11, 12, -1, 2.4, HOT);
    chevron(g, 14, 17, 12, -1, 2.4, HOT);
    for (const x of [7, 21])
      seg(
        g,
        [
          [x, 22],
          [x - 1, 19],
          [x + 1, 16],
        ],
        1.2,
        K.ink,
      );
  },
  legs_down: (g) => {
    backing(g, HOT);
    seg(
      g,
      [
        [9, 5],
        [12, 13],
      ],
      2.6,
      K.steelLight,
    );
    seg(
      g,
      [
        [15, 15],
        [18, 23],
      ],
      2.6,
      K.steelLight,
    );
    seg(
      g,
      [
        [13, 14],
        [16, 14],
      ],
      0.8,
      K.dark,
    );
    for (const [dx, dy] of [
      [5, -3],
      [6, 2],
      [-5, 3],
      [-3, -5],
    ] as const)
      seg(
        g,
        [
          [14, 14],
          [14 + dx, 14 + dy],
        ],
        1,
        0xffd27a,
      );
  },
  hacking: (g) => {
    backing(g, CLASS_COLOR.engineer);
    rect(g, 9, 9, 10, 10, K.steelDark, 1.5);
    for (let i = 0; i < 3; i++) {
      seg(
        g,
        [
          [11 + i * 3, 6],
          [11 + i * 3, 9],
        ],
        1,
        K.steel,
      );
      seg(
        g,
        [
          [11 + i * 3, 19],
          [11 + i * 3, 22],
        ],
        1,
        K.steel,
      );
    }
    g.beginPath();
    g.arc(14, 14, 10, -Math.PI / 2, Math.PI * 0.5);
    line(g, 1.6, CLASS_COLOR.engineer);
  },
  kill_zone: (g) => {
    backing(g, PALETTE.amber);
    poly(g, [
      [6, 20],
      [22, 7],
      [22, 22],
    ]);
    g.fillStyle = css(PALETTE.amber, 0.3);
    g.fill();
    line(g, 1.4, PALETTE.amber);
    for (const [x, y] of [
      [17, 13],
      [19, 18],
      [14, 19],
    ] as const)
      disc(g, x, y, 1.2, K.ink, 0);
  },
  rallied: (g) => {
    backing(g, COMMAND_COLOR);
    flag(g, 11, 14, 0.62, COMMAND_COLOR);
  },
  covering: (g) => {
    backing(g, CLASS_COLOR.rifleman);
    shield(g, 11, 14, 7, K.steel);
    arrow(g, 9, 14, 23, 14, 1.8, CLASS_COLOR.rifleman, 4);
  },
  shield_broken: (g) => {
    backing(g, TEAL);
    hexPath(g, 14, 14, 8);
    line(g, 1.6, TEAL);
    seg(
      g,
      [
        [14, 5],
        [12, 11],
        [16, 15],
        [13, 23],
      ],
      1.6,
      K.ink,
    );
  },
  guest: (g) => {
    backing(g, PALETTE.heal);
    disc(g, 14, 9.5, 3, PALETTE.heal, 0);
    seg(
      g,
      [
        [14, 13],
        [14, 21],
      ],
      5,
      PALETTE.heal,
    );
    seg(
      g,
      [
        [15, 15],
        [20.5, 8],
      ],
      2,
      PALETTE.heal,
    );
  },
  courier: (g) => {
    backing(g, PALETTE.amber);
    arrow(g, 10, 14, 23, 14, 2.4, PALETTE.amber, 5);
    for (const y of [9, 14, 19])
      seg(
        g,
        [
          [5, y],
          [9, y],
        ],
        1.4,
        PALETTE.amber,
      );
  },
};

// --- tile decals (64 x 32) ---------------------------------------------------------------------------------------------
function diamond(g: Ctx, inset = 0): void {
  const { w, h } = TILE_DECAL;
  const k = inset;
  poly(g, [
    [w / 2, k * 0.5],
    [w - k, h / 2],
    [w / 2, h - k * 0.5],
    [k, h / 2],
  ]);
}
function hatch(g: Ctx, col: number, a: number, step = 6): void {
  g.save();
  diamond(g, 1);
  g.clip();
  g.strokeStyle = css(col, a);
  g.lineWidth = 1.2;
  for (let x = -32; x < 64; x += step) {
    g.beginPath();
    g.moveTo(x, 32);
    g.lineTo(x + 32, 0);
    g.stroke();
  }
  g.restore();
}

const DECAL: Readonly<Record<DecalId, (g: Ctx) => void>> = {
  overwatch: (g) => {
    diamond(g, 1);
    g.fillStyle = css(PALETTE.squad, 0.14);
    g.fill();
    hatch(g, PALETTE.squad, 0.35);
    diamond(g, 5);
    g.strokeStyle = css(PALETTE.squad, 0.75);
    g.lineWidth = 1.2;
    g.stroke();
  },
  kill_zone: (g) => {
    diamond(g, 1);
    g.fillStyle = css(PALETTE.amber, 0.16);
    g.fill();
    hatch(g, PALETTE.amber, 0.45, 5);
    for (const [x, y, dx, dy] of [
      [32, 2, 1, 0.5],
      [62, 16, -1, 0.5],
      [32, 30, 1, -0.5],
      [2, 16, 1, 0.5],
    ] as const) {
      g.beginPath();
      g.moveTo(x - dx * 6, y + dy * 6 * (x === 32 ? 1 : -1));
      g.lineTo(x, y);
      g.lineTo(x + dx * 6, y + dy * 6);
      g.strokeStyle = css(PALETTE.amber);
      g.lineWidth = 1.6;
      g.stroke();
    }
  },
  suppress_cone: (g) => {
    diamond(g, 1);
    g.fillStyle = css(PALETTE.amber, 0.12);
    g.fill();
    g.save();
    diamond(g, 1);
    g.clip();
    for (let i = 0; i < 4; i++) {
      const y = 8 + i * 5.4;
      seg(
        g,
        [
          [10 + i * 4, y],
          [30 + i * 6, y - 2],
        ],
        1.4,
        PALETTE.amber,
      );
    }
    g.restore();
  },
  dome: (g) => {
    diamond(g, 1);
    g.fillStyle = css(TEAL, 0.12);
    g.fill();
    g.save();
    diamond(g, 1);
    g.clip();
    g.strokeStyle = css(TEAL, 0.55);
    g.lineWidth = 1;
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 7; c++) {
        const x = c * 10 + (r % 2) * 5;
        const y = r * 9;
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const px = x + Math.cos(a) * 5;
          const py = y + Math.sin(a) * 2.6;
          if (k) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
        g.closePath();
        g.stroke();
      }
    g.restore();
  },
  scan: (g) => {
    diamond(g, 1);
    g.fillStyle = css(TEAL, 0.1);
    g.fill();
    g.save();
    g.setLineDash([4, 3]);
    diamond(g, 4);
    g.strokeStyle = css(TEAL, 0.7);
    g.lineWidth = 1.2;
    g.stroke();
    g.restore();
  },
  mortar_target: (g) => {
    diamond(g, 1);
    g.fillStyle = css(PALETTE.vael, 0.16);
    g.fill();
    g.save();
    g.setLineDash([5, 3]);
    diamond(g, 3);
    g.strokeStyle = css(PALETTE.vael, 0.9);
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();
    seg(
      g,
      [
        [26, 16],
        [38, 16],
      ],
      1.6,
      PALETTE.vael,
    );
    seg(
      g,
      [
        [32, 13],
        [32, 19],
      ],
      1.6,
      PALETTE.vael,
    );
  },
  scorch: (g) => {
    g.save();
    diamond(g, 1);
    g.clip();
    const grad = g.createRadialGradient(32, 16, 2, 32, 16, 30);
    grad.addColorStop(0, css(0x0e0c0a, 0.75));
    grad.addColorStop(0.6, css(0x1e1a16, 0.45));
    grad.addColorStop(1, css(0x1e1a16, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 32);
    g.strokeStyle = css(0x0a0806, 0.7);
    g.lineWidth = 0.9;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + h01(i) * 0.6;
      g.beginPath();
      g.moveTo(32, 16);
      g.lineTo(32 + Math.cos(a) * 14, 16 + Math.sin(a) * 7);
      g.lineTo(32 + Math.cos(a + 0.3) * 24, 16 + Math.sin(a + 0.3) * 11);
      g.stroke();
    }
    g.restore();
  },
  drop_zone: (g) => {
    g.save();
    g.beginPath();
    g.ellipse(32, 16, 26, 13, 0, 0, Math.PI * 2);
    g.fillStyle = css(TEAL, 0.14);
    g.fill();
    g.strokeStyle = css(TEAL, 0.9);
    g.lineWidth = 1.8;
    g.stroke();
    g.beginPath();
    g.ellipse(32, 16, 14, 7, 0, 0, Math.PI * 2);
    g.strokeStyle = css(TEAL, 0.6);
    g.lineWidth = 1.2;
    g.stroke();
    g.restore();
    for (const [x, y, d] of [
      [32, 4, 1],
      [32, 28, -1],
    ] as const)
      chevron(g, x, y, 8, d, 1.4, TEAL);
  },
  rebuilt: (g) => {
    diamond(g, 2);
    g.strokeStyle = css(CLASS_COLOR.engineer, 0.9);
    g.lineWidth = 1.8;
    g.stroke();
    g.save();
    diamond(g, 2);
    g.clip();
    g.strokeStyle = css(K.steelLight, 0.4);
    g.lineWidth = 1;
    for (let x = 8; x < 64; x += 12) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x - 8, 32);
      g.stroke();
    }
    g.restore();
  },
  field_turret: (g) => {
    g.beginPath();
    g.ellipse(32, 16, 22, 11, 0, 0, Math.PI * 2);
    g.fillStyle = css(PALETTE.squad, 0.16);
    g.fill();
    g.save();
    g.setLineDash([4, 3]);
    g.strokeStyle = css(PALETTE.squad, 0.9);
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();
    for (const a of [Math.PI / 2, Math.PI * 1.17, Math.PI * 1.83])
      seg(
        g,
        [
          [32, 16],
          [32 + Math.cos(a) * 11, 16 + Math.sin(a) * 5.5],
        ],
        1.4,
        K.steelLight,
      );
  },
};

// --- aura rings (128 x 64) ------------------------------------------------------------------------------------------
const AURA_COLOR: Readonly<Record<AuraId, number>> = {
  steady: CLASS_COLOR.rifleman,
  spotter: CLASS_COLOR.marksman,
  anchor: CLASS_COLOR.heavy,
  tinker: CLASS_COLOR.engineer,
  field_care: CLASS_COLOR.medic,
  pathfinding: CLASS_COLOR.scout,
  command: COMMAND_COLOR,
  enraged: HOT,
};
const AURA_DASH: Readonly<Record<AuraId, number[]>> = {
  steady: [6, 5],
  spotter: [16, 6],
  anchor: [],
  tinker: [3, 3],
  field_care: [10, 4],
  pathfinding: [8, 8],
  command: [],
  enraged: [4, 2],
};

function paintAura(g: Ctx, id: AuraId): void {
  const { w, h } = AURA_RING;
  const col = AURA_COLOR[id];
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2 - 4;
  const ry = h / 2 - 2;
  g.save();
  const grad = g.createRadialGradient(cx, cy, 0, cx, cy, rx);
  grad.addColorStop(0, css(col, 0));
  grad.addColorStop(0.75, css(col, 0.05));
  grad.addColorStop(1, css(col, 0.16));
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  g.setLineDash(AURA_DASH[id]);
  g.strokeStyle = css(col, 0.9);
  g.lineWidth = id === 'command' ? 2.6 : 2;
  g.stroke();
  g.setLineDash([]);
  if (id === 'anchor') {
    g.beginPath();
    g.ellipse(cx, cy, rx - 6, ry - 3, 0, 0, Math.PI * 2);
    g.strokeStyle = css(col, 0.6);
    g.lineWidth = 1.2;
    g.stroke();
  }
  g.restore();
  // ticks round the ring: each aura its own shape
  const n = id === 'enraged' ? 10 : 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.PI / n;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    switch (id) {
      case 'spotter':
        disc(g, x, y, 2.2, col, 0.6);
        break;
      case 'tinker':
        rect(g, x - 2, y - 2, 4, 4, col, 0.5);
        break;
      case 'field_care':
        plus(g, x, y, 3, col);
        break;
      case 'pathfinding':
        chevron(g, x, y, 6, Math.sin(a) > 0 ? 1 : -1, 1.4, col);
        break;
      case 'command':
        star(g, x, y, 3.6, col);
        break;
      case 'enraged':
        seg(
          g,
          [
            [x - 2, y + 2],
            [x, y - 3],
            [x + 2, y + 2],
          ],
          1.4,
          col,
        );
        break;
      case 'steady':
        seg(
          g,
          [
            [x - 2.5, y],
            [x + 2.5, y],
          ],
          1.8,
          col,
        );
        break;
      case 'anchor':
        disc(g, x, y, 1.8, col, 0.4);
        break;
    }
  }
}

// --- big sprites ------------------------------------------------------------------------------------------------------
function paintDome(g: Ctx): void {
  const cx = DOME.w / 2;
  const gy = DOME_ORIGIN_Y;
  const rx = DOME.w / 2 - 6;
  const ry = 30;
  const top = gy - 96;
  // the footprint ellipse
  g.beginPath();
  g.ellipse(cx, gy, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = css(TEAL, 0.1);
  g.fill();
  g.strokeStyle = css(TEAL, 0.65);
  g.lineWidth = 1.6;
  g.stroke();
  // the shell: the upper half of the ellipse raised into a dome
  const shell = (): void => {
    g.beginPath();
    g.ellipse(cx, gy, rx, ry, 0, 0, Math.PI, false);
    g.bezierCurveTo(cx - rx, top + 10, cx - rx * 0.5, top, cx, top);
    g.bezierCurveTo(cx + rx * 0.5, top, cx + rx, top + 10, cx + rx, gy);
    g.closePath();
  };
  shell();
  const grad = g.createLinearGradient(0, top, 0, gy + ry);
  grad.addColorStop(0, css(0xbff8f0, 0.3));
  grad.addColorStop(0.55, css(TEAL, 0.14));
  grad.addColorStop(1, css(PALETTE.squad, 0.22));
  g.fillStyle = grad;
  g.fill();
  // the hex lattice, clipped to the shell
  g.save();
  shell();
  g.clip();
  g.strokeStyle = css(0xbff8f0, 0.3);
  g.lineWidth = 1;
  for (let r = 0; r < 10; r++)
    for (let c = 0; c < 14; c++) {
      const x = c * 16 + (r % 2) * 8;
      const y = top + r * 12;
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const px = x + Math.cos(a) * 8;
        const py = y + Math.sin(a) * 6;
        if (k) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.closePath();
      g.stroke();
    }
  // a specular sweep
  const sp = g.createLinearGradient(cx - rx, top, cx + rx * 0.2, gy);
  sp.addColorStop(0, css(0xffffff, 0));
  sp.addColorStop(0.3, css(0xffffff, 0.2));
  sp.addColorStop(0.38, css(0xffffff, 0));
  g.fillStyle = sp;
  g.fillRect(0, 0, DOME.w, DOME.h);
  g.restore();
  shell();
  g.strokeStyle = css(0xbff8f0, 0.8);
  g.lineWidth = 2;
  g.stroke();
}

function paintScan(g: Ctx): void {
  const w = 256;
  const h = 128;
  for (const [k, a, lw] of [
    [1, 0.9, 3],
    [0.93, 0.35, 6],
    [0.84, 0.14, 10],
  ] as const) {
    g.beginPath();
    g.ellipse(w / 2, h / 2, (w / 2 - 4) * k, (h / 2 - 2) * k, 0, 0, Math.PI * 2);
    g.strokeStyle = css(TEAL, a);
    g.lineWidth = lw;
    g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = w / 2 + Math.cos(a) * (w / 2 - 4);
    const y = h / 2 + Math.sin(a) * (h / 2 - 2);
    disc(g, x, y, 2, 0xd8fff8, 0);
  }
}

function paintSplash(g: Ctx, f: number): void {
  const cx = SPLASH.w / 2;
  const gy = SPLASH_ORIGIN_Y;
  if (f === 0) {
    // the flash: a white-hot core and rays
    const grad = g.createRadialGradient(cx, gy - 10, 2, cx, gy - 10, 70);
    grad.addColorStop(0, css(0xffffff, 1));
    grad.addColorStop(0.25, css(0xffe8a0, 0.9));
    grad.addColorStop(0.6, css(0xff9a3a, 0.35));
    grad.addColorStop(1, css(0xff9a3a, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, SPLASH.w, SPLASH.h);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      seg(
        g,
        [
          [cx + Math.cos(a) * 20, gy - 10 + Math.sin(a) * 10],
          [cx + Math.cos(a) * 60, gy - 10 + Math.sin(a) * 30],
        ],
        2,
        0xfff2c0,
      );
    }
    return;
  }
  // the ground ring of dust / blast, wider each frame
  const spread = [0, 0.75, 0.95, 1][f] as number;
  g.beginPath();
  g.ellipse(cx, gy, 90 * spread, 34 * spread, 0, 0, Math.PI * 2);
  g.fillStyle = css(0x3a332c, 0.3 + 0.1 * (3 - f));
  g.fill();
  // billows: fire at frame 1, smoke later
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + h01(i) * 0.5;
    const rr = (18 + h01(i + 9) * 18) * spread;
    const x = cx + Math.cos(a) * 46 * spread;
    const y = gy - 14 - Math.abs(Math.sin(a)) * 24 * spread - (f - 1) * 10;
    const fire = f === 1;
    const grad = g.createRadialGradient(x, y, 1, x, y, rr);
    grad.addColorStop(0, css(fire ? 0xffe08a : 0x8a8278, fire ? 0.95 : 0.6 - 0.12 * f));
    grad.addColorStop(0.6, css(fire ? 0xff7a2a : 0x5a544c, fire ? 0.7 : 0.45 - 0.1 * f));
    grad.addColorStop(1, css(fire ? 0x8a2a10 : 0x3a3630, 0));
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, rr, 0, Math.PI * 2);
    g.fill();
  }
  if (f <= 2) {
    // debris
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI * (0.1 + h01(i + 30) * 0.8);
      const d = 40 + h01(i + 40) * 40 * f;
      rect(g, cx + Math.cos(a) * d, gy - 20 + Math.sin(a) * d * 0.7, 3, 3, 0x2a2622, 0.4);
    }
  }
}

function paintCallIn(g: Ctx, f: number): void {
  const { w, h } = CALL_IN;
  const cx = w / 2;
  const width = [10, 26, 14][f] as number;
  const grad = g.createLinearGradient(cx - width, 0, cx + width, 0);
  grad.addColorStop(0, css(TEAL, 0));
  grad.addColorStop(0.5, css(f === 1 ? 0xe8fffb : 0x9ff8ec, f === 1 ? 0.95 : 0.7));
  grad.addColorStop(1, css(TEAL, 0));
  g.fillStyle = grad;
  g.fillRect(cx - width, 0, width * 2, h - 10);
  // the landing flare
  const fl = g.createRadialGradient(cx, h - 12, 1, cx, h - 12, [18, 44, 30][f] as number);
  fl.addColorStop(0, css(0xffffff, f === 1 ? 1 : 0.6));
  fl.addColorStop(0.4, css(TEAL, 0.6));
  fl.addColorStop(1, css(TEAL, 0));
  g.fillStyle = fl;
  g.fillRect(0, h - 60, w, 60);
  g.beginPath();
  g.ellipse(cx, h - 12, [16, 40, 30][f] as number, [8, 18, 14][f] as number, 0, 0, Math.PI * 2);
  g.strokeStyle = css(TEAL, 0.9);
  g.lineWidth = 2;
  g.stroke();
  // rings sliding down the beam
  for (let i = 0; i < 3; i++) {
    const y = 30 + i * 50 + f * 16;
    g.beginPath();
    g.ellipse(cx, y, width + 6, 4, 0, 0, Math.PI * 2);
    g.strokeStyle = css(0xbff8f0, 0.6);
    g.lineWidth = 1.2;
    g.stroke();
  }
}

function paintBuild(g: Ctx, f: number): void {
  const cx = 40;
  const gy = 58;
  // the rising scan grid
  const top = gy - 14 - f * 14;
  g.strokeStyle = css(CLASS_COLOR.engineer, 0.7);
  g.lineWidth = 1.2;
  for (let y = top; y <= gy; y += 6) {
    g.beginPath();
    g.moveTo(cx - 26, y);
    g.lineTo(cx + 26, y);
    g.stroke();
  }
  g.beginPath();
  g.ellipse(cx, gy, 28, 12, 0, 0, Math.PI * 2);
  g.strokeStyle = css(CLASS_COLOR.engineer, 0.9);
  g.lineWidth = 1.6;
  g.stroke();
  // sparks
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI * (0.05 + h01(i + f * 13) * 0.9);
    const d = 8 + h01(i + 50 + f) * (16 + f * 6);
    const x = cx + (h01(i + 70) - 0.5) * 30;
    const y = gy - 6;
    seg(
      g,
      [
        [x + Math.cos(a) * d * 0.6, y + Math.sin(a) * d * 0.6],
        [x + Math.cos(a) * d, y + Math.sin(a) * d],
      ],
      1.2,
      i % 3 ? 0xffd27a : 0xffffff,
    );
  }
  disc(g, cx, gy - 6, 3 + f, 0xfff2c0, 0);
}

function paintShatter(g: Ctx): void {
  const c = 40;
  const grad = g.createRadialGradient(c, c, 1, c, c, 30);
  grad.addColorStop(0, css(0xe8fffb, 0.9));
  grad.addColorStop(0.5, css(TEAL, 0.35));
  grad.addColorStop(1, css(TEAL, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 80, 80);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + h01(i) * 0.4;
    const d = 18 + h01(i + 3) * 16;
    const x = c + Math.cos(a) * d;
    const y = c + Math.sin(a) * d;
    hexPath(g, x, y, 4 + h01(i + 6) * 3);
    g.fillStyle = css(TEAL, 0.35);
    g.fill();
    line(g, 1.2, 0xbff8f0);
  }
}

function paintLegs(g: Ctx): void {
  const cx = 48;
  const gy = 48;
  const grad = g.createRadialGradient(cx, gy - 6, 1, cx, gy - 6, 22);
  grad.addColorStop(0, css(0xffffff, 0.95));
  grad.addColorStop(0.4, css(0xffb060, 0.6));
  grad.addColorStop(1, css(0xff7a3a, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 96, 64);
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI * (0.05 + h01(i + 90) * 0.9);
    const d = 10 + h01(i + 120) * 30;
    seg(
      g,
      [
        [cx + Math.cos(a) * d * 0.5, gy - 6 + Math.sin(a) * d * 0.5],
        [cx + Math.cos(a) * d, gy - 6 + Math.sin(a) * d],
      ],
      1.3,
      i % 2 ? 0xffd27a : 0xff9a4a,
    );
  }
}

function paintCast(g: Ctx): void {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    seg(
      g,
      [
        [32 + Math.cos(a) * 16, 32 + Math.sin(a) * 16],
        [32 + Math.cos(a) * (26 + (i % 2) * 4), 32 + Math.sin(a) * (26 + (i % 2) * 4)],
      ],
      2,
      0xffffff,
    );
  }
  ring(g, 32, 32, 12, 2, 0xffffff);
}

/** Paints one key of the battle effects contract at `s` px per nominal px; false for a key it does not own. */
export function paintBattleFxKey(g: Ctx, s: number, key: string): boolean {
  if (!key.startsWith('battlefx.')) return false;
  const p = key.split('.');
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  let ok = true;
  const frame = Number(p[2]);
  if (p[1] === 'status' && STATUS[p[2] as StatusId]) STATUS[p[2] as StatusId](g);
  else if (p[1] === 'decal' && DECAL[p[2] as DecalId]) DECAL[p[2] as DecalId](g);
  else if (p[1] === 'aura' && AURA_COLOR[p[2] as AuraId] !== undefined)
    paintAura(g, p[2] as AuraId);
  else if (key === 'battlefx.dome') paintDome(g);
  else if (key === 'battlefx.scan') paintScan(g);
  else if (p[1] === 'splash' && frame >= 0 && frame < 4) paintSplash(g, frame);
  else if (p[1] === 'callin' && frame >= 0 && frame < 3) paintCallIn(g, frame);
  else if (p[1] === 'build' && frame >= 0 && frame < 3) paintBuild(g, frame);
  else if (key === 'battlefx.shatter') paintShatter(g);
  else if (key === 'battlefx.legs') paintLegs(g);
  else if (key === 'battlefx.cast') paintCast(g);
  else ok = false;
  g.restore();
  return ok;
}
