import { describe, expect, it } from 'vitest';
import { ACT_TWO_EVENTS, COURIER_EVENT } from '../../src/data/campaign/actTwo';
import { markSeen } from '../../src/shared/aegis/online';
import { convoyView, objectives, resolveEvent } from '../../src/shared/campaign';
import { chooseWreck, moveSurveyOffHeld } from '../../src/shared/campaign/actTwo';
import { ashInReach, goalProgress } from '../../src/shared/campaign/goals';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';
import { heldKeys } from '../../src/shared/eden/rules';
import { convoySheet } from '../../src/game/story/actTwoModel';
import en from '../../src/i18n/locales/en.json';
import { at } from './actTwoStates';

/** Act II's story holds together: what each scene needs, what each choice moves, and the words. */
const later = (s: ColonyState, minutes: number): ColonyState =>
  simulate(markSeen(cloneState(s), s.minute + minutes), s.minute + minutes).state;

describe('the probe wreck race', () => {
  it('asks for the site to be won once the Skiff is there', () => {
    const s = at('ch6');
    s.campaign.flags = s.campaign.flags.filter((f) => !f.startsWith('wreck_'));
    s.campaign.won = s.campaign.won.filter((w) => w !== 'probe_wreck');
    s.campaign.flags.push('wreck_skiff');
    const hex = s.campaign.sites.probe_wreck!;
    s.intel[hex] = s.minute;
    expect(later(s, 1).campaign.flags).not.toContain('wreck_reached');
    s.campaign.won.push('probe_wreck');
    expect(later(s, 1).campaign.flags).toContain('wreck_reached');
  }, 60_000);

  it('costs the Detection its card says, during a sweep too', () => {
    const s = at('ch6');
    s.signal!.detection = 10;
    s.signal!.sweep = { start: s.minute - 1, end: s.minute + 60 };
    chooseWreck(s, 'strip', s.minute, []);
    expect(s.signal!.detection).toBe(15);
  }, 60_000);
});

describe('Sgt. Hale and the first drop', () => {
  function drop(change: (hale: ColonyState['colonists'][number], s: ColonyState) => void) {
    const s = at('ch7');
    s.missions = [];
    s.campaign.won = s.campaign.won.filter((w) => w !== 'cinderfall');
    s.campaign.done = s.campaign.done.filter((d) => d !== 'cinderfall');
    const squad = s.colonists.filter((c) => c.soldier?.active && c.named !== 'hale').slice(0, 5);
    const hale = s.colonists.find((c) => c.named === 'hale')!;
    for (const c of [...squad, hale]) {
      Object.assign(c.soldier!, {
        active: true,
        cinder: true,
        woundedUntil: 0,
        fatigueUntil: 0,
        respecUntil: 0,
        stationedAt: null,
        missionId: null,
      });
      delete c.soldier!.homeAt;
      delete c.injuredUntil;
      c.roomId = null;
    }
    change(hale, s);
    return applyAction(
      s,
      {
        type: 'launchMission',
        kind: 'sabotage',
        hex: s.campaign.sites.cinderfall!,
        soldierIds: squad.map((c) => c.id),
        mode: 'auto',
        drop: true,
      },
      s.minute,
    ).error as string | undefined;
  }

  it('waits for her while she is only tired or resting, and says so', () => {
    expect(drop((h, s) => (h.soldier!.fatigueUntil = s.minute + 60))).toBe(
      'colony.error.story_hale_fatigued',
    );
    expect(drop((h, s) => (h.soldier!.respecUntil = s.minute + 60))).toBe(
      'colony.error.story_hale_resting',
    );
    expect(drop(() => {})).toBe('colony.error.story_hale_leads');
  }, 60_000);

  it('goes without her when she is hurt or away', () => {
    for (const error of [
      drop((h, s) => (h.soldier!.woundedUntil = s.minute + 60)),
      drop((h, s) => (h.injuredUntil = s.minute + 60)),
      drop((h, s) => (h.soldier!.stationedAt = s.eden.settlements[0]!.id)),
    ]) {
      expect(error ?? '').not.toMatch(/story_hale/);
    }
  }, 60_000);
});

