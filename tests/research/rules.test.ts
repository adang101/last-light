import { describe, expect, it } from 'vitest';
import { getRoomDef } from '../../src/data/colony/rooms';
import { SALVAGE_CAP, TIER3_MINUTES, TIER3_SALVAGE } from '../../src/data/colony/balance';
import { NODE_IDS, RESEARCH_NODES, TREE_IDS, getNode } from '../../src/data/research';
import { BOSS_SALVAGE, LOOT } from '../../src/data/missions/balance';
import { hasKey } from '../../src/i18n';
import { simulate } from '../../src/shared/colony/sim';
import { tier3Cost } from '../../src/shared/colony/actions';
import { storageCap } from '../../src/shared/colony/core';
import {
  addSalvage,
  deckOpen,
  healMinutes,
  hackTurns,
  nodeCost,
  nodeMinutes,
  queueRefusal,
  rationsMult,
  repairFactor,
  researchSlots,
  researchView,
  tier3Lock,
  upgradeUnlocked,
} from '../../src/shared/research';
import { battleBonuses } from '../../src/shared/research/bonuses';
import { repairCost } from '../../src/shared/vault/actions';
import { act, addRoom, roomOf } from '../colony/helpers';
import { queue, research, researchColony, withDone } from './helpers';

describe('the four trees as data', () => {
  it('has unique ids, names and descriptions, four trees, and exclusive pairs that point at each other', () => {
    expect(new Set(NODE_IDS).size).toBe(RESEARCH_NODES.length);
    expect(TREE_IDS).toHaveLength(4);
    for (const n of RESEARCH_NODES) {
      expect(hasKey(n.nameKey), n.nameKey).toBe(true);
      expect(hasKey(n.descKey), n.descKey).toBe(true);
      if (n.excludes) {
        const other = getNode(n.excludes)!;
        expect(other.excludes, n.id).toBe(n.id);
        expect(other.tree).toBe(n.tree);
        expect(other.tier).toBe(n.tier);
      }
    }
    for (const tree of TREE_IDS) {
      expect(hasKey(`research.tree.${tree}.name`)).toBe(true);
      expect(RESEARCH_NODES.filter((n) => n.tree === tree).length).toBeGreaterThanOrEqual(10);
    }
  });

  it('costs by tier: 50 Data and 30 min, 200 and 3 h, 600 Data and 100 salvage and 10 h; Precursor adds salvage', () => {
    const cost = (id: string) => nodeCost(getNode(id)!);
    expect(cost('fireteam_doctrine')).toEqual({ data: 50, salvage: 0, minutes: 30 });
    expect(cost('shield_theory')).toEqual({ data: 50, salvage: 10, minutes: 30 });
    expect(cost('ballistics_ii')).toEqual({ data: 200, salvage: 0, minutes: 180 });
    expect(cost('precursor_alloys')).toEqual({ data: 200, salvage: 40, minutes: 180 });
    expect(cost('mass_landing')).toEqual({ data: 600, salvage: 100, minutes: 600 });
    // Kindling Refit has its own salvage; the other tier 3 nodes keep theirs
    expect(cost('kindling_refit')).toEqual({ data: 600, salvage: 50, minutes: 600 });
    expect(cost('precursor_studies').salvage).toBe(100);
  });
});

