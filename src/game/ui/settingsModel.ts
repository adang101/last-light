/**
 * The Settings sheet's rows (M4h), pure: one row for each option that does something today. Text size, legible font,
 * colour-blind palette and high contrast are stored (see `settings.ts`) and get their rows when they are drawn.
 * A tap moves a row to its next value and the change applies at once.
 */
import { t } from '../../i18n';
import {
  BATTLE_SPEEDS,
  RELAXED_TIMERS,
  readSettings,
  writeSetting,
  type RelaxedTimers,
} from '../settings';

export interface SettingRow {
  id: 'motion' | 'speed' | 'timers' | 'overlay';
  label: string;
  detail: string;
  /** The value now. */
  value: string;
  /** Take the next value. */
  next: () => void;
}

export interface SettingsContext {
  /** A colony's own relaxed-timers mode, which is a rule input: the sheet shows it and changes it through the colony. */
  timers?: { mode: RelaxedTimers; set: (mode: RelaxedTimers) => void };
  /** The war table draws the Signature overlay (Act II). */
  signal?: boolean;
}

export const after = <T>(list: readonly T[], value: T): T =>
  list[(list.indexOf(value) + 1) % list.length]!;

const onOff = (on: boolean): string => t(on ? 'ui.settings.on' : 'ui.settings.off');

export function settingsRows(ctx: SettingsContext = {}): SettingRow[] {
  const s = readSettings();
  const mode = ctx.timers?.mode ?? s.relaxedTimers;
  const rows: SettingRow[] = [
    {
      id: 'motion',
      label: t('ui.settings.motion'),
      detail: t('ui.settings.motion_detail'),
      value: onOff(s.reducedMotion),
      next: () => writeSetting('reducedMotion', !s.reducedMotion),
    },
    {
      id: 'speed',
      label: t('ui.settings.speed'),
      detail: t('ui.settings.speed_detail'),
      value: t(`ui.settings.speed_${s.battleSpeed}`),
      next: () => writeSetting('battleSpeed', after(BATTLE_SPEEDS, s.battleSpeed)),
    },
    {
      id: 'timers',
      label: t('ui.settings.timers'),
      detail: t(`ui.settings.timers_${mode}_detail`),
      value: t(`ui.settings.timers_${mode}`),
      next: () => {
        const to = after(RELAXED_TIMERS, mode);
        if (ctx.timers) ctx.timers.set(to);
        else writeSetting('relaxedTimers', to);
      },
    },
  ];
  if (ctx.signal) {
    rows.push({
      id: 'overlay',
      label: t('ui.settings.overlay'),
      detail: t('ui.settings.overlay_detail'),
      value: onOff(s.signalOverlay),
      next: () => writeSetting('signalOverlay', !s.signalOverlay),
    });
  }
  return rows;
}
