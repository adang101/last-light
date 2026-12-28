/**
 * P3: the soldiers' icons in pixel art (the contract is src/game/soldiers/art.ts; keys stay as they are): one 16 x 16
 * glyph per ability in its class colour, class marks, rank insignia, branch badges, gear (weapons and armour in three
 * marks), empty gear slots and mark pips. Ability kinds read without colour: an aura has corner brackets, a passive
 * a notch in its lower right corner. Shown at whole-number scales (48 px is 3x, 32 px 2x). DOM-free.
 */
import { PixelBuffer } from '../buffer';
import { ACCENT, AMBER, GOLD, GREEN, HULL, ORANGE, RED, SUIT, VISOR, type Ramp } from '../palette';
import { Sketch, ink, type Rows } from './ink';
import { PLATE, SYM, WEAPON, pipRows } from './parts';

export const ICON_PX = 16;

/** Each class's accent ramp (the UI's class colours in palette ramps; the Scout steel blue, command amber). */
export const CLASS_RAMP: Readonly<Record<string, Ramp>> = {
  rifleman: GOLD,
  marksman: VISOR,
  heavy: RED,
  engineer: ORANGE,
  medic: GREEN,
  scout: ACCENT,
  command: AMBER,
};

type Draw = (sk: Sketch) => void;
const S = () => new Sketch(ICON_PX, ICON_PX);

/** Stamp a part at (x, y) of the 16 x 16 icon (the figure area is 1..14). */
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
/** Tracer dashes: n short horizontal lines from (x, y), 2 rows apart. */
const tracers =
  (x: number, y: number, n: number, len = 3): Draw =>
  (sk) => {
    for (let i = 0; i < n; i++) sk.rect(x + (i % 2), y + i * 2, len, 1, 'A');
  };

