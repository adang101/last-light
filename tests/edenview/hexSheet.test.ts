import { describe, expect, it } from 'vitest';
import { FOUND_COST_ALLOYS } from '../../src/data/eden/balance';
import {
  buildBlockedReason,
  buildOptions,
  builderOf,
  hexSheetModel,
} from '../../src/game/eden/hexSheet';
import { availability } from '../../src/game/eden/sheetModel';
import { t } from '../../src/i18n';
import { aegisZoneKeys, cloneState } from '../../src/shared/colony';
import { hexDistance, hexKey, neighbours, parseHexKey } from '../../src/shared/eden/hex';
import { heldKeys, isEdgeOf } from '../../src/shared/eden/rules';
import type { ColonyState } from '../../src/shared/colony';
import { RING1, founded, hexOf, must, reveal, setTerrain, settle } from '../eden/helpers';
import { uniformColony } from '../colony/helpers';

const FLATS = RING1[0] as string;
const CANYON = RING1[1] as string;

function colony(pop = 4): { s: ColonyState; id: string } {
  const f = founded(1);
  setTerrain(f.s, FLATS, 'flats');
  setTerrain(f.s, CANYON, 'canyon');
  f.s.resources.alloys = 1000;
  settle(f.s, f.id, pop);
  return f;
}

const ids = (m: { actions: { id: string }[] } | null) => (m?.actions ?? []).map((a) => a.id);
const action = (m: ReturnType<typeof hexSheetModel>, id: string) =>
  m!.actions.find((a) => a.id === id)!;

describe('hex sheet before any settlement', () => {
  it('makes Found Landfall Base the obvious, free first action on the landing hex', () => {
    const s = uniformColony(1, 0);
    const m = hexSheetModel(s, '0,0', 0)!;
    // the shuttle can drop a squad before any base stands, so the mission actions follow the flag
    expect(ids(m)).toEqual(['found', 'mission_scout', 'mission_gather']);
    const found = action(m, 'found');
    expect(found.labelKey).toBe('ui.eden.action.found_first');
    expect(found.primary).toBe(true);
    expect(found.enabled).toBe(true);
    expect(found.command).toEqual({ kind: 'dispatch', action: { type: 'found', q: 0, r: 0 } });
    expect(m.rows.some((r) => r.text === t('ui.eden.action.found_first_free'))).toBe(true);
  });

  it("takes the first base's state straight from the rules (a refusal would carry its reason)", () => {
    const s = uniformColony(1, 0);
    const found = action(hexSheetModel(s, '0,0', 0), 'found');
    expect(found.enabled).toBe(true);
    expect(found.reasonKey).toBeUndefined();
    // the same availability the other found button uses, so a refusal could never be mute
    expect(found).toMatchObject(availability(s, { type: 'found', q: 0, r: 0 }, 0));
  });

  it("refuses a flag anywhere else, with the rule's reason", () => {
    const s = uniformColony(1, 0);
    const m = hexSheetModel(s, FLATS, 0)!;
    const found = action(m, 'found');
    expect(found.enabled).toBe(false);
    expect(found.reasonKey).toBe('colony.error.eden_first_landing');
    expect(found.primary).toBeUndefined();
  });

  it('offers only a Scout on a fogged hex and says so', () => {
    const s = uniformColony(1, 0);
    const fog = s.eden.hexes.find((h) => !h.revealed)!;
    const m = hexSheetModel(s, `${fog.q},${fog.r}`, 0)!;
    expect(ids(m)).toEqual(['mission_scout']);
    expect(m.rows[0]!.text).toBe(t('ui.eden.hex.fog_title'));
  });

  it('returns null for a hex that is not on the map', () => {
    expect(hexSheetModel(uniformColony(1, 0), '99,99', 0)).toBeNull();
  });
});

