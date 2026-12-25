/** Turn battle events into log lines. The engine emits no English: text comes from battle.log.* keys. */
import type { BattleEvent, BattleState, BattleUnit } from './types';

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Display name of a unit: soldiers use their callsign, enemies their translated name. */
export function unitLabel(u: BattleUnit | undefined, translate: Translate): string {
  if (!u) return '?';
  return u.callsign ?? translate(u.nameKey);
}

/** Describe an event as a localized log line (pass `t` from src/i18n). Returns null for silent events. */
export function describeEvent(
  state: BattleState,
  e: BattleEvent,
  translate: Translate,
  /** Optional name override per unit id (the client uses it to hide units in the fog). */
  nameOf?: (id: string) => string,
): string | null {
  const name =
    nameOf ??
    ((id: string) =>
      unitLabel(
        state.units.find((u) => u.id === id),
        translate,
      ));
  switch (e.type) {
    case 'turn_started':
      return translate(`battle.log.turn_${e.phase}`, { turn: e.turn });
    case 'moved':
      return translate('battle.log.moved', { unit: name(e.unitId), tiles: e.path.length });
    case 'pod_activated':
      return e.cause === 'noise'
        ? translate('battle.log.pod_noise')
        : translate('battle.log.pod_activated', { count: e.unitIds.length });
    case 'boss_phase':
      return translate('battle.log.boss_phase', { unit: name(e.unitId), count: e.unitIds.length });
    case 'overwatch_set':
      return translate('battle.log.overwatch_set', { unit: name(e.unitId) });
    case 'overwatch_triggered':
      return translate('battle.log.overwatch_triggered', {
        unit: name(e.unitId),
        target: name(e.targetId),
      });
    case 'shot': {
      const vars = {
        unit: name(e.attackerId),
        target: name(e.targetId),
        damage: e.damage,
        chance: e.hitChance,
        shield: e.shieldDamage,
        health: e.healthDamage,
      };
      return translate(`battle.log.shot_${e.result}`, vars);
    }
    case 'cover_destroyed':
      return translate('battle.log.cover_destroyed', { count: e.tiles.length });
    case 'grit_gained':
      return translate('battle.log.grit_gained', { unit: name(e.unitId) });
    case 'shield_broken':
      return translate('battle.log.shield_broken', { unit: name(e.unitId) });
    case 'shield_recharged':
      return translate('battle.log.shield_recharged', { unit: name(e.unitId), amount: e.amount });
    case 'hunkered':
      return translate('battle.log.hunkered', { unit: name(e.unitId) });
    case 'reloaded':
      return translate('battle.log.reloaded', { unit: name(e.unitId) });
    case 'healed':
      return translate('battle.log.healed', {
        unit: name(e.unitId),
        target: name(e.targetId),
        amount: e.amount,
      });
    case 'revived':
      return translate('battle.log.revived', { unit: name(e.unitId), target: name(e.targetId) });
    case 'hazard_damage':
      return translate('battle.log.hazard_damage', { unit: name(e.unitId), amount: e.amount });
    case 'burst':
      return translate('battle.log.burst', { unit: name(e.unitId), count: e.targetIds.length });
    case 'unit_downed':
      return translate('battle.log.unit_downed', { unit: name(e.unitId) });
    case 'unit_died':
      return translate(`battle.log.unit_died_${e.cause}`, { unit: name(e.unitId) });
    case 'bleed_tick':
      return translate('battle.log.bleed_tick', { unit: name(e.unitId), remaining: e.remaining });
    case 'will_check':
      return translate(e.success ? 'battle.log.will_pass' : 'battle.log.will_fail', {
        unit: name(e.unitId),
      });
    case 'panicked':
      return translate('battle.log.panicked', { unit: name(e.unitId) });
    case 'panic_acted':
      return translate('battle.log.panic_acted', { unit: name(e.unitId) });
    case 'enemy_fleeing':
      return translate('battle.log.enemy_fleeing', { unit: name(e.unitId) });
    case 'interacted':
      return translate('battle.log.interacted', { unit: name(e.unitId) });
    case 'survivor_following':
      return translate('battle.log.survivor_following');
    case 'survivor_moved':
      return null;
    case 'survivor_out':
      return translate('battle.log.survivor_out');
    case 'objective_complete':
      return translate(
        state.mission?.type === 'kindling_recovery'
          ? 'battle.log.objective_complete_box'
          : 'battle.log.objective_complete',
      );
    case 'evacuated':
      return translate('battle.log.evacuated', { unit: name(e.unitId) });
    case 'ability_used':
      return translate('battle.log.ability_used', {
        unit: name(e.unitId),
        ability: translate(`ability.${e.abilityId}.name`),
      });
    case 'suppressed':
      return translate('battle.log.suppressed', { unit: name(e.unitId), target: name(e.targetId) });
    case 'turret_built':
      return translate('battle.log.turret_built', { unit: name(e.unitId) });
    case 'dome_raised':
      return translate('battle.log.dome_raised', { unit: name(e.unitId) });
    case 'cover_built':
      return translate('battle.log.cover_built', { unit: name(e.unitId) });
    case 'enemy_called':
      return translate('battle.log.enemy_called', {
        unit: name(e.unitId),
        count: e.unitIds.length,
      });
    case 'legs_destroyed':
      return translate('battle.log.legs_destroyed', { unit: name(e.unitId) });
    case 'enraged':
      return translate('battle.log.enraged', { unit: name(e.unitId) });
    case 'splash':
      return translate('battle.log.splash', { unit: name(e.unitId), count: e.targetIds.length });
    case 'battle_ended':
      return translate(`battle.log.battle_${e.outcome}`);
  }
}
