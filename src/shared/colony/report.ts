/**
 * The colony report (M2e): what happened while the player was away, built from the state they last saw,
 * the state now and the events `simulate` returned in between. Pure and deterministic, like the rest of the
 * rules; every number in it can be checked against the two states to the unit.
 */
import type { ArchetypeId } from '../../data/calls';
import type { ForwardSectionId } from '../../data/colony/shipGrid';
import { MAX_OFFLINE_MINUTES } from '../../data/colony/balance';
import { getRoomDef } from '../../data/colony/rooms';
import { signalOn } from '../signal/state';
import { trayResource } from './core';
import { RESOURCE_IDS } from './types';
import type {
  ColonyEvent,
  IncidentKind,
  StoryEventKind,
  IncidentSource,
  ColonyState,
  ImprovementId,
  MissionKind,
  MissionOutcome,
  ResourceId,
  RoomTypeId,
  SpikeSource,
  RegionId,
  StockId,
  CallResult,
} from './types';
import { linkChanges } from '../eden/roads';
import { actOfState } from '../signal/state';

/** The report is shown only after at least this long away (bible: M2e). */
export const REPORT_MIN_MINUTES = 10;

/** One line of the report's timeline, at the server minute it happened. */
export type ReportEntry =
  | { kind: 'tray_full'; minute: number; roomId: string; roomType: RoomTypeId }
  | { kind: 'build_done'; minute: number; roomId: string; roomType: RoomTypeId }
  | { kind: 'upgrade_done'; minute: number; roomId: string; roomType: RoomTypeId }
  | { kind: 'dig_done'; minute: number; layer: number }
  | { kind: 'section_opened'; minute: number; section: ForwardSectionId }
  | { kind: 'kindling_ready'; minute: number; no: number }
  /** A run's escort was hit (K8). */
  | { kind: 'escort_hit'; minute: number; lost: boolean; no: number | null }
  | { kind: 'watch_stopped'; minute: number }
  /** A power shortage, with the minute it ended (null: still short at the end of the report). */
  | { kind: 'power_shortage'; minute: number; until: number | null; roomIds: string[] }
  /** Out of rations, with the minute the colony was fed again (null: still hungry). */
  | { kind: 'hungry'; minute: number; until: number | null }
  /** Colonists who went on strike at the same minute, grouped, with when the last of them returned. */
  | {
      kind: 'strike';
      minute: number;
      until: number | null;
      colonistIds: string[];
    }
  | { kind: 'cryo_gift'; minute: number; amount: number }
  /** A standard wake's sleepers joined the crew, a hex of ash grew back, a Vigil was silenced (M4f). */
  | { kind: 'wake'; minute: number; n: number }
  | { kind: 'restored'; minute: number; hex: string }
  | { kind: 'vigil_silenced'; minute: number; region: RegionId }
  /** A road link between two settlements formed or broke while away (M4f, from Act II). */
  | { kind: 'link'; minute: number; formed: boolean; a: string; b: string }
  /** An Eden improvement was finished (M3b1). */
  | {
      kind: 'improve_done';
      minute: number;
      settlementId: string;
      hex: string;
      improvement: ImprovementId;
    }
  /** A settlement ran out of Rations, with the minute it was fed again (null: still hungry). */
  | { kind: 'eden_hungry'; minute: number; settlementId: string; until: number | null }
  /**
   * A mission came to its outcome (M3c), at the minute it resolved. `loot` fills in when the squad is back (empty
   * until then); `dead` and `injured` count the soldiers.
   */
  | {
      kind: 'mission';
      minute: number;
      missionId: string;
      missionKind: MissionKind;
      callKind?: ArchetypeId;
      hex: string;
      outcome: MissionOutcome;
      auto: boolean;
      extracted?: true;
      /** The target was already held when the mission resolved: no loot. */
      held: boolean;
      dead: number;
      injured: number;
      loot: Partial<Record<StockId, number>>;
    }
  /** The Aegis Alert changed tier (M3d). */
  | { kind: 'alert'; minute: number; from: number; to: number; footprint: number }
  /** A counterattack was over: held, or the hex left Contested (it can be left to the countdown). */
  | {
      kind: 'counterattack';
      minute: number;
      hex: string;
      tier: number;
      result: 'held' | 'contested';
      how: 'auto' | 'hand' | 'left';
      injured: number;
      dead: number;
    }
  /** A Contested hex came out of its countdown: held again or lost with its improvement. */
  | { kind: 'contest_ended'; minute: number; hex: string; settlementId: string; held: boolean }
  /** A settlement's centre fell; its colonists are back aboard. */
  | {
      kind: 'settlement_lost';
      minute: number;
      settlementId: string;
      /** Its place in founding order when it fell, from 1 (the name: Landfall Base, Settlement 2, ...). */
      ordinal: number;
      hex: string;
      colonists: number;
    }
  /** A shuttle run met the Aegis drones. `cargoLost` is a share, 0 to 1. */
  | {
      kind: 'intercepted';
      minute: number;
      outcome: 'evaded' | 'damaged' | 'shot_down';
      cargoLost: number;
      injured: number;
      dead: number;
    }
  /** The shuttle was lost, and the new one's ready minute. */
  | { kind: 'shuttle_grounded'; minute: number }
  | { kind: 'shuttle_rebuilt'; minute: number; readyAt: number }
  /**
   * A vault incident (M3e): `until` is the minute it ended (null: still going), `wrecked` that it burnt out with the
   * room, `answered` the crew in the room when it ended, `sent` those the Bridge or the player sent, `injured` the
   * crew hurt while it lasted.
   */
  | {
      kind: 'incident';
      minute: number;
      incidentId: string;
      incidentKind: IncidentKind;
      source: IncidentSource;
      roomId: string;
      roomType: RoomTypeId;
      until: number | null;
      wrecked: boolean;
      answered: number;
      sent: number;
      injured: number;
    }
  /** A Vigil lance reached the ship; a Shield Array charge may have blocked it. */
  | { kind: 'lance'; minute: number; roomId: string; roomType: RoomTypeId; blocked: boolean }
  | { kind: 'room_repaired'; minute: number; roomId: string; roomType: RoomTypeId }
  /** A Skiff boarding craft came (M4c): `roomType` is the room it clamped to, null when Point Defense stopped it. */
  | { kind: 'boarding'; minute: number; stopped: boolean; roomType: RoomTypeId | null }
  /** A crew member was killed by boarders and is on the Memorial Wall (M4c). */
  | {
      kind: 'fallen';
      minute: number;
      colonistId: string;
      givenKey: string;
      familyKey: string;
      roomType: RoomTypeId | null;
    }
  /** The shuttle flew with Covering fire (M4c): the Point Defense rooms are offline until `until`. */
  | { kind: 'covering'; minute: number; until: number }
  /** A research node finished (M4a); a breakthrough carries the Detection it counts (0 in Act I). */
  | { kind: 'research'; minute: number; nodeId: string; breakthrough: boolean; detection: number }
  /**
   * A call (M4k): `what` is that it came (`lead` after a won one) or how it ended; `away`: it closed while the player
   * was gone, so it cost half; `colonists` came aboard from it.
   */
  | {
      kind: 'call';
      minute: number;
      callId: string;
      archetype: ArchetypeId;
      hex: string;
      what: 'opened' | 'lead' | CallResult;
      away: boolean;
      colonists: number;
      closesAt: number | null;
      /** It left a lead. */
      lead: boolean;
    }
  /** Detection rose at once (M4d, Act II only): what made the spike and what it added after the cap and a sweep's doubling. */
  | { kind: 'spike'; minute: number; source: SpikeSource; added: number; doubled: boolean }
  /** A Pale recon sweep passed over Harrow (M4d); the Aegis went still until `until`. */
  | { kind: 'sweep'; minute: number; until: number }
  /** A noisy spike riled the Aegis in a region for 24 hours (M4d). */
  | { kind: 'riled'; minute: number; region: RegionId; until: number }
  /** A Silent squad was noticed on landing and its mission became Standard (M4d). */
  | { kind: 'noticed'; minute: number; missionId: string }
  /** An officer's trust moved (M4a). */
  | { kind: 'trust'; minute: number; who: string; from: number; to: number }
  /** A story beat (M3e part 2): `what` is the beat, `id` its subject (a chapter, goal, site or event), `n` a count. */
  | { kind: 'story'; minute: number; what: StoryEventKind; id?: string; n?: number };

