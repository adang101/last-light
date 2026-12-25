/**
 * Small text helpers the Squads screens share (pure): spans of minutes, place names, loot lists and soldier names.
 * Every word comes from a string key.
 */
import { getArchetype } from '../../data/calls';
import type { ArchetypeId } from '../../data/calls';
import type { MissionKind } from '../../shared/colony';
import { t } from '../../i18n';
import { RESOURCE_IDS } from '../../shared/colony';
import type { ColonyState, Colonist, ResourceId } from '../../shared/colony';
import { colonistName } from '../../shared/colony/colonists';

export { compassOf, placeLabel } from '../colony/placeText';

/** "45 min", "2 h", "1 h 30 min" for whole minutes (never negative). */
export function spanText(minutes: number): string {
  const m = Math.max(0, Math.ceil(minutes));
  if (m < 60) return t('ui.squads.span_m', { m });
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? t('ui.squads.span_h', { h }) : t('ui.squads.span_hm', { h, m: rest });
}

/** The colour band of a chance (bible: green from 70%, amber 40 to 69, red below 40). */
export const chanceBand = (chance: number): 'good' | 'mid' | 'bad' =>
  chance >= 70 ? 'good' : chance >= 40 ? 'mid' : 'bad';

/** "72% (good)": a chance is never told by its bar's colour alone (M4h). */
export const chanceText = (chance: number): string =>
  t('ui.odds.value', { chance, band: t(`ui.odds.band.${chanceBand(chance)}`) });

/** A risk in the same words: the band is how good the number is for the player, so a low risk reads "good". */
export const riskText = (chance: number): string =>
  t('ui.odds.value', { chance, band: t(`ui.odds.band.${chanceBand(100 - chance)}`) });

/** "90 Alloys, 54 Rations" for the amounts above zero (empty when none). */
/** What a mission is called: a call's own name (M4k), else its kind's. */
export const kindName = (m: { kind: MissionKind | 'defense'; callKind?: ArchetypeId }): string =>
  m.callKind ? t(getArchetype(m.callKind).nameKey) : t(`mission.kind.${m.kind}`);

export function lootText(loot: Partial<Record<ResourceId, number>>): string {
  return RESOURCE_IDS.filter((id) => (loot[id] ?? 0) > 0)
    .map((id) => t('colony.report.made', { amount: loot[id], resource: t(`resource.${id}.name`) }))
    .join(', ');
}

/** A colonist's name by id, looked up in the states in order ("?" when none has them). */
export function nameOf(id: string, ...states: readonly Pick<ColonyState, 'colonists'>[]): string {
  for (const s of states) {
    const c: Colonist | undefined = s.colonists.find((x) => x.id === id);
    if (c) return colonistName(c, t);
  }
  return '?';
}
