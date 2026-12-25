/**
 * The Kindling log's read model (bible: "The Kindling log"): K-01 to K-16 in order with the number, the pilot, the
 * region, the state, the load once known, the days since located and the survivors home, under a header that reads
 * "Home: n of 4,800 · officers m of 64" and the swarm study's interception bonus. Pure data for a screen to format.
 * A sandbox colony has no wing and shows no log.
 */
import { TOTAL_CREW, TOTAL_OFFICERS } from '../../data/kindlings/balance';
import { kindlingNameKey } from '../../data/kindlings/wing';
import type {
  ColonyState,
  Kindling,
  KindlingLoad,
  KindlingPlace,
  KindlingStatus,
} from '../colony/types';
import { signalOn } from '../signal/state';
import { boxesHome, crewHome, bankedWakes, officersHome, swarmPoints } from './states';

const MINUTES_PER_DAY = 1440;

export interface KindlingRowView {
  id: string;
  no: number;
  nameKey: string;
  place: KindlingPlace;
  status: KindlingStatus;
  /** The pilot's name keys (shown on every row, even a Missing one: "No signal"). */
  pilot: { givenKey: string; familyKey: string; rating: number; alive: boolean } | null;
  /** The load, known once the wreck is Located (its beacon reports it). */
  load: KindlingLoad | null;
  /** Whole days since the wreck was located, while it is still out there. */
  daysLocated: number | null;
  survivorsHome: number;
  officersHome: number;
  podsFound: number;
  podsHome: number;
  podsTotal: number;
  /** A beacon fix is on the board (Heard): its hex, the circle's centre. */
  fix: string | null;
  /** The wreck marker is on the board (Located and not yet dealt with). */
  hex: string | null;
  canLaunch: boolean;
  /** Act II's (M4d): this located wreck's crew were ordered to go quiet. Absent in Act I: the Signal is not shown there. */
  quiet?: boolean;
  /** Act II's (M4d): Go quiet is offered (the wreck is Located and still out there). Absent in Act I. */
  canGoQuiet?: boolean;
}

export interface KindlingLogView {
  /** False for a sandbox colony and one whose story has not reached the ambush. */
  shown: boolean;
  home: number;
  of: number;
  officersHome: number;
  officersOf: number;
  /** Interception points the boxes have taken off the shuttle run (0 to 4). */
  swarmPoints: number;
  boxes: number;
  freeWakes: number;
  rows: KindlingRowView[];
}

function rowOf(k: Kindling, now: number, signal: boolean): KindlingRowView {
  const pilot = k.officers.find((o) => o.role === 'pilot');
  const located = k.status === 'located';
  const known =
    k.status === 'located' ||
    k.status === 'recovered' ||
    k.status === 'lost' ||
    k.status === 'taken';
  return {
    id: k.id,
    no: k.no,
    nameKey: kindlingNameKey(k.no),
    place: k.place,
    status: k.status,
    pilot: pilot
      ? {
          givenKey: pilot.givenKey,
          familyKey: pilot.familyKey,
          rating: pilot.rating ?? 0,
          alive: pilot.alive,
        }
      : null,
    load: known ? k.load : null,
    daysLocated:
      located && k.locatedAt !== null
        ? Math.max(0, Math.floor((now - k.locatedAt) / MINUTES_PER_DAY))
        : null,
    survivorsHome: crewHome(k),
    officersHome: officersHome(k),
    podsFound: k.pods.filter((c) => c.found || c.home).length,
    podsHome: k.pods.filter((c) => c.home).length,
    podsTotal: k.pods.length,
    fix: k.status === 'heard' ? k.fix : null,
    hex: located ? k.hex : null,
    canLaunch: located && k.hex !== null,
    ...(signal ? { quiet: k.quiet === true, canGoQuiet: located } : {}),
  };
}

export function kindlingLog(
  s: Pick<ColonyState, 'kindlings' | 'minute'> & Partial<Pick<ColonyState, 'aegis'>>,
): KindlingLogView {
  const wing = s.kindlings.wing;
  const signal = s.aegis !== undefined && signalOn({ aegis: s.aegis });
  return {
    shown: wing.length > 0,
    home: wing.reduce((n, k) => n + crewHome(k), 0),
    of: TOTAL_CREW,
    officersHome: wing.reduce((n, k) => n + officersHome(k), 0),
    officersOf: TOTAL_OFFICERS,
    swarmPoints: swarmPoints(s.kindlings),
    boxes: boxesHome(s.kindlings),
    freeWakes: bankedWakes(s.kindlings),
    rows: wing.map((k) => rowOf(k, s.minute, signal)),
  };
}
