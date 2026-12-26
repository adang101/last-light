/** The M4f screen models: the region map, the Act II rows of the Eden sheets, the hull bays and their sheets. */
import { baySheetModel } from '../../src/game/colony/baySheet';
import { HEX_H } from '../../src/game/eden/art';
import { MIN_TAP } from '../../src/game/ui/theme';
import { describe, expect, it } from 'vitest';
import { cryoSheetModel } from '../../src/game/colony/cryoSheet';
import { hullBayAt, hullBayRect } from '../../src/game/colony/hullBays';
import { reportModel, lookupFrom } from '../../src/game/colony/reportText';
import { roomSheetRows } from '../../src/game/colony/roomSheet';
import { terrainLook } from '../../src/game/eden/art';
import { hexSheetModel } from '../../src/game/eden/hexSheet';
import { mapBounds } from '../../src/game/eden/mapView';
import {
  continentView,
  grownSheetModel,
  hasRegions,
  homeRegion,
  isContinent,
  tapGoesToRegion,
  placeLabels,
  regionLabels,
  regionMapView,
} from '../../src/game/eden/regionMap';
import { settlementPanelModel } from '../../src/game/eden/settlementPanel';
import { shuttleBayModel } from '../../src/game/eden/shuttleBay';
import { stripModel } from '../../src/game/eden/shuttleStrip';
import { t } from '../../src/i18n';
import type { ColonyState, EdenHex } from '../../src/shared/colony';
import { buildColonyReport } from '../../src/shared/colony/report';
import { migrateColony } from '../../src/shared/colony/migrate';
import { simulate } from '../../src/shared/colony/sim';
import { hexKey } from '../../src/shared/eden/hex';
import { linkChanges } from '../../src/shared/eden/roads';
import { actTwo, layRoads, withSecond } from '../eden/actTwoBoard';
import { housingOf } from '../../src/shared/eden/rules';
import { founded, hexOf, must } from '../eden/helpers';

const words = (rows: readonly { text: string; value?: string }[]): string =>
  rows.map((r) => `${r.text} ${r.value ?? ''}`).join('\n');
const act1 = (): ColonyState => founded(1).s;

/** An ash hex next to the base's land, surveyed, with the research done. */
function ashBeside(s: ColonyState): { h: EdenHex; key: string } {
  s.research.done.push('ash_restoration');
  const h = hexOf(s, '2,-1');
  delete h.feature;
  delete h.improvement;
  h.terrain = 'ash';
  h.river = false;
  h.revealed = true;
  return { h, key: hexKey(h.q, h.r) };
}

describe('the region map', () => {
  const vp = { x: 0, y: 90, w: 390, h: 640 };

  it('is Act II’s alone', () => {
    const s = act1();
    expect(hasRegions(s)).toBe(false);
    expect(regionLabels(s)).toEqual([]);
  });

  it('announces the two new regions when the board has grown, never in Act I', () => {
    expect(grownSheetModel(act1())).toBeNull();
    const model = grownSheetModel(actTwo(1).s)!;
    expect(words(model.rows)).toContain(t('eden.region.silverrun_basin'));
    expect(words(model.rows)).toContain(t('eden.region.glass_flats'));
    expect(words(model.rows)).not.toContain(t('eden.region.ashfall_canyon') + ' ');
    expect(model.actions.map((a) => a.id)).toEqual(['grown_see']);
  });

  it('names every region, the unscouted ones as such', () => {
    const { s } = actTwo(1);
    const labels = regionLabels(s);
    expect(labels.map((l) => l.name)).toEqual([
      t('eden.region.ashfall_canyon'),
      t('eden.region.silverrun_basin'),
      t('eden.region.glass_flats'),
    ]);
    expect(labels[2]!.note).toContain(t('ui.eden.region.unexplored'));
    expect(labels[0]!.icon).toBe('colony.icon.region.region.ashfall_canyon');
    expect(homeRegion(s)).toBe('ashfall_canyon');
  });

  it('zooms from the player’s region out to the continent and back', () => {
    const { s } = actTwo(1);
    const whole = mapBounds(s.eden.hexes);
    const limits = { min: 0.1, max: 2 };
    const home = regionMapView(s.eden.hexes, 'ashfall_canyon', whole, vp, limits);
    const all = continentView(whole, vp, 0.25);
    // a coarse pixel step must not round the two views onto one
    const coarse = regionMapView(s.eden.hexes, 'ashfall_canyon', whole, vp, limits, 1 / 3);
    expect(coarse.zoom).toBeGreaterThan(continentView(whole, vp, 1 / 3).zoom);
    expect(all.zoom).toBeLessThan(home.zoom);
    expect(whole.w * all.zoom).toBeLessThanOrEqual(vp.w);
    expect(isContinent(all.zoom, all.zoom, home.zoom)).toBe(true);
    expect(isContinent(home.zoom, all.zoom, home.zoom)).toBe(false);
  });

  it('selects a hex out on the continent once it is a finger tall on screen', () => {
    const { s } = actTwo(1);
    const whole = mapBounds(s.eden.hexes);
    const phone = continentView(whole, vp).zoom;
    const wide = continentView(whole, { x: 0, y: 0, w: 1920, h: 1200 }).zoom;
    expect(tapGoesToRegion(true, phone)).toBe(true);
    expect(wide * HEX_H).toBeGreaterThanOrEqual(MIN_TAP);
    expect(tapGoesToRegion(true, wide)).toBe(false);
    expect(tapGoesToRegion(false, phone)).toBe(false);
  });

  it('never lays one name over another, even when they want one place', () => {
    const boxes = [0, 0, 0].map(() => ({ x: 195, y: 300, w: 170, h: 40 }));
    const out = placeLabels(boxes, vp);
    for (let i = 0; i < out.length; i++) {
      const a = out[i]!;
      expect(a.x).toBeGreaterThanOrEqual(vp.x);
      expect(a.x + a.w).toBeLessThanOrEqual(vp.x + vp.w);
      expect(a.y).toBeGreaterThanOrEqual(vp.y);
      expect(a.y + a.h).toBeLessThanOrEqual(vp.y + vp.h);
      for (const b of out.slice(i + 1)) {
        const apart = a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }
    }
  });
});

