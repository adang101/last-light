import { describe, expect, it } from 'vitest';
import { CONVOY_SIGNATURE, CONVOY_SUPPLIES } from '../../src/data/campaign/actTwo';
import { markSeen } from '../../src/shared/aegis/online';
import { convoyView, planConvoy, settlerPool } from '../../src/shared/campaign';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type {
  ColonyAction,
  ColonyEvent,
  ColonyState,
  ConvoyRoute,
} from '../../src/shared/colony/types';
import { aegisZoneKeys, settlementPops } from '../../src/shared/eden/rules';
import { Rng } from '../../src/shared/rng';
import { signatureBreakdown } from '../../src/shared/signal/signature';
import { isAboard } from '../../src/shared/colony/colonists';
import { at } from './actTwoStates';

/** The Long Convoy (M4g): two roads, online minutes, ambushes answered like counterattacks, and nobody dies. */
const must = (s: ColonyState, a: ColonyAction): ColonyState => {
  const r = applyAction(s, a, s.minute);
  expect(r.error, a.type).toBeUndefined();
  return r.state;
};
const refused = (s: ColonyState, a: ColonyAction) => applyAction(s, a, s.minute).error;

/** The column ready to go, with five fit soldiers aboard and no sweep or strike in the way. */
function ready(): { s: ColonyState; squad: string[] } {
  const s = at('convoy');
  s.aegis.attacks = [];
  s.aegis.nextAt = s.minute + 40 * 1440;
  s.aegis.nextExtraAt = s.minute + 40 * 1440;
  s.signal!.sweep = null;
  s.signal!.sweepDay = Math.floor(s.minute / 1440) + 40;
  s.missions = [];
  const squad = s.colonists.filter((c) => c.soldier?.active).slice(0, 5);
  for (const c of squad) {
    Object.assign(c.soldier!, {
      woundedUntil: 0,
      fatigueUntil: 0,
      stationedAt: null,
      missionId: null,
    });
    delete c.soldier!.homeAt;
    delete c.injuredUntil;
  }
  return { s, squad: squad.map((c) => c.id) };
}

const start = (route: ConvoyRoute = 'river') => {
  const { s, squad } = ready();
  return { s: must(s, { type: 'startConvoy', route, soldierIds: squad }), squad, before: s };
};

/** The player at the screen for up to `minutes`, stopping when `until` holds. */
function watch(
  state: ColonyState,
  minutes: number,
  until: (s: ColonyState) => boolean = () => false,
): { s: ColonyState; events: ColonyEvent[] } {
  let s = state;
  const events: ColonyEvent[] = [];
  for (let i = 0; i < minutes && !until(s); i++) {
    const r = simulate(markSeen(cloneState(s), s.minute + 1), s.minute + 1);
    s = r.state;
    events.push(...r.events);
  }
  return { s, events };
}
const column = (s: ColonyState) => s.campaign.act2!.convoy!;
const ambushed = (s: ColonyState) => column(s).attackId !== null;

