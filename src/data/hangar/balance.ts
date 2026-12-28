/** Hangar craft (bible: "Two Kindlings, never sixteen"). Minutes are whole server minutes. */
import type { CraftKind } from '../../shared/colony/types';

/** Berths a craft takes. A support unit (vehicle, drone, kit) takes 1. */
export const BERTHS: Readonly<Record<CraftKind, number>> = { flint: 1, lantern: 2, kindling: 4 };

/** The only Kindlings there can ever be: K-01 and K-02, the two that came home. */
export const KINDLING_NUMBERS = [1, 2] as const;

/** A Kindling is a human machine: her repair takes no Precursor salvage. */
export const KINDLING_REPAIR = {
  hangarTier: 2,
  alloys: 1500,
  data: 300,
  minutes: 3 * 24 * 60,
  cryo: 50,
  wakes: 6,
} as const;

/** Points an escort takes off a run's interception chance; only this many Flints count. */
export const ESCORT_KINDLING = 6;
export const ESCORT_FLINT = 1;
export const ESCORT_FLINTS_COUNTED = 3;

/** Percent chance each craft on watch stops a Skiff before Point Defense rolls; only this many Flints count. */
export const WATCH_KINDLING_PERCENT = 50;
export const WATCH_FLINT_PERCENT = 10;
export const WATCH_FLINTS_COUNTED = 3;

/** More a run carries of every resource for each Lantern on cargo. */
export const CARGO_PER_LANTERN = 0.2;
export const CARGO_LANTERNS_COUNTED = 2;
/** A squad's ground travel with a Lantern on squads (on top of the Mule). */
export const LANTERN_TRAVEL_FACTOR = 0.9;

/** Signature a Kindling on escort or watch adds. */
export const KINDLING_SIGNATURE = 2;
/** An escort a damaged run brings home is this long in repair. */
export const CRAFT_REPAIR_MINUTES = 90;
