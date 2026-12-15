/**
 * The mission briefing (pure): the sheet the player reads before sending a squad. It lists the squad, the doctrine
 * and the mode, the odds with every modifier (`briefingOdds`), the intel and a nudge to scout, the time out, on target
 * and back, the loot to expect and the garrison as the intel gives it. The Launch action is judged by the colony
 * rules (`canPerform`); a refusal shows the rule's reason.
 */
import {
  DOCTRINES,
  INTEL_BONUS,
  INTEL_FULL_MINUTES,
  MAX_SQUAD,
  MIN_SQUAD,
  MISSION_MINUTES,
  MISSION_XP,
} from '../../data/missions/balance';
import { t } from '../../i18n';
import {
  alertTier,
  autoXp,
  briefingOdds,
  canPerform,
  departureFor,
  garrisonOf,
  intelOf,
  isWounded,
  lootFor,
  soldierStrength,
} from '../../shared/colony';
import type {
  ColonyAction,
  ColonyState,
  Doctrine,
  IntelLevel,
  MissionKind,
  MissionMode,
  MissionOdds,
} from '../../shared/colony';
import { colonistName, isAboard } from '../../shared/colony/colonists';
import { parseHexKey } from '../../shared/eden/hex';
import { edenIndex, hexAt } from '../../shared/eden/rules';
import { getTerrainDef } from '../../data/eden/terrain';
import type { ClassId, RankId } from '../../shared/types';
import type { Row } from '../colony/colonyText';
import type { SheetAction, SheetModel } from '../eden/sheetModel';
import { hexLabel, lootText, spanText } from './squadText';

export const DOCTRINE_ORDER: readonly Doctrine[] = ['cautious', 'standard', 'aggressive'];
export const MODES: readonly MissionMode[] = ['auto', 'manual'];

/** What the player has chosen so far in a briefing. */
export interface Draft {
  soldierIds: string[];
  doctrine: Doctrine;
  mode: MissionMode;
}

export interface SquadCandidate {
  id: string;
  name: string;
  classId: ClassId;
  rank: RankId;
  wounded: boolean;
  strength: number;
}

/** Soldiers who could go: on the roster, aboard and not out on a mission. Ready first (strongest first), then wounded. */
export function squadCandidates(state: ColonyState, minute: number): SquadCandidate[] {
  const out: SquadCandidate[] = [];
  for (const c of state.colonists) {
    const r = c.soldier;
    if (!r?.active || !isAboard(state, c)) continue;
    out.push({
      id: c.id,
      name: colonistName(c, t),
      classId: r.classId,
      rank: r.rank,
      wounded: isWounded(r, minute),
      strength: soldierStrength(r, minute),
    });
  }
  return out.sort(
    (a, b) =>
      Number(a.wounded) - Number(b.wounded) ||
      b.strength - a.strength ||
      a.name.localeCompare(b.name),
  );
}

/** Ready soldiers the briefing offers by default: the strongest `MAX_SQUAD`, with an Engineer in for a Capture. */
export function defaultDraft(state: ColonyState, kind: MissionKind, minute: number): Draft {
  const ready = squadCandidates(state, minute).filter((c) => !c.wounded);
  let pick = ready.slice(0, MAX_SQUAD);
  if (kind === 'capture' && !pick.some((c) => c.classId === 'engineer')) {
    const engineer = ready.find((c) => c.classId === 'engineer');
    if (engineer && pick.length > 0) pick = [...pick.slice(0, MAX_SQUAD - 1), engineer];
  }
  return { soldierIds: pick.map((c) => c.id), doctrine: 'standard', mode: 'auto' };
}

/**
 * Whether the colony rules would take this launch now; a refusal carries the rule's reason, with a plainer one when
 * the roster simply has fewer than four ready soldiers.
 */
