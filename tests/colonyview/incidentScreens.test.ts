import { describe, expect, it } from 'vitest';
import { t } from '../../src/i18n';
import { cloneState, createColony } from '../../src/shared/colony';
import { playPrologue, startedStory } from '../campaign/prologuePlayer';
import type { ColonyAction, ColonyState } from '../../src/shared/colony';
import {
  crewCandidates,
  incidentActions,
  incidentRows,
  sendCrewBlock,
  warningMarkers,
} from '../../src/game/colony/incidentModel';
import { roomSheetRows } from '../../src/game/colony/roomSheet';
import { planFx } from '../../src/game/colony/IncidentFx';
import { shuttleBayModel } from '../../src/game/eden/shuttleBay';
import { planMap } from '../../src/game/eden/mapPlan';
import { edenKeys } from '../../src/game/eden/art';
import { storyMarkers, storySiteModels } from '../../src/game/squads/missionLayers';
import { storyBriefRows } from '../../src/game/squads/briefingModel';
import { missionKindsFor } from '../../src/game/eden/hexSheet';
import { colonyKeys } from '../../src/game/colony/art';

/** The ambush's last volley: three lances in flight, the crew yet to choose. */
const prologue = (): ColonyState =>
  playPrologue(createColony(11, 0), 0, {
    until: (s) => s.campaign.opening?.step === 'lances',
  }).state;
const host = (s: ColonyState) => {
  const sent: ColonyAction[] = [];
  return {
    sent,
    h: {
      state: s,
      dispatch: (a: ColonyAction) => {
        sent.push(a);
        return null;
      },
      openCrewList: () => undefined,
    },
  };
};

describe('incident rows on a struck room', () => {
  it('shows strength, the crew answer or its absence, and the integrity', () => {
    const s = prologue();
    const id = s.vault.incidents[0]!.roomId;
    const room = s.rooms.find((r) => r.id === id)!;
    const rows = incidentRows(s, room, s.minute);
    expect(rows.some((r) => r.kind === 'bar')).toBe(true);
    expect(rows.some((r) => r.kind === 'head' && r.text === t('ui.colony.incident.head'))).toBe(
      true,
    );
    const sheet = roomSheetRows(s, id, s.minute)!;
    expect(sheet.length).toBeGreaterThan(rows.length / 2);
  });

  it('draws fire over each struck cell and a warning marker, with no countdown in the opening', () => {
    const s = prologue();
    const items = planFx(s);
    expect(items.some((i) => i.keys.includes(colonyKeys.fire(0)) || i.id.includes('fire'))).toBe(
      true,
    );
    const markers = warningMarkers(s, s.minute);
    expect(markers.length).toBe(s.vault.incidents.length === 0 ? 0 : markers.length);
    expect(markers.length).toBeGreaterThan(0);
    // no clock runs while the player chooses
    expect(markers[0]!.text).toBe('');
    expect(markers[0]!.minutes).toBeNull();
    // a colony of the oldest opening, whose clock does run, still counts down
    const old = structuredClone(s);
    delete old.campaign.opening;
    expect(warningMarkers(old, old.minute)[0]!.text).toMatch(/min/);
  });
});

describe('Send crew', () => {
  it('lists idle colonists first, best answer first and sends them to the struck room', () => {
    const s = prologue();
    const id = s.vault.incidents[0]!.roomId;
    const room = s.rooms.find((r) => r.id === id)!;
    const list = crewCandidates(s, id, s.minute);
    expect(list.length).toBeGreaterThan(1);
    // idle crew first, then the best answerers
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1]!;
      const b = list[i]!;
      expect(Number(a.idle)).toBeGreaterThanOrEqual(Number(b.idle));
      if (a.idle === b.idle) expect(a.answer).toBeGreaterThanOrEqual(b.answer);
    }
    expect(sendCrewBlock(s, id, s.minute)).toBeUndefined();
    const { h } = host(s);
    const send = incidentActions(h, room, s.minute).find((a) => a.id === 'send_crew');
    expect(send?.enabled).toBe(true);
  });

  it('refuses a room with nothing wrong with it', () => {
    const s = prologue();
    const calm = s.rooms.find((r) => !s.vault.incidents.some((i) => i.roomId === r.id))!;
    expect(sendCrewBlock(s, calm.id, s.minute)).toBe('colony.error.no_incident');
  });
});

