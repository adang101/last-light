/**
 * The Cryo Bay sheet (M4f, pure): the standard wake with how many it brings, its price, the beds it needs, how long
 * the thaw takes and why it cannot be ordered, then the bay's own tier. It opens from the module on the hull.
 */
import { THAW_MINUTES } from '../../data/eden/cryo';
import { t } from '../../i18n';
import type { ColonyState } from '../../shared/colony';
import { cryoBayView } from '../../shared/eden/views';
import type { SheetAction, SheetModel } from '../eden/sheetModel';
import { hullAction, hullRows } from '../soldiers/armoryModel';
import { spanText } from '../squads/squadText';
import { colonyKeys } from './art';
import type { RegionIcon } from './art';
import { hullBaysOpen } from './hullBays';
import type { Row } from './colonyText';

const art = (id: RegionIcon): NonNullable<Row['art']> => ({ key: colonyKeys.regionIcon(id) });

/** The standard wake works in any act; null only while the prologue runs. */
export function cryoSheetModel(state: ColonyState, minute: number): SheetModel | null {
  if (!hullBaysOpen(state)) return null;
  const view = cryoBayView(state);
  const held = Math.floor(state.resources.cryo);
  const rows: Row[] = [
    { kind: 'title', text: t('room.cryo_bay.name'), art: art('bay.cryo') },
    { kind: 'sub', text: t('ui.cryo.sub', { tier: view.tier }) },
  ];
  if (view.thawing) {
    const done = Math.min(1, Math.max(0, 1 - view.thawing.remaining / THAW_MINUTES));
    rows.push({ kind: 'head', text: t('ui.cryo.thawing'), art: art('thaw') });
    rows.push({ kind: 'bar', text: '', frac: done, tone: 'good' });
    rows.push({
      kind: 'text',
      text: t('ui.cryo.thawing_left', {
        n: view.thawing.count,
        time: spanText(view.thawing.remaining),
      }),
    });
  }
  rows.push({ kind: 'head', text: t('ui.cryo.wake_head'), art: art('wake') });
  rows.push({
    kind: 'kv',
    text: t('ui.cryo.wakes'),
    value: t('ui.cryo.wakes_value', { n: view.count }),
  });
  rows.push({
    kind: 'kv',
    text: t('ui.cryo.cost'),
    value: t('ui.cryo.cost_value', { cost: view.cost, have: held }),
  });
  rows.push({
    kind: 'kv',
    text: t('ui.cryo.beds'),
    value: t('ui.cryo.beds_value', { need: view.count, free: view.freeBeds }),
  });
  rows.push({ kind: 'kv', text: t('ui.cryo.time'), value: spanText(THAW_MINUTES) });
  if (view.freeWakes > 0) {
    rows.push({ kind: 'dim', text: t('ui.cryo.free_wakes', { n: view.freeWakes }) });
  }
  rows.push(...hullRows(state, 'cryo_bay'));

  const reason = view.refusal;
  const actions: SheetAction[] = [
    {
      id: 'wake',
      labelKey: 'ui.cryo.action.wake',
      vars: { n: view.count, cost: view.cost },
      enabled: reason === null,
      primary: reason === null,
      ...(reason === null
        ? {}
        : reason === 'colony.error.cryo_no_beds'
          ? {
              reasonKey: 'ui.cryo.reason.beds',
              reasonVars: { need: view.count, free: view.freeBeds },
            }
          : reason === 'colony.error.cannot_afford'
            ? { reasonKey: 'ui.cryo.reason.cryo', reasonVars: { cost: view.cost, have: held } }
            : { reasonKey: reason }),
      command: { kind: 'dispatch', action: { type: 'wake' } },
    },
    hullAction(state, 'cryo_bay', minute),
  ];
  return { rows, actions };
}
