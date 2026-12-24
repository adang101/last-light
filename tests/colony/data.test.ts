import { describe, expect, it } from 'vitest';
import { RESOURCE_IDS, SKILL_IDS } from '../../src/shared/colony/types';
import type { ColonyErrorKey, ColonyEvent } from '../../src/shared/colony/types';
import { ROOMS } from '../../src/data/colony/rooms';
import { TRAITS, getTraitDef } from '../../src/data/colony/traits';
import { FAMILY_NAME_KEYS, GIVEN_NAME_KEYS } from '../../src/data/colony/names';
import { tables } from '../../src/i18n';

const en = tables.en;
const has = (key: string) => key in en;

// Compile-time exhaustive lists: adding a union member without listing it here is a type error.
const ERROR_KEYS: Record<ColonyErrorKey, true> = {
  'colony.error.unknown_room': true,
  'colony.error.unknown_colonist': true,
  'colony.error.cannot_afford': true,
  'colony.error.sabotage_locked': true,
  'colony.error.bad_cells': true,
  'colony.error.occupied': true,
  'colony.error.layer_closed': true,
  'colony.error.builder_busy': true,
  'colony.error.room_full': true,
  'colony.error.room_busy': true,
  'colony.error.not_empty': true,
  'colony.error.fixed': true,
  'colony.error.max_tier': true,
  'colony.error.no_workers': true,
  'colony.error.dig_busy': true,
  'colony.error.max_layers': true,
  'colony.error.nothing_to_collect': true,
  'colony.error.storage_full': true,
  'colony.error.eden_unknown_settlement': true,
  'colony.error.eden_bad_hex': true,
  'colony.error.eden_not_revealed': true,
  'colony.error.eden_first_landing': true,
  'colony.error.eden_hex_blocked': true,
  'colony.error.eden_hex_held': true,
  'colony.error.eden_too_close': true,
  'colony.error.eden_max_settlements': true,
  'colony.error.eden_outside_border': true,
  'colony.error.eden_aegis_zone': true,
  'colony.error.eden_bad_order': true,
  'colony.error.unknown_action': true,
  'colony.error.eden_improved': true,
  'colony.error.eden_terrain': true,
  'colony.error.eden_no_pop': true,
  'colony.error.eden_job_busy': true,
  'colony.error.eden_away': true,
  'colony.error.eden_queued': true,
  'colony.error.eden_not_on_eden': true,
  'colony.error.eden_not_queued': true,
  'colony.error.soldier_bad_class': true,
  'colony.error.soldier_enlisted': true,
  'colony.error.soldier_not_enlisted': true,
  'colony.error.soldier_roster_full': true,
  'colony.error.mission_busy': true,
  'colony.error.mission_bad_hex': true,
  'colony.error.mission_not_revealed': true,
  'colony.error.mission_bad_target': true,
  'colony.error.mission_bad_squad': true,
  'colony.error.mission_no_engineer': true,
  'colony.error.mission_no_base': true,
  'colony.error.mission_no_support': true,
  'colony.error.mission_not_in_battle': true,
  'colony.error.eden_ruin_not_held': true,
  'colony.error.mission_squad_limit': true,
  'colony.error.mission_hex_busy': true,
  'colony.error.mission_unknown': true,
  'colony.error.mission_not_awaiting': true,
  'colony.error.mission_bad_result': true,
  'colony.error.aegis_unknown_attack': true,
  'colony.error.aegis_not_warning': true,
  'colony.error.aegis_no_garrison': true,
  'colony.error.station_bad_soldier': true,
  'colony.error.station_strike': true,
  'colony.error.shuttle_not_grounded': true,
  'colony.error.shuttle_salvage_rich': true,
  'colony.error.shuttle_bad_order': true,
  'colony.error.shuttle_upgrade_owned': true,
  'colony.error.shuttle_upgrade_locked': true,
  'colony.error.shuttle_unknown_upgrade': true,
  'colony.error.eden_not_border': true,
  'colony.error.injured': true,
  'colony.error.room_locked': true,
  'colony.error.no_incident': true,
  'colony.error.incident_full': true,
  'colony.error.bad_responder': true,
  'colony.error.not_wrecked': true,
  'colony.error.responding': true,
  'colony.error.prologue_cut_off': true,
  'colony.error.overclock_cooldown': true,
  'colony.error.overclock_nothing': true,
  'colony.error.story_started': true,
  'colony.error.story_not_started': true,
  'colony.error.story_no_event': true,
  'colony.error.story_bad_choice': true,
  'colony.error.story_wake_not_ready': true,
  'colony.error.story_wake_chosen': true,
  'colony.error.story_hold_not_ready': true,
  'colony.error.story_hold_running': true,
  'colony.error.story_sacrifice_done': true,
  'colony.error.story_bad_sacrifice': true,
  'colony.error.story_sacrifice_early': true,
  'colony.error.room_wrecked': true,
  'colony.error.story_locked': true,
  'colony.error.story_hale_stays': true,
  'colony.error.research_unknown': true,
  'colony.error.research_done': true,
  'colony.error.research_queued': true,
  'colony.error.research_queue_full': true,
  'colony.error.research_not_queued': true,
  'colony.error.research_locked': true,
  'colony.error.deck_needs_research': true,
  'colony.error.research_exclusive': true,
  'colony.error.soldier_fatigued': true,
  'colony.error.soldier_resting': true,
  'colony.error.soldier_bad_pick': true,
  'colony.error.soldier_rank_low': true,
  'colony.error.soldier_not_aboard': true,
  'colony.error.soldier_range_full': true,
  'colony.error.soldier_no_range': true,
  'colony.error.mission_no_leader': true,
  'colony.error.preset_bad': true,
  'colony.error.gear_unknown': true,
  'colony.error.gear_no_room': true,
  'colony.error.gear_locked': true,
  'colony.error.gear_queue_full': true,
  'colony.error.gear_none': true,
  'colony.error.gear_class': true,
  'colony.error.gear_slots': true,
  'colony.error.gear_stack': true,
  'colony.error.gear_not_waiting': true,
  'colony.error.hull_max': true,
  'colony.error.hull_busy': true,
  'colony.error.fixed_room_busy': true,
  'colony.error.no_point_defense': true,
  'colony.error.ship_upgrade_unknown': true,
  'colony.error.ship_upgrade_owned': true,
  'colony.error.ship_upgrade_locked': true,
  'colony.error.kindling_not_located': true,
  'colony.error.kindling_no_pods': true,
  'colony.error.kindling_not_pilot': true,
  'colony.error.kindling_no_wake': true,
  'colony.error.kindling_no_beds': true,
  'colony.error.kindling_at_stick': true,
  'colony.error.prologue_not_started': true,
  'colony.error.prologue_wrong_step': true,
  'colony.error.prologue_bad_card': true,
  'colony.error.prologue_no_charge': true,
  'colony.error.prologue_final': true,
  'colony.error.prologue_bad_result': true,
  'colony.error.signal_locked': true,
  'colony.error.doctrine_no_use': true,
  'colony.error.signal_no_comms': true,
  'colony.error.signal_bad_priorities': true,
  'colony.error.kindling_not_quiet': true,
  'colony.error.event_none': true,
  'colony.error.event_bad_choice': true,
  'colony.error.event_no_command': true,
  'colony.error.support_unknown': true,
  'colony.error.support_done': true,
  'colony.error.support_late': true,
  'colony.error.support_no_charge': true,
  'colony.error.support_storm': true,
  'colony.error.support_vigil': true,
  'colony.error.support_no_cinders': true,
  'colony.error.extract_late': true,
  'colony.error.cinder_no_bay': true,
  'colony.error.cinder_course': true,
  'colony.error.cinder_already': true,
  'colony.error.cinder_not_cinder': true,
  'colony.error.cinder_no_drops': true,
  'colony.error.cinder_not_drop': true,
  'colony.error.hangar_none': true,
  'colony.error.hangar_full': true,
  'colony.error.support_unavailable': true,
  'colony.error.relaxed_bad': true,
  'colony.error.hull_ring_only': true,
  'colony.error.cryo_no_beds': true,
  'colony.error.cryo_busy': true,
  'colony.error.restore_locked': true,
  'colony.error.restore_not_ash': true,
  'colony.error.restore_busy': true,
};
const EVENT_TYPES: Record<ColonyEvent['type'], true> = {
  tray_full: true,
  build_done: true,
  upgrade_done: true,
  dig_done: true,
  power_shortage: true,
  power_restored: true,
  hungry: true,
  fed: true,
  strike: true,
  strike_end: true,
  cryo_gift: true,
  collected: true,
  eden_hungry: true,
  eden_fed: true,
  improve_done: true,
  shuttle_run: true,
  mission_launched: true,
  mission_contact: true,
  mission_resolved: true,
  mission_returned: true,
  alert_changed: true,
  counterattack_warning: true,
  counterattack_resolved: true,
  hex_contest_ended: true,
  settlement_lost: true,
  shuttle_intercepted: true,
  shuttle_grounded: true,
  shuttle_rebuilt: true,
  incident_started: true,
  incident_resolved: true,
  incident_spread: true,
  surge_to_fire: true,
  crew_sent: true,
  lance_hit: true,
  lance_warning: true,
  room_wrecked: true,
  room_repaired: true,
  crew_injured: true,
  crew_healed: true,
  story: true,
  research_started: true,
  research_done: true,
  salvage_found: true,
  trust_changed: true,
  craft_done: true,
  hull_upgraded: true,
  soldier_promoted: true,
  boarding_launched: true,
  boarders_advanced: true,
  crew_died: true,
  covering_fire: true,
  kindling_located: true,
  kindling_heard: true,
  kindling_recovered: true,
  kindling_freed: true,
  pods_found: true,
  pods_home: true,
  free_wake: true,
  signal_spike: true,
  sweep_started: true,
  sweep_ended: true,
  aegis_riled: true,
  signal_noticed: true,
  mid_event: true,
  mid_event_done: true,
  support_called: true,
  charge_gained: true,
  cinder_trained: true,
  cinder_defense: true,
  support_repaired: true,
  wake_done: true,
  hex_restored: true,
  vigil_silenced: true,
};

