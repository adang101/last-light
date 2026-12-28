/**
 * P3: research art in pixel art (the contract is src/game/research/art.ts; keys stay): one 16 x 16 glyph per node
 * in its tree's colour (Precursor nodes add Aegis pearl and teal), the four trees' emblems (24 x 24 on a chamfered
 * plate) and marks (16 x 16, the figure alone), and the trust badges. Numbered marks carry pips, so no two nodes share
 * a glyph and none is told by colour alone. DOM-free.
 */
import { PixelBuffer } from '../buffer';
import { ALERT, GOLD, GREEN, ORANGE, ROCK, VISOR, type Ramp } from '../palette';
import { Sketch, ink, type Rows } from './ink';
import { PLATE, SYM, WEAPON, pipRows } from './parts';

export const TREE_RAMP: Readonly<Record<string, Ramp>> = {
  doctrine: GOLD,
  life: GREEN,
  precursor: ORANGE,
  signals: VISOR,
};

type Draw = (sk: Sketch) => void;
const at =
  (rows: Rows, x: number, y: number, flip = false): Draw =>
  (sk) =>
    void sk.put(rows, x, y, flip);
const mid =
  (rows: Rows, dx = 0, dy = 0): Draw =>
  (sk) =>
    void sk.centre(rows, dx, dy);
const all =
  (...ds: Draw[]): Draw =>
  (sk) =>
    ds.forEach((d) => d(sk));
const pips = (n: number): Draw => at(pipRows(n, 'A'), 1, 12);
const up = (x: number, y: number): Draw => at(SYM.arrowUp!, x, y);

// --- research-only parts ---------------------------------------------------------------------------------------
const P: Readonly<Record<string, Rows>> = {
  person: ['.ww.', '.ww.', 'wwww', 'wwww', '.ww.', '.ww.'],
  child: ['.w.', 'www', '.w.', 'w.w'],
  helmet: ['.ssss.', 'ssssss', 'ssccss', 'ss..ss'],
  pod: ['..ss..', '.ssss.', 'ssaass', 'ssssss', 'ssssss', '.ssss.', '.g..g.', 'f.mm.f', '..ff..'],
  sprout: ['l...l', 'll.ll', '.lll.', '..l..', '..l..'],
  tray: ['dddddddddd', '.gggggggg.'],
  tent: [
    '....aa....',
    '...awwa...',
    '..awwwwa..',
    '.awwaawwa.',
    'awwaaaawwa',
    'awwwaawwwa',
    'wwwwwwwwww',
  ],
  mug: [
    '.w.w.w..',
    '........',
    'wwwwww..',
    'wwwwwwww',
    'wwwwww.w',
    'wwwwwwww',
    'wwwwww..',
    '.wwww...',
  ],
  house: [
    '....s....',
    '...sss...',
    '..sssss..',
    '.sssssss.',
    'sssssssss',
    '.sww.sss.',
    '.sww.s.s.',
    '.sssss.s.',
  ],
  battlement: [
    's.s.s.s.s.s.',
    'ssssssssssss',
    'ss.sss.sss.s',
    'ssssssssssss',
    'sss.sss.ssss',
    'ssssssssssss',
  ],
  road: [
    '.....ss.....',
    '.....aa.....',
    '....s..s....',
    '....s.as....',
    '...s....s...',
    '...s..a.s...',
    '..s......s..',
    '..s...a..s..',
    '.s........s.',
    's.....a....s',
  ],
  ground: ['dddd.ddddddd', 'ddd.d.dddddd', 'dddddd.ddd.d'],
  helix: [
    'a....w',
    '.a..w.',
    '..aw..',
    '..wa..',
    '.w..a.',
    'w....a',
    'w....a',
    '.w..a.',
    '..wa..',
    '..aw..',
    '.a..w.',
    'a....w',
  ],
  magnifier: ['.wwww.', 'w....w', 'w....w', 'w....w', 'w....w', '.wwwws', '.....ss', '......ss'],
  leaf: ['....ll', '..llll', '.lllll', 'llllll', 'llll..', 'l.....'],
  ship: ['....sss.......', 'gsssssssssss..', 'gsssscccccsssa', 'gsssssssssssss', '....ssssss....'],
  shuttle: ['...sss....', '.ssssssss.', 'ssscssssss', 'ssssssssss', '.g......g.'],
  crystal: ['..pp..', '.pppp.', 'ppttpp', 'pptppp', '.pppp.', '..pp..'],
  ingot: ['..pppppp', '.pppppp.', 'pppppppp', 'ptttttpp', 'pppppp..'],
  aegisDrone: ['...pp...', '.pppppp.', 'ppptTppp', 'pppttppp', '.pppppp.', 'p..pp..p'],
  pylon: [
    '...TT...',
    '...pp...',
    '..pppp..',
    '..pttp..',
    '..pppp..',
    '.pppppp.',
    '.pptppp.',
    'pppppppp',
  ],
  arch: [
    '..pppppp..',
    '.pp....pp.',
    'pp......pp',
    'p...tt...p',
    'p..tTTt..p',
    'p..tTTt..p',
    'p...tt...p',
    'pp......pp',
  ],
  battery: ['.gg.', 'ssss', 'saas', 'ssss', 'saas', 'ssss', 'saas', 'ssss'],
  dish: [
    'ss......',
    'sss.....',
    '.sss..a.',
    '..sssa..',
    '...ssss.',
    '....ss..',
    '...gggg.',
    '..gggggg',
  ],
  planet: [
    '...zzzz...',
    '.zzzzzzzz.',
    'zzzzzzzzzz',
    'zzzzzzzzzz',
    'zzzzzzzzzz',
    '.zzzzzzzz.',
    '...zzzz...',
  ],
  reactor: [
    '.ssssss.',
    'ssssssss',
    'saaaaaas',
    'saAAAAas',
    'saaaaaas',
    'saAAAAas',
    'saaaaaas',
    'ssssssss',
    '.gggggg.',
  ],
  waves: ['..aa..', '.a..a.', 'a....a'],
  bars: ['wwwwwwww', '........', 'wwwwwwww'],
};