/** Everything the shuttle did while away. */
export interface ShuttleSummary {
  runs: number;
  /** Whole units that reached the ship's stores, per resource (resources with 0 left out). */
  delivered: Partial<Record<ResourceId, number>>;
  /** Colonists landed on Eden and returned aboard, in total. */
  down: number;
  up: number;
}

export interface ColonyReport {
  fromMinute: number;
  toMinute: number;
  /** toMinute - fromMinute. */
  awayMinutes: number;
  /** True when the time away passed MAX_OFFLINE_MINUTES (the colony waited after that). */
  capped: boolean;
  /** Made into trays while away, per resource (whole units, rounded down; resources with 0 left out). */
  produced: Partial<Record<ResourceId, number>>;
  /** Rations eaten from stores while away (exact: the stores' drop, plus what the shuttle delivered). */
  eaten: number;
  /** Shuttle runs while away (M3b1). */
  shuttle: ShuttleSummary;
  /** Precursor salvage that came to the ship while away, whatever its source: Dig Sites, vaults, the turret and mission loot (M4a). */
  salvage: number;
  /** Average colonist morale before and after (0..100, rounded to whole numbers). */
  moraleBefore: number;
  moraleAfter: number;
  /** Timeline, sorted by minute (ties keep the simulation's order). */
  entries: ReportEntry[];
  /** Detection's part of the report (M4d): present from Act II and absent in Act I, where nothing of the Signal shows. */
  signal?: { detectionBefore: number; detectionAfter: number; spikes: number; sweeps: number };
}

