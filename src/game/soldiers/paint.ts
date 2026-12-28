/**
 * Paints the soldiers' contract (./art) in Canvas 2D: the ability glyphs and slot frames, rank insignia, branch
 * badges, class marks, gear icons by mark, empty gear slots and mark pips. Flat, chamfered dark slate with thin rims
 * like the research frames; no text, no randomness.
 */
import { getAbility } from '../../data/abilities';
import { getGear, type GearKind } from '../../data/gear/items';
import type { ClassId } from '../../shared/types';
import {
  ABILITY_FRAME,
  BRANCH_CLASS,
  CLASS_COLOR,
  COMMAND_COLOR,
  COOLDOWN_PLATE,
  abilityColor,
  type AbilityFrameState,
} from './art';
import {
  INK as K,
  arrow,
  auraRing,
  bolt,
  boot,
  burst,
  chevron,
  circle,
  cog,
  crosshair,
  css,
  cycle,
  disc,
  dome,
  drone,
  eye,
  flag,
  flask,
  grenade,
  gun,
  GUNS,
  hexPath,
  line,
  markPips,
  passiveNotch,
  plate,
  plus,
  poly,
  rect,
  ring,
  rocket,
  seg,
  shield,
  solid,
  star,
  syringe,
  tracers,
  turret,
  wall,
  weaponIcon,
  wrench,
} from './glyphs';

type Ctx = CanvasRenderingContext2D;
type Glyph = (g: Ctx, a: number) => void;

const MED = 0x3fe07c;

// --- ability glyphs (48 x 48) -----------------------------------------------------------------------------------
const small =
  (id: string, x: number, y: number, k = 0.55): ((g: Ctx) => void) =>
  (g) => {
    const s = GUNS[id]!;
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    gun(g, -s.len / 2, 0, s);
    g.restore();
  };

