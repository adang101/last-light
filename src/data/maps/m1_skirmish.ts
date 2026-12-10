import type { MapDef } from '../../shared/battle/types';

/**
 * M1 skirmish, 10x10. Legend: `.` open, `h` half cover, `F` full cover, `^` high ground,
 * `~` hazard, `D` destructible. y grows downward; the squad starts on the bottom row.
 * Pods start beyond vision range (8) of every spawn so they wake only when scouted.
 */
export const M1_SKIRMISH: MapDef = {
  id: 'm1_skirmish',
  nameKey: 'map.m1_skirmish.name',
  width: 10,
  height: 10,
  rows: [
    '..~.......',
    '....h..F..',
    '.h....^...',
    '...F....h.',
    '.....h....',
    '.h..D..F..',
    '....F....~',
    '..h...h...',
    '..........',
    '..........',
  ],
  soldierSpawns: [
    { x: 3, y: 9 },
    { x: 4, y: 9 },
    { x: 5, y: 9 },
    { x: 6, y: 9 },
  ],
  pods: [
    {
      id: 'motes',
      units: [
        { defId: 'mote', pos: { x: 1, y: 0 } },
        { defId: 'mote', pos: { x: 1, y: 1 } },
        { defId: 'mote', pos: { x: 2, y: 1 } },
      ],
    },
    {
      id: 'skitter_warden',
      units: [
        { defId: 'warden', pos: { x: 6, y: 0 }, leader: true },
        { defId: 'skitter', pos: { x: 5, y: 0 } },
      ],
    },
    {
      id: 'warden_pair',
      units: [
        { defId: 'warden', pos: { x: 8, y: 0 } },
        { defId: 'warden', pos: { x: 9, y: 1 } },
      ],
    },
  ],
};
