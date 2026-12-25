/** Test-only fixtures for the store: a colony with every kind of timer running, a fake verifier and a fake database. */
import { BUILD_MINUTES_BY_CELLS, DIG_MINUTES_PER_LAYER } from '../../src/data/colony/balance';
import { getImprovementDef } from '../../src/data/eden/improvements';
import { fixedUpgrade } from '../../src/shared/soldiers/actions';
import { GEAR } from '../../src/data/gear/items';
import { hexKey } from '../../src/shared/eden/hex';
import { setStore } from '../../src/shared/store/server';
import type {
  AdViewRow,
  ProviderRequest,
  ReceiptRow,
  StoreDb,
  StoreVerifier,
  VerifiedAdView,
  VerifiedReceipt,
} from '../../src/shared/store/server';
import type { ColonyState, Mission, Room } from '../../src/shared/colony/types';
import { uniformColony } from '../colony/helpers';

export const START = 10_000;

export function storeColony(seed = 3, minute = START): ColonyState {
  const s = uniformColony(seed, minute);
  s.resources = { rations: 900, alloys: 900, data: 900, cryo: 400, salvage: 200 };
  setStore(s, { on: true, ads: true, buy: true }, minute);
  return s;
}

/**
 * One fresh timer of every kind: what is left is its full length (healing, the hangar, the walks and the flights too).
 * The state is assembled by hand: the rules that start these timers have their own tests.
 */
export function everyTimer(seed = 3): ColonyState {
  const s = storeColony(seed);
  const now = s.minute;
  const [a, b, c, d, e] = s.colonists;
  const room = (id: string, type: Room['type'], x: number, layer: number): Room => ({
    id,
    type,
    layer,
    x,
    cells: 2,
    tier: 1,
    tray: 0,
    powered: true,
  });
  s.layersOpen = 3;
  s.rooms.push(
    {
      ...room('rb', 'quarters', 0, 3),
      construction: { kind: 'build', remaining: BUILD_MINUTES_BY_CELLS[1]!, builderId: a!.id },
    },
    room('rf', 'fabricator', 4, 3),
    room('rr', 'reactor', 2, 3),
  );
  a!.roomId = 'rb';
  a!.building = true;
  s.dig = { layer: 4, remaining: 4 * DIG_MINUTES_PER_LAYER };
  const landing = s.eden.hexes.find((h) => hexKey(h.q, h.r) === s.eden.landing)!;
  s.eden.settlements.push({
    id: 's1',
    q: landing.q,
    r: landing.r,
    foundedAt: now,
    held: [s.eden.landing],
    crewOrder: [],
    stockpile: { rations: 100, alloys: 0, data: 0, cryo: 0 },
    hungry: false,
    job: {
      hex: s.eden.landing,
      improvement: 'habitat',
      remaining: getImprovementDef('habitat').minutes,
    },
  });
  s.research.active.push({ id: 'unknown_node', startedAt: now, remaining: 600, total: 600 });
  const gear = GEAR.find((g) => g.room === 'fabricator')!;
  s.military.queue.push({
    id: 'j1',
    item: gear.id,
    mark: 1,
    room: 'fabricator',
    remaining: 240,
    total: 240,
  });
  s.military.hull.shuttle_bay.upgrading = { remaining: fixedUpgrade(1)!.minutes };
  s.military.hull.cryo_bay.thawing = { count: 5, remaining: 60, startedAt: now };
  b!.injuredUntil = now + 200;
  s.ground.repair.push({ item: 'drone', readyAt: now + 90 });
  s.eden.shuttle.destroyed = false;
  s.eden.shuttle.readyAt = now + 360;
  s.eden.shuttle.second = { flyAt: now + 200, readyAt: 0, destroyed: false };
  const mission: Mission = {
    id: 'm1',
    kind: 'gather',
    hex: s.eden.landing,
    mode: 'auto',
    doctrine: 'standard',
    soldierIds: [c!.id],
    supportId: null,
    originId: null,
    origin: { q: landing.q, r: landing.r },
    launchedAt: now - 100,
    departAt: now - 100,
    arriveAt: now - 50,
    completeAt: now - 10,
    travelBack: 120,
    returnAt: now + 120,
    status: 'returning',
    intel: 'none',
    battleSeed: 77,
    contactAt: null,
    openedAt: null,
    garrisonSize: 0,
  };
  s.missions.push(mission);
  c!.soldier = {
    classId: 'rifleman',
    rank: 'recruit',
    xp: 0,
    kills: 0,
    weaponMark: 1,
    armorMark: 1,
    active: true,
    missionId: 'm1',
    woundedUntil: 0,
  };
  for (const x of [d!, e!]) {
    x.soldier = {
      classId: 'rifleman',
      rank: 'recruit',
      xp: 0,
      kills: 0,
      weaponMark: 1,
      armorMark: 1,
      active: true,
      missionId: null,
      woundedUntil: 0,
      cinder: true,
      homeAt: now + 150,
    };
  }
  return s;
}

const request = (body: unknown): ProviderRequest => ({
  method: 'POST',
  url: 'https://test.invalid/',
  headers: {},
  body: JSON.stringify(body),
  userId: null,
});
export const signed = (body: object): ProviderRequest => request({ proof: 'good', ...body });
export const unsigned = (body: object): ProviderRequest => request(body);

/** A fake provider: it trusts a body that says so. It exists only in tests. */
export const fakeVerifier: StoreVerifier = {
  provider: 'fake',
  async verifyReceipt(r) {
    const body = JSON.parse(r.body) as VerifiedReceipt & { proof?: string };
    return body.proof === 'good' ? body : null;
  },
  async verifyAdView(r) {
    const body = JSON.parse(r.body) as VerifiedAdView & { proof?: string };
    return body.proof === 'good' ? body : null;
  },
};

/**
 * The tables, with the migration's unique keys. Every insert yields first, so requests made together interleave, and
 * the key check and the write happen in one synchronous step, as a unique index does.
 */
export function memoryDb() {
  const receipts = new Map<string, ReceiptRow>();
  const views = new Map<string, AdViewRow>();
  const places = new Set<string>();
  const unmatched = new Map<string, unknown>();
  const db: StoreDb = {
    async insertUnmatched(row) {
      await Promise.resolve();
      const key = `${row.provider}/${row.receiptId}`;
      if (unmatched.has(key)) return 'duplicate';
      unmatched.set(key, row);
      return 'ok';
    },
    async insertReceipt(row) {
      await Promise.resolve();
      const key = `${row.provider}/${row.receiptId}`;
      if (receipts.has(key)) return 'duplicate';
      receipts.set(key, row);
      return 'ok';
    },
    async insertAdView(row) {
      await Promise.resolve();
      const key = `${row.provider}/${row.viewId}`;
      const place = `${row.userId}/${row.day}/${row.n}`;
      if (views.has(key)) return 'duplicate';
      if (places.has(place)) return 'slot_taken';
      views.set(key, row);
      places.add(place);
      return 'ok';
    },
  };
  return { db, receipts, views, unmatched };
}