/** Sum of the trays of every room that makes `resource`, in `state`. */
function trayTotals(state: ColonyState): Partial<Record<ResourceId, number>> {
  const totals: Partial<Record<ResourceId, number>> = {};
  for (const r of state.rooms) {
    const resource = trayResource(getRoomDef(r.type));
    if (resource !== undefined) totals[resource] = (totals[resource] ?? 0) + r.tray;
  }
  return totals;
}

function averageMorale(state: ColonyState): number {
  if (state.colonists.length === 0) return 0;
  let sum = 0;
  for (const c of state.colonists) sum += c.morale;
  return Math.round(sum / state.colonists.length);
}

/**
 * Build the report for the time between `before` (the colony as the player last saw it) and `after`
 * (`simulate(before, now).state`), from that simulation's `events`.
 *
 * Definitions:
 * - `produced`: per resource, the rise of the trays' total from `before` to `after`, rounded down. Offline a
 *   tray only rises (collecting is a player action; `simulate` never empties a tray), rooms are never
 *   removed, and a merge moves the absorbed room's tray into the survivor (the sum is unchanged), so the
 *   difference of the sums is exactly what was made into trays, whatever rooms finished or merged meanwhile.
 *   A tiny epsilon keeps float drift (for example 4.999999999) from losing a unit. Zero resources are omitted.
 * - `eaten`: `before.resources.rations - after.resources.rations`, plus the Rations the shuttle delivered. Offline
 *   the stores of rations only fall by upkeep (Hydroponics fills a tray, it never adds to stores) and rise by
 *   shuttle deliveries, so the sum is exact.
 * - `shuttle`: the `shuttle_run` events added up. `improve_done` events and settlement hunger (`eden_hungry` until
 *   `eden_fed`, per settlement) join the timeline.
 * - Power: a `power_shortage` opens one entry that runs to the next `power_restored`. A further shortage
 *   event while still short (a different set of shut rooms) is merged into the open entry: its rooms are
 *   added to `roomIds`, so the entry is one continuous shortage.
 * - Strikes: `strike` events of the same minute make one entry; `until` is the minute the last of those
 *   colonists' next `strike_end` came, or null while any of them still strikes.
 */
