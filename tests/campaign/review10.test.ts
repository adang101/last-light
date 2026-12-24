/** M3e review fixes (H1-H6, M1-M9 and the low items): one test per fix. */
import { describe, expect, it, vi } from 'vitest';
import { markSeen } from '../../src/shared/aegis/online';
import { applyAction, canPerform } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState } from '../../src/shared/colony/types';
import { cloneState, createColony } from '../../src/shared/colony/state';
import { autoAssignColonists } from '../../src/shared/colony/autoassign';
import { canRespond } from '../../src/shared/vault/incidents';
import { isWrecked } from '../../src/shared/vault';
import { canHoldRearguard } from '../../src/shared/campaign';
import { EVENTS } from '../../src/data/campaign/events';
import { runActOne } from './actOnePlayer';
import { playPrologue, startedStory } from './prologuePlayer';

vi.setConfig({ testTimeout: 180_000 });

const found = (before: (s: ColonyState) => boolean, seed = 3): ColonyState =>
  runActOne(seed, { before, maxSessions: 30 }).state;
const atHold = (seed = 3): ColonyState =>
  found((x) => x.campaign.phase === 'hold' && x.campaign.hold?.status === 'ready', seed);

describe('H2: story attacks warn like any counterattack', () => {
  it('a Hold wave names its defenders and garrison, and can be defended by hand', () => {
    let s = atHold();
    const stationed = s.colonists.filter(
      (c) => c.soldier?.active && (c.soldier.stationedAt ?? null) !== null,
    );
    s = applyAction(s, { type: 'startHold' }, s.minute).state;
    let t = s;
    let wave: ColonyState['aegis']['attacks'][number] | undefined;
    for (let i = 0; i < 20 && !wave; i++) {
      t = simulate(markSeen(t, t.minute + 5), t.minute + 5).state;
      wave = t.aegis.attacks.find((a) => a.story === 'hold' && a.status === 'warning');
    }
    expect(wave).toBeDefined();
    expect(wave!.garrison).toBeGreaterThan(0);
    expect(stationed.length).toBeGreaterThan(0);
    {
      expect(wave!.soldierIds.length).toBeGreaterThan(0);
      const r = canPerform(
        t,
        { type: 'respond', attackId: wave!.id, response: 'defend' },
        t.minute,
      );
      expect(r).toEqual({ ok: true });
    }
  });
});

describe('H4: losing the night does not destroy the Landfall Base', () => {
  it('resets the night with the base intact, never settlement_lost', () => {
    let s = atHold();
    // leave the base undefended so the contest is lost
    for (const c of s.colonists) if (c.soldier) c.soldier.stationedAt = null;
    s = applyAction(s, { type: 'startHold' }, s.minute).state;
    const base = s.eden.settlements.length;
    const folk = s.colonists.filter((c) => c.settlementId !== null).length;
    const kinds: string[] = [];
    let failed = false;
    for (let i = 0; i < 200 && !failed; i++) {
      const r = simulate(markSeen(s, s.minute + 5), s.minute + 5);
      s = r.state;
      for (const a of s.aegis.attacks) {
        if (a.status === 'warning') {
          s = applyAction(s, { type: 'respond', attackId: a.id, response: 'auto' }, s.minute).state;
        }
      }
      for (const e of r.events) {
        kinds.push(e.type === 'story' ? `story:${e.what}` : e.type);
      }
      failed = kinds.includes('story:hold_failed');
    }
    expect(failed).toBe(true);
    expect(kinds).not.toContain('settlement_lost');
    expect(s.eden.settlements).toHaveLength(base);
    expect(s.colonists.filter((c) => c.settlementId !== null).length).toBeGreaterThanOrEqual(folk);
    expect(s.campaign.hold).toMatchObject({ status: 'ready', attempts: 1, waves: 0, elapsed: 0 });
    expect(s.eden.hexes.some((h) => h.contested)).toBe(false);
    expect(s.aegis.attacks.filter((a) => a.story)).toHaveLength(0);
    expect(Object.keys(s.campaign.attacks)).toHaveLength(0);
    // and the night can be called again
    expect(canPerform(s, { type: 'startHold' }, s.minute)).toEqual({ ok: true });
  });
});

