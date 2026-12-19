/**
 * P3 icon parts: small hand-authored pixel grids (./ink letters) that the icon sets compose: weapons, plates,
 * gadgets, symbols. Each fits a 14 x 14 figure area (the 1 px outline grows round it on a 16 x 16 icon). `a` is the
 * icon's accent; gear and weapons are steel (`s`) with gun-metal (`g`) parts and a mark band (`a`) the gear set
 * recolours per mark.
 */
import type { Rows } from './ink';

// --- weapons (side view, muzzle to the right) -----------------------------------------------------------------
export const WEAPON: Readonly<Record<string, Rows>> = {
  // CR-7 carbine: a straight rifle, box magazine, a short rail sight
  cr7: [
    '.....gg.......', //
    'gg.sssssssssss',
    'gssssaasss....',
    'g...gs.gg.....',
    '....g..gg.....',
    '........g.....',
  ],
  // BR-9 battle rifle: longer, a fat receiver, a long straight magazine and a scope
  br9: [
    '....gggg......', //
    '.....gg.......',
    'gg.sssssssssss',
    'gssssaassss...',
    'gssg.gs.gg....',
    '.....g..gg....',
    '........gg....',
  ],
  // SMG-12: short and stubby, a fore grip and a mag in the grip
  smg12: [
    '...gg.....', //
    'ggssssssss',
    'g.saasss..',
    '...gg.g...',
    '...gg.....',
    '...g......',
  ],
  // SG-4 breacher: a pump shotgun, a fat barrel over a tube, a pump grip
  sg4: [
    'gg..ssssssssss', //
    'gsssaassssssss',
    'gs..g.gggggg..',
    '....g.........',
  ],
  // DMR-11: a long rifle with a long scope and a thin barrel
  dmr11: [
    '...gggggg.....', //
    '....g..g......',
    'gg.ssssssssssss',
    'gssssaass......',
    'g...g.gg.......',
    '.......g.......',
  ],
  // AM-50: an anti-materiel rifle, very long, a muzzle brake, a big scope and a bipod
  am50: [
    '..gggggg......', //
    '...g..g.......',
    'g.sssssssssssgg',
    'gsssaasss...g..',
    'g..g..gg..g....',
    '.........g.g...',
  ],
  // HMG-6: a belt-fed gun, a thick perforated jacket, a drum and a carry handle
  hmg6: [
    '....gggg......', //
    'g.ssssssssssss',
    'gssaass.s.s.sg',
    'gs.ggg.ssssss.',
    '...ggg.g......',
    '....g.........',
  ],
  // RL-3 Hammer: a shoulder tube with a fat rocket head and a front grip
  rl3: [
    '.....gg.......', //
    'ssssssssssssa.',
    'sgggsaassssaaa',
    'ssssssssssssa.',
    '....g..g......',
  ],
};

// --- armour plates (front, chest and pauldrons) -------------------------------------------------------------------
export const PLATE: Readonly<Record<'light' | 'medium' | 'heavy', Rows>> = {
  light: [
    '...ss..ss...', //
    '..sssssssss.',
    '.ssaassaass.',
    '.ss.ssss.ss.',
    '....ssss....',
    '....ssss....',
    '....s..s....',
    '....ssss....',
  ],
  medium: [
    '.ss......ss.', //
    'ssss.ss.ssss',
    'sssssssssss.',
    '.saassssaas.',
    '..ssssssss..',
    '..ss.ss.ss..',
    '..ssssssss..',
    '...ssssss...',
    '....ssss....',
  ],
  heavy: [
    'sss......sss', //
    'ssssssssssss',
    'ssssaaaassss',
    'sss.ssss.sss',
    '.sssssssss..',
    '.ss.ssss.ss.',
    '.ssssssssss.',
    '..ssssssss..',
    '..ss.ss.ss..',
    '...ssssss...',
  ],
};

