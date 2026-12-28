/**
 * The Codex (M4h): what the colony has met, as sections of entries. Pure and read from the state; the only thing kept
 * elsewhere is what the player has read (the "New" marks, on the device). Only what has been met is listed: the rest
 * is a count, and counts never run past the act the story is in.
 */
import { gesture } from '../ui/pointer';
import { ACT_TWO_SITES } from '../../data/campaign/actTwo';
import { SITES } from '../../data/campaign/chapters';
import { BOSS_UNITS, ENEMIES, PLOUGH_UNITS } from '../../data/enemies';
import { t } from '../../i18n';
import type { ColonyState } from '../../shared/colony';
import { WREN_SIGNAL_FLAG } from '../../shared/signal/actions';
import type { EnemyDef } from '../../shared/types';
import { TIPS, type TipId } from '../colony/tips';
import { onOneSheet } from '../story/pages';
import { speakerName, EVENT_SPEAKER, type CardModel } from '../story/storyModel';
import { STORY_CAST, storyKeys, type StoryCast } from '../story/art';
import { reached, seenCards } from './cards';

export const CODEX_SECTIONS = [
  'archive',
  'units',
  'logs',
  'kindlings',
  'places',
  'people',
  'tutorials',
] as const;
export type CodexSectionId = (typeof CODEX_SECTIONS)[number];

export interface CodexEntry {
  id: string;
  title: string;
  /** The line under the title in a list. */
  detail: string;
  /** The page, a paragraph a row. */
  body: string[];
  /** A texture key shown with it; `unit:<id>` is drawn when the page opens. */
  art?: string;
  /** A story card that can be played again. */
  replay?: CardModel;
}

export interface CodexSection {
  id: CodexSectionId;
  title: string;
  entries: CodexEntry[];
  /** "3 of 9 found"; absent where there is nothing to count. */
  count?: string;
}

export interface CodexContext {
  /** Has this device shown the tip? */
  tipSeen(id: TipId): boolean;
}

/** Every Aegis unit there is a file for. */
export const AEGIS_UNITS: readonly EnemyDef[] = [
  ...ENEMIES.filter((u) => u.faction === 'vael'),
  ...BOSS_UNITS,
  ...PLOUGH_UNITS,
];

const ALL_SITES = [...SITES, ...ACT_TWO_SITES];

/** The units met: what the state has noted, and (for a save from before it did) what the story's wins prove. */
export function metUnits(state: ColonyState): ReadonlySet<string> {
  const met = new Set(state.met ?? []);
  for (const site of ALL_SITES) {
    if (!state.campaign.won.includes(site.id)) continue;
    for (const pod of site.pods) for (const id of pod) met.add(id);
  }
  return met;
}

const entry = (
  id: string,
  title: string,
  body: string[],
  more: Partial<CodexEntry> = {},
): CodexEntry => ({ id, title, detail: body[0] ?? '', body, ...more });

const counted = (have: number, total: number): string => t('ui.codex.found', { have, total });

const section = (id: CodexSectionId, entries: CodexEntry[], total?: number): CodexSection => ({
  id,
  title: t(`ui.codex.section.${id}`),
  entries,
  ...(total !== undefined && total > 0 ? { count: counted(entries.length, total) } : {}),
});

function archive(state: ColonyState): CodexSection {
  const at = reached(state);
  // the first comes home with Takeda's survey team, at the end of chapter 8
  const entries = at.convoy
    ? [entry('fragment:1', t('codex.fragment.1.title'), [t('codex.fragment.1.text')])]
    : [];
  return section('archive', entries, at.second ? 1 : 0);
}

function unitFile(u: EnemyDef): CodexEntry {
  const does = u.id === 'kel_vas' ? 'ui.codex.unit.kel_vas.does' : u.behaviorKey;
  const beats = u.id === 'kel_vas' ? 'ui.codex.unit.kel_vas.beats' : u.counterKey;
  return entry(
    `unit:${u.id}`,
    t(u.nameKey),
    [
      t('ui.codex.unit.stats', { hp: u.hp ?? 0, shield: u.shield ?? 0, armor: u.armor ?? 0 }),
      t('ui.codex.unit.does', { text: t(does) }),
      t('ui.codex.unit.beats', { text: t(beats) }),
    ],
    { art: `unit:${u.id}`, detail: t(does) },
  );
}

function units(state: ColonyState): CodexSection {
  const met = metUnits(state);
  const act = Math.max(1, state.campaign.act);
  const due = AEGIS_UNITS.filter((u) => u.firstSeenAct <= act || met.has(u.id));
  return section('units', due.filter((u) => met.has(u.id)).map(unitFile), due.length);
}