// --- abilities --------------------------------------------------------------------------------------------------
export const ABILITY_DRAW: Readonly<Record<string, Draw>> = {
  // Rifleman
  suppress: all(at(WEAPON.smg12!, 1, 3), tracers(11, 2, 3), at(SYM.chevronDown!, 5, 10)),
  run_and_gun: all(at(SYM.chevronRight!, 1, 1), at(SYM.chevronRight!, 4, 1), at(WEAPON.cr7!, 1, 9)),
  hail_of_bullets: all(
    (sk) => {
      for (const [x, y] of [
        [1, 2],
        [1, 6],
        [1, 10],
      ] as const)
        sk.rect(x, y, 3, 2, 'w').rect(x + 3, y, 1, 2, 'A');
    },
    at(SYM.reticle!, 7, 4),
  ),
  steady: mid(SYM.reticleBig!),
  covering_advance: all(at(SYM.shield!, 1, 3), at(SYM.arrowRight!, 9, 6)),
  breacher_drill: all(at(WEAPON.sg4!, 0, 8), at(SYM.burst!, 7, 1)),
  // Marksman
  steady_aim: all(at(SYM.reticleBig!, 2, 2), (sk) => void sk.rect(6, 0, 4, 1, 'w')),
  deadeye: all(
    at(SYM.reticle!, 1, 1),
    at(SYM.burst!, 7, 7),
    (sk) => void sk.line(8, 8, 12, 12, 'w'),
  ),
  spotters_eye: all(
    at(SYM.eye!, 0, 1),
    at(SYM.reticle!, 6, 7),
    (sk) => void sk.set(4, 9, 'a').set(3, 11, 'a'),
  ),
  spotter: mid(SYM.eye!, 0, 0),
  kill_zone: all(
    (sk) => {
      for (let i = 0; i < 8; i++) sk.set(2 + i, 12 - Math.floor(i * 1.3), 'a').set(2 + i, 12, 'a');
      sk.line(9, 3, 9, 12, 'a');
      for (const x of [4, 6, 8]) sk.set(x, 11, 'W');
    },
    at(SYM.reticle!, 7, 1),
  ),
  reaper_rush: all(at(SYM.scythe!, 2, 2), at(SYM.arrowUp!, 9, 7)),
  // Heavy
  suppressing_cone: all((sk) => {
    sk.line(2, 8, 13, 2, 'a').line(2, 8, 13, 8, 'a').line(2, 8, 13, 14, 'a');
    sk.rect(1, 7, 3, 3, 's');
  }),
  shredder: all(
    at(PLATE.medium!, 1, 2),
    (sk) => void sk.line(3, 2, 10, 11, '#').line(4, 2, 11, 11, '.'),
    at(SYM.burst!, 8, 0),
  ),
  hold_the_line: all(at(SYM.shield!, 3, 0), (sk) => void sk.rect(1, 11, 14, 2, 'a')),
  anchor: mid(SYM.anchor!),
  shield_dome: all(mid(SYM.dome!, 0, 1)),
  hammer_drill: all(at(SYM.rocket!, 4, 0), at(SYM.plus!, 1, 10)),
  // Engineer
  hack: mid(SYM.chip!),
  field_turret: all(
    at(SYM.turret!, 2, 5),
    (sk) => void sk.rect(1, 1, 5, 1, 'a').rect(3, 0, 1, 3, 'a'),
  ),
  repair_cover: all(at(SYM.wall!, 1, 8), at(SYM.wrench!, 4, 0)),
  tinker: mid(SYM.cog!),
  fabricate_turrets: all(at(SYM.turret!, 0, 0), at(SYM.turret!, 4, 7)),
  shield_break: all(
    at(SYM.hex!, 1, 3),
    (sk) => void sk.line(3, 4, 8, 9, 'a').line(5, 9, 9, 6, 'a'),
    at(SYM.bolt!, 9, 0),
  ),
  // Medic
  field_triage: all(at(SYM.medkit!, 0, 5), at(SYM.plus!, 10, 1)),
  remote_revive: all(at(SYM.cross!, 1, 7), at(SYM.signal!, 8, 1)),
  steady_hands: all(at(SYM.medkit!, 0, 1), at(SYM.medkit!, 5, 7)),
  field_care: mid(SYM.cross!),
  field_surgeon: all(at(SYM.heartbeat!, 3, 8), at(SYM.cross!, 1, 0)),
  stim: all(at(SYM.syringe!, 0, 4), at(SYM.arrowUp!, 10, 1)),
  // Scout
  scan: mid(SYM.radar!),
  shadowstep: all(
    at(SYM.boot!, 6, 6),
    (sk) => void sk.rect(1, 7, 3, 1, 'a').rect(2, 9, 3, 1, 'a').rect(1, 11, 3, 1, 'a'),
  ),
  flanker: all(
    (sk) => void sk.rect(6, 2, 3, 10, 's'),
    (sk) =>
      void sk
        .line(2, 12, 2, 5, 'a')
        .line(2, 4, 4, 1, 'a')
        .rect(5, 1, 6, 1, 'a')
        .line(11, 1, 13, 3, 'a'),
    at(SYM.chevronDown!, 10, 5),
  ),
  pathfinding: mid(SYM.compass!),
  forward_recon: all(at(SYM.map!, 1, 5), at(SYM.pin!, 9, 1)),
  ghost_strike: all(at(SYM.hood!, 0, 0), at(SYM.knife!, 5, 5)),
  // Command
  rally: all(at(SYM.flag!, 3, 1), at(SYM.chevronUp!, 9, 10)),
  coordinated_fire: all(
    at(SYM.reticle!, 7, 4),
    (sk) => void sk.line(1, 2, 5, 5, 'a').line(1, 13, 5, 10, 'a').rect(0, 7, 5, 2, 'a'),
  ),
  fall_back: all(at(SYM.uturn!, 2, 2), (sk) => void sk.rect(1, 12, 14, 1, 's')),
};

/** Corner brackets (an aura) or a notch (a passive), drawn over the inked glyph. */
function kindMark(b: PixelBuffer, kind: 'active' | 'passive' | 'aura', ramp: Ramp): void {
  const c = ramp[ramp.length - 2] as number;
  if (kind === 'aura')
    for (const [x, y, sx, sy] of [
      [0, 0, 1, 1],
      [15, 0, -1, 1],
      [0, 15, 1, -1],
      [15, 15, -1, -1],
    ] as const) {
      b.set(x, y, c);
      b.set(x + sx, y, c);
      b.set(x, y + sy, c);
    }
  if (kind === 'passive') {
    b.set(15, 13, c);
    b.set(14, 14, c);
    b.set(15, 14, c);
    b.set(13, 15, c);
    b.set(14, 15, c);
    b.set(15, 15, c);
  }
}