export function buildColonyReport(
  before: ColonyState,
  after: ColonyState,
  events: readonly ColonyEvent[],
): ColonyReport {
  const awayMinutes = after.minute - before.minute;

  const produced: Partial<Record<ResourceId, number>> = {};
  const b = trayTotals(before);
  const a = trayTotals(after);
  for (const id of RESOURCE_IDS) {
    const units = Math.floor((a[id] ?? 0) - (b[id] ?? 0) + 1e-6);
    if (units > 0) produced[id] = units;
  }

  const typeOf = (roomId: string): RoomTypeId | undefined =>
    (after.rooms.find((r) => r.id === roomId) ?? before.rooms.find((r) => r.id === roomId))?.type;

  const entries: ReportEntry[] = [];
  const trayDone = new Set<string>();
  let shortage: Extract<ReportEntry, { kind: 'power_shortage' }> | null = null;
  let hungry: Extract<ReportEntry, { kind: 'hungry' }> | null = null;
  const edenHungry = new Map<string, Extract<ReportEntry, { kind: 'eden_hungry' }>>();
  const openIncidents = new Map<string, Extract<ReportEntry, { kind: 'incident' }>>();
  const missionEntries = new Map<string, Extract<ReportEntry, { kind: 'mission' }>>();
  const shuttle: ShuttleSummary = { runs: 0, delivered: {}, down: 0, up: 0 };
  let salvage = 0;
  let spikeTotal = 0;
  let sweeps = 0;
  // Open strikes per colonist: the group entry it belongs to, and how many of its members still strike.
  const openStrike = new Map<string, { entry: Extract<ReportEntry, { kind: 'strike' }> }>();
  const stillStriking = new Map<ReportEntry, Set<string>>();
  let lastStrike: Extract<ReportEntry, { kind: 'strike' }> | null = null;

  // Calls that came and went with nobody there: neither their coming nor their going is told.
  const unseenCalls = new Set(
    events.flatMap((e) => (e.type === 'call_closed' && e.unseen ? [e.callId] : [])),
  );

  for (const e of events) {
    switch (e.type) {
      case 'tray_full': {
        const roomType = typeOf(e.roomId);
        if (roomType === undefined || trayDone.has(e.roomId)) break;
        trayDone.add(e.roomId);
        entries.push({ kind: 'tray_full', minute: e.minute, roomId: e.roomId, roomType });
        break;
      }
      case 'build_done':
      case 'upgrade_done': {
        const roomType = typeOf(e.roomId);
        if (roomType === undefined) break;
        if (e.type === 'build_done') {
          entries.push({ kind: 'build_done', minute: e.minute, roomId: e.roomId, roomType });
        } else {
          entries.push({ kind: 'upgrade_done', minute: e.minute, roomId: e.roomId, roomType });
        }
        break;
      }
      case 'dig_done':
        entries.push({ kind: 'dig_done', minute: e.minute, layer: e.layer });
        break;
      case 'section_opened':
        entries.push({ kind: 'section_opened', minute: e.minute, section: e.section });
        break;
      case 'kindling_ready':
        entries.push({ kind: 'kindling_ready', minute: e.minute, no: e.no });
        break;
      case 'escort_damaged':
      case 'escort_lost':
        entries.push({
          kind: 'escort_hit',
          minute: e.minute,
          lost: e.type === 'escort_lost',
          no: e.no ?? null,
        });
        break;
      case 'watch_stopped':
        entries.push({ kind: 'watch_stopped', minute: e.minute });
        break;
      case 'power_shortage':
        if (shortage) {
          for (const id of e.roomIds) if (!shortage.roomIds.includes(id)) shortage.roomIds.push(id);
        } else {
          shortage = {
            kind: 'power_shortage',
            minute: e.minute,
            until: null,
            roomIds: [...e.roomIds],
          };
          entries.push(shortage);
        }
        break;
      case 'power_restored':
        if (shortage) shortage.until = e.minute;
        shortage = null;
        break;
      case 'hungry':
        if (!hungry) {
          hungry = { kind: 'hungry', minute: e.minute, until: null };
          entries.push(hungry);
        }
        break;
      case 'fed':
        if (hungry) hungry.until = e.minute;
        hungry = null;
        break;
      case 'strike': {
        if (!lastStrike || lastStrike.minute !== e.minute) {
          lastStrike = { kind: 'strike', minute: e.minute, until: null, colonistIds: [] };
          stillStriking.set(lastStrike, new Set());
          entries.push(lastStrike);
        }
        lastStrike.colonistIds.push(e.colonistId);
        stillStriking.get(lastStrike)?.add(e.colonistId);
        openStrike.set(e.colonistId, { entry: lastStrike });
        break;
      }
      case 'strike_end': {
        const open = openStrike.get(e.colonistId);
        if (!open) break;
        openStrike.delete(e.colonistId);
        const left = stillStriking.get(open.entry);
        left?.delete(e.colonistId);
        if (left && left.size === 0) open.entry.until = e.minute;
        break;
      }
      case 'cryo_gift':
        entries.push({ kind: 'cryo_gift', minute: e.minute, amount: e.amount });
        break;
      case 'collected':
        break;
      case 'wake_done':
        entries.push({ kind: 'wake', minute: e.minute, n: e.n });
        break;
      case 'hex_restored':
        entries.push({ kind: 'restored', minute: e.minute, hex: e.hex });
        break;
      case 'call_opened':
        if (unseenCalls.has(e.callId)) break;
        entries.push({
          kind: 'call',
          minute: e.minute,
          callId: e.callId,
          archetype: e.archetype,
          hex: e.hex,
          what: e.lead ? 'lead' : 'opened',
          away: false,
          colonists: 0,
          closesAt: e.closesAt,
          lead: false,
        });
        break;
      case 'call_closed':
        if (e.unseen) break;
        entries.push({
          kind: 'call',
          minute: e.minute,
          callId: e.callId,
          archetype: e.archetype,
          hex: e.hex,
          what: e.result,
          away: e.away,
          colonists: e.colonists,
          closesAt: null,
          lead: e.lead,
        });
        break;
      case 'vigil_silenced':
        entries.push({ kind: 'vigil_silenced', minute: e.minute, region: e.region });
        break;
      case 'improve_done':
        entries.push({
          kind: 'improve_done',
          minute: e.minute,
          settlementId: e.settlementId,
          hex: e.hex,
          improvement: e.improvement,
        });
        break;
      case 'eden_hungry': {
        if (edenHungry.has(e.settlementId)) break;
        const entry: Extract<ReportEntry, { kind: 'eden_hungry' }> = {
          kind: 'eden_hungry',
          minute: e.minute,
          settlementId: e.settlementId,
          until: null,
        };
        edenHungry.set(e.settlementId, entry);
        entries.push(entry);
        break;
      }
      case 'eden_fed': {
        const open = edenHungry.get(e.settlementId);
        if (open) open.until = e.minute;
        edenHungry.delete(e.settlementId);
        break;
      }
      case 'mission_resolved': {
        const entry: Extract<ReportEntry, { kind: 'mission' }> = {
          kind: 'mission',
          minute: e.minute,
          missionId: e.missionId,
          missionKind: e.kind,
          ...(e.callKind ? { callKind: e.callKind } : {}),
          hex: e.hex,
          outcome: e.outcome,
          auto: e.auto,
          ...(e.extracted ? { extracted: true } : {}),
          held: false,
          dead: e.dead.length,
          injured: e.injured.length,
          loot: {},
        };
        missionEntries.set(e.missionId, entry);
        entries.push(entry);
        break;
      }
      case 'mission_returned': {
        salvage += e.loot.salvage ?? 0; // mission loot reaches the ship's stock without a `salvage_found` event
        const entry = missionEntries.get(e.missionId);
        if (entry) {
          entry.loot = { ...e.loot };
          entry.held = e.held;
        } else if (e.outcome !== null) {
          // The mission resolved before this window: the home-coming still reports it, with its loot.
          entries.push({
            kind: 'mission',
            minute: e.minute,
            missionId: e.missionId,
            missionKind: e.kind,
            ...(e.callKind ? { callKind: e.callKind } : {}),
            hex: e.hex,
            outcome: e.outcome,
            auto: e.auto,
            ...(e.extracted ? { extracted: true } : {}),
            held: e.held,
            dead: e.dead,
            injured: e.injured,
            loot: { ...e.loot },
          });
        }
        break;
      }
      case 'mission_launched':
      case 'mission_contact':
        break;
      case 'alert_changed':
        entries.push({
          kind: 'alert',
          minute: e.minute,
          from: e.from,
          to: e.to,
          footprint: e.footprint,
        });
        break;
      case 'counterattack_resolved':
        entries.push({
          kind: 'counterattack',
          minute: e.minute,
          hex: e.hex,
          tier: e.tier,
          result: e.result,
          how: e.how,
          injured: e.injured.length,
          dead: e.dead.length,
        });
        break;
      case 'hex_contest_ended':
        entries.push({
          kind: 'contest_ended',
          minute: e.minute,
          hex: e.hex,
          settlementId: e.settlementId,
          held: e.held,
        });
        break;
      case 'settlement_lost':
        entries.push({
          kind: 'settlement_lost',
          minute: e.minute,
          settlementId: e.settlementId,
          ordinal: e.ordinal,
          hex: e.hex,
          colonists: e.colonists,
        });
        break;
      case 'shuttle_intercepted':
        entries.push({
          kind: 'intercepted',
          minute: e.minute,
          outcome: e.outcome,
          cargoLost: e.cargoLost,
          injured: e.injured.length,
          dead: e.dead.length,
        });
        break;
      case 'shuttle_grounded':
        entries.push({ kind: 'shuttle_grounded', minute: e.minute });
        break;
      case 'shuttle_rebuilt':
        entries.push({ kind: 'shuttle_rebuilt', minute: e.minute, readyAt: e.readyAt });
        break;
      case 'counterattack_warning':
        break;
      case 'incident_started': {
        const roomType = typeOf(e.roomId);
        if (roomType === undefined) break;
        const entry: Extract<ReportEntry, { kind: 'incident' }> = {
          kind: 'incident',
          minute: e.minute,
          incidentId: e.incidentId,
          incidentKind: e.kind,
          source: e.source,
          roomId: e.roomId,
          roomType,
          until: null,
          wrecked: false,
          answered: 0,
          sent: 0,
          injured: 0,
        };
        openIncidents.set(e.incidentId, entry);
        entries.push(entry);
        break;
      }
      case 'incident_resolved': {
        const entry = openIncidents.get(e.incidentId);
        if (!entry) break;
        entry.until = e.minute;
        entry.wrecked = e.wrecked;
        entry.answered = e.answered;
        openIncidents.delete(e.incidentId);
        break;
      }
      case 'crew_sent': {
        const entry = openIncidents.get(e.incidentId);
        if (entry) entry.sent += e.colonistIds.length;
        break;
      }
      case 'crew_injured': {
        for (const entry of openIncidents.values()) if (entry.roomId === e.roomId) entry.injured++;
        break;
      }
      case 'lance_hit': {
        const roomType = typeOf(e.roomId);
        if (roomType !== undefined) {
          entries.push({
            kind: 'lance',
            minute: e.minute,
            roomId: e.roomId,
            roomType,
            blocked: e.blocked,
          });
        }
        break;
      }
      case 'boarding_launched':
        entries.push({
          kind: 'boarding',
          minute: e.minute,
          stopped: e.stopped,
          roomType: e.roomId === null ? null : (typeOf(e.roomId) ?? null),
        });
        break;
      case 'crew_died': {
        const who = after.vault.fallen.find((f) => f.id === e.colonistId);
        const c = before.colonists.find((x) => x.id === e.colonistId);
        entries.push({
          kind: 'fallen',
          minute: e.minute,
          colonistId: e.colonistId,
          givenKey: who?.givenKey ?? c?.givenKey ?? '',
          familyKey: who?.familyKey ?? c?.familyKey ?? '',
          roomType: typeOf(e.roomId) ?? null,
        });
        break;
      }
      case 'covering_fire':
        entries.push({ kind: 'covering', minute: e.minute, until: e.until });
        break;
      case 'boarders_advanced':
        break;
      case 'room_repaired': {
        const roomType = typeOf(e.roomId);
        if (roomType !== undefined) {
          entries.push({ kind: 'room_repaired', minute: e.minute, roomId: e.roomId, roomType });
        }
        break;
      }
      case 'story':
        entries.push({
          kind: 'story',
          minute: e.minute,
          what: e.what,
          ...(e.id !== undefined ? { id: e.id } : {}),
          ...(e.n !== undefined ? { n: e.n } : {}),
        });
        break;
      case 'research_done':
        entries.push({
          kind: 'research',
          minute: e.minute,
          nodeId: e.nodeId,
          breakthrough: e.breakthrough,
          detection: e.detection,
        });
        break;
      case 'trust_changed':
        entries.push({ kind: 'trust', minute: e.minute, who: e.who, from: e.from, to: e.to });
        break;
      case 'salvage_found':
        salvage += e.amount;
        break;
      case 'signal_spike':
        spikeTotal += e.added;
        entries.push({
          kind: 'spike',
          minute: e.minute,
          source: e.source,
          added: e.added,
          doubled: e.doubled,
        });
        break;
      case 'sweep_started':
        sweeps++;
        entries.push({ kind: 'sweep', minute: e.minute, until: e.endsAt });
        break;
      case 'sweep_ended':
        break;
      case 'aegis_riled':
        entries.push({ kind: 'riled', minute: e.minute, region: e.region, until: e.until });
        break;
      case 'signal_noticed':
        entries.push({ kind: 'noticed', minute: e.minute, missionId: e.missionId });
        break;
      case 'research_started':
      case 'craft_done':
      case 'hull_upgraded':
      case 'soldier_promoted':
        break;
      case 'incident_spread':
      case 'surge_to_fire':
      case 'lance_warning':
      case 'room_wrecked':
      case 'crew_healed':
        break;
      case 'shuttle_run':
        shuttle.runs++;
        shuttle.down += e.down.length;
        shuttle.up += e.up.length;
        for (const id of RESOURCE_IDS) {
          if (e.delivered[id] > 0)
            shuttle.delivered[id] = (shuttle.delivered[id] ?? 0) + e.delivered[id];
        }
        break;
    }
  }

  // road links are a matter of how the board ends up (M4f): timed by the last thing that could have changed them
  if (actOfState(after) >= 2) {
    for (const change of linkChanges(before.eden, after.eden)) {
      const cause = events.filter((e) =>
        change.formed
          ? (e.type === 'improve_done' && e.improvement === 'road') ||
            e.type === 'hex_contest_ended'
          : e.type === 'counterattack_resolved' || e.type === 'hex_contest_ended',
      );
      const minute = cause[cause.length - 1]?.minute ?? after.minute;
      entries.push({ kind: 'link', minute, ...change });
    }
  }

  // Array.prototype.sort is stable: ties keep the simulation's order.
  entries.sort((x, y) => x.minute - y.minute);

  return {
    fromMinute: before.minute,
    toMinute: after.minute,
    salvage,
    awayMinutes,
    capped: awayMinutes > MAX_OFFLINE_MINUTES,
    produced,
    eaten: before.resources.rations - after.resources.rations + (shuttle.delivered.rations ?? 0),
    shuttle,
    moraleBefore: averageMorale(before),
    moraleAfter: averageMorale(after),
    entries,
    ...(signalOn(after)
      ? {
          signal: {
            detectionBefore: before.signal?.detection ?? 0,
            detectionAfter: after.signal?.detection ?? 0,
            spikes: spikeTotal,
            sweeps,
          },
        }
      : {}),
  };
}

/** True when a report should be shown for this much time away. */
export function shouldReport(report: ColonyReport): boolean {
  return report.awayMinutes >= REPORT_MIN_MINUTES;
}