describe('hex sheet rows', () => {
  it('shows terrain, river, yield per hour, improvement and owner', () => {
    const { s } = colony();
    const h = hexOf(s, FLATS);
    h.river = true;
    const m = hexSheetModel(s, FLATS, s.minute)!;
    const text = m.rows.map((r) => `${r.text}|${r.value ?? ''}`).join('\n');
    expect(m.rows[0]).toEqual({ kind: 'title', text: t('eden.terrain.flats') });
    expect(text).toContain(`${t('ui.eden.hex.river')}|${t('ui.eden.hex.river_yes')}`);
    // held land makes nothing until a crewed improvement stands on it
    expect(m.rows.some((r) => r.text === t('ui.eden.hex.yield_none'))).toBe(true);
    expect(text).not.toContain(`${t('resource.rations.name')}|`);
    expect(text).toContain(`${t('ui.eden.hex.owner')}|${t('eden.settlement.landfall')}`);
    expect(text).toContain(`${t('ui.eden.hex.improvement')}|${t('ui.eden.hex.improvement_none')}`);
  });

  it('shows the job progress on a hex being built', () => {
    const { s, id } = colony();
    const built = must(s, { type: 'improve', settlementId: id, hex: FLATS, improvement: 'farm' });
    const m = hexSheetModel(built, FLATS, built.minute)!;
    expect(m.rows.some((r) => r.kind === 'bar')).toBe(true);
    expect(m.rows.some((r) => r.text.includes(t('eden.improvement.farm')))).toBe(true);
    expect(ids(m)).not.toContain('build'); // already under way
  });

  it('shows a finished improvement, its yield and whether it is crewed', () => {
    const { s } = colony();
    hexOf(s, FLATS).river = true;
    hexOf(s, FLATS).improvement = 'farm';
    const m = hexSheetModel(s, FLATS, s.minute)!;
    const text = m.rows.map((r) => `${r.text}|${r.value ?? ''}`).join('\n');
    expect(text).toContain(
      `${t('resource.rations.name')}|${t('ui.eden.hex.rate', { amount: 70 })}`,
    );
    expect(text).toContain(`${t('ui.eden.hex.crew')}|${t('ui.eden.hex.crew_full', { need: 2 })}`);
    const idle = colony(1).s;
    hexOf(idle, FLATS).improvement = 'farm';
    const lone = hexSheetModel(idle, FLATS, idle.minute)!;
    expect(lone.rows.some((r) => r.value === t('ui.eden.hex.crew_idle', { need: 2 }))).toBe(true);
    expect(m.rows.find((r) => r.text === t('ui.eden.hex.improvement'))!.value).toBe(
      t('eden.improvement.farm'),
    );
    expect(ids(m)).not.toContain('build');
  });

  it('flags an Aegis zone around a revealed Foundry', () => {
    const { s } = colony();
    const foundry = s.eden.hexes.find((h) => h.feature === 'foundry')!;
    foundry.revealed = true;
    const m = hexSheetModel(s, `${foundry.q},${foundry.r}`, s.minute)!;
    expect(m.rows.some((r) => r.kind === 'warn' && r.text === t('ui.eden.hex.aegis'))).toBe(true);
  });
});