// --- the 51 nodes ---------------------------------------------------------------------------------------------
export const NODE_DRAW: Readonly<Record<string, Draw>> = {
  // Doctrine
  fireteam_doctrine: all(
    at(P.helmet!, 5, 1),
    at(P.helmet!, 1, 7),
    at(P.helmet!, 9, 7),
    at(SYM.chevronUp!, 6, 12),
  ),
  ballistics_i: all(mid(WEAPON.cr7!, 0, -2), pips(1)),
  body_armor_i: all(mid(PLATE.medium!, 1, -2), pips(1)),
  combat_medicine: all(
    at(
      SYM.medkit!.map((r) => r.replace(/a/g, 'e')),
      1,
      4,
    ),
    up(10, 1),
  ),
  ballistics_ii: all(mid(WEAPON.br9!, 0, -2), pips(2)),
  body_armor_ii: all(mid(PLATE.heavy!, 1, -2), pips(2)),
  officer_school: all(mid(SYM.starBig!, 0, -3), at(P.bars!, 4, 11)),
  oast_program: all(
    at(P.pod!, 5, 0),
    (sk) => void sk.rect(1, 2, 1, 5, 'w').rect(13, 1, 1, 4, 'w').rect(2, 11, 3, 1, 'w'),
  ),
  shock_doctrine: all(
    at(SYM.bolt!, 6, 0),
    at(SYM.chevronRight!, 1, 6),
    at(SYM.chevronRight!, 1, 0),
  ),
  attrition_doctrine: all(
    at(
      SYM.shield!.map((r) => r.replace(/a/g, 'w')),
      4,
      0,
    ),
    at(P.battlement!, 2, 9),
  ),
  combined_arms: all(at(WEAPON.cr7!, 0, 1), at(SYM.rocket!, 7, 6), at(SYM.plus!, 1, 10)),
  powered_armor: all(at(P.helmet!, 5, 0), mid(PLATE.heavy!, 1, 2)),
  hot_drop: all(at(P.pod!, 1, 0), at(SYM.burst!, 7, 7)),
  // Life Sciences
  hydroponics_ii: all(at(P.sprout!, 2, 3), at(P.sprout!, 7, 3), at(P.tray!, 1, 8), pips(2)),
  field_hospital: mid(
    P.tent!.map((r) => r.replace(/a/g, 'a')),
    0,
    1,
  ),
  deck_restoration: all(
    at(P.battlement!.slice(1), 1, 8),
    at(P.leaf!, 8, 1),
    at(SYM.wrench!.slice(3), 0, 0),
  ),
  morale_programs: all(at(P.mug!, 1, 6), at(SYM.star!, 9, 1)),
  settler_charter: all(at(P.house!, 1, 6), at(SYM.flag!, 9, 1)),
  family_units: all(
    at(P.person!, 1, 4),
    at(P.person!, 6, 3),
    at(P.child!, 11, 7),
    (sk) => void sk.rect(1, 12, 14, 1, 'a'),
  ),
  fortress_settlements: all(at(P.battlement!, 2, 6), at(SYM.shield!, 4, 0)),
  open_frontier: all(mid(P.road!, 0, 2), (sk) => void sk.rect(0, 3, 16, 1, 'd')),
  ash_restoration: all(
    at(P.sprout!, 6, 3),
    at(P.ground!, 2, 9),
    (sk) => void sk.rect(1, 13, 14, 1, 'z'),
  ),
  eden_biome_study: all(at(P.leaf!, 1, 1), at(P.magnifier!, 6, 5)),
  gene_bank: mid(P.helix!),
  mass_landing: all(
    at(P.shuttle!, 3, 0),
    at(P.person!, 1, 8),
    at(P.person!, 6, 9),
    at(P.person!, 11, 8),
  ),
  // Precursor Engineering
  shield_theory: all(
    mid(
      SYM.hexSolid!.map((r) => r.replace(/a/g, 't')),
      0,
      0,
    ),
    mid(
      SYM.hex!.map((r) => r.replace(/a/g, 'p')),
      0,
      0,
    ),
    at(SYM.star!, 10, 10),
  ),
  arc_caster: all(
    at(WEAPON.smg12!, 0, 8),
    (sk) => void sk.line(10, 8, 12, 5, 'T').line(12, 5, 10, 3, 'T').line(10, 3, 14, 0, 'T'),
  ),
  pulse_sensors: all(
    (sk) => {
      sk.ring(7.5, 7.5, 6.5, 'a', (a) => Math.abs(Math.sin(a * 2)) < 0.3);
      sk.ring(7.5, 7.5, 4, 't');
    },
    mid(['pp', 'pp']),
  ),
  node_hacking: all(at(P.crystal!, 1, 1), at(SYM.chip!, 6, 7)),
  precursor_alloys: all(at(P.ingot!, 1, 7), at(P.ingot!, 4, 3), up(11, 0)),
  beam_lance: all(
    at(['pppppp', 'ptttpp', 'pppppp', '.gg...'], 0, 6),
    (sk) => void sk.rect(6, 7, 9, 1, 'T').rect(6, 6, 9, 1, 't'),
  ),
  grav_tools: all(at(SYM.wrench!, 2, 2), (sk) => {
    sk.ring(7.5, 13, 3, 't');
    sk.rect(5, 15, 6, 1, '.');
  }),
  drone_hijack: all(
    at(P.aegisDrone!, 0, 0),
    (sk) => void sk.line(5, 7, 8, 10, 'a'),
    at(
      SYM.chip!.slice(1, 7).map((r) => r.slice(1, 8)),
      8,
      9,
    ),
  ),
  drone_purge: all(
    at(P.aegisDrone!, 4, 3),
    (sk) => void sk.line(1, 1, 14, 14, 'a').line(2, 1, 14, 13, 'a'),
  ),
  uplink_override: all(at(P.pylon!, 2, 6), at(SYM.signal!, 9, 0), at(SYM.chevronDown!, 9, 9)),
  shield_harness: all(
    (sk) => void sk.centre(SYM.hex!.map((r) => r.replace(/a/g, 't'))),
    mid(P.person!),
  ),
  spark_program: all(
    mid(SYM.hexSolid!.map((r) => r.replace(/a/g, 'p'))),
    mid(['.tt.', 'tTTt', 'tTTt', '.tt.']),
    (sk) => {
      for (const [x, y] of [
        [1, 1],
        [14, 1],
        [1, 14],
        [14, 14],
        [7, 0],
        [0, 7],
      ] as const)
        sk.set(x, y, 'A');
    },
  ),
  precursor_studies: mid(P.arch!),
  // a Kindling under the crane, half her plates still off
  kindling_refit: at(
    [
      'aaaaaaaaaaaaaa',
      '....g.....g...',
      '....g.....g...',
      '..ss......a...',
      '.sssssssssss..',
      'gsssssssssssss',
      'gssss.........',
      'gsa.assssssss.',
      'gsaaasssssss..',
      '..ssss.ggggggg',
      '...a.....a....',
      '..aaa...aaa...',
    ],
    1,
    2,
  ),
  // Signals and Starcraft
  emission_discipline: all(
    at(P.ship!, 1, 8),
    at(P.waves!, 5, 1),
    (sk) => void sk.rect(3, 4, 10, 1, 'w'),
  ),
  damage_control: all(at(P.ship!, 1, 1), at(SYM.wrench!, 4, 4)),
  shield_capacitors: all(
    at(P.battery!, 1, 4),
    at(P.battery!, 6, 4),
    at(SYM.hex!.slice(0, 5), 6, -1),
    (sk) => void sk.rect(11, 6, 3, 6, 'a'),
  ),
  sensor_suite: mid(P.dish!),
  stealth_plating: all(
    at(
      P.ship!.map((r) => r.replace(/[sgc]/g, (c) => (c === 'c' ? 'a' : 'k'))),
      1,
      5,
    ),
    (sk) => {
      for (let x = 1; x < 15; x += 3) sk.set(x, 3, 'a').set(x + 1, 13, 'a');
    },
  ),
  point_defense_ii: all(
    at(SYM.turret!, 1, 6),
    (sk) => void sk.line(9, 6, 13, 1, 'A'),
    at(SYM.star!, 10, 0),
    pips(2),
  ),
  rail_capacitors: all(
    at(['ssssssssssss', 'sgagagagagss', 'ssssssssssss'], 1, 6),
    (sk) => void sk.rect(13, 7, 2, 1, 'A'),
  ),
  strike_doctrine: all(
    at(P.shuttle!, 0, 0),
    at(SYM.reticle!, 7, 7),
    (sk) => void sk.line(5, 5, 9, 9, 'A'),
  ),
  gunship_refit: all(
    at(P.shuttle!, 3, 4),
    at(['ss', 'gg', 'g.'], 1, 8),
    at(['ggg', '.g.'], 10, 9),
    up(11, 0),
  ),
  ghost_refit: all(
    at(
      P.shuttle!.map((r) => r.replace(/[sgc]/g, 'z')),
      3,
      1,
    ),
    at(SYM.eye!, 3, 9),
  ),
  dampener_pylons_ii: all(
    at(
      P.pylon!.map((r) => r.replace(/p/g, 's').replace(/[tT]/g, 'a')),
      4,
      2,
    ),
    (sk) => sk.ring(7.5, 5, 6, 'a', (a) => a > 0.3 && a < 2.8),
    pips(2),
  ),
  long_orbit: all(
    at(P.planet!, 3, 5),
    (sk) => void sk.ring(7.5, 8, 7, 'a', (a) => a > 0.2 && a < 2.9),
    at(['ss', 'ss'], 12, 2),
  ),
  reactor_overhaul: all(at(P.reactor!, 1, 3), up(10, 1)),
};