export const ABILITY_GLYPHS: Readonly<Record<string, Glyph>> = {
  // Rifleman
  suppress: (g, a) => {
    small('cr7', 13, 30, 0.6)(g);
    tracers(g, 24, 38, [20, 25, 30], a);
    chevron(g, 41, 26, 9, 1, 2.4, K.ink);
    seg(
      g,
      [
        [36, 36],
        [46, 36],
      ],
      2.4,
      K.ink,
    );
  },
  run_and_gun: (g, a) => {
    // two forward chevrons (the dash), speed lines, then the rifle up
    for (const x of [10, 19])
      seg(
        g,
        [
          [x - 4, 9],
          [x + 4, 17],
          [x - 4, 25],
        ],
        3,
        a,
      );
    for (const y of [11, 17, 23])
      seg(
        g,
        [
          [26, y],
          [34, y],
        ],
        1.6,
        K.steel,
      );
    small('cr7', 26, 37, 0.7)(g);
  },
  hail_of_bullets: (g, a) => {
    crosshair(g, 32, 24, 9, K.ink, 2);
    disc(g, 32, 24, 2.4, a, 0.6);
    for (const [y, dy] of [
      [12, 6],
      [18, 3],
      [24, 0],
      [30, -3],
      [36, -6],
    ] as const)
      seg(
        g,
        [
          [5, y],
          [17, y + dy * 0.8],
        ],
        2,
        a,
      );
  },
  steady: (g, a) => {
    auraRing(g, a);
    crosshair(g, 24, 24, 8, K.ink, 2);
    plus(g, 35, 13, 4, a);
  },
  covering_advance: (g, a) => {
    shield(g, 17, 26, 11, K.steel);
    arrow(g, 14, 26, 42, 26, 3, a, 7);
    for (const y of [14, 38]) arrow(g, 22, y, 36, y, 2, K.ink, 4);
  },
  breacher_drill: (g, a) => {
    wall(g, 30, 9, 12, 30, K.steel);
    burst(g, 31, 24, 9, 7, a);
    small('sg4', 15, 30, 0.6)(g);
    cycle(g, 37, 39, 5, K.ink, 1.8);
    passiveNotch(g, a);
  },
  // Marksman
  steady_aim: (g, a) => {
    crosshair(g, 24, 21, 11, K.ink, 2.2);
    disc(g, 24, 21, 2.8, a, 0.6);
    seg(
      g,
      [
        [14, 41],
        [24, 33],
        [34, 41],
      ],
      2.2,
      K.steel,
    );
    seg(
      g,
      [
        [24, 33],
        [24, 41],
      ],
      2.2,
      K.steel,
    );
  },
  deadeye: (g, a) => {
    ring(g, 24, 24, 15, 2, K.ink);
    ring(g, 24, 24, 9, 2, K.ink);
    burst(g, 24, 24, 7, 6, a);
    seg(
      g,
      [
        [38, 38],
        [44, 44],
      ],
      3,
      K.steelLight,
    );
  },
  spotters_eye: (g, a) => {
    eye(g, 13, 18, 9, a);
    g.save();
    g.setLineDash([3, 3]);
    seg(
      g,
      [
        [21, 22],
        [33, 31],
      ],
      1.8,
      K.ink,
    );
    g.restore();
    crosshair(g, 36, 34, 6, K.ink, 2);
  },
  spotter: (g, a) => {
    auraRing(g, a);
    eye(g, 24, 24, 11, a);
  },
  kill_zone: (g, a) => {
    poly(g, [
      [8, 38],
      [42, 14],
      [42, 40],
    ]);
    g.fillStyle = css(a, 0.25);
    g.fill();
    line(g, 2, a);
    for (const [x, y] of [
      [30, 24],
      [37, 33],
      [26, 34],
    ] as const)
      chevron(g, x, y, 6, 1, 1.8, K.ink);
    disc(g, 8, 38, 3.2, K.steelLight);
  },
  reaper_rush: (g, a) => {
    crosshair(g, 20, 22, 9, K.ink, 2);
    seg(
      g,
      [
        [12, 30],
        [28, 14],
      ],
      2.4,
      a,
    );
    cycle(g, 36, 34, 6, a, 2.2);
    passiveNotch(g, a);
  },
  // Heavy
  suppressing_cone: (g, a) => {
    poly(g, [
      [8, 24],
      [42, 8],
      [42, 40],
    ]);
    g.fillStyle = css(a, 0.22);
    g.fill();
    line(g, 2, a);
    tracers(g, 14, 40, [17, 24, 31], K.ink);
    disc(g, 8, 24, 3.4, K.steelLight);
  },
  shredder: (g, a) => {
    plate(g, 22, 24, 1.1, 'medium');
    seg(
      g,
      [
        [30, 10],
        [24, 20],
        [29, 24],
        [22, 36],
      ],
      2.2,
      a,
    );
    for (const [x, y] of [
      [38, 14],
      [41, 22],
      [37, 30],
    ] as const)
      rect(g, x, y, 4, 3, K.steel, 0.6);
    passiveNotch(g, a);
  },
  hold_the_line: (g, a) => {
    shield(g, 22, 22, 15, K.steel);
    plus(g, 22, 21, 6, a);
    seg(
      g,
      [
        [6, 41],
        [38, 41],
      ],
      2.4,
      K.ink,
    );
    passiveNotch(g, a);
  },
  anchor: (g, a) => {
    auraRing(g, a);
    ring(g, 24, 13, 3, 2, K.ink);
    seg(
      g,
      [
        [24, 16],
        [24, 35],
      ],
      2.6,
      K.ink,
    );
    seg(
      g,
      [
        [18, 21],
        [30, 21],
      ],
      2.2,
      K.ink,
    );
    g.beginPath();
    g.arc(24, 27, 9, 0.2, Math.PI - 0.2);
    line(g, 2.6, a);
  },
  shield_dome: (g, a) => {
    dome(g, 24, 34, 16, a);
  },
  hammer_drill: (g, a) => {
    rocket(g, 9, 20, 30, a);
    rocket(g, 9, 33, 22, a);
    passiveNotch(g, a);
  },
  // Engineer
  hack: (g, a) => {
    rect(g, 12, 12, 24, 24, K.steelDark, 3);
    for (let i = 0; i < 4; i++) {
      seg(
        g,
        [
          [16 + i * 5.3, 6],
          [16 + i * 5.3, 12],
        ],
        1.6,
        K.steel,
      );
      seg(
        g,
        [
          [16 + i * 5.3, 36],
          [16 + i * 5.3, 42],
        ],
        1.6,
        K.steel,
      );
      seg(
        g,
        [
          [6, 16 + i * 5.3],
          [12, 16 + i * 5.3],
        ],
        1.6,
        K.steel,
      );
      seg(
        g,
        [
          [36, 16 + i * 5.3],
          [42, 16 + i * 5.3],
        ],
        1.6,
        K.steel,
      );
    }
    hexPath(g, 24, 24, 7);
    line(g, 2, K.seam);
    disc(g, 24, 24, 2.4, a, 0.5);
    passiveNotch(g, a);
  },
  field_turret: (g, a) => {
    turret(g, 22, 34, 1.3, K.steelLight, a);
  },
  repair_cover: (g, a) => {
    wall(g, 6, 24, 22, 16, K.steel);
    seg(
      g,
      [
        [8, 22],
        [12, 16],
        [18, 20],
        [24, 14],
      ],
      1.6,
      K.ink,
    );
    wrench(g, 40, 40, 30, 14, a);
  },
  tinker: (g, a) => {
    auraRing(g, a);
    cog(g, 24, 24, 10, a);
  },
  fabricate_turrets: (g, a) => {
    turret(g, 15, 38, 0.95, K.steelLight, a);
    turret(g, 31, 30, 0.95, K.steelLight, a);
  },
  shield_break: (g, a) => {
    hexPath(g, 22, 24, 15);
    line(g, 2.4, K.seam);
    seg(
      g,
      [
        [22, 9],
        [18, 20],
        [26, 24],
        [20, 39],
      ],
      2.2,
      K.ink,
    );
    bolt(g, 36, 16, 1, a);
  },
  // Medic
  field_triage: (g, a) => {
    rect(g, 8, 14, 26, 22, K.steelLight, 3);
    rect(g, 16, 10, 10, 5, K.steel, 1);
    plus(g, 21, 25, 6, MED);
    g.beginPath();
    g.moveTo(38, 40);
    g.quadraticCurveTo(32, 32, 38, 26);
    g.quadraticCurveTo(44, 32, 38, 40);
    solid(g, K.steel, 1);
    seg(
      g,
      [
        [32, 26],
        [44, 40],
      ],
      2.2,
      a,
    );
    passiveNotch(g, a);
  },
  remote_revive: (g, a) => {
    plus(g, 15, 30, 8, a);
    for (const r of [8, 14, 20]) {
      g.beginPath();
      g.arc(15, 30, r + 4, -Math.PI * 0.42, -Math.PI * 0.08);
      line(g, 2, K.ink);
    }
  },
  steady_hands: (g, a) => {
    rect(g, 6, 18, 20, 16, K.steelLight, 2.5);
    plus(g, 16, 26, 4.4, a);
    rect(g, 22, 22, 20, 16, K.steelLight, 2.5);
    plus(g, 32, 30, 4.4, a);
    passiveNotch(g, a);
  },
  field_care: (g, a) => {
    auraRing(g, a);
    plus(g, 24, 24, 8, a);
  },
  field_surgeon: (g, a) => {
    plus(g, 15, 17, 7, a);
    seg(
      g,
      [
        [4, 34],
        [14, 34],
        [18, 26],
        [23, 42],
        [28, 30],
        [32, 34],
        [44, 34],
      ],
      2.2,
      K.ink,
    );
    passiveNotch(g, a);
  },
  stim: (g, a) => {
    syringe(g, 20, 28, 26, a);
    arrow(g, 38, 40, 38, 10, 2.6, K.ink, 5);
  },
  // Scout
  scan: (g, a) => {
    ring(g, 24, 24, 17, 1.6, K.steel);
    ring(g, 24, 24, 10, 1.6, K.steel);
    g.beginPath();
    g.moveTo(24, 24);
    g.arc(24, 24, 17, -Math.PI / 2, -Math.PI / 6);
    g.closePath();
    g.fillStyle = css(a, 0.35);
    g.fill();
    seg(
      g,
      [
        [24, 24],
        [38.7, 15.5],
      ],
      2.2,
      a,
    );
    disc(g, 31, 33, 2.4, K.seam, 0.6);
  },
  shadowstep: (g, a) => {
    g.save();
    g.setLineDash([3, 2.4]);
    boot(g, 6, 22, 1, K.steel);
    g.restore();
    boot(g, 22, 38, 1, K.steelLight);
    for (const x of [6, 12, 18])
      seg(
        g,
        [
          [x, 30 + x * 0.1],
          [x + 4, 30 + x * 0.1],
        ],
        1.6,
        a,
      );
  },
  flanker: (g, a) => {
    wall(g, 20, 8, 10, 22, K.steel);
    g.beginPath();
    g.moveTo(10, 40);
    g.quadraticCurveTo(26, 46, 38, 30);
    line(g, 2.6, a);
    arrow(g, 36, 32, 30, 16, 2.6, a, 6);
    passiveNotch(g, a);
  },
  pathfinding: (g, a) => {
    auraRing(g, a);
    boot(g, 15, 30, 0.95, K.steelLight);
    arrow(g, 16, 14, 34, 14, 2, a, 4);
  },
  forward_recon: (g, a) => {
    poly(g, [
      [6, 14],
      [18, 10],
      [30, 14],
      [42, 10],
      [42, 36],
      [30, 40],
      [18, 36],
      [6, 40],
    ]);
    solid(g, K.steelDark, 1.2);
    seg(
      g,
      [
        [18, 10],
        [18, 36],
      ],
      1.2,
      K.steel,
    );
    seg(
      g,
      [
        [30, 14],
        [30, 40],
      ],
      1.2,
      K.steel,
    );
    g.beginPath();
    g.arc(26, 20, 5, Math.PI, 0);
    g.lineTo(26, 32);
    g.closePath();
    solid(g, a, 1.2);
    disc(g, 26, 20, 1.8, K.dark, 0);
    passiveNotch(g, a);
  },
  ghost_strike: (g, a) => {
    eye(g, 17, 17, 10, K.steel);
    seg(
      g,
      [
        [6, 28],
        [28, 6],
      ],
      2.4,
      K.ink,
    );
    crosshair(g, 34, 33, 7, a, 2);
    disc(g, 34, 33, 2, a, 0.4);
  },
  // Command
  rally: (g, a) => {
    flag(g, 18, 24, 1.1, a);
    for (const x of [30, 38]) chevron(g, x, 34, 8, -1, 2, K.ink);
  },
  coordinated_fire: (g, a) => {
    crosshair(g, 30, 24, 7, a, 2.2);
    for (const [x, y] of [
      [6, 10],
      [4, 24],
      [6, 38],
    ] as const)
      arrow(g, x, y, 20, 24 + (y - 24) * 0.3, 2, K.ink, 4);
  },
  fall_back: (g, a) => {
    g.beginPath();
    g.moveTo(38, 38);
    g.lineTo(38, 20);
    g.quadraticCurveTo(38, 10, 28, 10);
    g.lineTo(16, 10);
    line(g, 3, a);
    seg(
      g,
      [
        [22, 4],
        [14, 10],
        [22, 16],
      ],
      3,
      a,
    );
    for (const x of [14, 22]) chevron(g, x, 32, 8, 1, 2, K.ink);
  },
};

