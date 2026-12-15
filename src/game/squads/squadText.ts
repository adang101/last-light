/**
 * Small text helpers the Squads screens share (pure): spans of minutes, hex names, loot lists and soldier names.
 * Every word comes from a string key.
 */
import { t } from '../../i18n';
import { RESOURCE_IDS } from '../../shared/colony';
import type { ColonyState, Colonist, ResourceId } from '../../shared/colony';
import { colonistName } from '../../shared/colony/colonists';
import { parseHexKey } from '../../shared/eden/hex';

/** "45 min", "2 h", "1 h 30 min" for whole minutes (never negative). */
export function spanText(minutes: number): string {
  const m = Math.max(0, Math.ceil(minutes));
  if (m < 60) return t('ui.squads.span_m', { m });
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? t('ui.squads.span_h', { h }) : t('ui.squads.span_hm', { h, m: rest });
}

/** "Hex 1, -2" for a hex key ("?" when it is not one). */
export function hexLabel(key: string): string {
  const h = parseHexKey(key);
  return h ? t('ui.eden.hex.coords', { q: h.q, r: h.r }) : '?';
}

/** "90 Alloys, 54 Rations" for the amounts above zero (empty when none). */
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