export function nodeIcon(id: string, tree: string): PixelBuffer {
  const sk = new Sketch(16, 16);
  (NODE_DRAW[id] ?? mid(SYM.star!))(sk);
  return ink(sk, { accent: TREE_RAMP[tree] ?? GOLD });
}

// --- emblems and marks ---------------------------------------------------------------------------------------
/** Each tree's figure, 14 x 14 at most: the mark, and the emblem's centre. */
const TREE_FIGURE: Readonly<Record<string, Draw>> = {
  doctrine: all(
    at(
      SYM.shield!.map((r) => r.replace(/a/g, 'w').replace(/w/g, 's')),
      3,
      2,
    ),
    at(SYM.chevronUp!, 5, 5),
    at(SYM.chevronUp!, 5, 8),
    at(['.A.', 'AAA', '.A.'], 6, 0),
  ),
  life: all(
    (sk) => void sk.ring(7.5, 7.5, 6, 'a', (a) => a < -1.0 && a > -2.2),
    mid(
      ['.l...l.', 'll.l.ll', '.lllll.', '...l...', '..www..', '.wwwww.', '.wwwww.', '..www..'],
      0,
      0,
    ),
  ),
  precursor: all((sk) => {
    sk.ring(7.5, 7.5, 6.5, 'a', (a) => Math.abs(Math.sin(a * 3)) < 0.35);
  }, mid(P.crystal!)),
  signals: all(
    at(P.ship!, 1, 8),
    at(
      SYM.signal!.map((r) => r.slice(0)),
      5,
      1,
    ),
    at(P.waves!, 1, 2),
  ),
};