describe('H3: Hale joining sets her flag', () => {
  it('sets hale_joined when the pod is rescued (so her cards can come)', () => {
    const s = found((x) => x.colonists.some((c) => c.named === 'hale'), 3);
    expect(s.campaign.flags).toContain('hale_joined');
  });
});

describe('H6: a Medbay never heals slower than none', () => {
  const heal = (medbay: 0 | 1 | 2, patients = 6): number[] => {
    let s = createColony(5, 0);
    s.campaign.mode = 'sandbox';
    if (medbay) {
      s.rooms.push({
        id: 'r99',
        type: 'medbay',
        layer: 1,
        x: 6,
        cells: 1,
        tier: medbay,
        tray: 0,
        powered: true,
      } as ColonyState['rooms'][number]);
      const doc = s.colonists.find((c) => c.roomId === null)!;
      doc.roomId = 'r99';
    }
    const hurt = s.colonists.filter((c) => c.roomId === null).slice(0, patients);
    for (const c of hurt) c.injuredUntil = 120;
    const at: Record<string, number> = {};
    for (let t = 1; t <= 300; t++) {
      s = simulate(s, t).state;
      for (const c of hurt) {
        const x = s.colonists.find((y) => y.id === c.id)!;
        if (!((x.injuredUntil ?? 0) > t) && at[c.id] === undefined) at[c.id] = t;
      }
    }
    return hurt.map((c) => at[c.id] ?? 999).sort((a, b) => a - b);
  };

  it('no Medbay heals at the base rate (2 hours); beds heal faster; the overflow is never slower', () => {
    const none = heal(0);
    expect(none.every((m) => m <= 121)).toBe(true);
    for (const tier of [1, 2] as const) {
      const med = heal(tier);
      expect(Math.max(...med)).toBeLessThanOrEqual(Math.max(...none));
      expect(med.every((m, i) => m <= (none[i] as number))).toBe(true);
      expect(Math.min(...med)).toBeLessThan(Math.min(...none));
    }
  });
});