describe('the queue', () => {
  it('opens with the story: tier 1 needs chapter 3, tier 2 needs Act II, tier 3 needs Act III', () => {
    const s = researchColony(1);
    s.campaign.unlocks = [];
    expect(queueRefusal(s, 'fireteam_doctrine')).toBe('colony.error.research_locked');
    s.campaign.unlocks = ['research'];
    expect(queueRefusal(s, 'fireteam_doctrine')).toBeNull();
    expect(queueRefusal(s, 'ballistics_ii')).toBe('colony.error.research_locked');
    expect(queueRefusal(researchColony(2), 'ballistics_ii')).toBeNull();
    expect(queueRefusal(researchColony(2), 'mass_landing')).toBe('colony.error.research_locked');
    expect(queueRefusal(researchColony(3), 'mass_landing')).toBeNull();
  });

  it('pays when a node starts, runs it for its minutes and finishes it', () => {
    const s = researchColony();
    const r = queue(s, 'fireteam_doctrine');
    expect(r.ok).toBe(true);
    expect(r.state.resources.data).toBe(4950);
    expect(r.state.research.active).toHaveLength(1);
    expect(r.events.map((e) => e.type)).toContain('research_started');
    const mid = simulate(r.state, r.state.minute + 29);
    expect(mid.state.research.done).toEqual([]);
    const end = simulate(r.state, r.state.minute + 30);
    expect(end.state.research.done).toEqual(['fireteam_doctrine']);
    expect(end.events.filter((e) => e.type === 'research_done')).toHaveLength(1);
  });

  it('holds three waiting nodes, runs them in order, and refuses a fourth', () => {
    let s = researchColony();
    for (const id of ['fireteam_doctrine', 'ballistics_i', 'body_armor_i', 'combat_medicine']) {
      s = queue(s, id).state;
    }
    expect(s.research.active.map((a) => a.id)).toEqual(['fireteam_doctrine']);
    expect(s.research.queue.map((q) => q.id)).toEqual([
      'ballistics_i',
      'body_armor_i',
      'combat_medicine',
    ]);
    const full = queue(s, 'hydroponics_ii');
    expect(full).toMatchObject({ ok: false, error: 'colony.error.research_queue_full' });
    const later = simulate(s, s.minute + 3 * 30).state;
    expect(later.research.done).toEqual(['fireteam_doctrine', 'ballistics_i', 'body_armor_i']);
    expect(later.research.active.map((a) => a.id)).toEqual(['combat_medicine']);
  });

  it('refuses the same node twice, a finished one and an unknown one; waiting nodes can be taken out, a running one cannot', () => {
    const s = researchColony();
    const a = queue(s, 'fireteam_doctrine').state;
    const b = queue(a, 'ballistics_i').state;
    expect(queue(b, 'ballistics_i')).toMatchObject({ error: 'colony.error.research_queued' });
    expect(queue(b, 'fireteam_doctrine')).toMatchObject({ error: 'colony.error.research_queued' });
    expect(queue(b, 'nope')).toMatchObject({ error: 'colony.error.research_unknown' });
    const out = act(b, { type: 'unqueueResearch', nodeId: 'ballistics_i' });
    expect(out.ok).toBe(true);
    expect(out.state.research.queue).toEqual([]);
    expect(act(b, { type: 'unqueueResearch', nodeId: 'fireteam_doctrine' })).toMatchObject({
      error: 'colony.error.research_not_queued',
    });
    const done = research(s, 'fireteam_doctrine');
    expect(queue(done, 'fireteam_doctrine')).toMatchObject({ error: 'colony.error.research_done' });
  });

  it('a node waits in the queue until the ship can pay', () => {
    const s = researchColony();
    s.resources.data = 10;
    const r = queue(s, 'fireteam_doctrine');
    expect(r.ok).toBe(true);
    expect(r.state.research.active).toEqual([]);
    expect(researchView(r.state).queue[0]).toMatchObject({ waitingFor: 'cost' });
    const funded = structuredClone(r.state);
    funded.resources.data = 50;
    expect(simulate(funded, funded.minute + 1).state.research.active).toHaveLength(1);
  });

  it('a tier 3 Lab adds a second slot', () => {
    const s = researchColony();
    expect(researchSlots(s)).toBe(1);
    const lab = addRoom(s, 'lab', 3, 0, 1, { tier: 3 });
    expect(lab.tier).toBe(3);
    expect(researchSlots(s)).toBe(2);
    const a = queue(queue(s, 'fireteam_doctrine').state, 'hydroponics_ii').state;
    expect(a.research.active).toHaveLength(2);
  });

  it('exclusive choices lock the other side, even while one is only queued', () => {
    const s = researchColony(2);
    const a = queue(s, 'fortress_settlements').state;
    expect(queue(a, 'open_frontier')).toMatchObject({ error: 'colony.error.research_exclusive' });
    const b = research(s, 'open_frontier');
    expect(queue(b, 'fortress_settlements')).toMatchObject({
      error: 'colony.error.research_exclusive',
    });
  });

  it('the OAST Program needs chapter 7; Precursor tier 2 needs the Precursor Vault', () => {
    const s = researchColony(2);
    expect(queueRefusal(s, 'oast_program')).toBe('colony.error.research_locked');
    s.campaign.chapter = 7;
    expect(queueRefusal(s, 'oast_program')).toBeNull();
    expect(queueRefusal(s, 'beam_lance')).toBe('colony.error.research_locked');
    s.vault.unlocks.push('precursor_vault');
    expect(queueRefusal(s, 'beam_lance')).toBeNull();
  });

  it("Low trust makes the tree's research 50% longer", () => {
    const s = researchColony();
    expect(nodeMinutes(s, getNode('fireteam_doctrine')!)).toBe(30);
    s.campaign.trust.okafor = 30;
    expect(nodeMinutes(s, getNode('fireteam_doctrine')!)).toBe(45);
    expect(nodeMinutes(s, getNode('hydroponics_ii')!)).toBe(30);
  });
});

