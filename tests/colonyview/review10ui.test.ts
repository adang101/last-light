import { describe, expect, it } from 'vitest';
import { t } from '../../src/i18n';
import { applyAction, cloneState, createColony } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import { roomRows } from '../../src/game/colony/colonyText';
import { placeLabel } from '../../src/game/colony/placeText';
import { TIPS } from '../../src/game/colony/tips';
import { holdSheet, nextCard } from '../../src/game/story/storyModel';
import { roomPanelActions } from '../../src/game/colony/roomActions';

const wreckReactor = (s: ColonyState): string => {
  const room = s.rooms.find((r) => r.type === 'reactor')!;
  room.integrity = 0;
  room.down = true;
  return room.id;
};

describe('review 10: words for a wrecked room', () => {
  it('says offline, not "draws none", and keeps the tray cap', () => {
    const s = cloneState(createColony(7, 0));
    const hydro = s.rooms.find((r) => r.type === 'hydroponics')!;
    hydro.integrity = 0;
    hydro.down = true;
    hydro.tray = 1;
    const rows = roomRows(s, hydro.id)!;
    const text = JSON.stringify(rows);
    expect(text).toContain(t('ui.colony.power_wrecked'));
    expect(text).not.toContain(t('ui.colony.power_running_free'));
    expect(text).not.toMatch(/1 \/ 0 /);
  });

  it('a wrecked Reactor says repair, not build; Upgrade says wrecked, not under construction', () => {
    const s = cloneState(createColony(7, 0));
    const id = wreckReactor(s);
    const tip = TIPS.find((x) => x.id === 'power_wrecked')!;
    const short = TIPS.find((x) => x.id === 'power_short')!;
    s.rooms.forEach((r) => {
      if (r.type !== 'reactor') r.powered = true;
    });
    const ctx = { busy: false, elapsedMs: 0, hasSelected: true, builtSomething: false };
    // demand outstrips supply once the Reactor is down
    const wrecked = tip.when(s, ctx);
    expect(wrecked || !short.when(s, ctx)).toBe(true);
    expect(t(tip.key)).not.toMatch(/Build a Reactor/);
    const host = { state: s, dispatch: () => null, openCrewList: () => undefined };
    const upgrade = roomPanelActions(host as never, id).find((a) => a.id === 'upgrade');
    expect(upgrade?.reasonKey).toBe('colony.error.room_wrecked');
    expect(t('colony.error.room_wrecked')).not.toMatch(/construction/);
  });
});

describe('review 10: the story screens', () => {
  it('a colony that has not begun shows the Begin card, and beginning needs no card to be skipped', () => {
    const s = createColony(11, 0);
    expect(s.campaign.mode).toBe('unstarted');
    expect(nextCard(s, () => false)?.id).toBe('prologue');
    expect(nextCard(s, (id) => id === 'prologue')).toBeNull();
  });

  it('the Hold sheet shows the base strength, not its name', () => {
    const r = applyAction(createColony(11, 0), { type: 'beginStory' }, 0);
    if (!r.ok) throw new Error('refused');
    const s = cloneState(r.state);
    s.campaign.phase = 'hold';
    s.campaign.hold = {
      status: 'ready',
      hex: s.eden.landing,
      elapsed: 0,
      waves: 0,
      sacrifice: null,
      bonus: 0,
      attempts: 0,
    };
    s.eden.settlements.push({
      id: 's1',
      q: 0,
      r: 0,
      foundedAt: 0,
      held: ['0,0'],
      crewOrder: ['farm', 'mine', 'dig_site', 'turret_nest'],
      stockpile: { rations: 0, alloys: 0, data: 0, cryo: 0 },
      hungry: false,
    });
    const sheet = holdSheet(s, s.minute, { kind: 'menu' });
    const row = sheet.rows.find((x) => 'text' in x && x.text === t('ui.story.hold.garrison'));
    expect(row && 'value' in row ? row.value : '').toMatch(/^Strength \d+/);
  });

  it('a story site is named in place labels', () => {
    const r = applyAction(createColony(11, 0), { type: 'beginStory' }, 0);
    if (!r.ok) throw new Error('refused');
    const s = r.state;
    const [id, hex] = Object.entries(s.campaign.sites)[0]!;
    expect(placeLabel(s, hex)).toContain(t(`campaign.site.${id}.name`));
  });
});