export function treeMark(tree: string): PixelBuffer {
  const sk = new Sketch(16, 16);
  TREE_FIGURE[tree]?.(sk);
  return ink(sk, { accent: TREE_RAMP[tree] ?? GOLD });
}

/** The emblem: the tree's figure on a dark chamfered plate with a double rim in the tree colour, 24 x 24. */
export function treeEmblem(tree: string): PixelBuffer {
  const ramp = TREE_RAMP[tree] ?? GOLD;
  const b = new PixelBuffer(24, 24);
  const rim = ramp[ramp.length - 2] as number;
  const inner = ramp[1] as number;
  const plate = ROCK[0] as number;
  const plate2 = ROCK[1] as number;
  const ch = (x: number, y: number, k: number) => Math.min(x, 23 - x) + Math.min(y, 23 - y) >= k;
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      if (!ch(x, y, 4)) continue;
      const edge = !ch(x, y, 5) || x === 0 || y === 0 || x === 23 || y === 23;
      const inEdge = !ch(x, y, 7) || x === 2 || y === 2 || x === 21 || y === 21;
      b.set(x, y, edge ? rim : inEdge ? inner : (x + y) % 2 === 0 && y > 12 ? plate : plate2);
    }
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) if (b.get(x, y) === plate) b.set(x, y, plate2);
  b.blit(treeMark(tree), 4, 4);
  return b;
}