describe('breakthroughs', () => {
  it('are recorded in Act I and count as Detection only from Act II', () => {
    const one = research(researchColony(1), 'shield_theory');
    expect(one.research.breakthroughs).toEqual([
      expect.objectContaining({ id: 'shield_theory', act: 1 }),
    ]);
    const s2 = researchColony(2);
    const r = queue(s2, 'arc_caster');
    const end = simulate(r.state, r.state.minute + 30);
    expect(end.events.find((e) => e.type === 'research_done')).toMatchObject({
      breakthrough: true,
      detection: 2,
    });
    const e1 = simulate(queue(researchColony(1), 'pulse_sensors').state, 30);
    expect(e1.events.find((e) => e.type === 'research_done')).toMatchObject({
      breakthrough: true,
      detection: 0,
    });
    expect(researchView(one).breakthroughs).toBe(1);
  });
});

describe('what the live nodes change', () => {
  it('Hydroponics II: Rations +10%', () => {
    const s = researchColony();
    const base = simulate(s, 600).state;
    const better = simulate(withDone(s, 'hydroponics_ii'), 600).state;
    expect(rationsMult(withDone(s, 'hydroponics_ii'))).toBe(1.1);
    const tray = (x: typeof s) => roomOf(x, 'hydroponics').tray;
    expect(tray(better)).toBeGreaterThan(tray(base));
    expect(tray(better) / tray(base)).toBeCloseTo(1.1, 1);
  });

  it('Field Hospital: wounds heal 25% faster', () => {
    const s = researchColony();
    expect(healMinutes(s, 400)).toBe(400);
    expect(healMinutes(withDone(s, 'field_hospital'), 400)).toBe(320);
  });

  it('Deck Restoration: the deep decks need it in the story', () => {
    const s = researchColony();
    expect(deckOpen(s, 4)).toBe(false);
    expect(deckOpen(s, 3)).toBe(true);
    expect(deckOpen(withDone(s, 'deck_restoration'), 4)).toBe(true);
    s.campaign.mode = 'sandbox';
    expect(deckOpen(s, 4)).toBe(true);
  });

  it('Damage Control: repairs cost and take half', () => {
    const s = researchColony();
    const room = roomOf(s, 'reactor');
    const full = repairCost(room, s);
    const half = repairCost(room, withDone(s, 'damage_control'));
    expect(repairFactor(withDone(s, 'damage_control'))).toBe(0.5);
    expect(half).toBe(Math.ceil(full / 2));
  });

  it('Node Hacking: one turn to hack', () => {
    const s = researchColony();
    expect(hackTurns(s)).toBeGreaterThan(1);
    expect(hackTurns(withDone(s, 'node_hacking'))).toBe(1);
    expect(battleBonuses(withDone(s, 'node_hacking'), []).hackTurns).toBe(1);
  });

  it('the shuttle upgrades open with their nodes', () => {
    const s = researchColony(2);
    for (const [upgrade, node] of [
      ['tail_turret', 'ballistics_i'],
      ['escort_drone', 'drone_hijack'],
      ['baffled_hull', 'emission_discipline'],
    ] as const) {
      expect(upgradeUnlocked(s, upgrade), upgrade).toBe(false);
      expect(upgradeUnlocked(withDone(s, node), upgrade), upgrade).toBe(true);
    }
  });
});

