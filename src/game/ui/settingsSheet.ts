/** The Settings rows as a `PickList`, shared by the title screen and the colony (M4h). */
import { t } from '../../i18n';
import type { PickOptions, PickRow } from '../colony/PickList';
import { settingsRows, type SettingsContext } from './settingsModel';

/** `changed` redraws the rows in place; `restart` starts the scene again, for what changes how it is drawn. */
export const settingsPickRows = (
  ctx: SettingsContext,
  changed: () => void,
  restart: () => void,
): PickRow[] =>
  settingsRows(ctx).map((r) => ({
    id: r.id,
    label: r.label,
    detail: r.detail,
    tag: r.value,
    keepOpen: true,
    onPick: () => {
      r.next();
      if (r.restart) restart();
      else changed();
    },
  }));

export const settingsSheetOptions = (
  ctx: SettingsContext,
  changed: () => void,
  restart: () => void,
): PickOptions => ({
  title: t('ui.settings.title'),
  rows: settingsPickRows(ctx, changed, restart),
});