describe('Restore on the hex sheet', () => {
  it('shows its cost and time, runs, and says why it cannot', () => {
    const { s } = actTwo(1);
    const { key } = ashBeside(s);
    const open = () => hexSheetModel(s, key, s.minute)!;
    const button = () => open().actions.find((a) => a.id === 'restore')!;
    expect(button()).toMatchObject({ enabled: true, vars: { cost: 300 } });
    s.resources.alloys = 10;
    expect(button()).toMatchObject({ enabled: false, reasonVars: { alloys: 300, have: 10 } });
    s.research.done = s.research.done.filter((x) => x !== 'ash_restoration');
    expect(button()).toMatchObject({ reasonKey: 'colony.error.restore_locked' });
  });

  it('shows progress, then the restored ground with its own look', () => {
    let { s } = actTwo(1);
    const { key } = ashBeside(s);
    s = must(s, { type: 'restore', hex: key });
    const busy = hexSheetModel(s, key, s.minute)!;
    expect(busy.actions.some((a) => a.id === 'restore')).toBe(false);
    expect(busy.rows.some((r) => r.kind === 'bar')).toBe(true);
    const done = simulate(s, s.minute + 1440).state;
    const h = hexOf(done, key);
    expect(h).toMatchObject({ terrain: 'flats', restored: true });
    expect(terrainLook(h)).toBe('restored');
    expect(words(hexSheetModel(done, key, done.minute)!.rows)).toContain(t('ui.eden.restore.done'));
  });

  it('keeps the restored mark through a load only where it belongs', () => {
    const { s } = actTwo(1);
    const { key } = ashBeside(s);
    Object.assign(hexOf(s, key), { restored: true });
    expect(hexOf(migrateColony(JSON.stringify(s)), key).restored).toBeUndefined();
    hexOf(s, key).terrain = 'flats';
    expect(hexOf(migrateColony(JSON.stringify(s)), key).restored).toBe(true);
  });
});

describe('sites and roads on the hex sheet', () => {
  it('offers a Road beside an improvement, from Act II', () => {
    const { s } = actTwo(1);
    const h = hexOf(s, '1,0');
    delete h.feature;
    h.terrain = 'flats';
    h.revealed = true;
    h.improvement = 'farm';
    s.colonists[0]!.settlementId = s.eden.settlements[0]!.id;
    const offer = () =>
      hexSheetModel(s, '1,0', s.minute)!.actions.find((a) => a.id === 'road_beside');
    expect(offer()).toMatchObject({ enabled: true, vars: { cost: 20 } });
    s.aegis.act = 1;
    expect(offer()).toBeUndefined();
  });

  it('says what an Uplink and the probe are', () => {
    const { s } = actTwo(1);
    for (const feature of ['uplink', 'probe'] as const) {
      const h = s.eden.hexes.find((x) => x.feature === feature)!;
      h.revealed = true;
      const text = words(hexSheetModel(s, hexKey(h.q, h.r), s.minute)!.rows);
      if (feature === 'probe') expect(text).toContain(t('ui.eden.site.probe'));
      else expect(text).toContain(t('ui.eden.site.uplink_effect'));
    }
  });
});