// --- class figures, branch figures ------------------------------------------------------------------------------
/** A class's figure in a 48 box (the mark scales it to 40). */
const CLASS_FIGURE: Readonly<Record<ClassId, Glyph>> = {
  rifleman: (g) => weaponIcon(g, 'cr7'),
  marksman: (g, a) => {
    crosshair(g, 24, 24, 10, K.ink, 2.2);
    disc(g, 24, 24, 2.6, a, 0.5);
  },
  heavy: (g) => weaponIcon(g, 'hmg6'),
  engineer: (g, a) => wrench(g, 12, 38, 34, 14, a),
  medic: (g, a) => plus(g, 24, 24, 11, a),
  scout: (g, a) => {
    chevron(g, 24, 20, 26, 1, 4, a);
    chevron(g, 24, 30, 18, 1, 3, K.ink);
  },
};

const BRANCH_FIGURE: Readonly<Record<string, Glyph>> = {
  fireteam_lead: (g, a) => {
    for (const [x, y] of [
      [24, 14],
      [15, 30],
      [33, 30],
    ] as const)
      disc(g, x, y, 4.4, K.steelLight);
    arrow(g, 24, 38, 24, 22, 2.4, a, 5);
  },
  breacher: (g, a) => {
    wall(g, 28, 10, 10, 28, K.steel);
    burst(g, 28, 24, 8, 7, a);
    small('sg4', 15, 30, 0.55)(g);
  },
  warden: (g, a) => {
    poly(g, [
      [10, 36],
      [38, 14],
      [38, 38],
    ]);
    g.fillStyle = css(a, 0.25);
    g.fill();
    line(g, 2, a);
    shield(g, 12, 32, 7, K.steelLight);
  },
  reaper: (g, a) => {
    g.beginPath();
    g.arc(26, 24, 14, -Math.PI * 0.9, -Math.PI * 0.05);
    g.arc(30, 22, 10, -Math.PI * 0.1, -Math.PI * 0.85, true);
    g.closePath();
    solid(g, K.steelLight, 1.2);
    seg(
      g,
      [
        [14, 12],
        [32, 40],
      ],
      2.6,
      a,
    );
  },
  bastion: (g, a) => dome(g, 24, 34, 15, a),
  demolisher: (g, a) => {
    burst(g, 30, 22, 12, 8, a);
    rocket(g, 6, 34, 22, a);
  },
  fabricator: (g, a) => {
    cog(g, 17, 18, 9, K.steel);
    turret(g, 30, 40, 0.9, K.steelLight, a);
  },
  saboteur: (g, a) => {
    hexPath(g, 22, 24, 14);
    line(g, 2.2, K.seam);
    seg(
      g,
      [
        [16, 12],
        [26, 22],
        [18, 28],
        [28, 38],
      ],
      2.2,
      K.ink,
    );
    bolt(g, 36, 22, 0.9, a);
  },
  field_surgeon: (g, a) => {
    plus(g, 24, 18, 8, a);
    seg(
      g,
      [
        [6, 36],
        [16, 36],
        [20, 30],
        [24, 42],
        [28, 32],
        [42, 36],
      ],
      2,
      K.ink,
    );
  },
  combat_chemist: (g, a) => flask(g, 24, 26, 1.2, a),
  pathfinder: (g, a) => {
    ring(g, 24, 24, 13, 2, K.ink);
    poly(g, [
      [24, 10],
      [28, 24],
      [24, 38],
      [20, 24],
    ]);
    solid(g, K.steelLight, 1);
    poly(g, [
      [24, 10],
      [28, 24],
      [20, 24],
    ]);
    solid(g, a, 1);
  },
  ghost: (g, a) => {
    g.beginPath();
    g.moveTo(10, 40);
    g.quadraticCurveTo(10, 8, 24, 8);
    g.quadraticCurveTo(38, 8, 38, 40);
    g.closePath();
    solid(g, K.steelDark, 1.4);
    seg(
      g,
      [
        [17, 26],
        [31, 26],
      ],
      2.6,
      a,
    );
  },
};