// --- trust badges ---------------------------------------------------------------------------------------------
export function trustBadge(badge: string): PixelBuffer {
  const sk = new Sketch(16, 16);
  const ramp = badge === 'low' ? ALERT : badge === 'high' ? GREEN : ROCK;
  sk.disc(7.5, 7.5, 7, 'a');
  sk.disc(7.5, 7.5, 5.5, 'k');
  if (badge === 'low')
    sk.put(
      SYM.chevronDown!.map((r) => r.replace(/a/g, 'A')),
      5,
      3,
    ).put(
      SYM.chevronDown!.map((r) => r.replace(/a/g, 'A')),
      5,
      7,
    );
  if (badge === 'normal') sk.rect(4, 7, 8, 2, 'W');
  if (badge === 'high')
    sk.put(
      SYM.chevronUp!.map((r) => r.replace(/a/g, 'A')),
      5,
      6,
    )
      .put(
        SYM.chevronUp!.map((r) => r.replace(/a/g, 'A')),
        5,
        9,
      )
      .put(['.Y.', 'YYY', '.Y.'], 6, 2);
  if (badge === 'silent') {
    sk.put(['.wwww.', 'w....w', 'w....w', 'ww..ww', 'ww..ww'], 5, 4);
    sk.line(3, 12, 12, 3, 'R');
  }
  return ink(sk, { accent: ramp });
}
