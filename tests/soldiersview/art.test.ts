import { describe, expect, it } from 'vitest';
import { ABILITIES, ABILITY_IDS } from '../../src/data/abilities';
import { CLASSES, RANKS } from '../../src/data/classes';
import { GEAR } from '../../src/data/gear/items';
import {
  ABILITY_FRAME,
  ABILITY_FRAME_STATES,
  ABILITY_ICON,
  ABILITY_ICON_LOOK,
  ABILITY_ICON_SLOT,
  BRANCH_BADGE,
  BRANCH_IDS,
  CLASS_IDS,
  COOLDOWN_PLATE,
  GEAR_ICON,
  GEAR_KINDS,
  MARKS,
  RANK_INSIGNIA,
  USES_PIPS,
  abilityFrameState,
  gearMarks,
  soldierKeys,
  soldierTextures,
} from '../../src/game/soldiers/art';
import { paintSoldierKey } from '../../src/game/soldiers/paint';
import {
  AURA_IDS,
  DECAL_IDS,
  STATUS_IDS,
  battleFxTextures,
  fxKeys,
  ABILITY_AURA,
} from '../../src/game/battle/fxArt';
import { paintBattleFxKey } from '../../src/game/battle/fxPaint';
import { hashLog, recorder } from '../chibi/recorder';

/** The recorder with gradients that accept colour stops. */
function ctx2d() {
  const r = recorder();
  const grad = () => ({ addColorStop: () => undefined });
  const ctx = new Proxy(r.ctx as unknown as Record<string, unknown>, {
    get(t, prop: string) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return grad;
      return (t as Record<string, unknown>)[prop];
    },
    set(t, prop: string, v) {
      (t as Record<string, unknown>)[prop] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, log: r.log };
}

const paint = (key: string, f = paintSoldierKey) => {
  const { ctx, log } = ctx2d();
  const ok = f(ctx, 2, key);
  return { ok, log, hash: hashLog(log) };
};

describe('soldiers art contract (M4b)', () => {
  it('lists every ability, frame, rank, branch, class, gear mark, slot and pip once', () => {
    const tex = soldierTextures();
    const keys = tex.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(ABILITY_IDS).toHaveLength(39);
    for (const id of ABILITY_IDS) expect(keys).toContain(soldierKeys.ability(id));
    for (const s of ABILITY_FRAME_STATES) expect(keys).toContain(soldierKeys.abilityFrame(s));
    for (const r of RANKS) expect(keys).toContain(soldierKeys.rank(r.id));
    expect(BRANCH_IDS).toHaveLength(12);
    for (const c of CLASSES) {
      expect(keys).toContain(soldierKeys.classMark(c.id));
      for (const b of c.branches) expect(keys).toContain(soldierKeys.branch(b.id));
    }
    expect(GEAR.length).toBeGreaterThanOrEqual(31);
    for (const g of GEAR)
      for (let m = 1; m <= g.marks; m++) expect(keys).toContain(soldierKeys.gear(g.id, m));
    for (const k of GEAR_KINDS) expect(keys).toContain(soldierKeys.gearSlot(k));
    for (const m of MARKS) expect(keys).toContain(soldierKeys.markPips(m));
    for (const k of keys) expect(k.startsWith('soldier.')).toBe(true);
    // sizes
    const size = new Map(tex.map((t) => [t.key, t]));
    expect(size.get(soldierKeys.ability(ABILITY_IDS[0]!))).toMatchObject(ABILITY_ICON);
    expect(size.get(soldierKeys.abilityFrame('ready'))).toMatchObject(ABILITY_FRAME);
    expect(size.get(soldierKeys.rank('recruit'))).toMatchObject(RANK_INSIGNIA);
    expect(size.get(soldierKeys.branch(BRANCH_IDS[0]!))).toMatchObject(BRANCH_BADGE);
    expect(size.get(soldierKeys.gear(GEAR[0]!.id, 1))).toMatchObject(GEAR_ICON);
  });

  it('paints every key, and no two textures alike', () => {
    const hashes = new Map<number, string>();
    for (const t of soldierTextures()) {
      const r = paint(t.key);
      expect(r.ok, t.key).toBe(true);
      expect(r.log.length, t.key).toBeGreaterThan(10);
      expect(hashes.get(r.hash), `${t.key} looks like ${hashes.get(r.hash)}`).toBeUndefined();
      hashes.set(r.hash, t.key);
    }
    expect(paint('soldier.ability.nope').ok).toBe(false);
    expect(paint('soldier.gear.nope.1').ok).toBe(false);
    expect(paint('research.node.x').ok).toBe(false);
  });

  it('is deterministic and draws no text', () => {
    for (const t of soldierTextures().slice(0, 40)) {
      const a = paint(t.key);
      expect(paint(t.key).hash).toBe(a.hash);
      expect(a.log.some((l) => l.startsWith('fillText') || l.startsWith('strokeText'))).toBe(false);
    }
  });

  it('the ability bar meets the tap minimum and its slots sit inside the frame', () => {
    expect(ABILITY_FRAME.w).toBeGreaterThanOrEqual(44);
    expect(ABILITY_FRAME.h).toBeGreaterThanOrEqual(44);
    for (const r of [ABILITY_ICON_SLOT, COOLDOWN_PLATE, USES_PIPS]) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(ABILITY_FRAME.w);
      expect(r.y + r.h).toBeLessThanOrEqual(ABILITY_FRAME.h);
    }
    for (const s of ABILITY_FRAME_STATES) expect(ABILITY_ICON_LOOK[s].alpha).toBeGreaterThan(0);
  });

  it('picks the frame for an ability state', () => {
    expect(abilityFrameState({ kind: 'passive' })).toBe('passive');
    expect(abilityFrameState({ kind: 'aura' })).toBe('aura');
    expect(abilityFrameState({ kind: 'active', learned: false })).toBe('locked');
    expect(abilityFrameState({ kind: 'aura', learned: false })).toBe('locked');
    expect(abilityFrameState({ kind: 'active', usesLeft: 0, cooldown: 2 })).toBe('spent');
    expect(abilityFrameState({ kind: 'active', cooldown: 2 })).toBe('cooldown');
    expect(abilityFrameState({ kind: 'active', selected: true })).toBe('selected');
    expect(abilityFrameState({ kind: 'active' })).toBe('ready');
  });

  it('covers every class and gear mark', () => {
    expect(CLASS_IDS).toHaveLength(6);
    expect(gearMarks().length).toBe(GEAR.reduce((a, g) => a + g.marks, 0));
  });
});