export function abilityIcon(
  id: string,
  cls: string,
  kind: 'active' | 'passive' | 'aura',
): PixelBuffer {
  const ramp = CLASS_RAMP[cls] ?? AMBER;
  const sk = S();
  (ABILITY_DRAW[id] ?? mid(SYM.star!))(sk);
  const b = ink(sk, { accent: ramp });
  kindMark(b, kind, ramp);
  return b;
}

// --- classes, branches, ranks -------------------------------------------------------------------------------------
/** A badge: a disc (class) or a hex (branch) plate in the class colour, the figure inside. */
function badge(shape: 'disc' | 'hex', ramp: Ramp, figure: Draw): PixelBuffer {
  const sk = S();
  if (shape === 'disc') {
    sk.disc(7.5, 7.5, 7, 'a');
    sk.disc(7.5, 7.5, 5.6, 'k');
  } else {
    sk.put(
      [
        '....aaaaaa....',
        '...akkkkkka...',
        '..akkkkkkkka..',
        '.akkkkkkkkkka.',
        'akkkkkkkkkkkka',
        'akkkkkkkkkkkka',
        'akkkkkkkkkkkka',
        'akkkkkkkkkkkka',
        'akkkkkkkkkkkka',
        'akkkkkkkkkkkka',
        '.akkkkkkkkkka.',
        '..akkkkkkkka..',
        '...akkkkkka...',
        '....aaaaaa....',
      ],
      1,
      1,
    );
  }
  figure(sk);
  return ink(sk, { accent: ramp });
}

/** The class figure, 8 to 10 px, centred in a badge. */
const CLASS_FIGURE: Readonly<Record<string, Draw>> = {
  rifleman: mid(['ww.......', 'wwwwwwwww', 'w..ww....', '...w.....']),
  marksman: mid(
    ['..ww..', '.w..w.', 'w.ww.w', 'w.ww.w', '.w..w.', '..ww..'].map((r) => r.replace(/w/g, 'W')),
  ),
  heavy: mid(['.wwwww...', 'wwwwwwwww', 'w.www.ww.', '..ww.....']),
  engineer: mid(
    ['....ww', '...ww.', '..ww..', '.ww...', 'ww....', 'w.....'].map((r, i) =>
      i === 0 ? 'w..ww.' : r,
    ),
  ),
  medic: mid(['..WW..', '..WW..', 'WWWWWW', 'WWWWWW', '..WW..', '..WW..']),
  scout: mid(['W.....W', 'WW...WW', '.WW.WW.', '..WWW..', '...W...']),
};

export function classMark(cls: string): PixelBuffer {
  return badge('disc', CLASS_RAMP[cls] ?? GOLD, CLASS_FIGURE[cls] ?? mid(SYM.star!));
}

const BRANCH_FIGURE: Readonly<Record<string, Draw>> = {
  fireteam_lead: mid(['..W..', '.....', 'W...W', '.....', '..A..', '.AAA.', 'AAAAA']),
  breacher: mid(SYM.burst!.map((r) => r.replace(/a/g, 'W'))),
  warden: mid(['..WWW..', '.W.A.W.', 'W.AAA.W', '.W.A.W.', '..WWW..']),
  reaper: mid(['.WWWW..', 'W....W.', '....W..', '...W...', '..W....', '.W.....']),
  bastion: mid(['..WWW..', '.W.W.W.', 'W.W.W.W', 'WWWWWWW']),
  demolisher: mid(['...A...', '..AWA..', '.AWWWA.', 'AWWWWWA', '..W.W..']),
  fabricator: mid(['.W..W.', 'WWWWWW', 'W.AA.W', 'W.AA.W', 'WWWWWW', '.W..W.']),
  saboteur: mid(['W.W.WA', 'WWWWA.', 'W..AW.', 'W.A.WW', 'WWWWWW', 'W.W.W.']),
  field_surgeon: mid(['.WW....', 'WWWW...', '.WW..A.', 'AAA.A.A', '....A..']),
  combat_chemist: mid(['..WW..', '..WW..', '.W..W.', 'WAAAAW', 'WAAAAW', '.WWWW.']),
  pathfinder: mid(['...W...', '..WAW..', '.W.A.W.', 'W..A..W', '.W.W.W.', '..WWW..']),
  ghost: mid(['.WWWW.', 'W....W', 'W.AA.W', 'W....W', 'WW..WW', 'W.WW.W']),
};

