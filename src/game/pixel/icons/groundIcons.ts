/**
 * M4e: the ground war's icons (16 x 16, the P3 style: ink letters, light from the upper left, a 1 px outline) for the
 * mission cards, the briefing, the mid-mission event cards, the support menu and the Weapons Deck's Charge meter.
 * Contract keys: `colony.icon.ground.<id>` (src/game/colony/art.ts, GROUND_ICONS):
 *
 *   mod.<id>      the mission modifiers (src/data/missions/modifiers.ts ModifierId)
 *   event.<id>    the mid-mission events (src/data/missions/events.ts MidEventId)
 *   support.<id>  the support calls: orbital_strike, cinders (Cinder reinforcements), extraction, medevac
 *   unit.<id>     the support units (SUPPORT_STRENGTH ids drone, turret_kit, mule, bulldog)
 *   cinder        a Cinder (the drop trooper's scorched helmet and its fins)
 *   charge / charge_empty   a Charge pip, full and spent
 *   take_command  Take Command: the hand closing on the squad's chevron
 *
 * Colour language: the enemy's threats in alert red, the land and its weather in its own ramps, the UTSC's help in
 * deep blue and the Cinders' scorch and ember orange, the Charge gold. DOM-free.
 */
import type { PixelBuffer } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  EMBER,
  GOLD,
  GREEN,
  KHAKI,
  OLIVE,
  ORANGE,
  PEARL,
  TEAL,
  VIOLET,
  type Ramp,
} from '../palette';
import { Sketch, ink, type Rows } from './ink';
import { SYM } from './parts';

interface IconDef {
  ramp: Ramp;
  rows?: Rows;
  paint?: (sk: Sketch) => void;
}

/** The Cinder helmet: a charred dome (`5` charcoal), the visor slit, swept fins (`u` scorch, `c` visor, `M` the ember glow). */
const CINDER_HELM: Rows = [
  'u...........u.', //
  'uu..555555..uu',
  '.uu55555555uu.',
  '..5555555555..',
  '..55cccccc55..',
  '..5555555555..',
  '..u55555555u..',
  '...uuuMMuuu...',
];

/** The drop pod falling: a nose down, the burn trail above it. */
const POD: Rows = [
  '......a.......', //
  '.....aa.......',
  '....aaa..a....',
  '...aaa..aa....',
  '..aaa..aa.....',
  '.ssss.aa......',
  'ssssss........',
  'sssssu........',
  'ssssuu........',
  '.uuuu.........',
];

const MOD: Readonly<Record<string, IconDef>> = {
  // night: a crescent moon and two stars
  night: {
    ramp: ACCENT,
    rows: [
      '.....wwww.....', //
      '...www........',
      '..ww.......W..',
      '.ww...........',
      '.ww.......W...',
      '.ww...........',
      '.www.........',
      '..wwww....ww..',
      '...wwwwwwww...',
      '.....wwww.....',
    ],
  },
  // storm: a cloud with a bolt and rain
  storm: {
    ramp: AMBER,
    rows: [
      '....ssss......', //
      '..ssssssss.ss.',
      '.sssssssssssss',
      'ssssssssssssss',
      '.ssssssssssss.',
      '...b.aa..b....',
      '..b.aa..b..b..',
      '....aaaa..b...',
      '.b.b..aa......',
      '.....aa..b....',
      '.....a........',
    ],
  },
  // elite: a horned helmet over three stripes (a harder garrison)
  elite: {
    ramp: ALERT,
    rows: [
      'a............a', //
      'aa..........aa',
      '.aa.ssssss.aa.',
      '..sssssssssss.',
      '..ssssssssss..',
      '..sskkkkkkss..',
      '..ssssssssss..',
      '...ssssssss...',
      '..............',
      '.aaaa.aaa.aaaa',
      '..aa..aaa..aa.',
    ],
  },
  // timed: a stopwatch
  timed: {
    ramp: AMBER,
    paint: (sk) => {
      sk.rect(6, 0, 3, 1, 's').rect(7, 1, 1, 1, 's');
      sk.disc(7.5, 8.5, 6, 's');
      sk.disc(7.5, 8.5, 4.6, 'w');
      sk.line(7, 8, 7, 5, 'k');
      sk.line(8, 8, 10, 10, 'a');
      sk.set(7, 8, 'k').set(12, 3, 's').set(13, 3, 's');
    },
  },
  // hostages: a bound figure behind bars
  hostages: {
    ramp: ORANGE,
    rows: [
      's..s..s..s..s.', //
      's..s.ww..s..s.',
      's..swwww.s..s.',
      's..s.ww..s..s.',
      's..saaaa.s..s.',
      's.aaaaaaaas..s',
      's.aasoosaas..s',
      's..saaaa.s..s.',
      's..saa.aas..s.',
      's..saa.aas..s.',
      'ssssssssssssss',
    ],
  },
  // contested: two arrows meeting head on at a flag
  contested: {
    ramp: ALERT,
    rows: [
      '......sbb.....', //
      '......sbbb....',
      '......sbb.....',
      '......s.......',
      '.a....s....e..',
      '.aa...s...ee..',
      'aaaa..s..eeee.',
      '.aa...s...ee..',
      '.a....s....e..',
      '.....zzz......',
    ],
  },
  // ambush site: crossed sights over grass where something waits
  ambush_site: {
    ramp: ALERT,
    paint: (sk) => {
      sk.ring(7.5, 6.5, 5, 'a');
      sk.line(7, 0, 7, 3, 'a').line(7, 10, 7, 13, 'a');
      sk.line(1, 6, 4, 6, 'a').line(11, 6, 14, 6, 'a');
      sk.put(['l.l..l.l.l..l.', 'llll.llllll.ll', 'llllllllllllll'], 1, 12);
    },
  },
  // relic: a Precursor shard on a plinth, glowing
  relic: {
    ramp: TEAL,
    rows: [
      '......T.......', //
      '.....ptp......',
      '....pptpp.....',
      '....ptTtp.....',
      '...pptttpp....',
      '...pptTtpp....',
      '....ptttp.....',
      '.....ptp......',
      '...vvvvvvv....',
      '..ggggggggg...',
    ],
  },
};

