/**
 * Act II, *The Quiet Frontier* (M4g; bible: "Act II (M4g)", the chapter table and "Campaign in five acts"): chapters
 * 5 to 8 with their goals, the story sites, the twelve events, the courier case and the numbers of the probe wreck,
 * the Long Convoy and the Plough's approach. Text lives in the locale file under `campaign.*`.
 */
import type { ConvoyRoute } from '../../shared/colony/types';
import type { ChapterDef, GoalDef, SiteDef } from './chapters';
import type { EventDef, EventEffect } from './events';

export const ACT_TWO_FIRST_CHAPTER = 5;
export const ACT_TWO_LAST_CHAPTER = 8;
/** The finale's number: the Long Convoy, then the Plough. */
export const ACT_TWO_FINALE = 9;

/** An Act II chapter's text keys hang under `campaign.chapter.act2.<n>` (Act I already has a chapter 5). */
export const actTwoChapterId = (n: number): string => `act2.${n}`;

const chapter = (
  n: number,
  id: string,
  goals: readonly GoalDef[],
  unlocks: readonly string[] = [],
): ChapterDef => ({
  n,
  id,
  nameKey: `campaign.chapter.act2.${n}.name`,
  introKey: `campaign.chapter.act2.${n}.intro`,
  outroKey: `campaign.chapter.act2.${n}.outro`,
  goals,
  unlocks,
});

export const ACT_TWO_CHAPTERS: readonly ChapterDef[] = [
  chapter(5, 'across_the_river', [
    { id: 'dampener', kind: 'held_feature', feature: 'dampener' },
    { id: 'linked', kind: 'linked' },
  ]),
  chapter(6, 'the_wreck', [
    { id: 'wreck', kind: 'flag', flag: 'wreck_reached' },
    { id: 'wreck_choice', kind: 'choice', choice: 'wreck' },
  ]),
  chapter(
    7,
    'cinderfall',
    [
      { id: 'uplink', kind: 'vigil_silent', vigil: 'v1' },
      { id: 'oast', kind: 'research', node: 'oast_program' },
      { id: 'drop_bay', kind: 'built', rooms: ['drop_bay'] },
      { id: 'cinderfall', kind: 'story', story: 'cinderfall', orKindling: 12 },
      { id: 'first_boarding', kind: 'flag', flag: 'boarding_repelled' },
    ],
    ['cinders'],
  ),
  chapter(
    8,
    'glass_and_ash',
    [
      { id: 'survey', kind: 'story', story: 'survey_team' },
      { id: 'ash', kind: 'restored_ash' },
    ],
    ['archive_1'],
  ),
];

const site = (
  id: string,
  chapterNo: number,
  kind: SiteDef['kind'],
  pods: SiteDef['pods'],
  more: Partial<SiteDef> = {},
): SiteDef => ({
  id,
  chapter: chapterNo,
  kind,
  ring: 0,
  pods,
  act: 2,
  nameKey: `campaign.site.${id}.name`,
  briefKey: `campaign.site.${id}.brief`,
  winKey: `campaign.site.${id}.win`,
  ...more,
});

export const ACT_TWO_SITES: readonly SiteDef[] = [
  site('dampener_node', 5, 'capture', [
    ['warden', 'sentry', 'skitter'],
    ['warden', 'sentry', 'sentry'],
    ['warden', 'stalker'],
  ]),
  // A scout for the first twelve hours; after that a Skiff holds the wreck and it has to be taken (`skiffKind`).
  site('probe_wreck', 6, 'scout', [['mote', 'mote', 'skitter']], {
    lateKind: 'assault',
    latePods: [
      ['skiff', 'warden'],
      ['warden', 'sentry', 'skitter'],
    ],
  }),
  site('uplink_v1', 7, 'capture', [
    ['warden', 'sentry', 'stalker'],
    ['warden', 'sentry', 'skitter'],
  ]),
  // The first orbital drop: only a Cinder drop can go in behind the lines.
  site(
    'cinderfall',
    7,
    'sabotage',
    [
      ['sentry', 'sentry', 'stalker'],
      ['warden', 'colossus', 'skitter'],
      ['warden', 'sentry'],
    ],
    { drop: true },
  ),
  // Takeda's survey team, brought out of the glass (a Rescue map by hand).
  site(
    'survey_team',
    8,
    'assault',
    [
      ['warden', 'sentry', 'stalker'],
      ['skitter', 'skitter', 'warden'],
      ['warden', 'sentry'],
    ],
    { rescue: 3 },
  ),
  // The Plough: three legs and a core, alone on the fields it is tearing up.
  site('plough', 9, 'assault', [['plough_core', 'plough_leg', 'plough_leg', 'plough_leg']], {
    boss: true,
    counterKeys: ['legs', 'anti_armor', 'gear', 'range'].map(
      (id) => `campaign.site.plough.counter.${id}`,
    ),
  }),
];

// ---- the probe wreck -----------------------------------------------------------------------------------------------

/** A Scout has this long from the chapter's start; after it a Skiff is there first. */
export const WRECK_RACE_MINUTES = 12 * 60;
/** Stripping it: this much Precursor salvage (the cap still holds) and this much Detection; burying takes it off. */
export const WRECK_SALVAGE = 60;
export const WRECK_DETECTION = 5;

// ---- the Long Convoy ------------------------------------------------------------------------------------------------