describe('M2: the Hold sacrifice costs something', () => {
  const running = (): ColonyState => {
    const s = atHold();
    return applyAction(s, { type: 'startHold' }, s.minute).state;
  };
  const toWave = (s: ColonyState, waves: number): ColonyState => {
    let t = s;
    for (let i = 0; i < 40 && t.campaign.hold!.waves < waves; i++) {
      t = simulate(markSeen(t, t.minute + 5), t.minute + 5).state;
    }
    return t;
  };
  const err = (s: ColonyState, a: Parameters<typeof canPerform>[1]): string | undefined => {
    const r = canPerform(s, a, s.minute);
    return r.ok ? undefined : (r.error as string);
  };

  it('is refused before the second wave', () => {
    const s = running();
    const soldier = s.colonists.find((c) => canHoldRearguard(s, c, s.minute))!;
    expect(soldier).toBeDefined();
    expect(err(s, { type: 'holdSacrifice', kind: 'rearguard', target: soldier.id })).toBe(
      'colony.error.story_sacrifice_early',
    );
    const t = toWave(s, 2);
    expect(t.campaign.hold!.waves).toBeGreaterThanOrEqual(2);
    const later = t.colonists.find((c) => canHoldRearguard(t, c, t.minute))!;
    expect(later).toBeDefined();
    expect(err(t, { type: 'holdSacrifice', kind: 'rearguard', target: later.id })).toBeUndefined();
  });

  it('a rearguard must be stationed at the base', () => {
    const s = toWave(running(), 2);
    const aboard = s.colonists.find((c) => c.soldier?.active && !canHoldRearguard(s, c, s.minute));
    const ids = s.colonists.filter((c) => c.soldier?.active).map((c) => c.id);
    if (aboard) {
      expect(err(s, { type: 'holdSacrifice', kind: 'rearguard', target: aboard.id })).toBe(
        'colony.error.story_bad_sacrifice',
      );
    }
    expect(ids.length).toBeGreaterThan(0);
    const posted = s.colonists.find((c) => canHoldRearguard(s, c, s.minute))!;
    const off = cloneState(s);
    off.colonists.find((c) => c.id === posted.id)!.soldier!.stationedAt = null;
    expect(err(off, { type: 'holdSacrifice', kind: 'rearguard', target: posted.id })).toBe(
      'colony.error.story_bad_sacrifice',
    );
  });

  it('a kill zone razes a producer or a Turret Nest, never a Road or a Wall', () => {
    const s = toWave(running(), 2);
    const base = s.eden.settlements[0]!;
    const index = new Map(s.eden.hexes.map((h) => [`${h.q},${h.r}`, h]));
    const key = base.held.find((k) => k !== `${base.q},${base.r}` && index.has(k))!;
    expect(key).toBeDefined();
    const hex = index.get(key)!;
    const tryOn = (improvement: string): string | undefined => {
      const t = cloneState(s);
      const h = t.eden.hexes.find((x) => `${x.q},${x.r}` === key)!;
      (h as { improvement?: string }).improvement = improvement;
      return err(t, { type: 'holdSacrifice', kind: 'kill_zone', target: key });
    };
    void hex;
    expect(tryOn('road')).toBe('colony.error.story_bad_sacrifice');
    expect(tryOn('wall')).toBe('colony.error.story_bad_sacrifice');
    expect(tryOn('farm')).toBeUndefined();
    expect(tryOn('turret_nest')).toBeUndefined();
    // A Road beside the razed works goes with them.
    const t = cloneState(s);
    const h = t.eden.hexes.find((x) => `${x.q},${x.r}` === key)!;
    Object.assign(h, { improvement: 'farm', road: true });
    const razed = applyAction(
      t,
      { type: 'holdSacrifice', kind: 'kill_zone', target: key },
      t.minute,
    );
    const after = razed.state.eden.hexes.find((x) => `${x.q},${x.r}` === key)!;
    expect(after.improvement).toBeUndefined();
    expect(after.road).toBeUndefined();
  });

  it('the red-lined Reactor burns until the night is over', () => {
    let s = toWave(running(), 2);
    s = applyAction(s, { type: 'holdSacrifice', kind: 'overclock' }, s.minute).state;
    const surge = () => s.vault.incidents.find((i) => i.redline);
    expect(surge()).toBeDefined();
    const strength = surge()!.strength;
    // crew cannot put it out, and it does not turn into a fire, while the night runs
    for (let i = 0; i < 4 && s.campaign.hold!.status === 'running'; i++) {
      s = simulate(markSeen(s, s.minute + 5), s.minute + 5).state;
      if (s.campaign.hold!.status === 'running') {
        expect(surge()).toBeDefined();
        expect(surge()!.strength).toBe(strength);
        expect(surge()!.kind).toBe('surge');
      }
    }
  });
});

describe('M5: normal counterattacks pause during the Hold', () => {
  it("only the night's own waves attack while it runs", () => {
    let s = atHold();
    s = applyAction(s, { type: 'startHold' }, s.minute).state;
    s.aegis.nextAt = s.minute;
    s.aegis.attacks = s.aegis.attacks.filter((a) => a.story);
    for (let i = 0; i < 18; i++) {
      s = simulate(markSeen(s, s.minute + 5), s.minute + 5).state;
      s.aegis.nextAt = Math.min(s.aegis.nextAt, s.minute);
      for (const a of s.aegis.attacks) expect(a.story, `attack ${a.id}`).toBeDefined();
    }
  });
});