/** Wren's logs: each with the act it belongs to and whether the story has got there. */
function logs(state: ColonyState): CodexSection {
  const at = reached(state);
  const c = state.campaign;
  const all: [id: string, act: 1 | 2, open: boolean][] = [
    ['arrival', 1, at.one(1)],
    ['base', 1, at.one(2)],
    ['hale', 1, at.story && c.flags.includes('hale_joined')],
    ['lander', 1, at.story && c.won.includes('lander')],
    ['line', 1, at.story && c.won.includes('sentinel_line')],
    ['night', 1, at.boss],
    ['word', 1, at.actOneDone],
    ['river', 2, at.two(6)],
    ['wreck', 2, at.two(7)],
    ['foundry', 2, at.two(8)],
    ['ash', 2, at.convoy],
    ['convoy', 2, at.plough],
    ['sweep', 2, at.actTwoDone],
  ];
  const act = at.second ? 2 : 1;
  const due = all.filter((l) => l[1] <= act);
  return section(
    'logs',
    due
      .filter((l) => l[2])
      .map(([id]) =>
        entry(`log:${id}`, t(`codex.log.${id}.title`), [t(`codex.log.${id}.text`)], {
          art: storyKeys.portrait('wren', 'neutral'),
        }),
      ),
    at.story ? due.length : 0,
  );
}

function places(state: ColonyState): CodexSection {
  const at = reached(state);
  if (!at.story) return section('places', []);
  const c = state.campaign;
  const place = (id: string): CodexEntry =>
    entry(`place:${id}`, t(`codex.place.${id}.title`), [t(`codex.place.${id}.text`)]);
  const regions: [string, boolean][] = [
    ['ember', true],
    ['ashfall_canyon', at.one(1)],
  ];
  if (at.second) regions.push(['silverrun_basin', at.two(5)], ['glass_flats', at.two(6)]);
  const sites = ALL_SITES.filter((s) => (s.act ?? 1) <= (at.second ? 2 : 1));
  const entries = [
    ...regions.filter((r) => r[1]).map((r) => place(r[0])),
    ...sites
      .filter((s) => c.won.includes(s.id))
      .map((s) => entry(`site:${s.id}`, t(s.nameKey), [t(s.briefKey), t(s.winKey)])),
  ];
  return section('places', entries, regions.length + sites.length);
}

function people(state: ColonyState): CodexSection {
  const at = reached(state);
  if (!at.story) return section('people', []);
  const c = state.campaign;
  const spoke = (who: StoryCast): boolean =>
    c.events.seen.some((id) => EVENT_SPEAKER[id] === who) ||
    c.unlocks.includes('research') ||
    at.second;
  // Wren, Hale and the commander are met in the prologue
  const cast = STORY_CAST.filter((who) => who === 'takeda' || who === 'moreau').filter(spoke);
  const met: StoryCast[] = ['wren', 'hale', 'okafor_reyes', ...cast];
  const entries = met.map((who) =>
    entry(`person:${who}`, speakerName(who), [t(`codex.person.${who}.text`)], {
      art: storyKeys.portrait(who, 'neutral'),
    }),
  );
  if (metUnits(state).has('kel_vas'))
    entries.push(
      entry('person:kel_vas', t('boss.kel_vas.name'), [t('codex.person.kel_vas.text')], {
        art: 'unit:kel_vas',
      }),
    );
  return section('people', entries, STORY_CAST.length + 1);
}

function tutorials(state: ColonyState, ctx: CodexContext): CodexSection {
  const at = reached(state);
  const met = (id: TipId): boolean => {
    if (id === 'signal') return state.campaign.flags.includes(WREN_SIGNAL_FLAG);
    if (id === 'calls') return (state.calls?.count ?? 0) > 0;
    return ctx.tipSeen(id);
  };
  // the Signal's tip is Act II's: not counted before it
  const due = TIPS.filter((tip) => tip.id !== 'signal' || at.second);
  const tips = due
    .filter((tip) => met(tip.id))
    .map((tip) => entry(`tip:${tip.id}`, t(`codex.tip.${tip.id}`), [gesture(tip.key)]));
  const cards = seenCards(state).map((card) =>
    entry(
      `card:${card.id}`,
      // a boss's introduction is named for the boss, not for the ground it stands on
      card.id === 'boss'
        ? t('ui.codex.card.boss', { name: t('boss.kel_vas.name') })
        : card.id === 'act2:plough'
          ? t('ui.codex.card.boss', { name: card.title })
          : card.title,
      card.lines.map(onOneSheet),
      { replay: card, detail: card.kicker },
    ),
  );
  return {
    ...section('tutorials', [...tips, ...cards]),
    ...(tips.length < due.length
      ? { count: t('ui.codex.tips_found', { have: tips.length, total: due.length }) }
      : {}),
  };
}

export function codexSections(state: ColonyState, ctx: CodexContext): CodexSection[] {
  return [
    archive(state),
    units(state),
    logs(state),
    section('kindlings', []),
    places(state),
    people(state),
    tutorials(state, ctx),
  ];
}