describe('Repair', () => {
  const wrecked = (alloys: number): { s: ColonyState; id: string } => {
    const s = cloneState(prologue());
    s.vault.incidents = [];
    s.vault.responders = [];
    const room = s.rooms[2]!;
    room.integrity = 0;
    s.resources.alloys = alloys;
    return { s, id: room.id };
  };

  it('names the shortfall: Need N Alloys; you have M', () => {
    const { s, id } = wrecked(1);
    const room = s.rooms.find((r) => r.id === id)!;
    const repair = incidentActions(host(s).h, room, s.minute).find((a) => a.id === 'repair');
    expect(repair?.enabled).toBe(false);
    expect(repair?.reasonKey).toBe('ui.colony.incident.reason_poor');
    expect(repair?.reasonVars).toMatchObject({ have: 1 });
    expect(t(repair!.reasonKey!, repair!.reasonVars)).toMatch(/^Need \d+ Alloys; you have 1\.$/);
  });

  it('dispatches the repair with a builder when it can be paid', () => {
    const { s, id } = wrecked(900);
    const room = s.rooms.find((r) => r.id === id)!;
    const { h, sent } = host(s);
    const repair = incidentActions(h, room, s.minute).find((a) => a.id === 'repair');
    expect(repair?.enabled).toBe(true);
    repair?.onClick();
    expect(sent[0]).toMatchObject({ type: 'repairRoom', roomId: id });
  });
});

describe('the grounded shuttle in the Bay', () => {
  it('explains a rebuild the player cannot pay', () => {
    const s = cloneState(createColony(3, 0));
    s.eden.shuttle.destroyed = true;
    s.resources.alloys = 120;
    const sheet = shuttleBayModel(s, s.minute);
    const rebuild = sheet.actions.find((a) => a.id === 'rebuild');
    expect(rebuild?.enabled).toBe(false);
    expect(rebuild?.reasonKey).toBe('ui.eden.bay.rebuild_short');
    expect(t(rebuild!.reasonKey!, rebuild!.reasonVars)).toBe('Need 300 Alloys; you have 120.');
    s.resources.alloys = 400;
    const ok = shuttleBayModel(s, s.minute).actions.find((a) => a.id === 'rebuild');
    expect(ok?.enabled).toBe(true);
    expect(ok?.reasonKey).toBeUndefined();
  });
});

describe('story sites on the war table', () => {
  const chapter2 = (): ColonyState => {
    const s = cloneState(startedStory(11, 0));
    s.campaign.phase = 'chapter';
    s.campaign.chapter = 2;
    s.campaign.unlocks.push('missions');
    return s;
  };

  it('draws a model and a beacon on the open site, and none outside the story', () => {
    const s = chapter2();
    const pod = s.campaign.sites.pod!;
    expect(storySiteModels(s).get(pod)).toBe('escape_pod');
    const markers = storyMarkers(s);
    expect(markers.some((m) => m.hex === pod && m.key === edenKeys.storyBeacon)).toBe(true);
    const plans = planMap({
      hexes: s.eden.hexes.map((h) => ({ ...h, revealed: true })),
      settlements: [],
      story: storySiteModels(s),
    });
    const [q, r] = pod.split(',').map(Number);
    const plan = plans.find((p) => p.q === q && p.r === r)!;
    expect(plan.layers.some((l) => l.key === edenKeys.storySite('escape_pod'))).toBe(true);
    const sandbox = cloneState(s);
    sandbox.campaign.mode = 'sandbox';
    expect(storyMarkers(sandbox)).toEqual([]);
  });

  it('lets the site take its own mission kind and shows its brief', () => {
    const s = chapter2();
    const pod = s.campaign.sites.pod!;
    const h = s.eden.hexes.find((x) => `${x.q},${x.r}` === pod)!;
    expect(missionKindsFor(s, h, pod)).toContain('scout');
    const rows = storyBriefRows(s, pod);
    expect(rows.map((r) => r.text).join(' ')).toContain(t('campaign.site.pod.brief'));
    expect(storyBriefRows(s, '99,99')).toEqual([]);
  });
});
