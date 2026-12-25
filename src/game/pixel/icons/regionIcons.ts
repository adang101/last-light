/**
 * M4f: the Act II regions' icons (16 x 16, the P3 style: ink letters, light from the upper left, a 1 px outline) for
 * the bays, the region sheet, the continent zoom and the settlement list. Contract keys: `colony.icon.region.<id>`
 * (src/game/colony/art.ts, REGION_ICONS):
 *
 *   wake / thaw                  a sleeper's pod opening; a pod warming, its frost going
 *   restore / restored           ash with a shoot coming through; the shoot grown, the ground green
 *   link / unlinked              two settlements on one road; the road broken between them
 *   zoom.region / zoom.continent one hex under a glass; the whole landmass under a glass
 *   region.<RegionId>            the regions' crests: canyon walls, the Silverrun, shards of glass
 *   uplink / uplink_silent       the mast calling; the mast dark with your flag on it
 *   probe, pylon                 the 2050 lander on its side; the Aegis relay pylon
 *   shuttle_first / shuttle_second   the two craft by their stripes: orange, green
 *   bay.<id>, room.<id>          the hull bays and the two new rooms
 *   reactivation                 a relic splitting open
 *   carry                        what one run can lift
 *
 * and the story's own (M4g): actTwoIcons.ts; the calls' (M4k): callIcons.ts. DOM-free.
 */
import type { PixelBuffer } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  GRASS,
  GREEN,
  KHAKI,
  ORANGE,
  PEARL,
  ROCK,
  TEAL,
  VISOR,
  type Ramp,
} from '../palette';
import { ACT_TWO_DEFS } from './actTwoIcons';
import { CALL_DEFS } from './callIcons';
import { Sketch, ink, type Rows } from './ink';

interface IconDef {
  ramp: Ramp;
  rows?: Rows;
  paint?: (sk: Sketch) => void;
}

const SHUTTLE: Rows = [
  '......s.......', //
  '.....sss......',
  '.....scs......',
  '....sscss.....',
  '....sssss.....',
  '....aaaaa.....',
  '...sssssss....',
  '..sssssssss...',
  '.aasssssssaa..',
  '.ss.sssss.ss..',
  '....g...g.....',
  '....o...o.....',
];

/** The magnifying glass: a steel ring and handle; the lens is what is drawn in it. */
const glass = (sk: Sketch): void => {
  sk.disc(6, 6, 6.4, 's').disc(6, 6, 5, 'k');
  sk.line(10, 11, 13, 14, 'n').line(11, 10, 14, 13, 'n').line(11, 11, 14, 14, 'n');
};