describe('the settlement sheet’s road link', () => {
  const sheet = (s: ColonyState, id: string) => words(settlementPanelModel(s, id, s.minute)!.rows);

  it('says when it stands alone and what the next one costs', () => {
    const { s, base } = withSecond(1);
    const text = sheet(s, base);
    expect(text).toContain(t('ui.eden.link.none'));
    expect(text).toContain(t('ui.eden.settlement.count_value', { n: 2, cap: 6 }));
    expect(text).toContain(t('ui.eden.settlement.next_cost', { cost: 300 }));
  });

  it('warns when there are more colonists than beds, and says what to do', () => {
    const { s, base } = withSecond(1);
    const home = s.eden.settlements[0]!;
    const fill = (n: number) =>
      s.colonists.forEach((c, i) => (c.settlementId = i < n ? base : null));
    while (s.colonists.length < 33) {
      s.colonists.push({ ...structuredClone(s.colonists[0]!), id: `c${900 + s.colonists.length}` });
    }
    const beds = housingOf(s, home);
    fill(beds);
    expect(sheet(s, base)).not.toContain('no bed');
    fill(beds + 6);
    expect(sheet(s, base)).toContain(t('ui.eden.settlement.no_beds', { n: 6 }));
    // at the most a settlement can house, a Habitat is no answer
    for (const key of home.held) hexOf(s, key).improvement = 'habitat';
    expect(housingOf(s, home)).toBe(30);
    fill(32);
    expect(sheet(s, base)).toContain(t('ui.eden.settlement.no_beds_full', { n: 2 }));
  });

  it('shows who it is linked to, the shared stockpile and shared hunger', () => {
    const { s, base, roads } = withSecond(1);
    layRoads(s, base, roads);
    for (const home of s.eden.settlements) {
      home.stockpile.alloys = 100;
      home.hungry = true;
    }
    const text = sheet(s, base);
    expect(text).toContain(t('ui.eden.link.stock'));
    expect(text).toContain(t('ui.eden.settlement.stock_value', { amount: 200, cap: 1200 }));
    expect(text).toContain(t('ui.eden.link.hungry', { n: 2 }));
  });

  it('warns when a Contested hex breaks the link', () => {
    const { s, base, roads } = withSecond(1);
    layRoads(s, base, roads);
    const before = structuredClone(s.eden);
    hexOf(s, roads[1]!).contested = { left: 60, force: 10 };
    expect(sheet(s, base)).toContain('A Contested hex breaks the road to');
    expect(linkChanges(before, s.eden)).toEqual([
      { formed: false, a: base, b: s.eden.settlements[1]!.id },
    ]);
  });

  it('shows none of it in Act I', () => {
    const { s, base, roads } = withSecond(1);
    layRoads(s, base, roads);
    s.aegis.act = 1;
    const text = sheet(s, base);
    expect(text).not.toContain(t('ui.eden.link.head'));
    expect(text).not.toContain(t('ui.eden.settlement.count'));
  });
});

