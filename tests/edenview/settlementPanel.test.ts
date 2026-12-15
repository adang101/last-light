import { describe, expect, it } from 'vitest';
import { STOCKPILE_CAP } from '../../src/data/eden/balance';
import {
  manifestFor,
  recallCandidates,
  sendCandidates,
  settlementPanelModel,
  skillLine,
} from '../../src/game/eden/settlementPanel';
import { fullName } from '../../src/game/colony/colonyText';
import { t } from '../../src/i18n';
import type { ColonyState } from '../../src/shared/colony';
import { RING1, founded, hexOf, must, setTerrain, settle } from '../eden/helpers';

function colony(pop = 4): { s: ColonyState; id: string; down: string[] } {
  const f = founded(1);
  f.s.resources.alloys = 1000;
  const down = settle(f.s, f.id, pop);
  return { ...f, down };
}

const row = (m: ReturnType<typeof settlementPanelModel>, text: string) =>
  m!.rows.find((r) => r.text === text);
const aid = (m: ReturnType<typeof settlementPanelModel>) => m!.actions.map((a) => a.id);

describe('settlement panel rows', () => {
  it('has no Rations eaten line for an empty settlement', () => {
    const { s, id } = colony(0);
    expect(row(settlementPanelModel(s, id, 0), t('ui.eden.settlement.eaten'))).toBeUndefined();
    const fed = colony(3);
    expect(
      row(settlementPanelModel(fed.s, fed.id, 0), t('ui.eden.settlement.eaten')),
    ).toBeDefined();
  });

  it('returns null for an unknown settlement', () => {
    expect(settlementPanelModel(colony().s, 's99', 0)).toBeNull();
  });

  it('shows pop over housing, stockpile with the cap, yields, hunger and the worked count', () => {
    const { s, id } = colony(4);
    const home = s.eden.settlements[0]!;
    home.stockpile.rations = 37.9;
    home.hungry = true;
    const w = must(s, { type: 'work', settlementId: id, hex: RING1[0] as string, on: true });
    const m = settlementPanelModel(w, id, w.minute)!;
    expect(m.rows[0]).toEqual({ kind: 'title', text: t('eden.settlement.landfall') });
    expect(row(m, t('ui.eden.settlement.pop'))!.value).toBe(
      t('ui.eden.settlement.pop_value', { pop: 4, housing: 12 }),
    );
    expect(row(m, t('resource.rations.name'))!.value).toBe(
      t('ui.eden.settlement.stock_value', { amount: 37, cap: STOCKPILE_CAP }),
    );
    expect(m.rows.some((r) => r.kind === 'warn' && r.text === t('ui.eden.settlement.hungry'))).toBe(
      true,
    );
    expect(row(m, t('ui.eden.settlement.crew'))!.value).toBe(
      t('ui.eden.hex.crew_value', { worked: 1, limit: 2 }),
    );
    expect(row(m, t('ui.eden.settlement.eaten'))!.value).toBe(
      t('ui.eden.settlement.eaten_value', { amount: 4 }),
    );
  });

  it('says nobody is down there while the settlement is empty', () => {
    const { s, id } = colony(0);
    const m = settlementPanelModel(s, id, s.minute)!;
    expect(m.rows.some((r) => r.text === t('ui.eden.settlement.empty'))).toBe(true);
    // and makes Send the primary action (but only when someone is aboard to send)
    expect(m.actions.find((a) => a.id === 'send')!.primary).toBe(true);
  });

  it('shows the current job with its progress, or idle', () => {
    const { s, id } = colony(4);
    const flats = RING1[0] as string;
    setTerrain(s, flats, 'flats');
    const idle = settlementPanelModel(s, id, s.minute)!;
    expect(idle.rows.some((r) => r.text === t('ui.eden.settlement.job_idle'))).toBe(true);
    const job = must(s, { type: 'improve', settlementId: id, hex: flats, improvement: 'farm' });
    const m = settlementPanelModel(job, id, job.minute)!;
    expect(m.rows.some((r) => r.kind === 'bar')).toBe(true);
    expect(m.rows.some((r) => r.text === t('eden.improvement.farm'))).toBe(true);
    expect(m.rows.some((r) => r.text === t('ui.eden.settlement.job_idle'))).toBe(false);
  });

  it('says what grows the border and how far along the settlement is', () => {
    const { s, id } = colony(4);
    const m = settlementPanelModel(s, id, s.minute + 60)!;
    const next = m.rows.find((r) => r.text.startsWith('Radius 2 at 6 colonists'))!;
    expect(next.text).toBe(
      t('ui.eden.settlement.border_next', {
        radius: 2,
        pop: 6,
        age: '1d',
        havePop: 4,
        haveAge: '1h',
      }),
    );
    s.eden.settlements[0]!.radius = 3;
    const max = settlementPanelModel(s, id, s.minute)!;
    expect(max.rows.some((r) => r.text === t('ui.eden.settlement.border_max'))).toBe(true);
    expect(row(max, t('ui.eden.settlement.radius'))!.value).toBe(
      t('ui.eden.settlement.border_value', { radius: 3 }),
    );
  });
});

