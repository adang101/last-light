/**
 * M4g: the icons of Act II's story (16 x 16, the P3 style), served with the act's other icons as
 * `colony.icon.region.<id>` (src/game/colony/art.ts, REGION_ICONS):
 *
 *   convoy                        a crawler under its tarp (the convoy strip, the Signal's convoy line)
 *   convoy.moving / .halted / .ambush / .arrived   the crawler with what it is doing over it
 *   route.river / route.highway   the winding river road; the straight one with its centre line
 *   wreck.strip / wreck.bury      the probe under the cutter; the probe under earth, a spade in it
 *   wreck.skiff                   the Skiff over the wreck (the race lost)
 *   trust / trust.up / trust.down two hands clasped; with what a choice does to it
 *   plough                        the machine from the front
 *   boarding                      a Skiff at the hull, its beam through the plates
 *   drop                          a Cinder drop pod coming down on its burn
 *   sweep                         the Pale's band passing over
 *   survey                        a theodolite among glass
 */
import { ACCENT, ALERT, AMBER, BILE, GREEN, TEAL, type Ramp } from '../palette';
import type { Rows, Sketch } from './ink';

interface IconDef {
  ramp: Ramp;
  rows?: Rows;
  paint?: (sk: Sketch) => void;
}

/** The crawler: a steel cab with a lit window, an orange tarp over the bed, dark tracks. */
export const CRAWLER: Rows = [
  '.....oooooooo.', //
  '.....oowoowoo.',
  '.ssssoowoowoo.',
  '.sCCsoowoowoo.',
  'ssCCssssssssss',
  'Fsssssssssssss',
  '.gkgkgkgkgkgg.',
  '..ggggggggggg.',
];
const crawler = (sk: Sketch, y = 6): Sketch => sk.put(CRAWLER, 1, y);

/** The probe, side on: small, grey and smooth, a dead lens at the nose and a short vane. */
const PROBE: Rows = [
  '..........2.2.', //
  '..222222.2.2..',
  '.22222222222..',
  '2jj222222222..',
  '.22222222.....',
];

const HANDS: Rows = [
  '.bb........oo.', //
  'bbbb.nnnn.oooo',
  'bbbiinnnnnnooo',
  '.biiiiinnnnno.',
  '..iiiiii#nnn..',
  '..iii#ii#nn...',
  '...ii#ii#n....',
  '....i#ii......',
];