export function branchBadge(id: string, cls: string): PixelBuffer {
  return badge('hex', CLASS_RAMP[cls] ?? GOLD, BRANCH_FIGURE[id] ?? mid(SYM.star!));
}

/** Rank insignia: a dark chamfered shield; steel marks for the enlisted, gold for officers; counts and shapes differ. */
export function rankInsignia(id: string): PixelBuffer {
  const sk = S();
  sk.put(
    [
      'kkkkkkkkkkkk',
      'kkkkkkkkkkkk',
      'kkkkkkkkkkkk',
      'kkkkkkkkkkkk',
      'kkkkkkkkkkkk',
      'kkkkkkkkkkkk',
      'kkkkkkkkkkkk',
      'kkkkkkkkkkkk',
      '.kkkkkkkkkk.',
      '..kkkkkkkk..',
      '...kkkkkk...',
      '....kkkk....',
    ],
    2,
    2,
  );
  const chev = (y: number, ch: string) => {
    for (let i = 0; i < 4; i++) {
      sk.set(4 + i, y + i, ch).set(11 - i, y + i, ch);
      sk.set(4 + i, y + i + 1, ch).set(11 - i, y + i + 1, ch);
    }
  };
  switch (id) {
    case 'recruit':
      sk.rect(5, 6, 6, 2, 's');
      break;
    case 'private':
      chev(4, 's');
      break;
    case 'corporal':
      chev(3, 's');
      chev(7, 's');
      break;
    case 'sergeant':
      chev(2, 's');
      chev(5, 's');
      chev(8, 's');
      break;
    case 'lieutenant':
      sk.rect(5, 6, 6, 3, 'y');
      break;
    case 'captain':
      sk.rect(5, 4, 6, 2, 'y').rect(5, 8, 6, 2, 'y');
      break;
    case 'major':
      sk.put(
        SYM.starBig!.map((r) => r.replace(/a/g, 'y')),
        4,
        3,
      );
      sk.set(3, 9, 'y').set(4, 11, 'y').set(12, 9, 'y').set(11, 11, 'y');
      break;
    default:
      sk.rect(5, 6, 6, 2, 'w');
  }
  return ink(sk, {});
}

