/**
 * The Shuttle Bay sheet (pure): the shuttle's state and the five transport upgrades. A fitted one says so; one that can
 * be bought has a Buy button (the rules' own `canPerform` says whether the Alloys are there); one that waits for
 * research or Precursor salvage is dimmed with the padlock on it and says what it waits for.
 */
import { rebuildWouldStrand } from '../../shared/eden/income';
import {
  REBUILD_ALLOYS,
  REBUILD_MINUTES,
  SALVAGE_REBUILD_ALLOYS,
  SALVAGE_REBUILD_MINUTES,
  SHUTTLE_UPGRADES,
} from '../../data/eden/shuttle';
import { t } from '../../i18n';
import type { MessageVars } from '../../i18n';
import type { ColonyState } from '../../shared/colony';
import type { Row } from '../colony/colonyText';
import { getNode } from '../../data/research/nodes';
import { upgradeNode, upgradeUnlocked } from '../../shared/research/upgrades';
import { spanText } from '../squads/squadText';
import { hullAction, hullRows } from '../soldiers/armoryModel';
import { SHUTTLE_CARRY_CAP } from '../../data/eden/balance';
import { carryCap } from '../../shared/eden/shuttle';
import { colonyKeys } from '../colony/art';
import { actTwoOn } from './actTwoSheet';
import { edenKeys } from './art';
import { hullStatus, hullsOf, oddsLines, orderOptions } from './shuttleStrip';
import { availability } from './sheetModel';
import type { SheetAction, SheetModel } from './sheetModel';

/** Why an upgrade cannot be bought at all yet (before the purse comes into it), or null when it can be. */
export function upgradeLock(
  state: ColonyState,
  id: (typeof SHUTTLE_UPGRADES)[number]['id'],
): string | null {
  const def = SHUTTLE_UPGRADES.find((u) => u.id === id);
  if (!def || def.unlock !== 'research' || upgradeUnlocked(state, id)) return null;
  const node = upgradeNode(id);
  return node
    ? t('ui.eden.bay.locked_node', { node: t(getNode(node)?.nameKey ?? node) })
    : t('ui.eden.bay.locked_research');
}

/** Why the salvage rebuild is there: the purse is short, or (in the story) paying in full would strand the ship. */
const salvageKey = (state: ColonyState): string =>
  state.resources.alloys >= REBUILD_ALLOYS && rebuildWouldStrand(state)
    ? 'ui.eden.bay.salvage_strand'
    : 'ui.eden.bay.salvage';

/** A rebuild the player cannot pay says how far short they are ("Need 300 Alloys; you have 120."), not a generic refusal. */
function rebuildShortfall(state: ColonyState): { reasonKey?: string; reasonVars?: MessageVars } {
  const have = Math.floor(state.resources.alloys);
  return have < REBUILD_ALLOYS
    ? { reasonKey: 'ui.eden.bay.rebuild_short', reasonVars: { alloys: REBUILD_ALLOYS, have } }
    : {};
}