describe('colony data and locale keys', () => {
  it('has all 25 rooms with keys', () => {
    expect(ROOMS).toHaveLength(25); // the Rec Deck and the Precursor Vault came with M4f
    for (const r of ROOMS) {
      expect(has(r.nameKey), r.nameKey).toBe(true);
      expect(has(r.descKey), r.descKey).toBe(true);
    }
  });

  it('has traits with keys, unique ids and one specialist per working room', () => {
    expect(TRAITS.length).toBeGreaterThanOrEqual(16 - 1);
    expect(new Set(TRAITS.map((t) => t.id)).size).toBe(TRAITS.length);
    for (const t of TRAITS) {
      expect(has(t.nameKey), t.nameKey).toBe(true);
      expect(has(t.descKey), t.descKey).toBe(true);
      expect(getTraitDef(t.id)).toBe(t);
    }
    const doubled = TRAITS.flatMap((t) => (t.doublesIn ? [t.doublesIn] : []));
    expect([...doubled].sort()).toEqual([
      'hydroponics',
      'lab',
      'mess_hall',
      'mine_shaft',
      'reactor',
    ]);
    expect(() => getTraitDef('nope')).toThrow();
  });

  it('has enough names, all translated and unique', () => {
    expect(GIVEN_NAME_KEYS.length).toBeGreaterThanOrEqual(40);
    expect(FAMILY_NAME_KEYS.length).toBeGreaterThanOrEqual(40);
    for (const k of [...GIVEN_NAME_KEYS, ...FAMILY_NAME_KEYS]) expect(has(k), k).toBe(true);
    const given = GIVEN_NAME_KEYS.map((k) => en[k]);
    const family = FAMILY_NAME_KEYS.map((k) => en[k]);
    expect(new Set(given).size).toBe(given.length);
    expect(new Set(family).size).toBe(family.length);
  });

  it('has skill and resource names', () => {
    for (const s of SKILL_IDS) expect(has(`skill.${s}.name`), s).toBe(true);
    for (const r of [...RESOURCE_IDS, 'power']) expect(has(`resource.${r}.name`), r).toBe(true);
  });

  it('has error messages and a report line for every event type', () => {
    for (const k of Object.keys(ERROR_KEYS)) expect(has(k), k).toBe(true);
    for (const type of Object.keys(EVENT_TYPES))
      expect(has(`colony.event.${type}`), type).toBe(true);
  });
});
