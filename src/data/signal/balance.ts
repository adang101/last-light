/**
 * The Signal's numbers (bible: "Signature and Detection", "Signature" under Economy and balance, M4 numbers). The rules
 * in `src/shared/signal` read every number from here. Rates are per hour; the simulation divides them by 60 a minute.
 * Nothing here counts before Act II (`SIGNAL_FROM_ACT`).
 */
import type { ImprovementId, FeatureId, MissionKind, SpikeSource } from '../../shared/colony/types';

/** The act the Signal begins in: before it nothing counts, nothing shows and nothing is recorded. */
export const SIGNAL_FROM_ACT = 2;

/** The noise floor: what the Pale's sweeps cannot pick out of Harrow's background radiation. */
export const NOISE_FLOOR = 8;
/** The Ghost Refit (M5) raises the floor by this much. */
export const GHOST_REFIT_FLOOR = 2;

/** Detection per hour for each point of Signature above the floor, and what it loses at or below it. */
export const DETECTION_RISE_PER_POINT_HOUR = 0.1;
export const DETECTION_FALL_PER_HOUR = 0.25;
/** The first 24 hours of the Signal (Wren is teaching the meter): Detection rises at this share of its rate. */
export const GRACE_MINUTES = 24 * 60;
export const GRACE_FACTOR = 0.5;

/** The most Detection each act allows until its finale (index 0 is Act I, which has no Detection). */
export const ACT_DETECTION_CAP: readonly number[] = [0, 50, 75, 90, 100];

/** Detection's bands (bible table): the first value of each band; band 0 is "nothing". */
export const DETECTION_BANDS: readonly number[] = [0, 26, 51, 76, 91];

/** Recon sweeps: from this Detection one passes each server day, at a seeded minute, for two hours. */
export const SWEEP_FROM_DETECTION = 26;
export const SWEEP_MINUTES = 120;
export const SWEEP_WARNING_MINUTES = 60;
/** A spike that lands while a sweep passes counts double. */
export const SWEEP_SPIKE_FACTOR = 2;

// ---- Signature sources -------------------------------------------------------------------------------------------

/** The Ember in orbit, each Reactor cell, a Comms Array on broadcast, and a shuttle run for the hour after it flies. */
export const EMBER_SIGNATURE = 3;
export const REACTOR_CELL_SIGNATURE = 1;
export const COMMS_ARRAY_SIGNATURE = 2;
export const SHUTTLE_RUN_SIGNATURE = 1;
export const SHUTTLE_RUN_MINUTES = 60;
/** A located Kindling wreck that has not been recovered, unless its crew were ordered to go quiet. */
export const WRECK_SIGNATURE = 1;
/** Emission Discipline halves the Ember's own base Signature. */
export const EMISSION_DISCIPLINE_FACTOR = 0.5;

/** A settlement: +2 and +1 for every 10 colonists living there. */
export const SETTLEMENT_SIGNATURE = 2;
export const SETTLEMENT_PEOPLE_PER_POINT = 10;

/** What each improvement adds on its hex (a Dampener Pylon adds none: it only dampens). */
export const IMPROVEMENT_SIGNATURE: Readonly<Partial<Record<ImprovementId, number>>> = {
  mine: 2,
  habitat: 1,
  landing_pad: 1,
  turret_nest: 1,
  sensor_mast: 1,
};
/** What a captured Aegis node adds on its hex. */
export const NODE_SIGNATURE: Readonly<Partial<Record<FeatureId, number>>> = {
  relay: 1,
  vault: 3,
};

// ---- dampening ---------------------------------------------------------------------------------------------------

/** Dampener Core aboard, by tier; staffed fully by Engineers, and a crew member who is not one counts half. */
export const CORE_DAMPENING: readonly [number, number, number] = [3, 6, 10];
export const CORE_OTHERS_FACTOR = 0.5;
/** A colonist with at least this Engineering skill counts as an Engineer (so does a soldier of the Engineer class). */
export const ENGINEER_SKILL = 7;
/** Dampener Pylon and the sensor-dampener node: a flat reduction in their hex and the hexes around it. */
export const PYLON_DAMPENING = 2;
export const DAMPENER_NODE_DAMPENING = 4;
export const PYLON_RADIUS = 1;
/** With Dampener Pylons II a Pylon covers two rings of hexes. */
export const PYLON_RADIUS_II = 2;
export const NODE_RADIUS = 1;
/** The Dampener Pylon: 250 Alloys and 20 Precursor salvage, no crew; Act II's. */
export const PYLON_COST_ALLOYS = 250;
export const PYLON_COST_SALVAGE = 20;
export const PYLON_MINUTES = 150;

// ---- spikes ------------------------------------------------------------------------------------------------------

/** What each mission kind adds to Detection when the squad lands (bible: Assault 3, Capture or Sabotage 2, Gather 1). */
export const MISSION_SPIKE: Readonly<Partial<Record<MissionKind, number>>> = {
  assault: 3,
  capture: 2,
  gather: 1,
  sabotage: 2,
  scout: 0,
  recovery: 0,
  pickup: 0,
};
/** The rest of the table; breakthroughs come from the research balance (`BREAKTHROUGH_DETECTION`). */
export const SPIKES: Readonly<Record<Exclude<SpikeSource, MissionKind | 'breakthrough'>, number>> =
  {
    orbital_strike: 4,
    cinder_drop: 3,
    fabrication_drop: 1,
    founding: 3,
    probe_escaped: 15,
    probe_wreck: 5,
    convoy: 4,
    /** A call let go sets its own amount. */
    call: 3,
  };
/** Overwhelming force: three times the mission's spike. */
export const OVERWHELMING_FACTOR = 3;
/** Silent: this chance (percent) of being noticed on landing, or half of it when every soldier carries a Suppressor. */
export const SILENT_NOTICE_PERCENT = 20;
export const SILENT_NOTICE_SUPPRESSED_PERCENT = 10;
export const SUPPRESSOR_ID = 'suppressor';

/** The Aegis hates noise: a spike of at least this in a region with a Foundry or an active Vigil raises its tier for a day. */
export const RILED_MIN_SPIKE = 2;
export const RILED_MINUTES = 24 * 60;
