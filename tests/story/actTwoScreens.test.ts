import { describe, expect, it } from 'vitest';
import { t } from '../../src/i18n';
import { cloneState } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { markSeen } from '../../src/shared/aegis/online';
import { strikeLines } from '../../src/game/aegis/strikeText';
import { jobText } from '../../src/game/colony/colonyText';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { ploughBearing } from '../../src/game/battle/landmark';
import { getVisibleEnemies, knownLandmarks } from '../../src/shared/battle';
import { missionBattleSpec } from '../../src/shared/missions';
import { rosterSoldiers } from '../../src/game/squads/rosterModel';
import { rowText } from '../../src/game/squads/rosterText';
import {
  actTwoEndingDue,
  convoySheet,
  convoyStrip,
  escortCandidates,
  eventTrust,
  nextActTwoCard,
  wreckSheet,
} from '../../src/game/story/actTwoModel';
import { seenCards } from '../../src/game/codex/cards';
import { eventSheet, nextCard, wrenChip, wrenSheet } from '../../src/game/story/storyModel';
import { actTwoEndingLayout } from '../../src/game/story/endingLayout';
import { ENDING } from '../../src/game/story/art';
import { at } from '../campaign/actTwoStates';

/** Act II's screens (M4g): the cards in order, Wren's panel in every phase, the wreck, the convoy and the ending. */

const wreckOpen = (): ColonyState => {
  const s = at('ch6');
  s.campaign.flags.push('wreck_reached');
  return s;
};
const withDrop = (s: ColonyState): ColonyState => {
  s.campaign.flags.push('first_drop');
  return s;
};

/** The convoy set out on the highway, and then stood at its first ambush. */
function convoyOut(ambushed: boolean): ColonyState {
  const ready = at('convoy');
  const ids = escortCandidates(ready, ready.minute)
    .slice(0, 5)
    .map((c) => c.id);
  const r = applyAction(
    ready,
    { type: 'startConvoy', route: 'highway', soldierIds: ids },
    ready.minute,
  );
  if (!r.ok) throw new Error(r.error);
  let s = r.state;
  if (!ambushed) return s;
  const v = s.campaign.act2!.convoy!;
  v.progress = v.ambushAt[0]!;
  s.aegis.attacks = [];
  for (let i = 0; i < 40 && s.campaign.act2!.convoy!.attackId === null; i++) {
    s = simulate(markSeen(s, s.minute + 1), s.minute + 1).state;
  }
  return s;
}

const goes = (s: ColonyState): string[] =>
  wrenSheet(s, s.minute).actions.flatMap((a) =>
    a.command.kind === 'step' && a.command.id === 'go' ? [a.command.arg ?? ''] : [],
  );

describe("Act II's cards", () => {
  it('come in the order of the story, each once, and end with the ending', () => {
    const seen = new Set<string>();
    const order: string[] = [];
    const read = (s: ColonyState): void => {
      for (let card = nextCard(s, (id) => seen.has(id)); card;) {
        order.push(card.id.replace('act2:', ''));
        seen.add(card.id);
        card = nextCard(s, (id) => seen.has(id));
      }
    };
    read(at('ch5'));
    const sweep = at('ch5');
    sweep.signal!.sweep = { start: sweep.minute, end: sweep.minute + 120 };
    read(sweep);
    read(at('ch6'));
    read(wreckOpen());
    read(at('ch7'));
    read(withDrop(at('ch7')));
    const boarding = withDrop(at('ch7'));
    boarding.campaign.act2!.boarding = 'active';
    read(boarding);
    read(withDrop(at('ch8')));
    read(at('convoy'));
    read(at('plough'));
    const done = at('done');
    read(done);
    expect(order).toEqual([
      'opening',
      'chapter:5',
      'sweep',
      'chapter:6',
      'wreck',
      'chapter:7',
      'drop',
      'boarding',
      'chapter:8',
      'chapter:9',
      'plough',
    ]);
    expect(actTwoEndingDue(done, (id) => seen.has(id))).toBe(true);
    expect(actTwoEndingDue(done, () => true)).toBe(false);
  }, 60_000);

  it("never shows Act I's text or look", () => {
    const card = nextActTwoCard(at('ch5'), (id) => id === 'act2:opening')!;
    expect(card.act).toBe(2);
    expect(card.lines).not.toContain(t('campaign.chapter.4.outro'));
    expect(card.goals.length).toBeGreaterThan(0);
  }, 60_000);
});