export const REGION_DEFS: Readonly<Record<string, IconDef>> = {
  ...ACT_TWO_DEFS,
  ...CALL_DEFS,
  // a pod on end, its lid swung aside, the sleeper sitting up in warm light
  wake: {
    ramp: AMBER,
    rows: [
      '..a...a...a...', //
      '...a.....a....',
      '.....ff.......',
      '.....ff....ss.',
      '....wwww..scs.',
      '....wwww.scs..',
      '.ssswwwwscs...',
      '.saaaaaaas....',
      '.saaaaaaas....',
      '.ssssssssss...',
      '..gg....gg....',
    ],
  },
  // a pod upright, half frosted, a drop falling from it
  thaw: {
    ramp: VISOR,
    paint: (sk) => {
      sk.put(
        [
          '..ssssss..', //
          '.sswwwwss.',
          '.swwwwwws.',
          '.sawffwas.',
          '.saaffaas.',
          '.sakkkkas.',
          '.smkkkkms.',
          '.smkkkkms.',
          '.smkkkkms.',
          '.ssmmmmss.',
          '..ssssss..',
        ],
        0,
        2,
      );
      sk.put(['..a..', '..a..', '.aaa.', '.aAa.', '.aaa.'], 11, 5);
    },
  },
  // cracked ash, a green shoot through it
  restore: {
    ramp: GRASS,
    rows: [
      '...........e..', //
      '...ee.....eee.',
      '..eeee...eee..',
      '..eeeee.ee....',
      '....eeeee.....',
      '......ee......',
      '......ee......',
      '..555.ee.555..',
      '.555555555555.',
      '55g5555g555g55',
      '555g55g555g555',
      '.555555555555.',
    ],
  },
  // the same ground green, a young tree on it
  restored: {
    ramp: GRASS,
    rows: [
      '.....eee......', //
      '...eeeeeee....',
      '..eeeeeeeee...',
      '..eeeeeeeee...',
      '...eeeeeee....',
      '.....nn.......',
      '.....nn...l...',
      '..l..nn..lll..',
      '.lllllllllllll',
      'llllllllllllll',
      '.dddddddddddd.',
      '..dddddddddd..',
    ],
  },
  // two domes joined by a road
  link: {
    ramp: AMBER,
    rows: [
      '........bbb...', //
      '.......bbbbb..',
      '.......bbcbb..',
      '.......sssss..',
      '........aa....',
      '.......aa.....',
      '......aa......',
      '.....aa.......',
      '..bbbaa.......',
      '.bbbbb........',
      '.bbcbb........',
      '.sssss........',
    ],
  },
  // the same, cut
  unlinked: {
    ramp: ALERT,
    paint: (sk) => {
      sk.put(['.bbb.', 'bbbbb', 'bbcbb', 'sssss'], 9, 1);
      sk.put(['.bbb.', 'bbbbb', 'bbcbb', 'sssss'], 1, 11);
      sk.set(10, 6, 'g').set(9, 6, 'g').set(6, 10, 'g').set(5, 10, 'g');
      sk.put(['a...a', '.a.a.', '..a..', '.a.a.', 'a...a'], 5, 6);
    },
  },
  // one hex in the glass
  'zoom.region': {
    ramp: AMBER,
    paint: (sk) => {
      glass(sk);
      sk.put(['...a...', '.aa.aa.', 'a.....a', 'a..l..a', 'a.lll.a', '.aa.aa.', '...a...'], 3, 3);
    },
  },
  // the landmass in the glass
  'zoom.continent': {
    ramp: AMBER,
    paint: (sk) => {
      glass(sk);
      sk.disc(6, 6, 5, 'b');
      sk.put(['..ll...', '.llll.l', 'lllli..', '.lliil.', '..lil..', '...l...'], 3, 3);
    },
  },
  // canyon walls either side of a dry gorge, a low sun
  'region.ashfall_canyon': {
    ramp: AMBER,
    rows: [
      'uuuu......uuuu', //
      'uuuuu.aa.uuuuu',
      'oooo.aaaa.oooo',
      'oooooaaaaooooo',
      'uuuu......uuuu',
      'uuuuu....uuuuu',
      'oooo......oooo',
      'ooooo....ooooo',
      'uuuuuu..uuuuuu',
      'uuuuuuiiuuuuuu',
      '.uuuuiiiiuuuu.',
    ],
  },
  // the Silverrun winding between fields
  'region.silverrun_basin': {
    ramp: VISOR,
    rows: [
      'lllllllaaallll', //
      'ylylyllaaallll',
      'ylylylaaalllll',
      'ylylaaaallllll',
      'lllaaaallylyly',
      'llaaalllylylyl',
      'llaaallllylyly',
      'llaaaaalllllll',
      'ylllaaaaalllll',
      'lylyllaaaalyly',
      'ylylyllaaallyl',
    ],
  },
  // shards standing in fused ground
  'region.glass_flats': {
    ramp: TEAL,
    rows: [
      '......t.......', //
      '.....tt.......',
      '.....ttt...t..',
      '.t...ttt..tt..',
      '.tt..ttt..ttt.',
      '.tt.tttt.tttt.',
      '.ttttttttttt..',
      '55555555555555',
      '5t555v555t5555',
      '555v55555555v5',
      '.555555t55555.',
    ],
  },
  // the mast calling: rings off a pearl dish
  uplink: {
    ramp: ALERT,
    rows: [
      'a....a..a....a', //
      'a.a..a..a..a.a',
      'a.a...pp...a.a',
      'a.a..pttp..a.a',
      'a.a..pttp..a.a',
      'a.....pp.....a',
      '......pp......',
      '.....pppp.....',
      '.....pvvp.....',
      '....pppppp....',
      '...vvvvvvvv...',
    ],
  },
  // the mast dark, your flag on it
  uplink_silent: {
    ramp: ACCENT,
    rows: [
      '........gaaaa.', //
      '........gaaaaa',
      '........gaaaa.',
      '...gg...g.....',
      '..gkkg..g.....',
      '..gkkg..g.....',
      '...ggg..g.....',
      '....ggg.g.....',
      '....gkkgg.....',
      '...gggggg.....',
      '..gggggggggg..',
    ],
  },
  // the 2050 lander, tipped, its foil and dish
  probe: {
    ramp: ORANGE,
    rows: [
      '..........ww..', //
      '.........wwww.',
      '....yy..ww.ww.',
      '..yyyyyyw.....',
      '.yywwyyyy.....',
      '.yywwyyyyy....',
      '..yyyyyyyy....',
      '..syyyyyys....',
      '.s..s..s..s...',
      '.s..s...s..s..',
      'dddddddddddddd',
      '.dddddddddddd.',
    ],
  },
  pylon: {
    ramp: PEARL,
    rows: [
      '......p.......', //
      '.....ppp......',
      '.....ptp......',
      '..v..ptp..v...',
      '..v..ptp..v...',
      '..vvvptpvvv...',
      '.....ptp......',
      '....pptpp.....',
      '....ppppp.....',
      '...vvvvvvv....',
    ],
  },
  shuttle_first: { ramp: ORANGE, rows: SHUTTLE },
  shuttle_second: {
    ramp: GREEN,
    paint: (sk) => {
      sk.put(SHUTTLE, 0, 2);
      sk.put(['aaa', '..a', 'aaa', 'a..', 'aaa'], 12, 0);
    },
  },
  // three sleepers behind the frosted window
  'bay.cryo': {
    ramp: VISOR,
    rows: [
      '.ssssssssssss.', //
      'sswwsswwwsswws',
      'skkkkkkkkkkkks',
      'skaaakaaakaaas',
      'skafakafakafas',
      'skakakakakakas',
      'skakakakakakas',
      'skaaakaaakaaas',
      'skkkkkkkkkkkks',
      'ssssssssssssss',
      '.gg........gg.',
    ],
  },
  // the bay door up, the shuttle nose on
  'bay.shuttle': {
    ramp: ORANGE,
    rows: [
      'ssssssssssssss', //
      'shkhkhkhkhkhks',
      'skkkkkkkkkkkks',
      'skkkkkwwkkkkks',
      'skkkkwccwkkkks',
      'skkkwwccwwkkks',
      'skaaaaaaaaaaks',
      'skkkkwwwwkkkks',
      'skkkkgkkgkkkks',
      'ssssssssssssss',
    ],
  },
  // the pool table's triangle and cue
  'room.rec_deck': {
    ramp: AMBER,
    paint: (sk) => {
      sk.line(1, 14, 13, 2, 'n').line(1, 13, 12, 2, 'n');
      sk.disc(4.5, 4.5, 2.6, 'r').set(4, 4, 'W');
      sk.disc(11, 10.5, 3.6, 'a').rect(10, 9, 3, 3, 'w').set(11, 10, 'k');
    },
  },
  // the vault's round door
  'room.precursor_vault': {
    ramp: TEAL,
    paint: (sk) => {
      sk.disc(7.5, 7.5, 7.2, 's').disc(7.5, 7.5, 5, 'g');
      for (const [x, y] of [
        [7, 1],
        [7, 13],
        [1, 7],
        [13, 7],
      ] as const)
        sk.rect(x, y, 2, 2, 'y');
      sk.put(['..aa..', '.aaaa.', 'aaAAaa', 'aaAAaa', '.aaaa.', '..aa..'], 5, 5);
    },
  },
  // a relic splitting, lightning either side
  reactivation: {
    ramp: TEAL,
    rows: [
      '...ppp..ppp...', //
      '7..pp.aa.pp..7',
      '77.pp.Aa.pp.77',
      '.7.pp.aA.pp.7.',
      '77.pp.Aa.pp.77',
      '7..pp.aa.pp..7',
      '.7.pp.Aa.pp.7.',
      '...pp.aA.pp...',
      '...ppp..ppp...',
      '..vvvvvvvvvv..',
    ],
  },
  // a crate on a hook, an arrow up
  carry: {
    ramp: AMBER,
    rows: [
      '......ss......', //
      '......ss......',
      '....ss..ss....',
      '..ss......ss..',
      '.iiiiiiiiiiii.',
      '.i4444aa4444i.',
      '.i444aaaa444i.',
      '.i44aaaaaa44i.',
      '.i4444aa4444i.',
      '.i4444aa4444i.',
      '.iiiiiiiiiiii.',
    ],
  },
};

/** Every Act II icon id. */
export const REGION_ICON_IDS: readonly string[] = Object.keys(REGION_DEFS);

/** An Act II icon by id; an unknown id draws the region zoom. */
export function regionIcon(id: string): PixelBuffer {
  const d = REGION_DEFS[id] ?? REGION_DEFS['zoom.region']!;
  const sk = new Sketch(16, 16);
  if (d.rows) sk.centre(d.rows);
  d.paint?.(sk);
  return ink(sk, { accent: d.ramp, legend: { p: PEARL, f: KHAKI, z: ROCK } });
}