describe('building on the edge', () => {
  /** A revealed hex 2 from the base that nobody holds (it touches the ring), clear of Aegis zones. */
  function edgeKey(s: ColonyState): string {
    const zone = aegisZoneKeys(s.eden.hexes);
    const h = s.eden.hexes.find(
      (x) =>
        hexDistance(x, { q: 0, r: 0 }) === 2 &&
        x.revealed &&
        !x.feature &&
        !zone.has(hexKey(x.q, x.r)),
    )!;
    return hexKey(h.q, h.r);
  }

  it('offers Build on a revealed hex next to held land, primary while it can be done', () => {
    const { s } = colony(4);
    const key = edgeKey(s);
    setTerrain(s, key, 'canyon');
    const m = hexSheetModel(s, key, s.minute)!;
    const build = action(m, 'build');
    expect(build.labelKey).toBe('ui.eden.action.build_edge');
    expect(build.enabled).toBe(true);
    expect(build.primary).toBe(true);
    expect(build.command).toEqual({ kind: 'build', hex: key });
    expect(m.rows.some((r) => r.kind === 'dim' && r.text.includes('Landfall Base'))).toBe(true);
    // The picker's actions are improve orders from the settlement whose land it touches.
    const mine = buildOptions(s, key, s.minute).find((o) => o.id === 'mine')!;
    expect(mine.enabled).toBe(true);
    expect(mine.action).toEqual({
      type: 'improve',
      settlementId: s.eden.settlements[0]!.id,
      hex: key,
      improvement: 'mine',
    });
  });

  it('keeps the rule reason when the edge cannot be built on (ash, an Aegis zone, nobody down)', () => {
    const { s } = colony(4);
    const key = edgeKey(s);
    setTerrain(s, key, 'ash');
    const ash = action(hexSheetModel(s, key, s.minute), 'build');
    expect(ash.enabled).toBe(false);
    expect(ash.reasonKey).toBe('colony.error.eden_hex_blocked');
    setTerrain(s, key, 'canyon');
    const none = colony(0).s;
    const k2 = edgeKey(none);
    expect(action(hexSheetModel(none, k2, none.minute), 'build').reasonKey).toBe(
      'colony.error.eden_no_pop',
    );
    const foundry = s.eden.hexes.find((h) => h.feature === 'foundry')!;
    foundry.revealed = true;
    const zone = [...aegisZoneKeys(s.eden.hexes)].find((k) => {
      const h = hexOf(s, k);
      return !h.feature && !hexOf(s, k).improvement && !s.eden.settlements[0]!.held.includes(k);
    });
    if (zone) {
      const reachable = neighbours(parseHexKey(zone)!).some((n) =>
        s.eden.settlements[0]!.held.includes(hexKey(n.q, n.r)),
      );
      if (reachable) {
        setTerrain(s, zone, 'canyon');
        reveal(s, zone);
        expect(action(hexSheetModel(s, zone, s.minute), 'build').reasonKey).toBe(
          'colony.error.eden_aegis_zone',
        );
      }
    }
  });

  it('is not offered two hexes out from held land, and there is no work action any more', () => {
    const { s } = colony();
    const far = s.eden.hexes.find((h) => hexDistance(h, { q: 0, r: 0 }) === 3)!;
    reveal(s, `${far.q},${far.r}`);
    const m = hexSheetModel(s, `${far.q},${far.r}`, s.minute)!;
    expect(ids(m)).not.toContain('build');
    expect(ids(m)).not.toContain('open_settlement');
    for (const key of [FLATS, edgeKey(s)]) {
      expect(ids(hexSheetModel(s, key, s.minute))).not.toContain('work');
      expect(ids(hexSheetModel(s, key, s.minute))).not.toContain('unwork');
    }
  });
});

describe('build options', () => {
  it("lists every improvement, valid ones first, invalid ones with the rule's reason", () => {
    const { s } = colony();
    const opts = buildOptions(s, FLATS, s.minute);
    expect(opts).toHaveLength(7);
    const firstInvalid = opts.findIndex((o) => !o.enabled);
    expect(opts.slice(0, firstInvalid).every((o) => o.enabled)).toBe(true);
    expect(opts.slice(firstInvalid).every((o) => !o.enabled)).toBe(true);
    const farm = opts.find((o) => o.id === 'farm')!;
    expect(farm.enabled).toBe(true);
    expect(farm.cost).toBe(80);
    expect(farm.minutes).toBe(60);
    const mine = opts.find((o) => o.id === 'mine')!;
    expect(mine.enabled).toBe(false);
    expect(mine.reasonKey).toBe('colony.error.eden_terrain');
    expect(buildOptions(s, CANYON, s.minute).find((o) => o.id === 'mine')!.enabled).toBe(true);
  });

  it('disables everything while the crew is busy, and says so', () => {
    const { s, id } = colony();
    const busy = must(s, { type: 'improve', settlementId: id, hex: FLATS, improvement: 'farm' });
    const opts = buildOptions(busy, CANYON, busy.minute);
    expect(opts.every((o) => !o.enabled)).toBe(true);
    expect(buildBlockedReason(opts)).toBe('colony.error.eden_job_busy');
    const sheet = hexSheetModel(busy, CANYON, busy.minute);
    expect(action(sheet, 'build').enabled).toBe(false);
    expect(action(sheet, 'build').reasonKey).toBe('colony.error.eden_job_busy');
  });

  it('disables what Alloys cannot pay for', () => {
    const { s } = colony();
    s.resources.alloys = 100;
    const opts = buildOptions(s, CANYON, s.minute);
    expect(opts.find((o) => o.id === 'mine')!.reasonKey).toBe('colony.error.cannot_afford');
    expect(opts.find((o) => o.id === 'road')!.enabled).toBe(true);
  });

  it('needs somebody down there to build', () => {
    const { s } = colony(0);
    expect(buildBlockedReason(buildOptions(s, FLATS, s.minute))).toBe('colony.error.eden_no_pop');
  });

  it('has none off the settlement land and its edge', () => {
    const { s } = colony();
    expect(buildOptions(s, '3,0', s.minute)).toEqual([]);
  });
});