export const CONVOY_SETTLERS = 8;
/** Each settler adds this much to the garrison of an ambush. */
export const CONVOY_SETTLER_GARRISON = 5;
/** The Aegis tier each ambush comes at. */
export const CONVOY_AMBUSH_TIER = 3;
/** A convoy on the move adds this much Signature. */
export const CONVOY_SIGNATURE = 3;
/** What the column carries in: the new settlement starts with this many Rations, so it never starts hungry. */
export const CONVOY_SUPPLIES = 600;
/** A lost ambush injures the settlers this long. */
export const CONVOY_INJURY_MINUTES = 6 * 60;
/** Each hex of the road takes this many times its travel time. */
export const CONVOY_TIME_FACTOR = 2;
/** Where the third settlement is founded: the open basin hex nearest this many hexes from the column's start. */
export const CONVOY_DISTANCE = 5;

export interface ConvoyRouteDef {
  /** Multiplies the time on the road. */
  time: number;
  ambushes: number;
  /** Detection added as the column sets out. */
  spike: number;
  /** Trust, in event points (each is 5 on the meter), moved the first time a route is chosen. */
  trust: { who: 'takeda' | 'okafor'; points: number };
}

export const CONVOY_ROUTES: Readonly<Record<ConvoyRoute, ConvoyRouteDef>> = {
  // The river road: half again as long, one ambush fewer.
  river: { time: 1.5, ambushes: 2, spike: 0, trust: { who: 'takeda', points: 1 } },
  // The highway: 30% quicker, three ambushes and a +4 Detection spike.
  highway: { time: 0.7, ambushes: 3, spike: 4, trust: { who: 'okafor', points: 1 } },
};

// ---- events ---------------------------------------------------------------------------------------------------------

const res = (resource: 'rations' | 'alloys' | 'data' | 'cryo', amount: number): EventEffect => ({
  kind: 'resource',
  resource,
  amount,
});
const trust = (
  who: 'wren' | 'okafor' | 'takeda' | 'moreau' | 'hale',
  amount: number,
): EventEffect => ({
  kind: 'trust',
  who,
  amount,
});
const morale = (amount: number): EventEffect => ({ kind: 'morale', amount });

const event = (
  id: string,
  minChapter: number,
  safe: number,
  choices: readonly (readonly EventEffect[])[],
  more: Partial<EventDef> = {},
): EventDef => ({
  id,
  minChapter,
  act: 2,
  titleKey: `campaign.event.${id}.title`,
  textKey: `campaign.event.${id}.text`,
  choices: choices.map((effects) => ({ effects })),
  safe,
  ...more,
});

/**
 * The twelve Act II events. Each has a safe choice that costs nothing, every choice moves somebody's trust, and each
 * comes only when the colony has what it speaks of.
 */
export const ACT_TWO_EVENTS: readonly EventDef[] = [
  event('sweep_echo', 5, 1, [[res('data', -20), trust('wren', 1)], [trust('okafor', 1)]], {
    needsRoom: 'lab',
  }),
  event('lamp_order', 5, 1, [
    [morale(-4), trust('wren', 1)],
    [morale(3), trust('takeda', 1)],
  ]),
  event(
    'river_seed',
    5,
    1,
    [[res('rations', -40), morale(5), trust('takeda', 1)], [trust('okafor', 1)]],
    { needsRoom: 'hydroponics' },
  ),
  event('dampener_hum', 5, 1, [[res('data', 30), trust('moreau', 1)], [trust('takeda', 1)]], {
    needs: ['dampener'],
  }),
  event('high_command_ping', 6, 1, [
    [res('data', 25), trust('okafor', 1), trust('wren', -1)],
    [trust('wren', 1)],
  ]),
  event('glass_storm', 6, 1, [
    [res('alloys', -40), trust('moreau', 1)],
    [{ kind: 'reveal', count: 2 }, trust('wren', 1)],
  ]),
  event(
    'wreck_dreams',
    6,
    1,
    [[res('cryo', -3), morale(5), trust('takeda', 1)], [trust('wren', 1)]],
    {
      requires: 'wreck_chosen',
    },
  ),
  event('cinder_oath', 7, 1, [[res('alloys', -30), trust('hale', 2)], [trust('hale', 1)]], {
    needsRoom: 'drop_bay',
    needs: ['cinder', 'hale'],
  }),
  event('home_letters', 7, 1, [
    [morale(6), trust('okafor', -1), trust('hale', 1)],
    [trust('okafor', 1)],
  ]),
  event(
    'grey_patient',
    7,
    1,
    [[res('rations', -30), { kind: 'heal' }, trust('takeda', 1)], [trust('okafor', 1)]],
    { needs: ['settlers'] },
  ),
  event(
    'watching_mote',
    8,
    1,
    [[res('data', 40), trust('moreau', 1), trust('takeda', -1)], [trust('takeda', 1)]],
    { needs: ['basin_farm'] },
  ),
  event(
    'first_harvest',
    8,
    0,
    [
      [morale(6), trust('takeda', 1)],
      [res('rations', 80), trust('okafor', 1), morale(-3)],
    ],
    { needs: ['basin_farm'] },
  ),
];

/**
 * K-07's courier case (bible: story wrecks): once K-07 is reached, hand it to Okafor-Reyes unopened, or let Wren try.
 * The story waits for the answer: it is never taken for the player.
 */
export const COURIER_EVENT: EventDef = event(
  'courier_case',
  5,
  0,
  [
    [trust('okafor', 1), trust('wren', -1)],
    [trust('wren', 1), trust('okafor', -2)],
  ],
  { waits: true },
);
/** The Kindling whose wreck carries the case. */
export const COURIER_KINDLING = 7;
