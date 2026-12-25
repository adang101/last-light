/** The Settings rows as a `PickList`, shared by the title screen and the colony (M4h). */
import { t } from '../../i18n';
import type { PickOptions, PickRow } from '../colony/PickList';
import { settingsRows, type SettingsContext } from './settingsModel';

export const settingsPickRows = (ctx: SettingsContext, changed: () => void): PickRow[] =>
  settingsRows(ctx).map((r) => ({
    id: r.id,
    label: r.label,
    detail: r.detail,
    tag: r.value,
    keepOpen: true,
    onPick: () => {
      r.next();
      changed();
    },
  }));

export const settingsSheetOptions = (ctx: SettingsContext, changed: () => void): PickOptions => ({
  title: t('ui.settings.title'),
  rows: settingsPickRows(ctx, changed),
});