export function shuttleBayModel(state: ColonyState, minute: number): SheetModel {
  const shuttle = state.eden.shuttle;
  const hulls = hullsOf(state);
  const lost = hulls.some((h) => h.destroyed);
  const act2 = actTwoOn(state);
  const icon = (id: 'bay.shuttle' | 'shuttle_first' | 'shuttle_second') => ({
    art: { key: colonyKeys.regionIcon(id) },
  });
  const rows: Row[] = [
    { kind: 'title', text: t('ui.eden.bay.title'), ...(act2 ? icon('bay.shuttle') : {}) },
  ];
  for (const hull of hulls) {
    // A held shuttle is worded by the strip's own rule, so the two never disagree (it numbers itself when there are two).
    const held = hull.destroyed ? null : hullStatus(state, hull, minute, false);
    const text = hull.destroyed
      ? t(hulls.every((h) => h.destroyed) ? 'ui.eden.bay.state_down' : 'ui.eden.bay.state_lost')
      : t('ui.eden.bay.state_ready');
    rows.push({
      kind: 'sub',
      text:
        held ??
        (hulls.length > 1 ? t('ui.eden.shuttle.numbered', { no: hull.no, status: text }) : text),
      ...(act2 ? icon(hull.no === 1 ? 'shuttle_first' : 'shuttle_second') : {}),
    });
  }
  // Act II (M4f): the bay's tier is what one run can carry
  const carry = carryCap(state);
  if (Number.isFinite(carry)) {
    const [t1, t2, t3] = SHUTTLE_CARRY_CAP;
    rows.push({
      kind: 'kv',
      text: t('ui.eden.bay.carry'),
      value: t('ui.eden.bay.carry_value', { n: carry }),
    });
    rows.push({ kind: 'dim', text: t('ui.eden.bay.carry_tiers', { t1, t2, t3 }) });
    if (!shuttle.second) rows.push({ kind: 'dim', text: t('ui.eden.bay.second_note') });
  }
  if (lost) {
    rows.push({
      kind: 'warn',
      text: t('ui.eden.bay.rebuild', {
        alloys: REBUILD_ALLOYS,
        span: spanText(REBUILD_MINUTES),
        have: Math.floor(state.resources.alloys),
      }),
    });
    rows.push({
      kind: 'dim',
      text: t(salvageKey(state), {
        full: REBUILD_ALLOYS,
        alloys: SALVAGE_REBUILD_ALLOYS,
        span: spanText(SALVAGE_REBUILD_MINUTES),
      }),
    });
  }
  const actions: SheetAction[] = [];
  if (lost) {
    const action = { type: 'rebuildShuttle' as const };
    actions.push({
      id: 'rebuild',
      labelKey: 'ui.eden.bay.rebuild_button',
      vars: { alloys: REBUILD_ALLOYS },
      primary: true,
      ...availability(state, action, minute),
      ...rebuildShortfall(state),
      command: { kind: 'dispatch', action },
    });
    const salvage = { type: 'rebuildShuttle' as const, salvage: true };
    const have = Math.floor(state.resources.alloys);
    const offered = have < REBUILD_ALLOYS || rebuildWouldStrand(state);
    actions.push({
      id: 'salvage_rebuild',
      labelKey: 'ui.eden.bay.salvage_button',
      vars: { alloys: SALVAGE_REBUILD_ALLOYS, span: spanText(SALVAGE_REBUILD_MINUTES) },
      ...availability(state, salvage, minute),
      ...(!offered
        ? { enabled: false, reasonKey: 'colony.error.shuttle_salvage_rich' }
        : have < SALVAGE_REBUILD_ALLOYS
          ? {
              enabled: false,
              reasonKey: 'ui.eden.bay.rebuild_short',
              reasonVars: { alloys: SALVAGE_REBUILD_ALLOYS, have },
            }
          : {}),
      command: { kind: 'dispatch', action: salvage },
    });
  }
  const carries = shuttle.up.length + shuttle.down.length > 0;
  rows.push({ kind: 'head', text: t('ui.eden.bay.orders') });
  for (const line of oddsLines(state, carries)) rows.push({ kind: 'dim', text: line });
  for (const o of orderOptions(state, shuttle.nextRun, carries)) {
    rows.push({ kind: 'kv', text: o.name, value: o.selected ? t('ui.eden.bay.chosen') : o.detail });
    if (o.selected || !o.enabled) continue;
    const action = { type: 'runOrder' as const, order: o.id };
    actions.push({
      id: `order_${o.id}`,
      labelKey: `ui.eden.order.${o.id}`,
      ...availability(state, action, minute),
      command: { kind: 'dispatch', action },
    });
  }
  rows.push({ kind: 'head', text: t('ui.eden.bay.upgrades') });
  for (const u of SHUTTLE_UPGRADES) {
    if (u.id === 'second_shuttle' && !act2) continue; // Act II's (Settler Charter): not listed before
    const owned = shuttle.upgrades.includes(u.id);
    const lock = owned ? null : upgradeLock(state, u.id);
    const name = t(u.nameKey);
    rows.push({
      kind: 'kv',
      text: name,
      value: owned
        ? t('ui.eden.bay.fitted')
        : u.salvage
          ? t('ui.eden.bay.cost_salvage', { cost: u.cost, salvage: u.salvage })
          : t('ui.eden.bay.cost', { cost: u.cost }),
      art: { key: edenKeys.upgrade(u.id), ...(lock ? { dim: true, lock: true } : {}) },
    });
    rows.push({ kind: 'dim', text: t(u.descKey) });
    if (lock) rows.push({ kind: 'warn', text: lock });
    if (owned || lock) continue;
    const action = { type: 'upgradeShuttle' as const, upgrade: u.id };
    actions.push({
      id: `buy_${u.id}`,
      labelKey: 'ui.eden.bay.buy',
      vars: { name, cost: u.cost },
      ...availability(state, action, minute),
      ...(u.salvage && Math.floor(state.resources.salvage) < u.salvage
        ? {
            enabled: false,
            reasonKey: 'ui.eden.bay.salvage_short',
            reasonVars: { salvage: u.salvage, have: Math.floor(state.resources.salvage) },
          }
        : {}),
      command: { kind: 'dispatch', action },
    });
  }
  // M4b: the Shuttle Bay's own tier (the fixed room's upgrade, 500 Alloys then 1,500 and 20 salvage). All it raises is
  // the carry cap, which Act I does not have, so the tier is not offered there.
  if (act2) {
    rows.push(...hullRows(state, 'shuttle_bay'));
    actions.push(hullAction(state, 'shuttle_bay', minute));
  }
  return { rows, actions };
}