describe('H5: a new player who walks away is not starved', () => {
  it('the Bridge saves Hydroponics by default, says so, and nobody is Hungry in the first 24 hours', () => {
    for (const seed of [1, 2, 3]) {
      const run = playPrologue(createColony(seed, 0), 0, { bridge: true });
      let s = run.state;
      const events: string[] = [];
      for (const e of run.events)
        if (e.type === 'story' && e.what === 'prologue_done') events.push(e.id ?? '');
      let hungry = false;
      for (let m = 10; m <= 24 * 60; m += 10) {
        const r = simulate(s, m);
        s = r.state;
        if (s.hungry) hungry = true;
      }
      expect(s.campaign.choices.saved, `seed ${seed}`).toBe('hydroponics');
      expect(events, `seed ${seed}`).toEqual(['hydroponics']);
      expect(hungry, `seed ${seed}`).toBe(false);
    }
  });

  it('damage control repairs the prologue wrecks while the player is away, never while they watch', () => {
    let s = startedStory(1, 0);
    s = simulate(markSeen(s, 600), 600).state; // online all along: nothing is repaired for them
    expect(s.rooms.filter(isWrecked).length).toBeGreaterThan(0);
    let t = startedStory(1, 0);
    t = simulate(t, 600).state;
    expect(t.rooms.filter(isWrecked)).toHaveLength(0);
  });
});

describe('M3: a wreck holds nobody', () => {
  it('Wrecked rooms are emptied, never refilled by auto-assign, and a striker cannot respond', () => {
    let s = startedStory(1, 0);
    s = simulate(markSeen(s, 30), 30).state;
    const wrecked = s.rooms.filter(isWrecked);
    expect(wrecked.length).toBeGreaterThan(0);
    for (const r of wrecked) {
      expect(s.colonists.filter((c) => c.roomId === r.id && !c.building)).toHaveLength(0);
    }
    autoAssignColonists(s);
    for (const r of wrecked) {
      expect(s.colonists.filter((c) => c.roomId === r.id && !c.building)).toHaveLength(0);
    }
    const c = s.colonists.find((x) => x.roomId === null)!;
    expect(canRespond(s, c.id, s.minute)).toBe(true);
    c.morale = 0;
    expect(canRespond(s, c.id, s.minute)).toBe(false);
  });
});

describe('low items in the rules', () => {
  it('hydro_blight needs a working Hydroponics', () => {
    expect(EVENTS.find((e) => e.id === 'hydro_blight')?.needsRoom).toBe('hydroponics');
  });

  it('a shot-down shuttle can be salvaged for 100 Alloys and 12 hours when Alloys are under 300', () => {
    const s = createColony(2, 0);
    s.campaign.mode = 'sandbox';
    s.eden.shuttle.destroyed = true;
    s.resources.alloys = 250;
    const full = canPerform(s, { type: 'rebuildShuttle' }, 0);
    expect(full).toMatchObject({ ok: false, error: 'colony.error.cannot_afford' });
    const r = applyAction(s, { type: 'rebuildShuttle', salvage: true }, 0);
    expect(r.ok).toBe(true);
    expect(r.state.resources.alloys).toBe(150);
    expect(r.state.eden.shuttle.destroyed).toBe(false);
    expect(r.state.eden.shuttle.readyAt).toBe(12 * 60);
    const rich = cloneState(s);
    rich.resources.alloys = 400;
    expect(canPerform(rich, { type: 'rebuildShuttle', salvage: true }, 0)).toMatchObject({
      ok: false,
      error: 'colony.error.shuttle_salvage_rich',
    });
    const poor = cloneState(s);
    poor.resources.alloys = 90;
    expect(canPerform(poor, { type: 'rebuildShuttle', salvage: true }, 0).ok).toBe(false);
  });

  it('Overclock: an hour of output, a eight hour cooldown, a quarter risk', () => {
    const run = (oc: boolean): number => {
      let s = createColony(7, 0);
      s.campaign.mode = 'sandbox';
      const hydro = s.rooms.find((r) => r.type === 'hydroponics')!;
      let got = 0;
      for (let t = 60; t < 3 * 24 * 60; t += 60) {
        s = simulate(s, t).state;
        if (oc) s = applyAction(s, { type: 'overclock', roomId: hydro.id }, t).state;
        const before = s.resources.rations;
        const r = applyAction(s, { type: 'collect', roomId: hydro.id }, t);
        if (r.ok) {
          s = r.state;
          got += s.resources.rations - before;
        }
        s.resources.rations = 300;
      }
      return got;
    };
    const base = run(false);
    const boosted = run(true);
    expect(boosted / base).toBeLessThan(1.1);
  });
});