// --- gear icons (48 x 48) ---------------------------------------------------------------------------------------
const GADGETS: Readonly<Record<string, Glyph>> = {
  frag_grenade: (g) => grenade(g, 24, 28, 10, 0xd8b25a),
  emp_grenade: (g) => {
    grenade(g, 22, 28, 10, K.seam);
    bolt(g, 37, 16, 0.8, K.squad);
  },
  smoke_grenade: (g) => {
    rect(g, 16, 18, 14, 22, K.steelLight, 3);
    rect(g, 16, 26, 14, 4, K.steel, 0.5);
    for (const [x, y, r] of [
      [32, 14, 5],
      [38, 10, 4],
      [36, 20, 4],
    ] as const)
      disc(g, x, y, r, 0xb8c2cc, 1);
  },
  flashbang: (g) => {
    burst(g, 30, 18, 10, 8, 0xfff2b0);
    rect(g, 12, 22, 12, 20, K.steelLight, 3);
    rect(g, 12, 28, 12, 3, K.squad, 0.5);
  },
  medkit: (g) => {
    rect(g, 8, 14, 32, 24, K.steelLight, 3);
    rect(g, 18, 9, 12, 6, K.steel, 1);
    plus(g, 24, 26, 7, MED);
  },
  combat_stim: (g) => syringe(g, 24, 26, 30, 0xff9a4a),
  drop_wall: (g) => {
    wall(g, 8, 20, 32, 18, K.steel);
    arrow(g, 24, 4, 24, 16, 2.4, K.ink, 5);
  },
  shield_dome: (g) => dome(g, 24, 36, 17, K.seam),
  grapple_line: (g) => {
    g.beginPath();
    g.moveTo(10, 40);
    g.quadraticCurveTo(20, 16, 34, 12);
    line(g, 1.8, K.ink);
    seg(
      g,
      [
        [34, 12],
        [40, 6],
      ],
      2.4,
      K.steelLight,
    );
    seg(
      g,
      [
        [34, 12],
        [42, 14],
      ],
      2.4,
      K.steelLight,
    );
    seg(
      g,
      [
        [34, 12],
        [36, 4],
      ],
      2.4,
      K.steelLight,
    );
    rect(g, 6, 38, 10, 6, K.steel, 1);
  },
  pulse_sensor: (g) => {
    rect(g, 18, 26, 12, 16, K.steelLight, 2);
    seg(
      g,
      [
        [24, 26],
        [24, 16],
      ],
      2,
      K.steel,
    );
    for (const r of [6, 11, 16]) {
      g.beginPath();
      g.arc(24, 16, r, -Math.PI * 0.85, -Math.PI * 0.15);
      line(g, 1.8, K.seam);
    }
  },
  repulsor: (g) => {
    disc(g, 24, 24, 7, K.steelLight);
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5])
      arrow(
        g,
        24 + Math.cos(a) * 10,
        24 + Math.sin(a) * 10,
        24 + Math.cos(a) * 20,
        24 + Math.sin(a) * 20,
        2.2,
        K.squad,
        4,
      );
  },
  thruster_pack: (g) => {
    rect(g, 14, 8, 20, 24, K.steelLight, 3);
    for (const x of [17, 27]) {
      rect(g, x, 32, 5, 4, K.steel, 0.8);
      poly(g, [
        [x, 36],
        [x + 5, 36],
        [x + 2.5, 44],
      ]);
      solid(g, 0xffa040, 0.8);
    }
  },
};