describe('battle effects art contract (M4b)', () => {
  it('lists every status, decal, aura and effect once, under battlefx.', () => {
    const keys = battleFxTextures().map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const id of STATUS_IDS) expect(keys).toContain(fxKeys.status(id));
    for (const id of DECAL_IDS) expect(keys).toContain(fxKeys.decal(id));
    for (const id of AURA_IDS) expect(keys).toContain(fxKeys.aura(id));
    for (const k of [
      fxKeys.dome,
      fxKeys.scanPulse,
      fxKeys.shieldShatter,
      fxKeys.legSparks,
      fxKeys.cast,
    ])
      expect(keys).toContain(k);
    for (const k of keys) expect(k.startsWith('battlefx.')).toBe(true);
  });

  it('has the effects the abilities and constructs need', () => {
    for (const s of ['suppressed', 'marked', 'stim', 'enraged', 'legs_down', 'rallied'])
      expect(STATUS_IDS).toContain(s);
    for (const d of ['overwatch', 'kill_zone', 'dome', 'mortar_target', 'rebuilt', 'drop_zone'])
      expect(DECAL_IDS).toContain(d);
    // every aura ability maps to an aura ring
    for (const a of ABILITIES.filter((x) => x.kind === 'aura'))
      expect(AURA_IDS).toContain(ABILITY_AURA[a.id]);
    expect(ABILITY_AURA.rally).toBe('command');
  });

  it('paints every key differently, and refuses keys it does not own', () => {
    const hashes = new Map<number, string>();
    for (const t of battleFxTextures()) {
      const r = paint(t.key, paintBattleFxKey);
      expect(r.ok, t.key).toBe(true);
      expect(r.log.length, t.key).toBeGreaterThan(5);
      expect(hashes.get(r.hash), `${t.key} looks like ${hashes.get(r.hash)}`).toBeUndefined();
      hashes.set(r.hash, t.key);
    }
    expect(paint('battlefx.status.nope', paintBattleFxKey).ok).toBe(false);
    expect(paint('battlefx.splash.9', paintBattleFxKey).ok).toBe(false);
    expect(paint('soldier.rank.recruit', paintBattleFxKey).ok).toBe(false);
  });
});