describe('send down and recall lists', () => {
  it('lists aboard colonists with their best skills, highest first', () => {
    const { s } = colony(2);
    const list = sendCandidates(s);
    expect(list).toHaveLength(s.colonists.length - 2);
    const c = s.colonists.find((x) => x.id === list[0]!.id)!;
    expect(list[0]!.skills).toBe(skillLine(c));
    const parts = skillLine({
      skills: { engineering: 3, combat: 9, medicine: 5, agriculture: 7, command: 1 },
    }).split(' · ');
    expect(parts).toEqual([
      `${t('skill.combat.name')} 9`,
      `${t('skill.agriculture.name')} 7`,
      `${t('skill.medicine.name')} 5`,
    ]);
    expect(list.map((x) => x.name)).toEqual(
      [...list.map((x) => x.name)].sort((a, b) => a.localeCompare(b)),
    );
  });

  it('leaves out colonists on Eden, queued colonists and builders', () => {
    const { s, id, down } = colony(2);
    const aboard = sendCandidates(s).map((x) => x.id);
    for (const d of down) expect(aboard).not.toContain(d);
    const queued = must(s, { type: 'sendDown', colonistIds: [aboard[0]!], settlementId: id });
    expect(sendCandidates(queued).map((x) => x.id)).not.toContain(aboard[0]);
    const b = queued.colonists.find((x) => x.id === aboard[1])!;
    b.building = true;
    expect(sendCandidates(queued).map((x) => x.id)).not.toContain(aboard[1]);
  });

  it("lists a settlement's colonists to recall, without those already queued", () => {
    const { s, id, down } = colony(3);
    expect(
      recallCandidates(s, id)
        .map((x) => x.id)
        .sort(),
    ).toEqual([...down].sort());
    const up = must(s, { type: 'recall', colonistIds: [down[0]!] });
    expect(recallCandidates(up, id).map((x) => x.id)).not.toContain(down[0]);
    expect(recallCandidates(s, 's99')).toEqual([]);
  });
});

describe('actions and the manifest', () => {
  it('disables Send with nobody aboard and Recall with nobody down', () => {
    const { s, id } = colony(0);
    for (const c of s.colonists) c.settlementId = 's-elsewhere';
    const m = settlementPanelModel(s, id, s.minute)!;
    const send = m.actions.find((a) => a.id === 'send')!;
    expect(send.enabled).toBe(false);
    expect(send.reasonKey).toBe('ui.eden.reason.none_aboard');
    const recall = m.actions.find((a) => a.id === 'recall')!;
    expect(recall.enabled).toBe(false);
    expect(recall.reasonKey).toBe('ui.eden.reason.none_here');
  });

  it('opens the pickers through commands', () => {
    const { s, id } = colony(2);
    const m = settlementPanelModel(s, id, s.minute)!;
    expect(m.actions.find((a) => a.id === 'send')!.command).toEqual({
      kind: 'send',
      settlementId: id,
    });
    expect(m.actions.find((a) => a.id === 'recall')!.command).toEqual({
      kind: 'recall',
      settlementId: id,
    });
  });

  it('lists the queued colonists with a cancel action each (cancelShuttle)', () => {
    const { s, id, down } = colony(2);
    const aboard = sendCandidates(s)[0]!.id;
    let q = must(s, { type: 'sendDown', colonistIds: [aboard], settlementId: id });
    q = must(q, { type: 'recall', colonistIds: [down[0]!] });
    const entries = manifestFor(q, id);
    expect(entries.map((e) => [e.colonist.id, e.dir])).toEqual([
      [aboard, 'down'],
      [down[0], 'up'],
    ]);
    const m = settlementPanelModel(q, id, q.minute)!;
    expect(aid(m)).toEqual(['send', 'recall', `cancel_${aboard}`, `cancel_${down[0]}`]);
    const cancelDown = m.actions.find((a) => a.id === `cancel_${aboard}`)!;
    expect(cancelDown.labelKey).toBe('ui.eden.action.cancel_down');
    expect(cancelDown.vars).toEqual({ name: fullName(q.colonists.find((c) => c.id === aboard)!) });
    expect(cancelDown.command).toEqual({
      kind: 'dispatch',
      action: { type: 'cancelShuttle', colonistId: aboard },
    });
    expect(m.actions.find((a) => a.id === `cancel_${down[0]}`)!.labelKey).toBe(
      'ui.eden.action.cancel_up',
    );
    expect(
      m.rows.some((r) => r.text === t('ui.eden.settlement.manifest', { down: 1, up: 1 })),
    ).toBe(true);
  });

  it("only lists a settlement's own queue", () => {
    const { s, id } = colony(2);
    const aboard = sendCandidates(s)[0]!.id;
    const q = must(s, { type: 'sendDown', colonistIds: [aboard], settlementId: id });
    expect(manifestFor(q, 's-other')).toEqual([]);
    expect(hexOf(q, '0,0')).toBeDefined();
  });
});