describe("Wren's panel in Act II", () => {
  it('says what to do and where in every phase', () => {
    for (const n of [5, 6, 7, 8]) {
      const s = at(`ch${n}`);
      const sheet = wrenSheet(s, s.minute);
      expect(sheet.rows.some((r) => r.text === t('campaign.wren.objectives'))).toBe(true);
      expect(sheet.actionsFirst).toBe(true);
      expect(goes(s).length, `chapter ${n}`).toBeGreaterThan(0);
      expect(wrenChip(s, s.minute)?.text).toBeTruthy();
    }
    const ready = at('convoy');
    expect(wrenChip(ready, ready.minute)?.text).toBe(t('ui.act2.chip.convoy_ready'));
    expect(goes(ready)).toContain('convoy');
    const out = convoyOut(false);
    expect(wrenChip(out, out.minute)?.text).toBe(t('ui.act2.chip.convoy', { percent: 0 }));
    expect(goes(out).some((g) => g.startsWith('hex:'))).toBe(true);
    const plough = at('plough');
    expect(wrenChip(plough, plough.minute)?.text).toBe(t('ui.act2.chip.plough'));
    expect(goes(plough).some((g) => g.startsWith('brief:'))).toBe(true);
    expect(wrenSheet(plough, plough.minute).rows.map((r) => r.text)).toContain(
      t('campaign.site.plough.counter.legs'),
    );
    const done = at('done');
    // The replayed campaign may end with the shuttle shot down and not yet rebuilt: that warning comes first.
    done.eden.shuttle.destroyed = true;
    expect(wrenChip(done, done.minute)?.text).toBe(t('ui.story.chip.grounded'));
    done.eden.shuttle.destroyed = false;
    expect(wrenChip(done, done.minute)?.text).toBe(t('ui.act2.chip.done'));
    const replays = wrenSheet(done, done.minute).actions.map((a) => a.id);
    expect(replays).toContain('ending');
    expect(replays).toContain('ending_one');
  }, 60_000);

  it('says why the wreck race and the first drop are waiting', () => {
    const six = at('ch6');
    const rows = wrenSheet(six, six.minute).rows;
    expect(rows.some((r) => r.kind === 'warn')).toBe(true);
    const seven = at('ch7');
    seven.rooms = seven.rooms.filter((r) => r.type !== 'drop_bay');
    seven.campaign.done = [];
    expect(wrenSheet(seven, seven.minute).rows.map((r) => r.text)).toContain(
      t('ui.act2.wait.no_bay'),
    );
  }, 60_000);
});

describe("K-12's crew, freed on foot before chapter 7", () => {
  const text = (n: number, part: string): string => t(`campaign.chapter.act2.${n}.${part}`);
  const cardOf = (s: ColonyState): string =>
    nextActTwoCard(s, (id) => id !== `act2:chapter:${s.campaign.chapter}`)!.lines.join('\n');
  const home = (s: ColonyState): ColonyState => {
    const k = s.kindlings.wing.find((x) => x.no === 12)!;
    k.status = 'recovered';
    s.campaign.flags = s.campaign.flags.filter((f) => f !== 'first_drop');
    return s;
  };

  it('are not captive in its opening, nor brought up at its end, nor when the Codex plays it again', () => {
    expect(cardOf(at('ch7'))).toContain(text(7, 'intro'));
    expect(cardOf(at('ch8'))).toContain(text(7, 'outro'));
    const seven = home(at('ch7'));
    expect(cardOf(seven)).toContain(text(7, 'intro.freed'));
    expect(cardOf(seven)).not.toContain(text(7, 'intro'));
    const eight = home(at('ch8'));
    expect(cardOf(eight)).toContain(text(7, 'outro.freed'));
    const replayed = seenCards(eight).flatMap((c) => c.lines);
    expect(replayed).toContain(text(7, 'intro.freed'));
    expect(replayed).toContain(text(7, 'outro.freed'));
  }, 60_000);

  it('come home by the drop otherwise, and the cards keep to it', () => {
    const lines = seenCards(at('done')).flatMap((c) => c.lines);
    expect(lines).toContain(text(7, 'intro'));
    expect(lines).toContain(text(7, 'outro'));
  }, 60_000);
});

describe('the probe wreck', () => {
  it('shows both choices with their effects and confirms before it is done', () => {
    const s = wreckOpen();
    const menu = wreckSheet(s, null)!;
    expect(menu.actions.map((a) => a.command.kind)).toEqual(['step', 'step']);
    const vars = { salvage: 60, detection: 5, trust: 10 };
    for (const id of ['strip', 'bury'] as const) {
      expect(menu.rows.map((r) => r.text)).toContain(t(`campaign.wreck.${id}.desc`, vars));
      const confirm = wreckSheet(s, id)!;
      expect(confirm.rows.some((r) => r.kind === 'warn')).toBe(true);
      expect(confirm.actions[0]?.command).toEqual({
        kind: 'dispatch',
        action: { type: 'chooseWreck', choice: id },
      });
    }
    expect(wreckSheet(at('ch5'), null)).toBeNull();
  }, 60_000);
});