const UTILITY: Readonly<Record<string, Glyph>> = {
  ammo_pouch: (g) => {
    rect(g, 10, 18, 28, 22, 0x8f7f56, 3);
    rect(g, 10, 14, 28, 8, 0x7a6c48, 2);
    for (const x of [16, 22, 28]) rect(g, x, 8, 4, 8, 0xd8b25a, 1);
  },
  plating: (g) => {
    rect(g, 8, 12, 26, 26, K.steel, 2);
    rect(g, 14, 16, 26, 26, K.steelLight, 2);
    for (const [x, y] of [
      [17, 19],
      [37, 19],
      [17, 39],
      [37, 39],
    ] as const)
      disc(g, x, y, 1.3, K.steelDark, 0);
  },
  trauma_kit: (g) => {
    rect(g, 10, 14, 28, 24, 0x5a6646, 3);
    plus(g, 24, 26, 6, MED);
    cycle(g, 38, 12, 5, K.ink, 1.8);
  },
  comms_unit: (g) => {
    rect(g, 14, 18, 16, 24, K.steelLight, 2);
    rect(g, 17, 22, 10, 5, K.steelDark, 1);
    seg(
      g,
      [
        [27, 18],
        [34, 4],
      ],
      1.8,
      K.ink,
    );
    for (const r of [5, 9]) {
      g.beginPath();
      g.arc(34, 4, r, Math.PI * 0.15, Math.PI * 0.7);
      line(g, 1.6, K.squad);
    }
  },
};