// --- gear ---------------------------------------------------------------------------------------------------------
/** Gadgets, utility, attachments and support: one figure each. */
export const GEAR_DRAW: Readonly<Record<string, Draw>> = {
  frag_grenade: mid(SYM.grenade!.map((r) => r.replace(/a/g, 'h'))),
  emp_grenade: all(
    mid(
      SYM.grenade!.map((r) => r.replace(/a/g, 'c')),
      -2,
    ),
    at(SYM.bolt!, 10, 1),
  ),
  smoke_grenade: all(
    at(['.ss.', 'wwww', 'wkkw', 'wwww', 'wkkw', 'wwww', 'wwww', '.ww.'], 2, 6),
    (sk) => {
      sk.disc(9, 5, 2.4, 'z').disc(12, 3, 1.8, 'z').disc(11, 8, 1.6, 'z');
    },
  ),
  flashbang: all(
    at(['.ss.', 'wwww', 'wyyw', 'wwww', 'wwww', '.ww.'], 2, 7),
    at(
      SYM.burst!.map((r) => r.replace(/a/g, 'Y')),
      7,
      1,
    ),
  ),
  medkit: mid(SYM.medkit!.map((r) => r.replace(/a/g, 'e'))),
  combat_stim: mid(SYM.syringe!.map((r) => r.replace(/a/g, 'o'))),
  drop_wall: all(
    at(SYM.arrowUp!.map((r) => r.replace(/a/g, 'c')).reverse(), 5, 0),
    (sk) => void sk.rect(1, 9, 14, 4, 's').rect(1, 13, 14, 1, 'g'),
  ),
  shield_dome: mid(SYM.dome!.map((r) => r.replace(/a/g, 't'))),
  grapple_line: all(
    (sk) => void sk.line(3, 12, 11, 3, 'w'),
    at(['.g.g.', 'gg.gg', '.ggg.', '..g..'], 9, 0),
    at(['ss', 'ss', 'gg'], 1, 11),
  ),
  pulse_sensor: all(
    at(['.ss.', 'ssss', 'scss', 'ssss', '.gg.', '.gg.', 'gggg'], 2, 7),
    at(
      SYM.signal!.map((r) => r.replace(/a/g, 'c')),
      8,
      1,
    ),
  ),
  repulsor: all(
    mid(['..ssss..', '.ssccss.', 'sscCCcss', 'sscCCcss', '.ssccss.', '..ssss..']),
    (sk) => {
      sk.set(1, 7, 'c').set(14, 8, 'c').set(7, 1, 'c').set(8, 14, 'c');
    },
  ),
  thruster_pack: all(
    at(['.ssssss.', 'ssggggss', 'ss.ss.ss', 'ssssssss', 'ss.ss.ss', '.g.gg.g.'], 4, 1),
    at(['f..f', 'm..m', 'f..f'], 6, 11),
  ),
  ammo_pouch: mid([
    '..gg..gg..',
    'nnnnnnnnnn',
    'nnnnnnnnnn',
    'nn.nn.nnnn',
    'nnnnnnnnnn',
    'nnnnnnnnnn',
    'nnnnnnnnnn',
    '.nnnnnnnn.',
  ]),
  plating: mid([
    'ssssssssss',
    'sg.ssss.gs',
    'ssssssssss',
    'ssssssssss',
    'ssssssssss',
    'sg.ssss.gs',
    'ssssssssss',
  ]),
  trauma_kit: mid([
    '...nnnn...',
    '...n..n...',
    'nnnnnnnnnn',
    'nnnnwwnnnn',
    'nnnwwwwnnn',
    'nnnnwwnnnn',
    'nnnnnnnnnn',
    '.nnnnnnnn.',
  ]),
  comms_unit: all(
    at(
      [
        '.ssssss.',
        'ssssssss',
        'sgggggss',
        'sgcccgss',
        'sgggggss',
        'ssssssss',
        'ss.ss.ss',
        'ssssssss',
      ],
      2,
      5,
    ),
    (sk) => void sk.line(11, 4, 11, 0, 'g'),
  ),
  scope: mid([
    '..gggg..',
    '.......',
    'gggggggggggg',
    'sccssssssccs',
    'gggggggggggg',
    '....gg......',
  ]),
  extended_mag: mid(['ssss', 'gggg', 'gggg', 'gggg', 'gggg', 'gggg', 'gggg', 'gggg', 'ssss']),
  stock: mid([
    'ssssssss....',
    'sggggggss...',
    'sg.....gss..',
    'sg......gsss',
    'sggggggggggs',
    'ssssssssssss',
  ]),
  laser_sight: all(at(['sssss', 'sgggr', 'sssss'], 1, 6), (sk) => void sk.rect(6, 7, 9, 1, 'R')),
  suppressor: mid(['gggggggggggg', 'ssssssssssss', 'sgsgsgsgsgss', 'ssssssssssss', 'gggggggggggg']),
  recon_drone: mid(SYM.drone!.map((r) => r.replace(/a/g, 'c'))),
  // M4e: the Mule (a hauler with a pack and a gun) and the Bulldog (a tracked gun carrier with a long barrel).
  mule: mid([
    '...ii.ii......',
    '..iiiiiiii....',
    '.ssssssssssscc',
    '.ssssssssssss.',
    '..g..g..g..g..',
    '.g..g..g..g...',
    '.gg.gg.gg.gg..',
  ]),
  bulldog: mid([
    '........ggggggg',
    '.....sssssss...',
    '..ssssssssssss.',
    '.sgggggggggggs.',
    '.siiiiiiiiiiis.',
    '..i.i.i.i.i.i..',
  ]),
  // The Hangar's small craft from the side, as they stand there: a Flint with its two seats and swept wing, a Lantern
  // with its lit hold between the engine pods.
  flint: mid([
    'ss............',
    '.sss..........',
    '..sss.cc.cc...',
    'gssssssssssss.',
    'gsssssssssssss',
    '..aaaagggggg..',
    '.aaa..........',
    '....g.....g...',
  ]),
  lantern: mid([
    'ss............',
    'sss...........',
    '.gggsssssgggs.',
    '.gggsssssggccs',
    'ssssmsmsmsssss',
    'ssssmsmsmsssss',
    's.sssssssssss.',
    '...g......g...',
  ]),
  turret_kit: all(
    at(
      SYM.turret!.map((r) => r.replace(/a/g, 's')),
      1,
      0,
    ),
    (sk) => void sk.rect(1, 10, 14, 4, 'i').rect(3, 11, 2, 1, 'g'),
  ),
};

