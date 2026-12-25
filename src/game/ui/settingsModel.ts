/**
 * The Settings sheet's rows (M4h), pure: one row for each option. A tap moves a row to its next value. The change
 * applies at once; a row marked `restart` changes how everything is drawn, so its scene starts again.
 */
import { t } from '../../i18n';
import {
  BATTLE_SPEEDS,
  PALETTES,
  TEXT_SIZES,
  RELAXED_TIMERS,
  readSettings,
  writeSetting,
  type RelaxedTimers,
} from '../settings';

export interface SettingRow {
  id: 'textSize' | 'font' | 'palette' | 'contrast' | 'motion' | 'speed' | 'timers' | 'overlay';
  /** The scene draws itself again to show the new value. */
  restart?: boolean;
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
      id: 'textSize',
      restart: true,
      label: t('ui.settings.text_size'),
      detail: t('ui.settings.text_size_detail'),
      value: t('ui.settings.percent', { n: Math.round(s.textSize * 100) }),
      next: () => writeSetting('textSize', after(TEXT_SIZES, s.textSize)),
    },
    {
      id: 'font',
      restart: true,
      label: t('ui.settings.font'),
      detail: t('ui.settings.font_detail'),
      value: onOff(s.legibleFont),
      next: () => writeSetting('legibleFont', !s.legibleFont),
    },
    {
      id: 'palette',
      restart: true,
      label: t('ui.settings.palette'),
      detail: t('ui.settings.palette_detail'),
      value: t(`ui.settings.palette_${s.palette}`),
      next: () => writeSetting('palette', after(PALETTES, s.palette)),
    },
    {
      id: 'contrast',
      restart: true,
      label: t('ui.settings.contrast'),
      detail: t('ui.settings.contrast_detail'),
      value: onOff(s.highContrast),
      next: () => writeSetting('highContrast', !s.highContrast),
    },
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