const ATTACHMENT: Readonly<Record<string, Glyph>> = {
  scope: (g) => {
    rect(g, 8, 18, 32, 9, K.steelDark, 3);
    disc(g, 38, 22.5, 5.5, K.steel);
    disc(g, 38, 22.5, 3, K.squad, 0.5);
    rect(g, 16, 27, 4, 6, K.steel, 1);
    rect(g, 28, 27, 4, 6, K.steel, 1);
  },
  extended_mag: (g) => {
    poly(g, [
      [18, 8],
      [28, 8],
      [32, 40],
      [20, 42],
    ]);
    solid(g, K.steelLight, 1.2);
    for (let i = 0; i < 3; i++) rect(g, 21, 11 + i * 4, 5, 2.4, 0xd8b25a, 0.6);
    arrow(g, 38, 30, 38, 14, 2, K.ink, 4);
  },
  stock: (g) => {
    poly(g, [
      [6, 36],
      [8, 20],
      [30, 18],
      [40, 22],
      [40, 28],
      [28, 26],
      [14, 32],
    ]);
    solid(g, K.steelLight, 1.2);
    rect(g, 10, 26, 6, 3, K.steel, 0.5);
  },
  laser_sight: (g) => {
    rect(g, 6, 20, 16, 9, K.steelDark, 2);
    seg(
      g,
      [
        [22, 24.5],
        [44, 24.5],
      ],
      1.6,
      K.red,
    );
    disc(g, 44, 24.5, 2, K.red, 0.4);
  },
  suppressor: (g) => {
    rect(g, 6, 19, 36, 11, K.steelDark, 5);
    for (const x of [14, 22, 30])
      seg(
        g,
        [
          [x, 20],
          [x, 29],
        ],
        1,
        K.steel,
      );
    rect(g, 2, 22, 5, 5, K.steel, 1);
  },
};

const SUPPORT: Readonly<Record<string, Glyph>> = {
  recon_drone: (g) => drone(g, 24, 24, 1.3, K.squad),
  // M4e: the Mule hauls a pack and carries a gun; the Bulldog is a tracked gun carrier.
  mule: (g) => {
    rect(g, 8, 24, 32, 12, 0x6d7a4c, 2);
    rect(g, 12, 16, 14, 8, K.steelLight, 1);
    rect(g, 28, 20, 12, 4, K.steel, 1);
    rect(g, 10, 36, 6, 6, K.steel, 1);
    rect(g, 32, 36, 6, 6, K.steel, 1);
  },
  bulldog: (g) => {
    rect(g, 6, 30, 36, 10, K.steel, 2);
    rect(g, 12, 20, 22, 10, K.steelLight, 2);
    rect(g, 30, 22, 14, 3, K.steel, 1);
    rect(g, 8, 40, 32, 4, 0x2c3138, 1);
  },
  turret_kit: (g) => {
    rect(g, 6, 32, 36, 10, 0x5d6a3c, 2);
    turret(g, 24, 32, 1.1, K.steelLight, 0xffa040);
  },
};

function paintGearFigure(g: Ctx, id: string, mark: number): boolean {
  const def = getGear(id);
  if (!def || mark < 1 || mark > def.marks) return false;
  const acc = mark === 3 ? K.seam : mark === 2 ? K.squad : undefined;
  if (def.kind === 'weapon') {
    weaponIcon(g, id, mark === 3 ? K.pearl : K.steelLight, acc);
  } else if (def.kind === 'armor') {
    plate(g, 24, 22, 1.15, id as 'light' | 'medium' | 'heavy', mark === 3 ? K.pearl : K.steelLight);
    if (mark >= 2)
      seg(
        g,
        [
          [14, 15],
          [34, 15],
        ],
        2,
        acc as number,
      );
    if (mark === 3) {
      hexPath(g, 24, 22, 3.6);
      line(g, 1.4, K.seam);
    }
  } else {
    const table =
      def.kind === 'gadget'
        ? GADGETS
        : def.kind === 'utility'
          ? UTILITY
          : def.kind === 'attachment'
            ? ATTACHMENT
            : def.kind === 'craft'
              ? HANGAR_CRAFT
              : SUPPORT;
    const f = table[id];
    if (!f) return false;
    f(g, K.ink);
  }
  if (def.marks === 3) markPips(g, mark);
  return true;
}

/** The Hangar's small craft from the side: a Flint's two seats and swept wing, a Lantern's lit hold between its pods. */
const HANGAR_CRAFT: Readonly<Record<string, Glyph>> = {
  flint: (g) => {
    rect(g, 8, 13, 6, 10, K.steelDark, 1);
    rect(g, 22, 16, 7, 6, K.steelDark, 2);
    rect(g, 7, 20, 34, 8, K.steelLight, 3);
    rect(g, 12, 28, 14, 4, K.steelDark, 1);
  },
  lantern: (g) => {
    rect(g, 7, 10, 6, 10, K.steelDark, 1);
    rect(g, 6, 18, 36, 14, K.steelLight, 3);
    rect(g, 10, 15, 9, 8, K.steelDark, 2);
    rect(g, 28, 15, 9, 8, K.steelDark, 2);
    rect(g, 17, 25, 13, 5, K.steelDark, 1);
  },
};