export function launchAvailability(
  state: ColonyState,
  kind: MissionKind,
  hex: string,
  draft: Draft,
  minute: number,
): { enabled: boolean; reasonKey?: string } {
  const check = canPerform(state, launchAction(kind, hex, draft), minute);
  if (check.ok) return { enabled: true };
  if (check.error === 'colony.error.mission_bad_squad') {
    const ready = squadCandidates(state, minute).filter((c) => !c.wounded).length;
    if (ready < MIN_SQUAD) return { enabled: false, reasonKey: 'ui.squads.reason.too_few' };
  }
  return { enabled: false, reasonKey: check.error };
}

export const launchAction = (kind: MissionKind, hex: string, d: Draft): ColonyAction => ({
  type: 'launchMission',
  kind,
  hex,
  soldierIds: d.soldierIds,
  mode: d.mode,
  doctrine: d.doctrine,
});

/** Does the draft hold an Engineer (a Capture needs one)? */
export const hasEngineer = (state: ColonyState, d: Draft): boolean =>
  d.soldierIds.some(
    (id) => state.colonists.find((c) => c.id === id)?.soldier?.classId === 'engineer',
  );

/** The pods of a garrison as the intel shows them: nothing, a count, or every pod's make-up. */
export function garrisonRows(
  state: ColonyState,
  kind: MissionKind,
  hex: string,
  intel: IntelLevel,
): Row[] {
  if (intel === 'none') return [{ kind: 'dim', text: t('ui.squads.brief.garrison_unknown') }];
  const pods = garrisonOf(state, kind, hex);
  if (intel === 'partial') {
    return [{ kind: 'text', text: t('ui.squads.brief.garrison_pods', { count: pods.length }) }];
  }
  return pods.map((pod, i) => {
    const counts = new Map<string, number>();
    for (const e of pod) counts.set(e, (counts.get(e) ?? 0) + 1);
    const list = [...counts]
      .map(([id, n]) => (n > 1 ? `${n} ${t(`enemy.${id}.name`)}` : t(`enemy.${id}.name`)))
      .join(', ');
    return { kind: 'text' as const, text: t('ui.squads.brief.garrison_pod', { n: i + 1, list }) };
  });
}

/** The "scout first" line under the odds: how much more intel is worth, or how long the full intel lasts. */
export function intelNudge(
  state: ColonyState,
  hex: string,
  intel: IntelLevel,
  minute: number,
): Row {
  if (intel === 'none') {
    return {
      kind: 'warn',
      text: t('ui.squads.brief.nudge_none', {
        partial: INTEL_BONUS.partial,
        full: INTEL_BONUS.full,
      }),
    };
  }
  if (intel === 'partial') {
    return {
      kind: 'warn',
      text: t('ui.squads.brief.nudge_partial', { gain: INTEL_BONUS.full - INTEL_BONUS.partial }),
    };
  }
  const at = state.intel[hex] ?? minute;
  return {
    kind: 'dim',
    text: t('ui.squads.brief.intel_fresh', { time: spanText(INTEL_FULL_MINUTES - (minute - at)) }),
  };
}

const signed = (n: number): string => (n > 0 ? `+${n}%` : `${n}%`);

export interface Briefing {
  sheet: SheetModel;
  /** The odds of the chosen squad; null while fewer than one soldier is chosen. */
  odds: MissionOdds | null;
  intel: IntelLevel;
  /** Minutes until the squad is on the target, and from the target back home. */
  outMinutes: number;
  backMinutes: number;
  /** Minutes the work takes on target (auto only; a hand-played battle has no fixed time). */
  workMinutes: number | null;
  loot: ReturnType<typeof lootFor>;
  launch: { enabled: boolean; reasonKey?: string };
}