describe('the Long Convoy', () => {
  it('offers both roads with length, risk and Signature, then an escort, then sets out', () => {
    const s = at('convoy');
    const menu = convoySheet(s, s.minute, { kind: 'menu' })!;
    expect(menu.actions.map((a) => a.id)).toEqual(['route_river', 'route_highway']);
    expect(menu.rows.filter((r) => r.text.includes('Signature +3'))).toHaveLength(2);
    const none = convoySheet(s, s.minute, { kind: 'escort', route: 'river', ids: [] })!;
    expect(none.actions[0]).toMatchObject({ id: 'convoy_start', enabled: false });
    expect(none.actions[0]?.reasonKey).toBe('ui.act2.convoy.need_more');
    const ids = escortCandidates(s, s.minute)
      .slice(0, 5)
      .map((c) => c.id);
    const full = convoySheet(s, s.minute, { kind: 'escort', route: 'river', ids })!;
    expect(full.actions[0]?.enabled).toBe(true);
    expect(convoyStrip(s, s.minute)?.title).toBe(t('campaign.convoy.title'));
  }, 60_000);

  it('labels its people as away and words the ambush as its own', () => {
    const out = convoyOut(false);
    const settler = out.colonists.find((c) => c.convoy)!;
    expect(jobText(out, settler)).toBe(t('ui.act2.job_convoy'));
    const escort = rosterSoldiers(out, out.minute).find((r) => r.convoy)!;
    expect(rowText(escort).status).toContain(t('ui.act2.job_convoy'));
    expect(convoyStrip(out, out.minute)?.tone).toBe('plain');
    const hit = convoyOut(true);
    expect(convoyStrip(hit, hit.minute)?.tone).toBe('warn');
    const [line] = strikeLines(hit, hit.minute * 60_000);
    expect(line?.text).toContain('convoy is ambushed');
    expect(line?.detail).toContain(t('ui.act2.strike.leave_note'));
    const abort = convoySheet(hit, hit.minute, { kind: 'menu' })!.actions.at(-1);
    expect(abort).toMatchObject({ id: 'convoy_abort', enabled: false });
  }, 60_000);
});

describe('event cards in Act II', () => {
  it('show the trust each choice moves', () => {
    const s = cloneState(at('ch5'));
    s.campaign.events.pending = { id: 'courier_case', since: s.minute };
    expect(eventTrust(s)).toEqual(['Okafor-Reyes +5, Wren −5', 'Wren +5, Okafor-Reyes −10']);
    for (const a of eventSheet(s)!.actions) {
      expect(t(a.labelKey, a.vars)).toContain('Okafor-Reyes');
    }
  }, 60_000);
});

describe("Act II's ending on screen", () => {
  it('keeps the words on a phone and on a wide window', () => {
    for (const [w, h] of [
      [390, 844],
      [360, 640],
      [1280, 720],
    ] as const) {
      const L = actTwoEndingLayout(w, h, 2);
      expect(L.text.y).toBeGreaterThanOrEqual(24);
      expect(L.text.y).toBeLessThan(h / 2);
      expect(L.text.x).toBeGreaterThanOrEqual(0);
      expect(L.text.x + L.text.w).toBeLessThanOrEqual(w);
      expect(L.y + ENDING.h * L.k).toBeCloseTo(h);
    }
  });
});

describe('finding the Plough', () => {
  it('knows where it stands from the first turn of the finale, before anyone can see it', () => {
    let s = at('plough');
    const squad = s.colonists.filter((c) => c.soldier?.active).slice(0, 5);
    for (const c of squad) {
      Object.assign(c.soldier!, { woundedUntil: 0, fatigueUntil: 0, stationedAt: null });
      delete c.injuredUntil;
      c.roomId = null;
    }
    const launch = applyAction(
      s,
      {
        type: 'launchMission',
        kind: 'assault',
        hex: s.campaign.sites.plough!,
        soldierIds: squad.map((c) => c.id),
        mode: 'manual',
      },
      s.minute,
    );
    if (!launch.ok) throw new Error(launch.error);
    s = simulate(launch.state, launch.state.missions[0]!.arriveAt).state;
    const battle = buildMissionBattle(missionBattleSpec(s, s.missions[0]!.id)!, {});
    expect(getVisibleEnemies(battle)).toEqual([]);
    const core = battle.units.find((u) => u.defId === 'plough_core')!;
    expect(knownLandmarks(battle)).toMatchObject([{ unitId: core.id, pos: core.pos }]);
    const bearing = ploughBearing(battle)!;
    expect(bearing.pos).toEqual(core.pos);
    expect(bearing.dist).toBeGreaterThan(8);
  }, 60_000);
});
