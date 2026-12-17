import { describe, expect, it } from 'vitest';
import { t } from '../../src/i18n';
import { applyAction, cloneState, createColony } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import {
  eventChip,
  eventSheet,
  groundedLine,
  holdSheet,
  nextCard,
  endingDue,
  prologueWait,
  shuttleGrounded,
  wakeSheet,
  wrenChip,
  wrenSheet,
} from '../../src/game/story/storyModel';
import { storyMemory, endingSeen, ENDING_SEEN_KEY } from '../../src/game/story/storyMemory';
import { storyNews, topStoryNews } from '../../src/game/story/storyNews';

const started = (): ColonyState => {
  const r = applyAction(createColony(11, 0), { type: 'beginStory' }, 0);
  if (!r.ok) throw new Error('beginStory refused');
  return r.state;
};
const chapter = (n: number): ColonyState => {
  const s = cloneState(started());
  s.campaign.phase = 'chapter';
  s.campaign.chapter = n;
  return s;
};
const none = () => false;

describe('the Wren chip and panel', () => {
  it('has no story screens for a sandbox or an unstarted colony', () => {
    const s = createColony(11, 0);
    expect(wrenChip(s, 0)).toBeNull();
    // a new colony opens on the Begin card; the story starts when it is dismissed
    expect(nextCard(s, none)?.id).toBe('prologue');
    const sandbox = cloneState(s);
    sandbox.campaign.mode = 'sandbox';
    expect(wrenChip(sandbox, 0)).toBeNull();
    expect(eventChip(sandbox)).toBeNull();
  });

  it('counts the prologue down on the chip and says so on the panel', () => {
    const s = started();
    expect(wrenChip(s, 0)?.tone).toBe('alert');
    expect(prologueWait(s, 0)).toBeGreaterThan(0);
    const sheet = wrenSheet(s, 0);
    expect(sheet.rows.some((r) => r.kind === 'warn')).toBe(true);
  });

  it('lists the goals with their progress in a chapter', () => {
    const s = chapter(1);
    const chip = wrenChip(s, 0);
    expect(chip?.text).toMatch(/\d/);
    const sheet = wrenSheet(s, 0);
    expect(sheet.rows.filter((r) => r.kind === 'kv').length).toBeGreaterThan(0);
  });

  it('makes a grounded shuttle impossible to miss: alert chip, a warn row with the cost and what the player has', () => {
    const s = chapter(2);
    s.eden.shuttle.destroyed = true;
    s.resources.alloys = 120;
    expect(shuttleGrounded(s)).toBe(true);
    expect(wrenChip(s, 0)).toMatchObject({ tone: 'alert', text: t('ui.story.chip.grounded') });
    const line = groundedLine(s);
    expect(line).toContain('300');
    expect(line).toContain('120');
    const sheet = wrenSheet(s, 0);
    expect(sheet.rows.some((r) => r.kind === 'warn' && r.text === line)).toBe(true);
  });

  it('offers the wake from chapter four', () => {
    const s = chapter(4);
    expect(wrenSheet(s, 0).actions.map((a) => a.id)).toContain('open_wake');
  });
});

describe('event cards', () => {
  it('shows a waiting event as a chip, a card with a button per choice, and the safe one is primary', () => {
    const s = chapter(1);
    s.campaign.events.pending = { id: 'wren_static', since: 0 };
    expect(eventChip(s)).not.toBeNull();
    expect(wrenSheet(s, 0).actions.map((a) => a.id)).toContain('read_event');
    const sheet = eventSheet(s);
    expect(sheet).not.toBeNull();
    const acts = sheet!.actions;
    expect(acts.length).toBeGreaterThanOrEqual(2);
    expect(acts.filter((a) => a.primary)).toHaveLength(1);
    expect(acts.every((a) => a.command.kind === 'dispatch')).toBe(true);
  });

  it('disables a choice the colony cannot pay, with the reason', () => {
    const s = chapter(1);
    s.campaign.events.pending = { id: 'wren_static', since: 0 };
    s.resources.alloys = 0;
    s.resources.data = 0;
    const acts = eventSheet(s)!.actions;
    const poor = acts.filter((a) => !a.enabled);
    for (const a of poor) expect(a.reasonKey).toBe('campaign.event.afford');
  });
});