const SLOT_FIGURE: Readonly<Record<GearKind, (g: Ctx) => void>> = {
  weapon: (g) => weaponIcon(g, 'cr7', K.steelDark),
  armor: (g) => plate(g, 24, 22, 1.1, 'medium', K.steelDark),
  gadget: (g) => grenade(g, 24, 28, 10, K.steelDark),
  utility: (g) => UTILITY.ammo_pouch!(g, 0),
  attachment: (g) => ATTACHMENT.scope!(g, 0),
  support: (g) => drone(g, 24, 24, 1.2, K.steelDark),
  craft: (g) => HANGAR_CRAFT.flint!(g, K.steelDark),
};

// --- frames, insignia, badges -----------------------------------------------------------------------------------
const SLATE = 0x141a22;
const SLATE_HI = 0x1f2833;
const RIM = 0x4a5664;

function chamfer(g: Ctx, x: number, y: number, w: number, h: number, c: number): void {
  poly(g, [
    [x + c, y],
    [x + w - c, y],
    [x + w, y + c],
    [x + w, y + h - c],
    [x + w - c, y + h],
    [x + c, y + h],
    [x, y + h - c],
    [x, y + c],
  ]);
}
function fillStroke(g: Ctx, fill: number, rim: number, w: number, fa = 1): void {
  g.fillStyle = css(fill, fa);
  g.fill();
  g.strokeStyle = css(rim);
  g.lineWidth = w;
  g.stroke();
}

function paintAbilityFrame(g: Ctx, st: AbilityFrameState): void {
  const { w, h } = ABILITY_FRAME;
  g.lineJoin = 'round';
  const plateCol = st === 'ready' || st === 'selected' ? SLATE_HI : SLATE;
  chamfer(g, 1.5, 1.5, w - 3, h - 3, 8);
  const rim =
    st === 'selected'
      ? 0xffb23e
      : st === 'ready'
        ? 0xe6e8ea
        : st === 'spent'
          ? 0x6a4a48
          : st === 'aura' || st === 'passive'
            ? 0x8a97a4
            : RIM;
  if (st === 'locked' || st === 'aura') {
    g.fillStyle = css(plateCol);
    g.fill();
    g.save();
    g.setLineDash(st === 'aura' ? [6, 3] : [4, 3]);
    g.strokeStyle = css(rim);
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  } else fillStroke(g, plateCol, rim, st === 'selected' ? 3 : 2);
  // a lift line along the top of a usable plate
  if (st === 'ready' || st === 'selected') {
    seg(
      g,
      [
        [10, 4.5],
        [w - 10, 4.5],
      ],
      1,
      0x3a4654,
    );
    for (const [x, y, dx, dy] of [
      [4, 4, 1, 1],
      [w - 4, 4, -1, 1],
      [4, h - 4, 1, -1],
      [w - 4, h - 4, -1, -1],
    ] as const) {
      g.beginPath();
      g.moveTo(x + dx * 7, y);
      g.lineTo(x, y);
      g.lineTo(x, y + dy * 7);
      g.strokeStyle = css(rim);
      g.lineWidth = st === 'selected' ? 2.4 : 1.6;
      g.stroke();
    }
  }
  if (st === 'passive') {
    poly(g, [
      [w - 4, h - 16],
      [w - 4, h - 4],
      [w - 16, h - 4],
    ]);
    g.fillStyle = css(0x8a97a4);
    g.fill();
  }
  if (st === 'cooldown') {
    const p = COOLDOWN_PLATE;
    circle(g, p.x + p.w / 2, p.y + p.h / 2, p.w / 2 - 1);
    fillStroke(g, 0x0a0e14, 0x8a97a4, 1.6);
    g.beginPath();
    g.arc(p.x + p.w / 2, p.y + p.h / 2, p.w / 2 + 1.5, -Math.PI / 2, Math.PI);
    g.strokeStyle = css(0x5cc8ff);
    g.lineWidth = 1.6;
    g.stroke();
  }
  if (st === 'spent') {
    g.save();
    chamfer(g, 3, 3, w - 6, h - 6, 7);
    g.clip();
    g.strokeStyle = css(0x6a4a48, 0.5);
    g.lineWidth = 1.2;
    for (let k = -h; k < w; k += 7) {
      g.beginPath();
      g.moveTo(k, h);
      g.lineTo(k + h, 0);
      g.stroke();
    }
    g.restore();
    disc(g, w - 12, h - 12, 7, 0x3a2a2a, 1);
    seg(
      g,
      [
        [w - 15.5, h - 15.5],
        [w - 8.5, h - 8.5],
      ],
      2,
      0xee6a5c,
    );
    seg(
      g,
      [
        [w - 8.5, h - 15.5],
        [w - 15.5, h - 8.5],
      ],
      2,
      0xee6a5c,
    );
  }
  if (st === 'locked') {
    rect(g, w - 18, h - 15, 12, 10, 0x6a7480, 1.5);
    g.beginPath();
    g.arc(w - 12, h - 15, 4, Math.PI, 0);
    line(g, 1.8, 0x9aa4ac);
  }
}

