import { describe, expect, it } from 'vitest';
import { notePointer } from '../../src/game/ui/pointer';
import { REBUILD_ALLOYS } from '../../src/data/eden/shuttle';
import { aegisNews, topNews } from '../../src/game/aegis/aegisNews';
import { edenKeys } from '../../src/game/eden/art';
import { eventText } from '../../src/game/colony/colonyText';
import { settlementNameAt } from '../../src/game/colony/placeText';
import { t } from '../../src/i18n';
import type { ColonyEvent } from '../../src/shared/colony';
import { garrisoned } from './helpers';

const WIN: ColonyEvent = {
  type: 'counterattack_resolved',
  minute: 5,
  attackId: 'a1',
  hex: '1,0',
  tier: 2,
  result: 'held',
  how: 'auto',
  injured: [],
  dead: [],
};

describe('the Aegis news', () => {
  it('words a resolved strike with who was hurt, and a lost hex with the Contested countdown', () => {
    notePointer('touch'); // the words for a finger
    const { s, ids, hex } = garrisoned();
    const held = aegisNews({ ...WIN, hex, injured: [ids[0]!] }, s, s)!;
    expect(held.tone).toBe('ok');
    expect(held.toast).toContain(t('ui.aegis.news.tap'));
    const hurt = held.rows.find((r) => r.text === t('ui.squads.result.injured'))!;
    expect(hurt.value).not.toBe(t('ui.squads.result.none'));
    const lost = aegisNews({ ...WIN, hex, result: 'contested', how: 'left' }, s, s)!;
    expect(lost.tone).toBe('warn');
    expect(lost.rows.some((r) => r.text === t('ui.aegis.news.took'))).toBe(true);
  });

  it('names the fallen from the state before, where they still are', () => {
    const { s, ids, hex } = garrisoned();
    const after = { ...s, colonists: s.colonists.filter((c) => c.id !== ids[0]) };
    const news = aegisNews({ ...WIN, hex, dead: [ids[0]!] }, after, s)!;
    expect(news.tone).toBe('bad');
    expect(JSON.stringify(news.rows)).not.toContain(ids[0]!);
  });

  it('shows the interception card art with the outcome, the chance and the aftermath', () => {
    const { s } = garrisoned();
    const e: ColonyEvent = {
      type: 'shuttle_intercepted',
      minute: 9,
      outcome: 'shot_down',
      chance: 20,
      cargoLost: 1,
      injured: [],
      dead: [],
    };
    const news = aegisNews(e, s, s)!;
    expect(news.tone).toBe('bad');
    const card = news.rows.find((r) => r.kind === 'card')!;
    expect(card.art!.key).toBe(edenKeys.intercept('shot_down'));
    expect(news.rows.some((r) => r.value === '20% (good)')).toBe(true);
    expect(JSON.stringify(news.rows)).toContain(String(REBUILD_ALLOYS));
    const evaded = aegisNews({ ...e, outcome: 'evaded', cargoLost: 0 }, s, s)!;
    expect(evaded.tone).toBe('ok');
    expect(evaded.rows.find((r) => r.kind === 'card')!.art!.key).toBe(edenKeys.intercept('evaded'));
  });

  it('names a lost settlement by its place in the founding order, not a bare id', () => {
    const { s } = garrisoned();
    const e: ColonyEvent = {
      type: 'settlement_lost',
      minute: 3,
      settlementId: 'st9',
      ordinal: 2,
      hex: '1,0',
      colonists: 4,
    };
    expect(settlementNameAt(1)).toBe(t('eden.settlement.landfall'));
    expect(settlementNameAt(2)).not.toContain('st9');
    expect(aegisNews(e, s, s)!.rows[0]!.text).toBe(settlementNameAt(2));
    expect(eventText(e, s)).toContain(settlementNameAt(2));
    expect(eventText(e, s)).not.toContain('st9');
  });

  it('opens the Alert sheet from an Alert toast, and gives the rest of the events no toast', () => {
    const { s } = garrisoned();
    const a = aegisNews({ type: 'alert_changed', minute: 1, from: 1, to: 2, footprint: 20 }, s, s)!;
    expect(a.opens).toBe('alert');
    expect(aegisNews({ type: 'collect_all' } as unknown as ColonyEvent, s, s)).toBeNull();
  });

  it('picks the heaviest news of a tick, and only a strike report or a card opens its sheet', () => {
    const { s } = garrisoned();
    const alert: ColonyEvent = { type: 'alert_changed', minute: 1, from: 1, to: 2, footprint: 20 };
    const lost: ColonyEvent = {
      type: 'hex_contest_ended',
      minute: 1,
      hex: '1,0',
      settlementId: 's',
      held: false,
    };
    const top = topNews([alert, lost, WIN], s, s)!;
    expect(top.open).toBe(true);
    expect(topNews([alert, lost], s, s)!.open).toBe(false);
    expect(topNews([alert], s, s)!.after.opens).toBe('alert');
    expect(topNews([], s, s)).toBeNull();
    const down: ColonyEvent = { type: 'shuttle_grounded', minute: 2 };
    const hit: ColonyEvent = {
      type: 'shuttle_intercepted',
      minute: 2,
      outcome: 'shot_down',
      chance: 10,
      cargoLost: 1,
      injured: [],
      dead: [],
    };
    // the card already says the shuttle is down
    expect(topNews([hit, down], s, s)!.after.rows.some((r) => r.kind === 'card')).toBe(true);
  });
});