describe('the Long Convoy', () => {
  it('offers the river road (longer, one ambush fewer) and the highway (quicker, heard)', () => {
    const { s } = ready();
    const view = convoyView(s)!;
    const [river, highway] = view.routes;
    expect(river).toMatchObject({ route: 'river', ambushes: 2, spike: 0 });
    expect(highway).toMatchObject({ route: 'highway', ambushes: 3, spike: 4 });
    expect(river!.minutes / highway!.minutes).toBeGreaterThan(1.9);
    s.signal!.detection = 10;
    Object.assign(s.campaign.trust, { okafor: 50, takeda: 50 });
    const squad = ready().squad;
    const loud = must(s, { type: 'startConvoy', route: 'highway', soldierIds: squad });
    expect(loud.signal!.detection).toBe(14);
    expect(loud.campaign.trust.okafor).toBe(55);
    const quiet = must(s, { type: 'startConvoy', route: 'river', soldierIds: squad });
    expect(quiet.signal!.detection).toBe(10);
    expect(quiet.campaign.trust.takeda).toBe(55);
  }, 60_000);

  it('takes eight settlers and the escort off the ship, and refuses a bad start', () => {
    const { s, squad } = ready();
    expect(refused(s, { type: 'startConvoy', route: 'river', soldierIds: squad.slice(0, 2) })).toBe(
      'colony.error.mission_bad_squad',
    );
    expect(refused(s, { type: 'abortConvoy' })).toBe('colony.error.convoy_not_moving');
    const t = must(s, { type: 'startConvoy', route: 'river', soldierIds: squad });
    const v = column(t);
    expect(v.settlerIds).toHaveLength(8);
    for (const id of [...v.settlerIds, ...squad]) {
      expect(
        isAboard(
          t,
          t.colonists.find((c) => c.id === id)!,
        ),
      ).toBe(false);
    }
    expect(settlerPool(t).map((c) => c.id)).not.toEqual(expect.arrayContaining(v.settlerIds));
    expect(refused(t, { type: 'startConvoy', route: 'river', soldierIds: squad })).toBe(
      'colony.error.convoy_not_ready',
    );
    expect(
      refused(t, {
        type: 'launchMission',
        kind: 'scout',
        hex: '0,1',
        soldierIds: squad,
        mode: 'auto',
      }),
    ).toBeDefined();
  }, 60_000);

  it('moves only while the player is here, and adds 3 Signature while it does', () => {
    const { s } = start();
    const away = simulate(s, s.minute + 3 * 1440).state;
    // the half hour of "online" after the player left, and nothing more; no ambush without them
    expect(column(away).progress).toBeLessThanOrEqual(31);
    expect(away.aegis.attacks.filter((a) => a.story === 'convoy')).toEqual([]);
    const moving = watch(s, 5).s;
    expect(column(moving).progress).toBeGreaterThan(column(s).progress);
    expect(signatureBreakdown(moving).lines).toContainEqual({
      id: 'convoy',
      amount: CONVOY_SIGNATURE,
      count: 1,
    });
    expect(signatureBreakdown(away).lines.map((l) => l.id)).not.toContain('convoy');
  }, 60_000);

  it('is ambushed on the road; held, it moves on', () => {
    const { s } = start();
    const hit = watch(s, 600, ambushed).s;
    const attack = hit.aegis.attacks.find((a) => a.id === column(hit).attackId)!;
    expect(attack).toMatchObject({ story: 'convoy', status: 'warning', tier: 3 });
    expect(attack.soldierIds).toHaveLength(5);
    expect(refused(hit, { type: 'abortConvoy' })).toBe('colony.error.convoy_under_attack');
    hit.aegis.attacks.find((a) => a.id === attack.id)!.garrison = 100_000;
    const held = must(hit, { type: 'respond', attackId: attack.id, response: 'auto' });
    const after = watch(held, 1).s;
    // Auto's chance is capped at 95%: this seed holds
    expect(column(after).passed).toBe(1);
    expect(column(after).attackId).toBeNull();
    for (const id of column(after).soldierIds) {
      expect(after.colonists.find((c) => c.id === id)!.soldier!.missionId).toBe('convoy');
    }
    expect(after.eden.hexes.find((h) => `${h.q},${h.r}` === attack.hex)!.contested).toBeUndefined();
  }, 60_000);

  it('falls back a waypoint when an ambush is lost, the settlers hurt and nobody dead', () => {
    const { s } = start();
    const first = watch(s, 600, ambushed).s;
    column(first).passed = 1;
    column(first).progress = column(first).ambushAt[1]!;
    const attack = first.aegis.attacks.find((a) => a.id === column(first).attackId)!;
    attack.garrison = 1;
    const lost = must(first, { type: 'respond', attackId: attack.id, response: 'leave' });
    expect(column(lost).progress).toBe(column(lost).ambushAt[0]);
    expect(lost.colonists).toHaveLength(first.colonists.length);
    for (const id of column(lost).settlerIds) {
      expect(lost.colonists.find((c) => c.id === id)!.injuredUntil).toBeGreaterThan(lost.minute);
    }
  }, 60_000);

  it('resolves safely if the player leaves during an ambush', () => {
    const { s } = start();
    const hit = watch(s, 600, ambushed).s;
    const away = simulate(hit, hit.minute + 2 * 1440).state;
    expect(column(away).attackId).toBeNull();
    expect(away.colonists.length).toBe(hit.colonists.length);
  }, 60_000);

  it('takes a Cinder drop into an ambush, Vigil or no Vigil', () => {
    const { s } = start();
    const hit = watch(s, 600, ambushed).s;
    const spare = hit.colonists.filter(
      (c) => c.soldier?.active && c.soldier.missionId === null,
    )[0]!;
    Object.assign(spare.soldier!, {
      cinder: true,
      woundedUntil: 0,
      fatigueUntil: 0,
      stationedAt: null,
    });
    delete spare.soldier!.homeAt;
    delete spare.injuredUntil;
    if (!hit.rooms.some((r) => r.type === 'drop_bay')) {
      hit.rooms.push({
        id: 'r999',
        type: 'drop_bay',
        layer: 0,
        x: 7,
        cells: 2,
        tier: 1,
        tray: 0,
        powered: true,
      });
    }
    hit.ground.drops = [];
    hit.vault.vigils.find((v) => v.id === 'v2')!.active = true;
    const t = must(hit, {
      type: 'dropToDefend',
      attackId: column(hit).attackId!,
      soldierIds: [spare.id],
    });
    expect(t.aegis.attacks.find((a) => a.id === column(hit).attackId)!.dropIds).toEqual([spare.id]);
  }, 60_000);

  it('turns back when asked, and can set out again', () => {
    const { s, squad } = start('highway');
    const trust = s.campaign.trust.okafor;
    const back = must(s, { type: 'abortConvoy' });
    expect(column(back)).toMatchObject({ status: 'ready', progress: 0 });
    expect(back.colonists.some((c) => c.convoy)).toBe(false);
    const again = must(back, { type: 'startConvoy', route: 'highway', soldierIds: squad });
    expect(again.campaign.trust.okafor).toBe(trust); // the choice earns trust once
  }, 60_000);

  it('turns back by itself with no escort left', () => {
    const { s } = start();
    for (const id of column(s).soldierIds) {
      s.colonists.find((c) => c.id === id)!.soldier!.active = false;
    }
    const t = watch(s, 1).s;
    expect(column(t).status).toBe('ready');
    expect(t.colonists.some((c) => c.convoy)).toBe(false);
  }, 60_000);

  it.each(['room', 'no room'])(
    'arrives with %s for a settlement, and the Plough opens',
    (case_) => {
      const { s } = start();
      if (case_ === 'no room') {
        const [first] = s.eden.settlements;
        while (s.eden.settlements.length < 6) {
          s.eden.settlements.push({ ...structuredClone(first!), id: `s${s.nextId++}`, held: [] });
        }
      }
      const v = column(s);
      v.passed = v.ambushAt.length;
      v.progress = v.total - 1;
      const towns = s.eden.settlements.length;
      const t = watch(s, 2, (x) => x.campaign.phase === 'plough').s;
      expect(t.campaign.phase).toBe('plough');
      expect(t.colonists.some((c) => c.convoy)).toBe(false);
      for (const id of v.soldierIds) {
        expect(t.colonists.find((c) => c.id === id)!.soldier!.missionId).toBeNull();
      }
      if (case_ === 'room') {
        expect(t.eden.settlements).toHaveLength(towns + 1);
        const town = t.eden.settlements.at(-1)!;
        expect(town.stockpile.rations).toBeGreaterThan(CONVOY_SUPPLIES - 20);
        expect(settlementPops(t.colonists).get(town.id)).toBe(8);
      } else {
        expect(t.eden.settlements).toHaveLength(towns);
        for (const id of v.settlerIds) {
          expect(t.colonists.find((c) => c.id === id)!.settlementId).not.toBeNull();
        }
      }
    },
    60_000,
  );
});