export function briefingModel(
  state: ColonyState,
  kind: MissionKind,
  hex: string,
  draft: Draft,
  minute: number,
): Briefing | null {
  const target = parseHexKey(hex);
  const h = hexAt(edenIndex(state.eden), hex);
  if (!target || !h) return null;
  const intel = intelOf(state, hex, minute);
  const doctrine = DOCTRINES[draft.doctrine];
  const dep = departureFor(state, target, minute);
  const outMinutes = Math.max(0, dep.departAt - minute) + dep.descent + dep.ground;
  const backMinutes = dep.descent + dep.ground;
  const auto = draft.mode === 'auto';
  const workMinutes = auto ? Math.ceil(MISSION_MINUTES[kind] * doctrine.duration) : null;
  const loot = lootFor(kind, 'success', auto, draft.doctrine, h.feature);
  const odds =
    draft.soldierIds.length > 0
      ? briefingOdds(
          state,
          { kind, hex, soldierIds: draft.soldierIds, supportId: null, doctrine: draft.doctrine },
          minute,
        )
      : null;

  const launch = launchAvailability(state, kind, hex, draft, minute);

  const terrain = t(getTerrainDef(h.terrain).nameKey);
  const site = h.feature ? `${t(`eden.feature.${h.feature}`)}, ${terrain}` : terrain;
  const rows: Row[] = [
    {
      kind: 'title',
      text: t('ui.squads.brief.title', { kind: t(`mission.kind.${kind}`), hex: hexLabel(hex) }),
    },
    { kind: 'sub', text: site },
    {
      kind: 'sub',
      text: odds
        ? t('ui.squads.brief.summary', {
            chance: odds.chance,
            out: spanText(outMinutes),
            back: spanText(backMinutes),
          })
        : t('ui.squads.brief.summary_none'),
    },
  ];
  rows.push({ kind: 'head', text: t('ui.squads.brief.odds') });
  if (odds) {
    rows.push({ kind: 'kv', text: t('ui.squads.brief.chance'), value: `${odds.chance}%` });
    rows.push({ kind: 'bar', text: '', frac: odds.chance / 100 });
    const p = odds.parts;
    rows.push({
      kind: 'kv',
      text: t(
        intel === 'none' ? 'ui.squads.brief.part_force_blind' : 'ui.squads.brief.part_force',
        {
          strength: Math.round(odds.strength),
          garrison: Math.round(odds.garrison),
        },
      ),
      value: signed(p.base - 50),
    });
    rows.push({
      kind: 'kv',
      text: t('ui.squads.brief.part_intel', { level: t(`ui.squads.intel.${intel}`) }),
      value: signed(p.intel),
    });
    rows.push({
      kind: 'kv',
      text: t('ui.squads.brief.part_doctrine', {
        doctrine: t(`ui.squads.doctrine.${draft.doctrine}`),
      }),
      value: signed(p.doctrine),
    });
    rows.push({
      kind: 'kv',
      text: t('ui.squads.brief.part_alert', { tier: alertTier(state) }),
      value: signed(p.alert),
    });
  } else {
    rows.push({ kind: 'dim', text: t('ui.squads.brief.no_odds') });
  }
  rows.push(intelNudge(state, hex, intel, minute));

  rows.push({
    kind: 'head',
    text: t('ui.squads.brief.squad', { count: draft.soldierIds.length, max: MAX_SQUAD }),
  });
  if (kind === 'capture') {
    const engineer = hasEngineer(state, draft);
    rows.push({
      kind: engineer ? 'dim' : 'warn',
      text: t(engineer ? 'ui.squads.brief.engineer_ok' : 'ui.squads.brief.engineer_needed'),
    });
  }
  if (draft.soldierIds.length === 0)
    rows.push({ kind: 'dim', text: t('ui.squads.brief.no_squad') });
  for (const id of draft.soldierIds) {
    const c = state.colonists.find((x) => x.id === id);
    if (!c?.soldier) continue;
    rows.push({
      kind: 'kv',
      text: colonistName(c, t),
      value: `${t(`class.${c.soldier.classId}.name`)}${isWounded(c.soldier, minute) ? `, ${t('ui.squads.brief.wounded_tag')}` : ''}`,
    });
  }

  rows.push({ kind: 'head', text: t('ui.squads.brief.plan') });
  rows.push({
    kind: 'dim',
    text: t(`ui.squads.doctrine.${draft.doctrine}.effect`, {
      chance: signed(doctrine.chance),
      loot: Math.round(doctrine.loot * 100),
      time: Math.round(doctrine.duration * 100),
    }),
  });
  rows.push({ kind: 'dim', text: t(`ui.squads.mode.${draft.mode}.effect`) });
  rows.push({ kind: 'kv', text: t('ui.squads.brief.out'), value: spanText(outMinutes) });
  rows.push({
    kind: 'kv',
    text: t('ui.squads.brief.on_target'),
    value: workMinutes === null ? t('ui.squads.brief.by_hand') : spanText(workMinutes),
  });
  rows.push({ kind: 'kv', text: t('ui.squads.brief.back'), value: spanText(backMinutes) });
  const lootLine = lootText(loot);
  rows.push({
    kind: 'kv',
    text: t('ui.squads.brief.loot'),
    value: lootLine || t('ui.squads.brief.loot_none'),
  });
  rows.push({
    kind: 'kv',
    text: t('ui.squads.brief.xp'),
    value: String(auto ? autoXp(kind, 'success') : MISSION_XP[kind]),
  });
  rows.push({ kind: 'head', text: t('ui.squads.brief.garrison') });
  rows.push(...garrisonRows(state, kind, hex, intel));

  const act = (a: SheetAction): SheetAction => a;
  const actions: SheetAction[] = [
    act({
      id: 'launch',
      labelKey: 'ui.squads.action.launch',
      enabled: launch.enabled,
      ...(launch.reasonKey ? { reasonKey: launch.reasonKey } : {}),
      primary: true,
      command: { kind: 'dispatch', action: launchAction(kind, hex, draft) },
    }),
    act({
      id: 'squad',
      labelKey: 'ui.squads.action.squad',
      vars: { count: draft.soldierIds.length },
      enabled: true,
      command: { kind: 'ui', id: 'brief_squad' },
    }),
    act({
      id: 'doctrine',
      labelKey: 'ui.squads.action.doctrine',
      vars: { doctrine: t(`ui.squads.doctrine.${draft.doctrine}`) },
      enabled: true,
      command: { kind: 'ui', id: 'brief_doctrine' },
    }),
    act({
      id: 'mode',
      labelKey: `ui.squads.action.mode_${draft.mode}`,
      enabled: true,
      command: { kind: 'ui', id: 'brief_mode' },
    }),
    act({
      id: 'back',
      labelKey: 'ui.squads.action.back',
      enabled: true,
      command: { kind: 'ui', id: 'brief_back' },
    }),
  ];
  return {
    sheet: { rows, actions },
    odds,
    intel,
    outMinutes,
    backMinutes,
    workMinutes,
    loot,
    launch,
  };
}

/** The next doctrine in the cycle (cautious, standard, aggressive). */
export const nextDoctrine = (d: Doctrine): Doctrine =>
  DOCTRINE_ORDER[(DOCTRINE_ORDER.indexOf(d) + 1) % DOCTRINE_ORDER.length]!;

export const nextMode = (m: MissionMode): MissionMode => (m === 'auto' ? 'manual' : 'auto');

/** Toggle a soldier in or out of the draft; refuses a sixth. Returns the new draft and whether it changed. */
export function toggleSoldier(d: Draft, id: string): { draft: Draft; changed: boolean } {
  if (d.soldierIds.includes(id)) {
    return { draft: { ...d, soldierIds: d.soldierIds.filter((x) => x !== id) }, changed: true };
  }
  if (d.soldierIds.length >= MAX_SQUAD) return { draft: d, changed: false };
  return { draft: { ...d, soldierIds: [...d.soldierIds, id] }, changed: true };
}
