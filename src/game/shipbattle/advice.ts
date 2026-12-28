/**
 * What the screen can tell a player about their choices (no Phaser): where a free Power pip would do something, and
 * what holds the jump drive back. Read from the view; the rules are not repeated, only asked.
 */
import { EMBER_WEAPONS, EVASION_MAX, JUMP_HANDS, MAX_TICKS } from '../../data/shipbattle/balance';
import { POWER_SYSTEMS, type PowerSystem, type ShipBattleView } from '../../shared/shipbattle';

/** The systems a free pip would change something in. Empty: nothing is free, or nothing would use it. */
export function powerTakers(view: ShipBattleView): PowerSystem[] {
  const e = view.ember;
  const { pips, max, free } = e.power;
  if (view.result !== null || free <= 0) return [];
  const missiles = e.weapons.find((w) => w.id === 'missiles');
  const gunTop = Math.max(
    ...EMBER_WEAPONS.filter((w) => w.kind === 'deck' || missiles?.ammo !== 0).map((w) => w.mount),
  );
  return POWER_SYSTEMS.filter((k) => {
    const have = pips[k];
    if (have >= max[k]) return false;
    // two pips make a layer of Flak: one that completes nothing does nothing
    if (k === 'flak') return Math.floor(Math.min(max[k], have + free) / 2) > Math.floor(have / 2);
    if (k === 'guns') return have < gunTop;
    if (k === 'engines') return e.evasion < EVASION_MAX || e.jump.shown;
    return true;
  });
}

export type DriveCause = 'wrecked' | 'empty' | 'reactor' | 'short' | null;
export type DriveHelp = 'bridge' | 'engines' | 'reactor' | null;

export interface DriveAdvice {
  /** Seconds left at this rate, or null: it has stopped. */
  seconds: number | null;
  /** The fight ends before the drive would be ready: these are the seconds until it does. */
  timeUp: number | null;
  /** What slows it now. */
  cause: DriveCause;
  /** What would speed it. */
  help: DriveHelp;
}

export function driveAdvice(view: ShipBattleView): DriveAdvice {
  const e = view.ember;
  const { bridge, hands, secondsLeft } = e.jump;
  const reactorHurt = e.rooms.some((r) => r.role === 'reactor' && (r.wrecked || r.integrity < 1));
  const cause: DriveCause =
    bridge === 'wrecked'
      ? 'wrecked'
      : hands === 0
        ? 'empty'
        : reactorHurt
          ? 'reactor'
          : hands < JUMP_HANDS
            ? 'short'
            : null;
  const spare = e.power.free > 0 || e.power.pips.flak + e.power.pips.guns > 0;
  const help: DriveHelp =
    bridge === 'wrecked'
      ? null
      : hands < JUMP_HANDS
        ? 'bridge'
        : e.power.pips.engines < e.power.max.engines && spare
          ? 'engines'
          : reactorHurt
            ? 'reactor'
            : null;
  const rest = Math.ceil((MAX_TICKS - view.tick) / 10);
  const timeUp = secondsLeft === null || secondsLeft > rest ? rest : null;
  return { seconds: secondsLeft, timeUp, cause, help };
}

export const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