/** Where a colonist is: every place that claims them. */
function places(s: ColonyState, id: string): string[] {
  const c = s.colonists.find((x) => x.id === id)!;
  const out: string[] = [];
  if (c.convoy) out.push('road');
  if (c.soldier?.missionId === 'convoy') out.push('escort');
  else if (c.soldier?.missionId) out.push('mission');
  if (c.settlementId !== null) out.push('eden');
  if (c.roomId !== null) out.push('room');
  if (s.eden.shuttle.down.includes(id)) out.push('shuttle bay');
  if (s.eden.shuttle.pilot === id) out.push('pilot');
  if (s.vault.responders.some((r) => r.id === id)) out.push('responder');
  if (c.soldier?.stationedAt) out.push('garrison');
  if (s.missions.some((m) => m.soldierIds.includes(id))) out.push('squad');
  return out;
}

/** Any action a player could press at somebody on the road. */
function pressed(s: ColonyState, rng: Rng, road: string[]): ColonyAction {
  const id = rng.chance(75) ? rng.pick(road) : rng.pick(s.colonists).id;
  const room = rng.pick(s.rooms).id;
  const home = rng.pick(s.eden.settlements).id;
  const hex = s.eden.landing;
  const all: ColonyAction[] = [
    { type: 'assign', colonistId: id, roomId: room },
    { type: 'assign', colonistId: id, roomId: null },
    { type: 'autoAssign' },
    { type: 'lock', colonistId: id, locked: true },
    { type: 'enlist', colonistId: id, classId: 'rifleman' },
    { type: 'standDown', colonistId: id },
    { type: 'sendDown', colonistIds: [id], settlementId: home },
    { type: 'recall', colonistIds: [id] },
    { type: 'station', settlementId: home, soldierIds: [id] },
    { type: 'relieve', soldierIds: [id] },
    { type: 'sendCrew', roomId: room, colonistIds: [id] },
    { type: 'repairRoom', roomId: room, builderId: id },
    { type: 'build', roomType: 'barracks', layer: 1, x: rng.int(0, 7), cells: 1, builderId: id },
    { type: 'assignPilot', colonistId: id },
    { type: 'trainCinder', colonistId: id },
    { type: 'launchMission', kind: 'scout', hex, soldierIds: [id], mode: 'auto' },
    { type: 'runOrder' } as unknown as ColonyAction,
  ];
  return rng.pick(all);
}