describe('cards and the memory of them', () => {
  it('shows the prologue first, then the chapter card once, in order', () => {
    const memory = storyMemory(0, null);
    let s = started();
    expect(nextCard(s, memory.has)?.id).toBe('prologue');
    memory.mark('prologue');
    expect(nextCard(s, memory.has)).toBeNull();
    s = chapter(1);
    const card = nextCard(s, memory.has);
    expect(card?.id).toBe('chapter:1');
    expect(card?.goals.length).toBeGreaterThan(0);
    memory.mark('chapter:1');
    expect(nextCard(s, memory.has)).toBeNull();
    s = chapter(2);
    expect(nextCard(s, memory.has)?.id).toBe('chapter:2');
  });

  it('keeps the memory per slot and writes the ending flag when the ending is seen', () => {
    const data = new Map<string, string>();
    const store = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const a = storyMemory(1, store);
    a.mark('prologue');
    expect(storyMemory(1, store).has('prologue')).toBe(true);
    expect(storyMemory(2, store).has('prologue')).toBe(false);
    expect(endingSeen(store)).toBe(false);
    a.mark('ending');
    expect(data.get(ENDING_SEEN_KEY)).toBe('1');
    expect(endingSeen(store)).toBe(true);
    a.clear();
    expect(storyMemory(1, store).has('prologue')).toBe(false);
  });

  it('shows the ending once the act is complete and not yet seen', () => {
    const s = started();
    s.campaign.completedAt = 100;
    s.campaign.phase = 'complete';
    expect(endingDue(s, none)).toBe(true);
    expect(endingDue(s, (id) => id === 'ending')).toBe(false);
  });
});

describe('the wake and Hold the Landfall', () => {
  it('asks twice before the wake: pick, then an irreversible confirm', () => {
    const s = chapter(4);
    s.resources.cryo = 300;
    const pick = wakeSheet(s, null);
    expect(pick.actions.filter((a) => a.command.kind === 'step')).toHaveLength(2);
    const confirm = wakeSheet(s, 'needed');
    const commit = confirm.actions.find((a) => a.id === 'wake_confirm');
    expect(commit?.danger).toBe(true);
    expect(commit?.command).toEqual({
      kind: 'dispatch',
      action: { type: 'chooseWake', choice: 'needed' },
    });
    expect(confirm.rows.some((r) => r.kind === 'warn')).toBe(true);
  });

  it('says the wake is unaffordable instead of offering it', () => {
    const s = chapter(4);
    s.resources.cryo = 0;
    const pick = wakeSheet(s, null);
    expect(pick.actions.every((a) => !a.enabled)).toBe(true);
    expect(pick.rows.some((r) => r.kind === 'warn')).toBe(true);
  });

  it('walks the sacrifice chooser: menu, target, confirm, with the dispatch only on the last step', () => {
    const s = chapter(5);
    s.campaign.phase = 'hold';
    s.campaign.hold = {
      status: 'running',
      hex: s.eden.landing,
      elapsed: 10,
      waves: 1,
      sacrifice: null,
      bonus: 0,
      attempts: 0,
    };
    const menu = holdSheet(s, 0, { kind: 'menu' });
    expect(menu.actions.map((a) => a.id)).toEqual(
      expect.arrayContaining(['sacrifice_rearguard', 'sacrifice_kill_zone', 'sacrifice_overclock']),
    );
    expect(menu.actions.every((a) => a.command.kind !== 'dispatch')).toBe(true);
    const confirm = holdSheet(s, 0, { kind: 'confirm', sacrifice: 'overclock' });
    const commit = confirm.actions.find((a) => a.id === 'sacrifice_commit');
    expect(commit?.command).toEqual({
      kind: 'dispatch',
      action: { type: 'holdSacrifice', kind: 'overclock' },
    });
    expect(confirm.rows.some((r) => r.kind === 'warn')).toBe(true);
  });

  it('offers the night when ready, and refuses it with a reason when there is no base', () => {
    const s = chapter(5);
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
    const start = holdSheet(s, 0, { kind: 'menu' }).actions.find((a) => a.id === 'start_hold');
    expect(start?.enabled).toBe(false);
    expect(start?.reasonKey).toBeDefined();
  });
});

describe('story news', () => {
  it('turns the heaviest beat of a batch into one toast', () => {
    const news = topStoryNews([
      { type: 'story', what: 'objective_done', id: 'found_base', minute: 5 },
      { type: 'story', what: 'hold_won', minute: 5 },
    ] as never);
    expect(news?.toast).toBe(t('colony.report.story.hold_won', { name: '', n: 0 }));
  });

  it('has nothing to say about beats the cards carry', () => {
    expect(storyNews({ type: 'story', what: 'begun', minute: 1 } as never)).toBeNull();
    expect(topStoryNews([])).toBeNull();
  });
});