describe('trust and the events', () => {
  const choices = [...ACT_TWO_EVENTS, COURIER_EVENT].flatMap((e) =>
    e.choices.map((c, i) => [e.id, i, c] as const),
  );

  it.each(choices)(
    '%s, choice %i, moves somebody’s trust',
    (id, i) => {
      const s = at('ch8');
      Object.assign(s.campaign.trust, { wren: 50, okafor: 50, takeda: 50, moreau: 50, hale: 50 });
      s.resources = { ...s.resources, alloys: 900, rations: 900, data: 900, cryo: 90 };
      s.campaign.events.pending = { id, since: s.minute };
      const before = { ...s.campaign.trust };
      resolveEvent(s, i, s.minute, []);
      expect(s.campaign.trust).not.toEqual(before);
    },
    60_000,
  );

  /** Is this the event put to the player when it is the only one left? */
  function offered(id: string, change: (s: ColonyState) => void): boolean {
    const s = at('ch8');
    s.campaign.events = {
      ...s.campaign.events,
      pending: null,
      nextAt: s.minute,
      seen: [...ACT_TWO_EVENTS.map((e) => e.id).filter((x) => x !== id), COURIER_EVENT.id],
    };
    change(s);
    return later(s, 1).campaign.events.pending?.id === id;
  }

  const strip = (s: ColonyState, type: string): void => {
    s.rooms = s.rooms.filter((r) => r.type !== type);
  };

  it.each([
    [
      'dampener_hum',
      (s: ColonyState) => {
        for (const h of s.eden.hexes) if (h.feature === 'dampener') delete h.feature;
      },
    ],
    ['cinder_oath', (s: ColonyState) => strip(s, 'drop_bay')],
    [
      'cinder_oath',
      (s: ColonyState) => {
        const hale = s.colonists.find((c) => c.named === 'hale')!;
        hale.soldier!.stationedAt = s.eden.settlements[0]!.id;
      },
    ],
    ['river_seed', (s: ColonyState) => strip(s, 'hydroponics')],
    ['sweep_echo', (s: ColonyState) => strip(s, 'lab')],
    [
      'grey_patient',
      (s: ColonyState) => {
        for (const c of s.colonists) c.settlementId = null;
      },
    ],
    ...['first_harvest', 'watching_mote'].map(
      (id) =>
        [
          id,
          (s: ColonyState) => {
            for (const h of s.eden.hexes) if (h.improvement === 'farm') delete h.improvement;
          },
        ] as const,
    ),
  ] as const)(
    '%s is not offered without what it speaks of',
    (id, without) => {
      expect(offered(id, without)).toBe(false);
    },
    60_000,
  );

  it('still finds K-07’s case when the box comes in after the Plough', () => {
    const s = at('done');
    s.campaign.events.pending = null;
    s.campaign.events.seen = s.campaign.events.seen.filter((x) => x !== COURIER_EVENT.id);
    s.kindlings.wing.find((k) => k.no === 7)!.box = true;
    expect(later(s, 1).campaign.events.pending?.id).toBe(COURIER_EVENT.id);
  }, 60_000);
});

describe('the survey team', () => {
  it('is moved off land that has since been taken', () => {
    const s = at('ch7');
    const held = [...heldKeys(s.eden)][0]!;
    s.campaign.sites.survey_team = held;
    moveSurveyOffHeld(s);
    expect(heldKeys(s.eden).has(s.campaign.sites.survey_team!)).toBe(false);
  }, 60_000);
});

describe('what the story says', () => {
  it('does not claim the act is missing, or years in the basin', () => {
    expect(en['campaign.ending.tbc.text']).not.toMatch(/not yet part/);
    expect(en['campaign.chapter.act2.5.outro']).not.toMatch(/in years/);
  });

  it('warns that a contested stretch puts the road at risk', () => {
    const s = at('ch5');
    s.campaign.done = [];
    const hint = () => objectives(s).find((o) => o.id === 'linked')!.hintKey;
    for (const h of s.eden.hexes) delete h.contested;
    expect(hint()).toBe('campaign.goal.linked.hint');
    const road = s.eden.hexes[0]!;
    road.road = true;
    road.contested = { force: 1, left: 1 } as unknown as typeof road.contested;
    expect(hint()).toBe('campaign.goal.linked.hint_contested');
  }, 60_000);

  it('tells the player that Cinders drop into an ambush despite the Vigil', () => {
    expect(en['campaign.convoy.rules']).toMatch(/Cinders can drop/);
    const s = at('convoy');
    expect(convoyView(s)).not.toBeNull();
    const shown = convoySheet(s, s.minute, { kind: 'menu' })!.rows.map((r) => r.text);
    expect(shown).toContain(en['campaign.convoy.rules']);
    expect(shown.join(' ')).toContain(en['campaign.convoy.text']);
  }, 60_000);
});

describe('the board questions asked every minute', () => {
  it('reveals a chapter’s sites once, not every minute', () => {
    const s = later(at('ch5'), 1);
    const site = s.campaign.sites.dampener_node!;
    const hex = s.eden.hexes.find((h) => `${h.q},${h.r}` === site)!;
    hex.revealed = false;
    const t = later(s, 2);
    expect(t.eden.hexes.find((h) => `${h.q},${h.r}` === site)!.revealed).toBe(false);
  }, 60_000);

  it('answers afresh when the same board changes under them', () => {
    const s = at('ch8');
    const before = ashInReach(s);
    const ash = s.eden.hexes.filter((h) => h.terrain === 'ash');
    for (const h of ash) h.terrain = 'flats';
    expect(before).toBe(true);
    expect(ashInReach(s)).toBe(false);
    for (const h of ash) h.terrain = 'ash';
    expect(ashInReach(s)).toBe(true);
    const linked = { id: 'linked', kind: 'linked' } as const;
    expect(goalProgress(s, linked).done).toBe(true);
    for (const h of s.eden.hexes) {
      delete h.road;
      if (h.improvement === 'road') delete h.improvement;
    }
    expect(goalProgress(s, linked).done).toBe(false);
  }, 60_000);
});