function paintRank(g: Ctx, id: string): void {
  const officer = id === 'lieutenant' || id === 'captain' || id === 'major';
  const metal = officer ? 0xe0b84a : K.steelLight;
  poly(g, [
    [6, 4],
    [34, 4],
    [36, 8],
    [36, 24],
    [20, 37],
    [4, 24],
    [4, 8],
  ]);
  fillStroke(g, SLATE, officer ? 0x8a6a2a : RIM, 1.6);
  const bar = (y: number, w = 20): void => rect(g, 20 - w / 2, y, w, 4.4, metal, 1);
  switch (id) {
    case 'recruit':
      bar(17, 14);
      break;
    case 'private':
      chevron(g, 20, 17, 18, 1, 3.6, metal);
      break;
    case 'corporal':
      chevron(g, 20, 13, 18, 1, 3.6, metal);
      chevron(g, 20, 21, 18, 1, 3.6, metal);
      break;
    case 'sergeant':
      for (const y of [10, 17, 24]) chevron(g, 20, y, 18, 1, 3, metal);
      g.beginPath();
      g.arc(20, 21, 11, Math.PI * 0.2, Math.PI * 0.8);
      line(g, 1.8, metal);
      break;
    case 'lieutenant':
      bar(16, 10);
      break;
    case 'captain':
      bar(12, 10);
      bar(20, 10);
      break;
    case 'major':
      star(g, 20, 17, 8, metal);
      g.beginPath();
      g.arc(20, 18, 12, Math.PI * 0.15, Math.PI * 0.85);
      line(g, 1.6, metal);
      break;
  }
}

function hexPlate(g: Ctx, cx: number, cy: number, r: number, col: number): void {
  hexPath(g, cx, cy, r, true);
  fillStroke(g, SLATE, col, 2.4);
  hexPath(g, cx, cy, r - 4, true);
  g.strokeStyle = css(col, 0.4);
  g.lineWidth = 1;
  g.stroke();
}

function inBox(g: Ctx, size: number, draw: () => void): void {
  g.save();
  g.scale(size / 48, size / 48);
  draw();
  g.restore();
}

/** Paints one key of the soldiers' contract at `s` px per nominal px; false for a key it does not own. */
export function paintSoldierKey(g: Ctx, s: number, key: string): boolean {
  if (!key.startsWith('soldier.')) return false;
  const p = key.split('.');
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  let ok = true;
  if (p[1] === 'ability') {
    const f = ABILITY_GLYPHS[p[2]!];
    if (f && getAbility(p[2]!)) f(g, abilityColor(p[2]!));
    else ok = false;
  } else if (p[1] === 'abilityFrame') paintAbilityFrame(g, p[2] as AbilityFrameState);
  else if (p[1] === 'rank') paintRank(g, p[2]!);
  else if (p[1] === 'branch') {
    const f = BRANCH_FIGURE[p[2]!];
    const cls = BRANCH_CLASS[p[2]!];
    if (!f || !cls) ok = false;
    else {
      hexPlate(g, 28, 28, 26, CLASS_COLOR[cls]);
      g.translate(4, 4);
      f(g, CLASS_COLOR[cls]);
    }
  } else if (p[1] === 'class') {
    const cls = p[2] as ClassId;
    const f = CLASS_FIGURE[cls];
    if (!f) ok = false;
    else {
      circle(g, 20, 20, 18.5);
      fillStroke(g, SLATE, CLASS_COLOR[cls], 2);
      inBox(g, 40, () => f(g, CLASS_COLOR[cls]));
    }
  } else if (p[1] === 'gear') ok = paintGearFigure(g, p[2]!, Number(p[3]));
  else if (p[1] === 'gearSlot') {
    const f = SLOT_FIGURE[p[2] as GearKind];
    if (!f) ok = false;
    else {
      chamfer(g, 2, 2, 44, 44, 6);
      g.save();
      g.setLineDash([4, 3]);
      g.strokeStyle = css(RIM);
      g.lineWidth = 1.6;
      g.stroke();
      g.restore();
      g.globalAlpha = 0.55;
      f(g);
      g.globalAlpha = 1;
    }
  } else if (p[1] === 'mark') {
    const m = Number(p[2]);
    if (m < 1 || m > 3) ok = false;
    else markPips(g, m, 2, 2);
  } else ok = false;
  g.restore();
  return ok;
}

export { COMMAND_COLOR };