describe('the hull bays', () => {
  it('open from the module, with a finger-sized hit area, in Act I too', () => {
    const { s } = actTwo(1);
    s.campaign.phase = 'chapter';
    const r = hullBayRect('cryo', s.layersOpen);
    expect(hullBayAt(s, r.x + r.w / 2, r.y + r.h / 2, 0.5)).toBe('cryo');
    // 44 screen px at zoom 0.5 is 88 world units: a little above the 78-high module still counts
    expect(hullBayAt(s, r.x + 10, r.y - 4, 0.5)).toBe('cryo');
    s.aegis.act = 1;
    expect(hullBayAt(s, r.x + r.w / 2, r.y + r.h / 2, 1)).toBe('cryo');
    const shuttle = hullBayRect('shuttle', s.layersOpen);
    expect(hullBayAt(s, shuttle.x + shuttle.w / 2, shuttle.y + shuttle.h / 2, 1)).toBe('shuttle');
    // not while the prologue guides the taps
    s.campaign.phase = 'prologue';
    expect(hullBayAt(s, r.x + r.w / 2, r.y + r.h / 2, 1)).toBeNull();
    expect(cryoSheetModel(s, s.minute)).toBeNull();
  });

  it('show their sheet for the tapped bay in Act I', () => {
    const s = act1();
    s.campaign.phase = 'chapter';
    for (const id of ['cryo', 'shuttle'] as const) {
      expect(baySheetModel(s, id, s.minute)!.rows.length).toBeGreaterThan(0);
    }
    s.campaign.phase = 'prologue';
    expect(baySheetModel(s, 'shuttle', s.minute)).toBeNull();
  });

  it('wake sleepers from the sheet in Act I', () => {
    const s = act1();
    s.campaign.phase = 'chapter';
    s.resources.cryo = 100;
    s.colonists = s.colonists.slice(0, 2);
    const wake = cryoSheetModel(s, s.minute)!.actions.find((a) => a.id === 'wake')!;
    expect(wake).toMatchObject({ enabled: true, vars: { n: 5, cost: 25 } });
  });

  it('offer a wake with its count, price and beds, and say why not', () => {
    const { s } = actTwo(1);
    s.resources.cryo = 100;
    const button = () => cryoSheetModel(s, s.minute)!.actions.find((a) => a.id === 'wake')!;
    const beds = button();
    if (!beds.enabled) expect(beds.reasonKey).toBe('ui.cryo.reason.beds');
    s.colonists = s.colonists.slice(0, 2);
    expect(button()).toMatchObject({ enabled: true, vars: { n: 5, cost: 25 } });
    s.resources.cryo = 3;
    expect(button()).toMatchObject({ reasonKey: 'ui.cryo.reason.cryo' });
    s.resources.cryo = 100;
    const busy = must(s, { type: 'wake' });
    const model = cryoSheetModel(busy, busy.minute)!;
    expect(model.rows.some((r) => r.kind === 'bar')).toBe(true);
    expect(model.actions.find((a) => a.id === 'wake')!.reasonKey).toBe('colony.error.cryo_busy');
  });

  it('show the carry cap, the tier and the second shuttle in Act II only', () => {
    const { s } = actTwo(1);
    const text = words(shuttleBayModel(s, s.minute).rows);
    expect(text).toContain(t('ui.eden.bay.carry_value', { n: 300 }));
    expect(text).toContain(t('eden.upgrade.second_shuttle'));
    const early = act1();
    const before = words(shuttleBayModel(early, early.minute).rows);
    expect(before).not.toContain(t('ui.eden.bay.carry'));
    expect(before).not.toContain(t('eden.upgrade.second_shuttle'));
    expect(before).not.toContain(t('ui.hull.shuttle_bay.effect'));
    const actions = shuttleBayModel(early, early.minute).actions.map((a) => a.id);
    expect(actions).not.toContain('hull_shuttle_bay');
    expect(shuttleBayModel(s, s.minute).actions.map((a) => a.id)).toContain('hull_shuttle_bay');
  });
});

describe('two shuttles on a narrow strip', () => {
  it('take one short line each', () => {
    const { s } = actTwo(1);
    expect(stripModel(s, s.minute * 60_000, null).brief).toBeNull();
    s.eden.shuttle.second = { flyAt: null, readyAt: 0, destroyed: true };
    const lines = stripModel(s, s.minute * 60_000, null).brief!.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe(t('ui.eden.shuttle.brief_lost', { no: 2 }));
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(52);
  });
});

describe('the strip and the Bay sheet', () => {
  it('say the same of a held-back or repairing shuttle', () => {
    for (const two of [false, true]) {
      const { s } = actTwo(1);
      if (two) s.eden.shuttle.second = { flyAt: null, readyAt: 0, destroyed: false };
      for (const held of [{ flyAt: s.minute + 25 }, { flyAt: null, readyAt: s.minute + 40 }]) {
        Object.assign(s.eden.shuttle, { readyAt: 0, ...held });
        const status = stripModel(s, s.minute * 60_000, null).status!;
        const bay = shuttleBayModel(s, s.minute).rows.filter((r) => r.kind === 'sub');
        expect(bay[0]!.text).toBe(status);
        expect(bay[0]!.text).not.toContain(t('ui.eden.bay.state_ready'));
      }
    }
  });
});

describe('the Act II rooms', () => {
  it('explain the Vault’s surge and what to do', () => {
    const { s } = actTwo(1);
    s.rooms.push({
      ...structuredClone(s.rooms[0]!),
      id: 'r900',
      type: 'precursor_vault',
      cells: 2,
      tier: 1,
    });
    const text = words(roomSheetRows(s, 'r900', s.minute)!);
    expect(text).toContain(t('ui.vault_room.surge', { percent: 2 }));
  });
});

describe('the report', () => {
  it('has lines for a wake, a restoration and a new link', () => {
    let { s } = actTwo(1);
    const { key } = ashBeside(s);
    s.resources.cryo = 100;
    s.colonists = s.colonists.slice(0, 2);
    s = must(s, { type: 'restore', hex: key });
    s = must(s, { type: 'wake' });
    const run = simulate(s, s.minute + 1500);
    const model = reportModel(
      buildColonyReport(s, run.state, run.events),
      lookupFrom(s, run.state),
    );
    const text = model.lines.map((l) => l.text).join('\n');
    expect(text).toContain(t('colony.report.wake', { n: 5 }));
    expect(text).toContain('Ash restored at');

    const two = withSecond(1);
    const after = structuredClone(two.s);
    layRoads(after, two.base, two.roads);
    after.minute += 60;
    const linked = buildColonyReport(two.s, after, []);
    expect(linked.entries).toContainEqual(expect.objectContaining({ kind: 'link', formed: true }));
  });
});
