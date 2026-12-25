/**
 * M4k: the calls' icons (16 x 16, the P3 style), served with the act icons as `colony.icon.region.<id>`
 * (src/game/colony/art.ts, REGION_ICONS):
 *
 *   calls                 the colony's chip: a beacon calling
 *   call.time             the hours left (an hourglass, as on the table's last ring)
 *   call.pair             two calls at once, one squad: joined links, as on the table
 *   call.lead             a lead, paid by a call or opening one: footprints to a pointer
 *   call.twist.<TwistId>  the nine twists
 *   call.pay.<...>        what winning pays beyond goods (alloys, data and salvage have their stock icons)
 *   call.cost.<CostDef id> what letting it go costs
 *
 * What helps is green or gold, what costs is red or the Pale's bile, and each has its own figure besides.
 */
import {
  ACCENT,
  ALERT,
  AMBER,
  GOLD,
  GREEN,
  ORANGE,
  ROCK,
  TEAL,
  VIOLET,
  type Ramp,
} from '../palette';
import type { Rows, Sketch } from './ink';

interface IconDef {
  ramp: Ramp;
  rows?: Rows;
  paint?: (sk: Sketch) => void;
}

const UP: Rows = ['..aa..', '.aaaa.', 'aaaaaa', '..aa..', '..aa..', '..aa..'];
/** Two chevrons: more of it. */
const MORE: Rows = ['..aa..', '.aaaa.', 'aa..aa', '......', '..aa..', '.aaaa.', 'aa..aa'];
const DOWN: Rows = ['..aa..', '..aa..', '..aa..', 'aaaaaa', '.aaaa.', '..aa..'];

/** A guard's helm: a swept pearl crest over a teal eye. */
const HELM: Rows = [
  '........ppp', //
  '.....pppp..',
  '...ppppp...',
  '..pppppp...',
  '.ppTTTTpp..',
  '.pppppppp..',
  '..pp..pp...',
  '..vvvvvv...',
];

/** The Pale's eye: a bile slit in a dark lid. */
const EYE: Rows = [
  '...jjjjjj...', //
  '.jjqqqqqqjj.',
  'jqqqQkkQqqqj',
  'jqqqQkkQqqqj',
  '.jjqqqqqqjj.',
  '...jjjjjj...',
];

const FIGURE: Rows = ['.ii.', '.ii.', 'aaaa', 'aaaa', 'aaaa', '.aa.', '.kk.', '.kk.'];

/** Arcs either side of (cx, cy): a signal going out. */
const signal = (
  sk: Sketch,
  cx: number,
  cy: number,
  rs: readonly number[],
  ch: string,
  gap = 0.75,
): void => {
  for (const r of rs) sk.ring(cx, cy, r, ch, (a) => Math.abs(Math.abs(a) - Math.PI / 2) < gap);
};

/** The calls' own figure: a beacon on its stand, calling (the Signal's line for the calls wears it too). */
export const beacon = (sk: Sketch): void => {
  signal(sk, 7.5, 4.5, [3.5, 6], 'a', 0.95);
  sk.rect(6, 3, 4, 4, 'a').rect(7, 4, 2, 2, 'A');
  sk.rect(7, 7, 2, 4, 's');
  sk.put(['...ssss...', '.ssssssss.', 'gggggggggg'], 3, 11);
};