const EVENT: Readonly<Record<string, IconDef>> = {
  // ambush: a burst of fire from the treeline, a red exclamation
  ambush: {
    ramp: ALERT,
    paint: (sk) => {
      sk.put(SYM.burst!, 0, 1);
      sk.put(['aa', 'aa', 'aa', 'aa', 'aa', '..', 'aa'], 12, 1);
      sk.put(['l.l.l..l.l.l.l', 'llllllllllllll'], 1, 13);
    },
  },
  // stranded civilian: a waving figure on a ridge
  stranded: {
    ramp: KHAKI,
    rows: [
      '.w........w...', //
      '..w..ff..w....',
      '...wwffww.....',
      '.....aa.......',
      '....aaaa......',
      '....aaaa......',
      '.....aa.......',
      '....a..a......',
      '....a..a......',
      '..zzzzzzzzz...',
      '.zzzzzzzzzzzz.',
    ],
  },
  // cache: a supply crate with its lid off, gold inside
  cache: {
    ramp: GOLD,
    rows: [
      '...........ii.', //
      '.........ii...',
      '..A.a..ii.....',
      '.aaAaaaa......',
      'iiiiiiiiiiiii.',
      'i4444444444i..',
      'iiiiiiiiiiii..',
      'i4444444444i..',
      'iiiiiiiiiiii..',
    ],
  },
  // the Castellan waking: a great helm whose eye slit lights violet
  castellan: {
    ramp: VIOLET,
    rows: [
      '.....pppp.....', //
      '...pppppppp...',
      '..pppppppppp..',
      '.pppppppppppp.',
      '.ppAAAAAAAApp.',
      '.pppppppppppp.',
      '.pppp.pp.pppp.',
      '..ppp.pp.ppp..',
      '..pppppppppp..',
      '.a.a.a..a.a.a.',
    ],
  },
};

const SUPPORT: Readonly<Record<string, IconDef>> = {
  // orbital strike: a beam from the top striking the ground in a burst
  orbital_strike: {
    ramp: GOLD,
    paint: (sk) => {
      sk.rect(6, 0, 3, 9, 'a').rect(7, 0, 1, 9, 'A');
      sk.put(['a..a..a', '.aAAAa.', 'aaAAAaa', '.aaaaa.'], 4, 9);
      sk.put(['zz.......zz'], 2, 13);
    },
  },
  // Cinder reinforcements: a pod falling, its burn trail behind it
  cinders: { ramp: EMBER, rows: POD },
  // extraction: the shuttle lifting, an arrow up
  extraction: {
    ramp: GREEN,
    rows: [
      '......aa......', //
      '.....aaaa.....',
      '....aaaaaa....',
      '......aa......',
      '..............',
      '...ssssssss...',
      '.ssssbbbbssss.',
      'ssssssssssssss',
      '..o.......o...',
      '..O.......O...',
    ],
  },
  // medevac: a stretcher with a green cross over it
  medevac: {
    ramp: GREEN,
    paint: (sk) => {
      sk.put(['..aa..', '..aa..', 'aaaaaa', 'aaaaaa', '..aa..', '..aa..'], 5, 1);
      sk.put(['ssssssssssssss', 'wwwwwwwwwwwwww', 'g............g', 'g............g'], 1, 9);
    },
  },
};