// --- symbols ----------------------------------------------------------------------------------------------------
export const SYM: Readonly<Record<string, Rows>> = {
  chevronDown: ['a...a', 'aa.aa', '.aaa.', '..a..'],
  chevronUp: ['..a..', '.aaa.', 'aa.aa', 'a...a'],
  chevronRight: ['a...', 'aa..', '.aa.', '..aa', '.aa.', 'aa..', 'a...'],
  arrowUp: ['..a..', '.aaa.', 'aaaaa', '..a..', '..a..', '..a..'],
  arrowRight: ['...a..', '...aa.', 'aaaaaa', '...aa.', '...a..'],
  plus: ['.aa.', 'aaaa', 'aaaa', '.aa.'],
  cross: ['..aa..', '..aa..', 'aaaaaa', 'aaaaaa', '..aa..', '..aa..'],
  star: ['..a..', '..a..', 'aaaaa', '.aaa.', '.a.a.'],
  starBig: ['...a...', '...a...', '..aaa..', 'aaaaaaa', '.aaaaa.', '..aaa..', '.aa.aa.', '.a...a.'],
  bolt: ['...aa', '..aa.', '.aaaa', 'aaaa.', '..aa.', '.aa..', '.a...'],
  reticle: [
    '...aa...', //
    '..a..a..',
    '.a....a.',
    'aa.aa.aa',
    'aa.aa.aa',
    '.a....a.',
    '..a..a..',
    '...aa...',
  ],
  reticleBig: [
    '.....aa.....', //
    '...aaaaaa...',
    '..a..aa..a..',
    '.a........a.',
    '.a........a.',
    'aaa..ww..aaa',
    'aaa..ww..aaa',
    '.a........a.',
    '.a........a.',
    '..a..aa..a..',
    '...aaaaaa...',
    '.....aa.....',
  ],
  eye: [
    '...aaaa...', //
    '.aawwwwaa.',
    'awwwkkwwwa',
    'awwwkkwwwa',
    '.aawwwwaa.',
    '...aaaa...',
  ],
  shield: [
    'sssssssss', //
    'swwwaawws',
    'swwwaawws',
    'swwaaaaws',
    'swwwaawws',
    '.swwaaws.',
    '..swwws..',
    '...sws...',
    '....s....',
  ],
  hex: [
    '...aaaa...', //
    '..a....a..',
    '.a......a.',
    'a........a',
    'a........a',
    '.a......a.',
    '..a....a..',
    '...aaaa...',
  ],
  hexSolid: [
    '...aaaa...', //
    '..aaaaaa..',
    '.aaaaaaaa.',
    'aaaaaaaaaa',
    'aaaaaaaaaa',
    '.aaaaaaaa.',
    '..aaaaaa..',
    '...aaaa...',
  ],
  cog: [
    '...a..a...', //
    '..aaaaaa..',
    '.aaaaaaaa.',
    'aaaa..aaaa',
    '.aa....aa.',
    '.aa....aa.',
    'aaaa..aaaa',
    '.aaaaaaaa.',
    '..aaaaaa..',
    '...a..a...',
  ],
  wrench: [
    '.........ss', //
    '........ss.',
    '.......sss.',
    '......sss..',
    '.....sss...',
    '....sss....',
    '...sss.....',
    '..sss......',
    '.ssss......',
    'ss.ss......',
    's...s......',
  ],
  syringe: [
    '.........gg', //
    '........gg.',
    '.......ww..',
    '......waw..',
    '.....waaw..',
    '....waaw...',
    '...waaw....',
    '..wwww.....',
    '.ss........',
    's..........',
  ],
  medkit: [
    '...ssss...', //
    '...s..s...',
    'wwwwwwwwww',
    'wwwwaawwww',
    'wwwaaaawww',
    'wwwaaaawww',
    'wwwwaawwww',
    'wwwwwwwwww',
  ],
  grenade: [
    '...ss..', //
    '..ssgs.',
    '.wwwww.',
    'wwwwwww',
    'waaaaaw',
    'wwwwwww',
    'wwwwwww',
    '.wwwww.',
  ],
  chip: [
    '.s.s.s.s.', //
    'sgggggggs',
    '.gaaaaag.',
    'sgawwwags',
    '.gawwwag.',
    'sgaaaaags',
    'sgggggggs',
    '.s.s.s.s.',
  ],
  turret: [
    '...ssss....', //
    '..ssssssaaa',
    '..sssssss..',
    '....gg.....',
    '....gg.....',
    '...g..g....',
    '..g....g...',
    '.g......g..',
  ],
  drone: [
    'gg.....gg', //
    'ss.....ss',
    '.s.sss.s.',
    '..sssss..',
    '..saaas..',
    '..sssss..',
    '.s..s..s.',
    'gg.....gg',
  ],
  dome: [
    '....aaaa....', //
    '..aa.aa.aa..',
    '.a..a..a..a.',
    '.aa..aa..aa.',
    'a..a..a..a.a',
    'a.aa.aa.aa.a',
    'ssssssssssss',
  ],
  flag: [
    'saaaaaa', //
    'saaaaaaa',
    'saaaaaa.',
    'saaaaaaa',
    's.......',
    's.......',
    's.......',
    'ss......',
  ],
  anchor: [
    '...aa...', //
    '..a..a..',
    '...aa...',
    'aaaaaaaa',
    '...aa...',
    '...aa...',
    'a..aa..a',
    'aa.aa.aa',
    '.aaaaaa.',
    '..aaaa..',
  ],
  rocket: [
    '......aa.', //
    '.....aaaa',
    '....sssaa',
    '...sss.a.',
    '..sss....',
    '.sss.....',
    'mss......',
    'fm.......',
  ],
  burst: ['a..a..a', '.a.a.a.', '..aaa..', 'aaafaaa', '..aaa..', '.a.a.a.', 'a..a..a'],
  flask: [
    '...ww...', //
    '...ss...',
    '...ws...',
    '..ws.s..',
    '.waaaas.',
    'waaaaaas',
    'waaaaaas',
    '.wwwwss.',
  ],
  heartbeat: ['...a......', '...a...a..', '..a.a..a..', 'aa..a.a.aa', '....a.a...', '.....a....'],
  boot: ['.sss...', '.sss...', '.sss...', '.ssss..', '.sssss.', 'ssssss.', 'ggggggg'],
  compass: [
    '...wwww...', //
    '..w....w..',
    '.w...a..w.',
    'w...aa...w',
    'w..aaa...w',
    'w...sss..w',
    'w...ss...w',
    '.w..s...w.',
    '..w....w..',
    '...wwww...',
  ],
  scythe: [
    '..aaaaa....', //
    '.aa...aaa..',
    'aa......aa.',
    'a.....n..a.',
    '.....n.....',
    '....n......',
    '...n.......',
    '..n........',
    '.n.........',
    'n..........',
  ],
  knife: [
    '.........w',
    '........ww',
    '.......ww.',
    '......ww..',
    '.....ww...',
    '..g.ww....',
    '...gg.....',
    '..gg.g....',
    '.gg.......',
    'gg........',
  ],
  uturn: [
    '..aaaa....', //
    '.a....a...',
    'a......a..',
    'a......a..',
    'a.....aaa.',
    'a......a..',
    '...........',
  ],
  map: [
    'ss.ss..ss', //
    'sssssssss',
    'ss.sa.sss',
    'ss.aaasss',
    'ss.sa.sss',
    'ss.ss.sss',
    'sssssssss',
    's..ss..ss',
  ],
  pin: ['.aaa.', 'aawaa', 'aaaaa', '.aaa.', '..a..'],
  hood: [
    '...zzzz...', //
    '..zzzzzz..',
    '.zzz..zzz.',
    '.zz.aa.zz.',
    '.zz....zz.',
    'zzz....zzz',
    'zzzz..zzzz',
    'zzzzzzzzzz',
  ],
  wall: ['ssssss', 's.ss.s', 'ssssss', 'ss.sss', 'ssssss'],
  radar: [
    '...wwww...', //
    '..w....w..',
    '.w.a....w.',
    'w...a....w',
    'w....aa..w',
    'w..a.aa..w',
    'w........w',
    '.w.....aw.',
    '..w....w..',
    '...wwww...',
  ],
  signal: ['....aa', '..aa..', '.a..aa', 'a.aa..', 'a.a.aa', 'a.a.a.'],
  banner: ['saaaa', 'saaaa', 'saaaa', 'sa.aa', 'sa..a', 's....', 's....'],
};

/** Mark pips: 1 to 3 upright 1 x 3 bars, two px apart (gear marks, research I and II). */
export function pipRows(n: number, ch = 'w'): Rows {
  const w = n * 2 - 1;
  const row = Array.from({ length: w }, (_, i) => (i % 2 === 0 ? ch : '.')).join('');
  return [row, row, row];
}