export const CALL_DEFS: Readonly<Record<string, IconDef>> = {
  calls: {
    ramp: ORANGE,
    paint: beacon,
  },
  'call.time': {
    ramp: ALERT,
    rows: [
      'wwwwwwwwww', //
      '.saaaaaas.',
      '.saaaaaas.',
      '..saaaas..',
      '...saas...',
      '....ss....',
      '...s.as...',
      '..s..a.s..',
      '.s..aa..s.',
      '.saaaaaas.',
      'wwwwwwwwww',
    ],
  },
  'call.pair': {
    ramp: ACCENT,
    rows: [
      '.wwwww......', //
      'ww...ww.....',
      'w.....w.....',
      'w...aawaaa..',
      'ww.aawwa.aa.',
      '.wwwaw....a.',
      '...a......a.',
      '...aa....aa.',
      '....aaaaaa..',
    ],
  },
  'call.lead': {
    ramp: GOLD,
    rows: [
      '.......a.....', //
      '.......aa....',
      '.nn....aaa...',
      '.nn.aaaaaaa..',
      '....aaaaaaaa.',
      '.nn.aaaaaaa..',
      '.nn....aaa...',
      '.......aa....',
      '.......a.....',
    ],
  },
  // more of them coming in over the first
  'call.twist.second_wave': {
    ramp: ALERT,
    paint: (sk) => {
      const far: Rows = ['...pp', '.ppp.', 'pTTp.', 'pppp.', '.vv..'];
      sk.put(far, 2, 1).put(far, 9, 1);
      sk.put(HELM, 0, 7);
      sk.put(['aa..aa', '.aaaa.', '..aa..', 'aa..aa', '.aaaa.', '..aa..'], 9, 8);
    },
  },
  // the prize twice, and the elite's horned mask over it
  'call.twist.double_prize': {
    ramp: GOLD,
    paint: (sk) => {
      sk.put(['p......p', 'pp....pp', '.pppppp.', '.p7pp7p.', '..pppp..'], 4, 1);
      const crate: Rows = ['iiiiii', 'iaaaai', 'iaaaai', 'iiiiii', 'i4444i', 'iiiiii'];
      sk.put(crate, 1, 9).put(crate, 9, 9);
    },
  },
  // four figures flung to the corners
  'call.twist.scattered': {
    ramp: ACCENT,
    paint: (sk) => {
      const man: Rows = ['.i.', 'aaa', 'aaa', '.k.'];
      sk.put(man, 1, 1).put(man, 12, 1).put(man, 1, 11).put(man, 12, 11);
      // thrown apart: four heads pointing out
      sk.put(['www', 'ww.', 'w..'], 5, 5).put(['www', 'ww.', 'w..'], 8, 5, true);
      sk.put(['w..', 'ww.', 'www'], 5, 8).put(['w..', 'ww.', 'www'], 8, 8, true);
    },
  },
  // sunk ground: a figure in a trench, the banks over their head
  'call.twist.borrowed_ground': {
    ramp: ORANGE,
    rows: [
      '...........l.', //
      '.l.l.....l.l.',
      'llll.....llll',
      'dddl..i..lddd',
      'dddd.aaa.dddd',
      'dddd.aaa.dddd',
      'dddd.aaa.dddd',
      'ddddd.k.ddddd',
      'ddddd.k.ddddd',
      'ddddddddddddd',
      'ddddddddddddd',
    ],
  },
  // one more, in someone else's colours
  'call.twist.guest': {
    ramp: GREEN,
    paint: (sk) => {
      sk.put(['.ss.', '.ss.', 'bbbb', 'bbbb', 'bbbb', '.bb.', '.kk.', '.kk.'], 1, 6);
      sk.put(
        ['.nnnn.', '..ii..', '.aaaa.', 'aaaaaa', 'a.aa.a', '..aa..', '..kk..', '..kk..'],
        7,
        6,
      );
      sk.put(['.w.', 'www', '.w.'], 9, 2);
    },
  },
  // the beacon on a hook
  'call.twist.false_call': {
    ramp: ALERT,
    paint: (sk) => {
      sk.rect(9, 1, 2, 8, 's');
      sk.put(['.......ss', 'ss.....ss', 'sss...ss.', '.sssssss.', '...sss...'], 2, 9);
      sk.put(['.s', 'ss'], 1, 8);
      sk.rect(2, 3, 4, 4, 'a').rect(3, 4, 2, 2, 'A');
      sk.set(1, 1, 'a').set(6, 1, 'a').set(0, 5, 'a').set(7, 5, 'a');
    },
  },
  // the crate already open, and nothing in it
  'call.twist.already_looted': {
    ramp: AMBER,
    rows: [
      '..........iii', //
      '.......iiii..',
      '....iii......',
      '.iiiiiiiiiii.',
      '.i#########i.',
      '.ii#######ii.',
      '.iiiiiiiiiii.',
      '.i444444444i.',
      '.iiiiiiiiiii.',
      '.............',
      'n.n..n.n..n.n',
    ],
  },
  // the pylon, and its light bent over it
  'call.twist.hard_light': {
    ramp: TEAL,
    rows: [
      '....aaaaaa....', //
      '..aa......aa..',
      '.a....aa....a.',
      'a....aAAa....a',
      'a.....aa.....a',
      'a.....pp.....a',
      'a....pppp....a',
      'a.....pp.....a',
      'a....pppp....a',
      '.a...pvvp...a.',
      '...vvvvvvvv...',
    ],
  },
  // the shuttle crossed out: they walk
  'call.twist.no_dropship': {
    ramp: ALERT,
    paint: (sk) => {
      sk.put(
        [
          '.....ss.....', //
          '....ssss....',
          '....sccs....',
          '....ssss....',
          '...ssssss...',
          '.ssssssssss.',
          'sssssssssss.',
          '....g..g....',
        ],
        2,
        3,
      );
      for (let i = 0; i < 2; i++) sk.line(1 + i, 1, 13 + i, 13, 'a');
    },
  },
  'call.pay.colonists': {
    ramp: GREEN,
    paint: (sk) => {
      sk.put(['.ii.', '.ii.', 'bbbb', 'bbbb', 'bbbb', '.kk.', '.kk.'], 1, 5);
      sk.put(FIGURE, 5, 6);
      sk.put(['..aa..', '..aa..', 'aaaaaa', 'aaaaaa', '..aa..', '..aa..'], 9, 1);
    },
  },
  'call.pay.intel': {
    ramp: TEAL,
    rows: [
      '...ssssss.....', //
      '..s.aaaa.s....',
      '.s.aaaaaa.s...',
      '.saaAAAAaas...',
      '.saaAkkAaas...',
      '.saaAAAAaas...',
      '.s.aaaaaa.s...',
      '..s.aaaa.s....',
      '...ssssssnn...',
      '.........nnn..',
      '..........nnn.',
      '...........nn.',
    ],
  },
  'call.pay.gear': {
    ramp: AMBER,
    rows: [
      '.ss.......ss.', //
      'ssss.sss.ssss',
      'sssssssssssss',
      '.ssssaaassss.',
      '..sssaaasss..',
      '..sssssssss..',
      '..sgssssgss..',
      '...sssssss...',
      '...ggggggg...',
      '...sssssss...',
    ],
  },
  'call.pay.detection': {
    ramp: GREEN,
    paint: (sk) => void sk.put(EYE, 2, 1).put(DOWN, 5, 9),
  },
  'call.pay.signature': {
    ramp: GREEN,
    paint: (sk) => {
      signal(sk, 7.5, 4, [3, 5.5], 'q');
      sk.rect(6, 3, 4, 3, 'Q');
      sk.put(DOWN, 5, 9);
    },
  },
  // the blade broken
  'call.pay.no_strike': {
    ramp: GREEN,
    paint: (sk) => {
      sk.put(HELM, 0, 0);
      sk.put(['.......aa', '......aa.', 'aa...aa..', '.aa.aa...', '..aaa....', '...a.....'], 6, 9);
    },
  },
  // someone's tracks, going into the dark
  'call.cost.gone': {
    ramp: ROCK,
    paint: (sk) => {
      sk.put(FIGURE, 10, 1).swap('a', '5').swap('i', '5').swap('k', '5');
      for (const [x, y] of [
        [1, 13],
        [4, 11],
        [5, 14],
        [8, 11],
      ] as const)
        sk.rect(x, y, 2, 1, 'w');
      sk.put(['aaaaaaa'], 8, 9);
    },
  },
  'call.cost.strike_boost': {
    ramp: ALERT,
    paint: (sk) => {
      sk.put(HELM, 0, 7);
      sk.put(MORE, 9, 1);
    },
  },
  'call.cost.noise': {
    ramp: ALERT,
    paint: (sk) => void sk.put(EYE, 2, 9).put(UP, 5, 1),
  },
  // the vault's leaves shut on its light
  'call.cost.seals': {
    ramp: TEAL,
    rows: [
      '....pppppp....', //
      '..ppppappppp..',
      '.pppppappppp..',
      '.pppppapppppp.',
      'pppppvvvvppppp',
      'pppppvAAvppppp',
      'pppppvvvvppppp',
      '.pppppapppppp.',
      '.pppppappppp..',
      '..ppppappppp..',
      '..vvvvvvvvvv..',
    ],
  },
  'call.cost.signature': {
    ramp: ALERT,
    paint: (sk) => {
      signal(sk, 7.5, 11, [3, 5.5], 'q');
      sk.rect(6, 10, 4, 3, 'Q');
      sk.put(UP, 5, 1);
    },
  },
  // a blade coming down on held ground
  'call.cost.strike': {
    ramp: ALERT,
    paint: (sk) => {
      sk.put(
        [
          '..........pp',
          '.........ppp',
          '........ppp.',
          '.......ppp..',
          '..v...ppp...',
          '...v.ppp....',
          '....vpp.....',
          '....vv......',
          '...v..v.....',
        ].map((r) => [...r].reverse().join('')),
        3,
        1,
      );
      sk.put(['..ssssss..', '.sssbbsss.', 'aaaaaaaaaaaa'], 2, 12);
    },
  },
  // more guards on every hex
  'call.cost.region_garrisons': {
    ramp: ALERT,
    paint: (sk) => {
      const small: Rows = ['...pp', '.ppp.', 'pTTp.', 'pppp.', '.vv..'];
      sk.put(small, 0, 2).put(small, 5, 9).put(small, 0, 9);
      sk.put(UP, 9, 1);
      sk.put(small, 11, 9);
    },
  },
  // the hull going under the sand
  'call.cost.buried': {
    ramp: AMBER,
    rows: [
      '......aa......', //
      '......aa......',
      '......aa......',
      '......aa......',
      '....aaaaaa....',
      '.....aaaa.....',
      '.s..s.aas..s..',
      '.ss.ss.ss.ss..',
      'ddsddsddsddsd.',
      'dddddddddddddd',
      'dddddddddddddd',
    ],
  },
  'call.cost.nothing': {
    ramp: VIOLET,
    paint: (sk) => {
      sk.ring(7.5, 7.5, 5.5, 's');
      sk.ring(7.5, 7.5, 4.6, 's');
      sk.line(4, 11, 11, 4, 's').line(4, 10, 10, 4, 's');
    },
  },
};