const UNIT: Readonly<Record<string, IconDef>> = {
  // the recon drone: four rotors round a hull with a camera eye
  drone: {
    ramp: ACCENT,
    rows: [
      'sss......sss..', //
      '.g........g...',
      '.ggsssssssg...',
      '...ssbbbss....',
      '...ssbcbss....',
      '.ggsssssssg...',
      '.g........g...',
      'sss......sss..',
    ],
  },
  // the turret kit: a squat twin-barrelled turret on its crate base
  turret_kit: {
    ramp: OLIVE,
    rows: [
      '.....aaaa.....', //
      '....aaaaaagggg',
      '....aaaaaa....',
      '....aaaaaagggg',
      '...hhhhhhhh...',
      '..aaaaaaaaaa..',
      '..aaaaaaaaaa..',
      '.gg........gg.',
    ],
  },
  // the Mule: a four-legged cargo walker, crates on its back
  mule: {
    ramp: KHAKI,
    rows: [
      '...ii.ii......', //
      '..iiiiiiii....',
      '.aaaaaaaaaaa..',
      '.aaaaaaaaaaacc',
      '.aaaaaaaaaaaa.',
      '..g..g..g..g..',
      '..g..g..g..g..',
      '.g..g..g..g...',
      '.gg.gg.gg.gg..',
    ],
  },
  // the Bulldog: a six-wheeled armoured car with a long gun
  bulldog: {
    ramp: KHAKI,
    rows: [
      '.....ggggggggg', //
      '....aaaa......',
      '..aaaaaaaaaa..',
      '.aaaaaaaaaaaa.',
      'abbbbbbbbbbbba',
      'aaaaaaaaaaaaaa',
      '.kk..kk..kk...',
      '.kk..kk..kk...',
    ],
  },
};

const GROUND: Readonly<Record<string, IconDef>> = {
  cinder: { ramp: EMBER, rows: CINDER_HELM },
  // a Charge pip: a gold capacitor cell, lit
  charge: {
    ramp: GOLD,
    rows: [
      '..ssss..',
      '.aaaaaa.',
      '.aAAAAa.',
      '.aaaaaa.',
      '.aAAAAa.',
      '.aaaaaa.',
      '.aAAAAa.',
      '.aaaaaa.',
      '..ssss..',
    ],
  },
  // a spent Charge pip: the same cell dark
  charge_empty: {
    ramp: GOLD,
    rows: [
      '..ssss..',
      '.kkkkkk.',
      '.k....k.',
      '.k....k.',
      '.k....k.',
      '.k....k.',
      '.k....k.',
      '.kkkkkk.',
      '..ssss..',
    ],
  },
  // Take Command: a hand-held radio over the squad chevron
  take_command: {
    ramp: AMBER,
    paint: (sk) => {
      sk.put(
        [
          '.s......',
          '.s......',
          'kkkk....',
          'kccK....',
          'kkkk....',
          'kwkk....',
          'kkwk....',
          'kkkk....',
        ],
        1,
        0,
      );
      sk.put(['aa....aa', '.aa..aa.', '..aaaa..', '...aa...'], 6, 4);
      sk.put(['aa....aa', '.aa..aa.', '..aaaa..', '...aa...'], 6, 9);
    },
  },
};

const GROUPS: Readonly<Record<string, Readonly<Record<string, IconDef>>>> = {
  mod: MOD,
  event: EVENT,
  support: SUPPORT,
  unit: UNIT,
};

/** Every ground war icon id, in contract order. */
export const GROUND_ICON_IDS: readonly string[] = [
  ...Object.entries(GROUPS).flatMap(([g, defs]) => Object.keys(defs).map((id) => `${g}.${id}`)),
  ...Object.keys(GROUND),
];

/** A ground war icon by id (`mod.night`, `event.cache`, `cinder`, ...); an unknown id draws the Cinder. */
export function groundIcon(id: string): PixelBuffer {
  const dot = id.indexOf('.');
  const d =
    (dot > 0 ? GROUPS[id.slice(0, dot)]?.[id.slice(dot + 1)] : GROUND[id]) ?? GROUND.cinder!;
  const sk = new Sketch(16, 16);
  if (d.rows) sk.centre(d.rows);
  d.paint?.(sk);
  return ink(sk, { accent: d.ramp, legend: { p: PEARL, f: KHAKI } });
}
