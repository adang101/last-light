import type { Pod } from '../missions/garrison';
import type { FeatureId, MissionKind, ResourceId, RoomTypeId } from '../../shared/colony/types';
import { ACT_TWO_CHAPTERS, ACT_TWO_SITES } from './actTwo';

/**
 * Act I's chapters and story sites (bible: "Campaign chapters and the map of Eden", Act I table). A chapter is a
 * list of goals (each checked from the state every minute, latched once reached), a story mission or attack, and
 * what it unlocks. Text lives in the locale file under `campaign.*`.
 */

export type GoalDef =
  /** These rooms stand, finished, and none is Wrecked. */
  | { id: string; kind: 'restored'; rooms: readonly RoomTypeId[] }
  /** The Landfall Base is founded. */
  | { id: string; kind: 'founded' }
  /** A story mission or story attack is won (or that Kindling's crew is already home). */
  | { id: string; kind: 'story'; story: string; orKindling?: number }
  /** A node with this feature is held (or the board has none). */
  | { id: string; kind: 'held_feature'; feature: FeatureId }
  /** A road joins two settlements. */
  | { id: string; kind: 'linked' }
  /** A story flag is set. */
  | { id: string; kind: 'flag'; flag: string }
  /** This Vigil no longer watches. */
  | { id: string; kind: 'vigil_silent'; vigil: string }
  /** A research node is finished. */
  | { id: string; kind: 'research'; node: string }
  /** An ash hex has been restored (or none on the board can be). */
  | { id: string; kind: 'restored_ash' }
  /** Most of the crew places aboard are filled. */
  | { id: string; kind: 'staffed' }
  /** Finished, crewed Farms, Mines or Dig Sites. */
  | { id: string; kind: 'crewed'; need: number }
  /** These rooms are built aboard (finished, not Wrecked). */
  | { id: string; kind: 'built'; rooms: readonly RoomTypeId[] }
  /** A finished Mine beyond the founding ring. */
  | { id: string; kind: 'new_mine' }
  /** An irreversible choice has been made. */
  | { id: string; kind: 'choice'; choice: string }
  /** The ship's stores hold at least this much of a resource. */
  | { id: string; kind: 'stock'; resource: ResourceId; need: number }
  /** At least this many people are alive (aboard, on Eden, or away). */
  | { id: string; kind: 'population'; need: number };

export interface ChapterDef {
  n: number;
  id: string;
  nameKey: string;
  introKey: string;
  outroKey: string;
  goals: readonly GoalDef[];
  /** What the chapter opens when it begins: `missions`, `research`, `briefings`, `walls`, `turret_nests`, `shield_array`, `sensor_suite`, `point_defense`. */
  unlocks: readonly string[];
}

const c = (
  n: number,
  id: string,
  goals: readonly GoalDef[],
  unlocks: readonly string[],
): ChapterDef => ({
  n,
  id,
  nameKey: `campaign.chapter.${n}.name`,
  introKey: `campaign.chapter.${n}.intro`,
  outroKey: `campaign.chapter.${n}.outro`,
  goals,
  unlocks,
});

export const CHAPTERS: readonly ChapterDef[] = [
  c(
    1,
    'first_light',
    [
      { id: 'restore', kind: 'restored', rooms: ['reactor', 'hydroponics', 'quarters'] },
      { id: 'found', kind: 'founded' },
      { id: 'hold_first', kind: 'story', story: 'first_light' },
    ],
    [],
  ),
  c(
    2,
    'eyes_out',
    [
      { id: 'staffed', kind: 'staffed' },
      { id: 'crewed', kind: 'crewed', need: 5 },
      { id: 'pod', kind: 'story', story: 'pod' },
    ],
    ['missions'],
  ),
  c(
    3,
    'scrap_and_steel',
    [
      { id: 'salvage_lab', kind: 'built', rooms: ['mine_shaft', 'lab'] },
      { id: 'new_mine', kind: 'new_mine' },
      { id: 'stores', kind: 'stock', resource: 'alloys', need: 300 },
      { id: 'lander', kind: 'story', story: 'lander' },
    ],
    ['research', 'briefings', 'shield_array'],
  ),
  c(
    4,
    'canyon_mouth',
    [
      { id: 'wake', kind: 'choice', choice: 'wake' },
      { id: 'thaw', kind: 'population', need: 40 },
      { id: 'sentinel', kind: 'story', story: 'sentinel_line' },
    ],
    ['walls', 'turret_nests', 'sensor_suite', 'point_defense'],
  ),
];

/** A story mission's site on Eden: where it is (a ring from the landing hex), what it is fought as and what holds it. */
export interface SiteDef {
  id: string;
  /** The chapter it opens in (5: after Hold the Landfall). */
  chapter: number;
  kind: MissionKind;
  /** Distance from the landing hex. */
  ring: number;
  /** Its garrison: pods of enemy ids (the boss's pod holds `kel_vas`). */
  pods: readonly Pod[];
  boss?: boolean;
  /** The act whose story it is (absent: Act I). */
  act?: number;
  /** Only a Cinder drop can launch it. */
  drop?: boolean;
  /** Captives a hand-played mission brings out (fought as a Rescue). */
  rescue?: number;
  /** What it becomes once the race for it is lost (the probe wreck), and who holds it then. */
  lateKind?: MissionKind;
  latePods?: readonly Pod[];
  nameKey: string;
  briefKey: string;
  winKey: string;
  /** What beats it, named for the briefing (a boss with a trick to it). */
  counterKeys?: readonly string[];
}

const site = (
  id: string,
  chapter: number,
  kind: MissionKind,
  ring: number,
  pods: readonly Pod[],
  boss = false,
): SiteDef => ({
  id,
  chapter,
  kind,
  ring,
  pods,
  ...(boss ? { boss } : {}),
  nameKey: `campaign.site.${id}.name`,
  briefKey: `campaign.site.${id}.brief`,
  winKey: `campaign.site.${id}.win`,
});

export const SITES: readonly SiteDef[] = [
  site('pod', 2, 'scout', 2, [['mote', 'mote', 'skitter']]),
  site('lander', 3, 'assault', 2, [
    ['warden', 'sentry'],
    ['skitter', 'skitter', 'sentry'],
  ]),
  site('sentinel_line', 4, 'assault', 3, [
    ['warden', 'warden', 'sentry'],
    ['warden', 'sentry', 'sentry'],
  ]),
  site(
    'canyon_mouth',
    5,
    'assault',
    4,
    [
      ['kel_vas', 'warden', 'warden'],
      ['mote', 'mote', 'mote'],
      ['skitter', 'skitter', 'sentry'],
    ],
    true,
  ),
];

export const SITE_IDS: readonly string[] = SITES.map((x) => x.id);
/** A story site of either act. */
export const getSite = (id: string): SiteDef | undefined =>
  SITES.find((x) => x.id === id) ?? ACT_TWO_SITES.find((x) => x.id === id);
export const getChapter = (n: number, act = 1): ChapterDef | undefined =>
  (act >= 2 ? ACT_TWO_CHAPTERS : CHAPTERS).find((x) => x.n === n);