export const ACT_TWO_DEFS: Readonly<Record<string, IconDef>> = {
  convoy: { ramp: AMBER, paint: (sk) => void crawler(sk, 4) },
  'convoy.moving': {
    ramp: ACCENT,
    paint: (sk) =>
      void crawler(sk, 7).put(['..aa..aa', '.aa..aa.', 'aa..aa..', '.aa..aa.', '..aa..aa'], 4, 1),
  },
  'convoy.halted': {
    ramp: AMBER,
    paint: (sk) => void crawler(sk, 7).put(['aa.aa', 'aa.aa', 'aa.aa', 'aa.aa', 'aa.aa'], 5, 1),
  },
  'convoy.ambush': {
    ramp: ALERT,
    paint: (sk) =>
      void crawler(sk, 7).put(['A.aa.A', '.aaaa.', 'aaAAaa', '.aaaa.', 'A.aa.A'], 5, 1),
  },
  'convoy.arrived': {
    ramp: GREEN,
    paint: (sk) =>
      void crawler(sk, 7).put(['......a', '.....aa', 'a...aa.', 'aa.aa..', '.aaa...'], 5, 1),
  },
  'route.river': {
    ramp: ACCENT,
    rows: [
      'lllllcCcllllll', //
      'llllcCccllllll',
      'lllcCccllddlll',
      'lllccCccldllll',
      'llllccCccddlll',
      'lllllccCccddll',
      'llllllccCccdll',
      'lllllcCccddlll',
      'llllcCccddllll',
      'lllcCccddlllll',
      'llcCccddllllll',
      'lcCccddlllllll',
    ],
  },
  'route.highway': {
    ramp: AMBER,
    rows: [
      'lllllgaagsllll', //
      'llllsgggggllll',
      'llllgggggglsll',
      'llllgg44gglsll',
      'lllgggaagggsll',
      'lllgggaaggglll',
      'llggggggggggll',
      'llggggggggggl.',
      'lggggaaaagggg.',
      'lggggaaaagggg.',
      'gggggaaaaggggg',
      'gggggggggggggg',
    ].map((r) => r.replace(/4/g, 'g').replace(/\./g, 'l')),
  },
  'wreck.strip': {
    ramp: AMBER,
    paint: (sk) =>
      void sk
        .put(PROBE, 1, 10)
        // the cutter, its flame on the spine
        .put(['ss....', 'sss...', '.sggg.', '..gggg', '...ggg'], 0, 0)
        .put(['A..', 'FA.', '.F.', 'AFA'], 6, 5)
        .put(['T.', 'TT', 'T.'], 12, 5),
  },
  'wreck.bury': {
    ramp: GREEN,
    paint: (sk) => {
      sk.put(PROBE, 1, 8);
      sk.put(['....ddddddd...', '.dddddddddddd.', 'dddddddddddddd', 'dddddddddddddd'], 1, 11);
      // the spade standing in it
      sk.put(['nnn', '.n.', '.n.', '.n.', '.n.', '.n.', 'sss', 'sss', 'sss', '.s.'], 7, 1);
    },
  },
  'wreck.skiff': {
    ramp: ALERT,
    paint: (sk) =>
      void sk
        .put(['....pppp....', '.pppppppppp.', 'ppvvvttvvvpp', '..vvv..vvv..'], 2, 0)
        .put(['..tt..', '.t..t.', '.tttt.', 't....t'], 5, 4)
        .put(PROBE, 1, 9),
  },
  trust: { ramp: ACCENT, rows: HANDS },
  'trust.up': {
    ramp: GREEN,
    paint: (sk) =>
      void sk.put(HANDS, 1, 6).put(['..aa..', '.aaaa.', 'aaaaaa', '..aa..', '..aa..'], 5, 0),
  },
  'trust.down': {
    ramp: ALERT,
    paint: (sk) =>
      void sk.put(HANDS, 1, 6).put(['..aa..', '..aa..', 'aaaaaa', '.aaaa.', '..aa..'], 5, 0),
  },
  plough: {
    ramp: TEAL,
    rows: [
      '......vv......', //
      '......pp......',
      '.p..pppppp..p.',
      'ppppppppppppp.',
      '.pppaAAAAappp.',
      '.p.vvvvvvvv.p.',
      '.p...v..v...p.',
      '.a....pp....a.',
      '.p....pp....p.',
      '.p....pp....p.',
      '.p....p.....p.',
      'ppp..dpd...ppp',
      'dddddddddddddd',
    ],
  },
  boarding: {
    ramp: ALERT,
    rows: [
      '..............', //
      'pppp......ssss',
      '.ppppp...sssss',
      '..vppppp.sskss',
      'tttttpAAAA.sss',
      '..vppppp.sskss',
      '.ppppp...sssss',
      'pppp......ssss',
      '.........sssss',
      '.........sskss',
    ],
  },
  drop: {
    ramp: AMBER,
    rows: [
      '......kk......', //
      '.....kkkk.....',
      '.....koOk.....',
      '....kkkkkk....',
      '....koookk....',
      '....kkkkkk....',
      '...gkkkkkkg...',
      '...g.kkkk.g...',
      '.....FFFF.....',
      '....oFFFFo....',
      '.....oFFo.....',
      '..z...oo...z..',
      '.zzz.zzzz.zzz.',
    ],
  },
  sweep: {
    ramp: BILE,
    paint: (sk) => {
      // the band across the sky, everything under it dark
      for (let x = 0; x < 14; x++) {
        const y = 3 + Math.round(((x - 6.5) * (x - 6.5)) / 16);
        sk.set(x + 1, y, 'A')
          .set(x + 1, y + 1, 'a')
          .set(x + 1, y + 2, 'a');
        if (x % 2) sk.set(x + 1, y + 4, 'a');
        if (x % 3 === 0) sk.set(x + 1, y + 6, 'j');
      }
      sk.put(['.....k...k....', '..k..kk.kkk.k.', 'kkkkkkkkkkkkkk'], 1, 12);
    },
  },
  survey: {
    ramp: AMBER,
    rows: [
      '............v.', //
      '.v..........v.',
      '.vv...ssss.vv.',
      '.vv.aassCCsvv.',
      '.vvv..ssss.vv.',
      '..vv...gg.vvv.',
      '..vv...gg.vv..',
      '..vv..gggg....',
      '.....s.gg.s...',
      '....s..gg..s..',
      '...s...gg...s.',
      '..s....gg....s',
    ],
  },
};