describe('tier 3 rooms', () => {
  it("need the tree's node, or two finished tier 2 nodes", () => {
    const s = researchColony(2);
    expect(tier3Lock(s, 'quarters')).toMatchObject({ reason: 'tier2', have: 0, need: 2 });
    expect(tier3Lock(withDone(s, 'ballistics_ii', 'body_armor_ii'), 'quarters')).toBeNull();
    expect(tier3Lock(s, 'shield_array')).toMatchObject({
      reason: 'node',
      node: 'shield_capacitors',
    });
    expect(tier3Lock(withDone(s, 'shield_capacitors'), 'shield_array')).toBeNull();
    expect(tier3Lock(withDone(s, 'sensor_suite'), 'sensor_suite')).toBeNull();
  });

  it('cost 6 times the base per cell and 20 salvage, take 8 hours and give the tier 3 values', () => {
    const s = researchColony(2);
    s.research.done.push('ballistics_ii', 'body_armor_ii');
    const q = roomOf(s, 'quarters');
    q.tier = 2;
    const def = getRoomDef('quarters');
    const cost = tier3Cost(def, q.cells);
    expect(cost).toBe(def.cost * 6 * q.cells);
    const idle = s.colonists.find((c) => c.roomId === null)!;
    const before = { alloys: s.resources.alloys, salvage: s.resources.salvage };
    const r = act(s, { type: 'upgrade', roomId: q.id, builderId: idle.id });
    expect(r.ok).toBe(true);
    expect(r.state.resources.alloys).toBe(before.alloys - cost);
    expect(r.state.resources.salvage).toBe(before.salvage - TIER3_SALVAGE);
    const end = simulate(r.state, r.state.minute + TIER3_MINUTES).state;
    expect(roomOf(end, 'quarters').tier).toBe(3);
    // A tier 3 room is at the top.
    const again = structuredClone(end);
    again.colonists.forEach((c) => (c.building = false));
    expect(act(again, { type: 'upgrade', roomId: q.id, builderId: idle.id })).toMatchObject({
      error: 'colony.error.max_tier',
    });
  });

  it('are refused without the research, or without the salvage', () => {
    const s = researchColony(2);
    const q = roomOf(s, 'quarters');
    q.tier = 2;
    const idle = s.colonists.find((c) => c.roomId === null)!;
    expect(act(s, { type: 'upgrade', roomId: q.id, builderId: idle.id })).toMatchObject({
      error: 'colony.error.research_locked',
    });
    s.research.done.push('ballistics_ii', 'body_armor_ii');
    s.resources.salvage = 19;
    expect(act(s, { type: 'upgrade', roomId: q.id, builderId: idle.id })).toMatchObject({
      error: 'colony.error.cannot_afford',
    });
  });

  it('have the catalogue values for tier 3', () => {
    const v = (type: Parameters<typeof getRoomDef>[0]) => getRoomDef(type);
    expect(v('quarters').bedsPerCell![2]).toBe(16);
    expect(v('reactor').produces!.perCellPerHour[2]).toBe(150);
    expect(v('hydroponics').produces!.perCellPerHour[2]).toBe(240);
    expect(v('mine_shaft').produces!.perCellPerHour[2]).toBe(180);
    expect(v('mess_hall').moraleBonus![2]).toBe(15);
    expect(v('storage_depot').storagePerCell![2]).toBe(2500);
    expect(v('lab').produces!.perCellPerHour[2]).toBe(80);
  });
});

describe('Precursor salvage', () => {
  it('is capped at 300 and Storage Depots do not raise the cap', () => {
    const s = researchColony();
    s.resources.salvage = 290;
    expect(addSalvage(s, 25)).toBe(10);
    expect(s.resources.salvage).toBe(SALVAGE_CAP);
    expect(storageCap(s.rooms, 'salvage')).toBe(SALVAGE_CAP);
    addRoom(s, 'storage_depot', 2, 0, 1);
    expect(storageCap(s.rooms, 'salvage')).toBe(SALVAGE_CAP);
  });

  it('comes from missions: Gather 5, Capture 15, Assault 20, a boss 60', () => {
    expect(LOOT.gather.salvage).toBe(5);
    expect(LOOT.capture.salvage).toBe(15);
    expect(LOOT.assault.salvage).toBe(20);
    expect(BOSS_SALVAGE).toBe(60);
  });
});