/** Mark bands: mark I steel, II the blue of Ballistics/Body Armor I, III a pearl inlay with a teal seam. */
const MARK_BAND: Readonly<Record<1 | 2 | 3, string>> = { 1: 's', 2: 'b', 3: 'p' };

export function gearIcon(id: string, kind: string, mark: 1 | 2 | 3, marks: number): PixelBuffer {
  const sk = S();
  const w = WEAPON[id];
  const plate = kind === 'armor' ? PLATE[id as 'light' | 'medium' | 'heavy'] : undefined;
  if (w) sk.centre(w, 0, -2);
  else if (plate) sk.centre(plate, 0, -1);
  else (GEAR_DRAW[id] ?? mid(SYM.star!))(sk);
  if (marks > 1) {
    sk.swap('a', MARK_BAND[mark]);
    if (mark === 3) {
      // the teal seam through the pearl inlay
      for (let i = 0; i < sk.c.length; i++)
        if (sk.c[i] === 'p' && sk.c[i + sk.w] !== 'p' && sk.c[i - sk.w] !== 'p') sk.c[i] = 'T';
      let seam = false;
      for (let i = 0; i < sk.c.length && !seam; i++)
        if (sk.c[i] === 'p') {
          sk.c[i] = 'T';
          seam = true;
        }
    }
    sk.put(pipRows(mark, mark === 1 ? 'w' : mark === 2 ? 'B' : 'T'), 1, 12);
  } else sk.swap('a', 's');
  return ink(sk, {});
}

/** An empty loadout slot: the kind's figure as a dim silhouette on a dashed square. */
export function gearSlot(kind: string): PixelBuffer {
  const fig: Readonly<Record<string, Draw>> = {
    weapon: mid(WEAPON.cr7!, 0, 0),
    armor: mid(PLATE.medium!),
    gadget: mid(SYM.grenade!),
    utility: GEAR_DRAW.ammo_pouch!,
    attachment: GEAR_DRAW.scope!,
    support: mid(SYM.drone!),
    craft: GEAR_DRAW.flint!,
  };
  const sk = S();
  (fig[kind] ?? mid(SYM.star!))(sk);
  for (let i = 0; i < sk.c.length; i++) if (sk.c[i] !== '.') sk.c[i] = 'k';
  const b = ink(sk, { legend: { k: SUIT }, base: 'mid' });
  const dash = HULL[4] as number;
  for (let i = 0; i < 16; i++)
    if (i % 4 < 2) {
      b.set(i, 0, dash);
      b.set(i, 15, dash);
      b.set(0, i, dash);
      b.set(15, i, dash);
    }
  return b;
}

/** Mark pips for list rows: 10 x 6 (shown 2x at 20 x 12), 1 to 3 upright bars. */
export function markPips(mark: 1 | 2 | 3): PixelBuffer {
  const sk = new Sketch(10, 6);
  sk.put(pipRows(mark, mark === 1 ? 'w' : mark === 2 ? 'B' : 'T'), 1, 1);
  return ink(sk, {});
}