describe('nobody is in two places', () => {
  it.each([1, 2, 3, 4])(
    'holds through random actions during a column (%i)',
    (n) => {
      const { s: from } = start(n % 2 ? 'river' : 'highway');
      const road = [...column(from).settlerIds, ...column(from).soldierIds];
      let s = from;
      // a room on fire, so there is somewhere to be sent
      s.vault.incidents.push({
        ...structuredClone(s.vault.incidents[0] ?? {}),
        id: 'i999',
        kind: 'fire',
        roomId: s.rooms.find((r) => r.type === 'hydroponics')!.id,
        strength: 1000,
        startedAt: s.minute,
        source: 'lance',
      } as unknown as ColonyState['vault']['incidents'][number]);
      const rng = new Rng(n);
      for (let i = 0; i < 600 && column(s).status === 'moving'; i++) {
        const a = pressed(s, rng, road);
        const r = applyAction(s, a, s.minute);
        if (r.ok) s = r.state;
        if (rng.chance(20)) s = watch(s, rng.int(1, 5)).s;
        if (column(s).status !== 'moving') break;
        for (const id of column(s).settlerIds) {
          if (s.colonists.some((c) => c.id === id)) expect(places(s, id), a.type).toEqual(['road']);
        }
        for (const id of column(s).soldierIds) {
          if (s.colonists.some((c) => c.id === id))
            expect(places(s, id), a.type).toEqual(['escort']);
        }
      }
    },
    60_000,
  );

  it('frees an arriving settler of a room and a lock it should never have had', () => {
    const { s } = start();
    const v = column(s);
    const one = s.colonists.find((c) => c.id === v.settlerIds[0])!;
    one.roomId = s.rooms[0]!.id;
    one.locked = true;
    const back = must(s, { type: 'abortConvoy' });
    const free = back.colonists.find((c) => c.id === one.id)!;
    expect(free.locked).toBeFalsy();
  }, 60_000);
});

describe('the column in a fight and on the air', () => {
  it('carries the fallen of a hand-fought ambush on, wounded', () => {
    const { s } = start();
    const hit = watch(s, 600, ambushed).s;
    const attack = hit.aegis.attacks.find((a) => a.id === column(hit).attackId)!;
    const sent = must(hit, { type: 'respond', attackId: attack.id, response: 'defend' });
    const landed = watch(sent, attack.landAt - hit.minute).s;
    const open = must(landed, { type: 'openBattle', missionId: attack.id });
    const fought = open.aegis.attacks.find((a) => a.id === attack.id)!;
    open.minute += 120; // past the battle's floor
    const lost = must(open, {
      type: 'reportBattle',
      missionId: attack.id,
      result: {
        battleSeed: fought.battleSeed,
        outcome: 'failure',
        soldiers: fought.soldierIds.map((id) => ({
          id,
          hp: 0,
          maxHp: 10,
          wounded: false,
          dead: true,
          kills: 0,
        })),
      },
    } as ColonyAction);
    expect(lost.colonists).toHaveLength(open.colonists.length);
    for (const id of fought.soldierIds) {
      const c = lost.colonists.find((x) => x.id === id)!;
      expect(c.soldier!.woundedUntil).toBeGreaterThan(lost.minute);
    }
  }, 60_000);

  it('is heard only while the column moves', () => {
    const { s } = start();
    const lines = (x: ColonyState) => signatureBreakdown(x).lines.map((l) => l.id);
    expect(lines(watch(s, 1).s)).toContain('convoy');
    const hit = watch(s, 600, ambushed).s;
    expect(lines(hit)).not.toContain('convoy');
    const halted = structuredClone(hit);
    column(halted).attackId = null; // waiting before the ambush, nothing launched
    expect(lines(halted)).not.toContain('convoy');
  }, 60_000);

  it('keeps to seen ground outside Aegis zones, and the two roads differ', () => {
    const { s } = ready();
    for (const h of s.eden.hexes) h.revealed = true;
    const river = planConvoy(s, 'river');
    const highway = planConvoy(s, 'highway');
    expect(river.path).not.toEqual(highway.path);
    expect(river.total / highway.total).toBeCloseTo(1.5 / 0.7, 1);
    const zone = aegisZoneKeys(s.eden.hexes);
    // fog a hex of the highway: with a way round it, the road takes that
    const mid = highway.path[Math.floor(highway.path.length / 2)]!;
    s.eden.hexes.find((h) => `${h.q},${h.r}` === mid)!.revealed = false;
    const after = planConvoy(s, 'highway').path;
    expect(after).not.toContain(mid);
    for (const key of after.slice(1, -1)) expect(zone.has(key), key).toBe(false);
    for (const p of [river, highway]) {
      expect(p.costs.reduce((n, c) => n + c, 0)).toBe(p.total);
    }
  }, 60_000);
});
