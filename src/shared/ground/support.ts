/**
 * Support options and support units (M4e). Options are called on an auto mission that is on its way or working:
 * an orbital strike (one Charge from the Weapons Deck, +10 points, a Detection spike), Cinder reinforcements (+10 points,
 * a Detection spike, not under an active Vigil), a Medevac (a failure loses no one to death, and the wounded heal faster)
 * and Extraction (the squad is pulled out of a mission going wrong, unharmed and empty-handed). Support units are the
 * Hangar's drones, turret kits, Mules and Bulldogs: one goes with a squad, comes back, and a failed mission leaves it
 * damaged until the Hangar has repaired it.
 */
import { SPIKES } from '../../data/signal/balance';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Colonist,
  SupportCalled,
} from '../colony/types';
import { isAboard } from '../colony/colonists';
import { notReady } from '../soldiers/readiness';
import { regionOfHex } from '../signal/spikes';
import { addSpike } from '../signal/spikes';
import { factorsOf, groundWarOn } from './effects';
import { dropRefusal, isCinder, vigilOverHex, weaponsDeckTier } from './rules';
import { eventOpen, safeChoice } from './midMission';
import { MEDEVAC_ALLOYS } from '../../data/ground/balance';
import { resolveMission } from '../missions/resolve';
import { callOf } from '../calls/mission';

type Outcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): Outcome => ({ error });

/** Reinforcements a mission can take at once. */
export const MAX_REINFORCE = 3;

const CALLABLE = ['outbound', 'working'] as const;

/** `callSupport`: an orbital strike, Cinder reinforcements or a Medevac on a mission in the field. */
export function callSupport(
  s: ColonyState,
  a: Extract<ColonyAction, { type: 'callSupport' }>,
): Outcome {
  const m = s.missions.find((x) => x.id === a.missionId);
  if (!m) return fail('colony.error.mission_unknown');
  if (!groundWarOn(s)) return fail('colony.error.support_unknown');
  if (!(CALLABLE as readonly string[]).includes(m.status) || m.mode !== 'auto' || m.result) {
    return fail('colony.error.support_late');
  }
  const called: SupportCalled = m.support ?? {};
  const events: ColonyEvent[] = [];
  const now = s.minute;
  const region = regionOfHex(s, m.hex);
  if (a.option === 'orbital') {
    if (called.orbital) return fail('colony.error.support_done');
    if (vigilOverHex(s, m.hex)) return fail('colony.error.support_vigil');
    if (weaponsDeckTier(s) === 0 || s.ground.charge < 1)
      return fail('colony.error.support_no_charge');
    if (factorsOf(m).noOrbital) return fail('colony.error.support_storm');
    s.ground.charge -= 1;
    called.orbital = true;
    m.support = called;
    events.push({ type: 'support_called', minute: now, missionId: m.id, option: 'orbital' });
    addSpike(s, 'orbital_strike', SPIKES.orbital_strike, now, events, region);
  } else if (a.option === 'reinforce') {
    if (called.reinforce && called.reinforce.length > 0) return fail('colony.error.support_done');
    const ids = a.soldierIds;
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_REINFORCE) {
      return fail('colony.error.support_no_cinders');
    }
    const crew: Colonist[] = [];
    for (const id of ids) {
      const c = typeof id === 'string' ? s.colonists.find((x) => x.id === id) : undefined;
      if (!c?.soldier?.active || crew.includes(c)) return fail('colony.error.unknown_colonist');
      if (!isCinder(c)) return fail('colony.error.cinder_not_cinder');
      if (!isAboard(s, c)) return fail('colony.error.mission_busy');
      const why = notReady(c.soldier, now);
      if (why) return fail(why);
      crew.push(c);
    }
    const refused = dropRefusal(s, m.hex, now);
    if (refused) return fail(refused);
    for (const c of crew) (c.soldier as NonNullable<typeof c.soldier>).missionId = m.id;
    called.reinforce = crew.map((c) => c.id);
    m.support = called;
    s.ground.drops.push(now);
    events.push({ type: 'support_called', minute: now, missionId: m.id, option: 'reinforce' });
    addSpike(s, 'cinder_drop', SPIKES.cinder_drop, now, events, region);
  } else if (a.option === 'medevac') {
    // Nothing flies to a call with no dropship (M4k).
    if (callOf(s, m)?.twist === 'no_dropship') return fail('colony.error.call_no_dropship');
    if (called.medevac) return fail('colony.error.support_done');
    if (s.resources.alloys < MEDEVAC_ALLOYS) return fail('colony.error.cannot_afford');
    s.resources.alloys -= MEDEVAC_ALLOYS;
    called.medevac = true;
    m.support = called;
    events.push({ type: 'support_called', minute: now, missionId: m.id, option: 'medevac' });
  } else {
    return fail('colony.error.support_unknown');
  }
  return { ok: true, events };
}

/**
 * `extractSquad`: pull the squad out of a mission that is going wrong. They come home unharmed, with nothing: no loot, no
 * XP, no pods picked up on the way.
 */
export function extractSquad(
  s: ColonyState,
  a: Extract<ColonyAction, { type: 'extractSquad' }>,
): Outcome {
  const m = s.missions.find((x) => x.id === a.missionId);
  if (!m) return fail('colony.error.mission_unknown');
  if (callOf(s, m)?.twist === 'no_dropship') return fail('colony.error.call_no_dropship');
  if (!groundWarOn(s)) return fail('colony.error.support_unknown');
  // A battle already opened or filed has happened: its dead cannot be called back.
  const live = ['outbound', 'working', 'awaiting_battle'];
  if (!live.includes(m.status) || m.result || m.pendingResult) {
    return fail('colony.error.extract_late');
  }
  const events: ColonyEvent[] = [];
  // An open decision is settled by the order to pull out.
  if (eventOpen(m) && m.event) {
    m.event.done = { choice: safeChoice(m.event), how: 'default', at: s.minute };
    events.push({
      type: 'mid_event_done',
      minute: s.minute,
      missionId: m.id,
      kind: m.event.kind,
      choice: m.event.done.choice,
      how: 'default',
    });
  }
  m.support = { ...(m.support ?? {}), extracted: true };
  events.push({ type: 'support_called', minute: s.minute, missionId: m.id, option: 'extraction' });
  // From the dropship's leg out, the squad turns round at once: nothing is found, nobody is hurt.
  if (m.status === 'outbound') {
    m.arriveAt = s.minute;
    m.travelBack = Math.max(1, s.minute - m.departAt);
  }
  resolveMission(
    s,
    m,
    {
      outcome: 'failure',
      roll: null,
      chance: null,
      auto: m.mode === 'auto',
      injured: [],
      dead: [],
    },
    s.minute,
    events,
  );
  return { ok: true, events };
}