describe('found settlement and the settlement panel', () => {
  it('offers a second settlement with its cost, disabled while too close', () => {
    const { s } = colony();
    const f = action(hexSheetModel(s, FLATS, s.minute), 'found');
    expect(f.vars).toEqual({ cost: FOUND_COST_ALLOYS });
    expect(f.enabled).toBe(false);
    expect(f.reasonKey).toBe('colony.error.eden_too_close');
  });

  it('offers a link to the owning settlement, and shows the panel on a settlement hex', () => {
    const { s } = colony();
    const open = action(hexSheetModel(s, FLATS, s.minute), 'open_settlement');
    expect(open.command).toEqual({ kind: 'select', hex: '0,0' });
    const panel = hexSheetModel(s, '0,0', s.minute)!;
    expect(panel.rows[0]!.text).toBe(t('eden.settlement.landfall'));
    expect(ids(panel)).toContain('send');
  });

  it('never mutates the colony it reads', () => {
    const { s } = colony();
    const before = JSON.stringify(s);
    hexSheetModel(s, FLATS, s.minute + 500);
    buildOptions(cloneState(s), CANYON, s.minute + 500);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('builderOf on an edge hex shared by two settlements', () => {
  it('picks the owner, else the first edge settlement that can build, else the first edge one', () => {
    let s = must(uniformColony(1, 0), { type: 'found', q: 0, r: 0 });
    for (const h of s.eden.hexes) {
      h.revealed = true;
      delete h.feature;
      h.terrain = 'flats';
      h.river = false;
    }
    s.resources.alloys = 5000;
    s = must(s, { type: 'found', q: 3, r: 0 });
    const [a, b] = s.eden.settlements as [
      (typeof s.eden.settlements)[0],
      (typeof s.eden.settlements)[0],
    ];
    settle(s, b.id, 4); // A is older but empty: it cannot build; B can
    const held = heldKeys(s.eden);
    const shared = s.eden.hexes.find(
      (h) =>
        !held.has(hexKey(h.q, h.r)) &&
        isEdgeOf(s.eden, a, h.q, h.r) &&
        isEdgeOf(s.eden, b, h.q, h.r),
    )!;
    expect(shared).toBeDefined();
    expect(builderOf(s, shared)?.id).toBe(b.id);
    expect(buildOptions(s, hexKey(shared.q, shared.r), s.minute).some((o) => o.enabled)).toBe(true);
    // Both able: the older one. Neither able: still the older one.
    settle(s, a.id, 1);
    expect(builderOf(s, shared)?.id).toBe(a.id);
    s.resources.alloys = 0;
    expect(builderOf(s, shared)?.id).toBe(a.id);
    // A held hex belongs to its owner.
    expect(builderOf(s, hexOf(s, a.held[1]!))?.id).toBe(a.id);
  });
});
