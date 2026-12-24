import type { CampaignMode, CampaignState } from '../colony/types';
import { newTrust } from './trust';

/** A campaign that has not begun (a new colony), or the sandbox a colony from before the story gets. */
export function newCampaign(mode: CampaignMode = 'unstarted'): CampaignState {
  return {
    mode,
    act: 1,
    chapter: 0,
    phase: mode === 'sandbox' ? 'complete' : 'prologue',
    startedAt: 0,
    chapterStartedAt: 0,
    done: [],
    flags: [],
    choices: {},
    sites: {},
    won: [],
    attacks: {},
    unlocks: [],
    trust: newTrust(),
    events: { seen: [], pending: null, nextAt: 0 },
    completedAt: null,
  };
}

export function cloneCampaign(c: CampaignState): CampaignState {
  const out: CampaignState = {
    ...c,
    done: [...c.done],
    flags: [...c.flags],
    choices: { ...c.choices },
    sites: { ...c.sites },
    won: [...c.won],
    attacks: { ...c.attacks },
    unlocks: [...c.unlocks],
    trust: { ...c.trust },
    events: {
      seen: [...c.events.seen],
      pending: c.events.pending ? { ...c.events.pending } : null,
      nextAt: c.events.nextAt,
    },
  };
  if (c.opening) {
    out.opening = { ...c.opening };
    if (c.opening.squad) out.opening.squad = [...c.opening.squad];
    if (c.opening.engagement) {
      out.opening.engagement = { ...c.opening.engagement, hull: [...c.opening.engagement.hull] };
    }
  } else delete out.opening;
  if (c.wake) out.wake = { ...c.wake };
  else delete out.wake;
  if (c.hold)
    out.hold = { ...c.hold, sacrifice: c.hold.sacrifice ? { ...c.hold.sacrifice } : null };
  else delete out.hold;
  if (c.act2) {
    const v = c.act2.convoy;
    out.act2 = {
      ...c.act2,
      convoy: v
        ? {
            ...v,
            path: [...v.path],
            costs: [...v.costs],
            ambushAt: [...v.ambushAt],
            soldierIds: [...v.soldierIds],
            settlerIds: [...v.settlerIds],
          }
        : null,
    };
  } else delete out.act2;
  return out;
}

export const hasFlag = (c: Pick<CampaignState, 'flags'>, flag: string): boolean =>
  c.flags.includes(flag);

export function addFlag(c: Pick<CampaignState, 'flags'>, flag: string): void {
  if (!c.flags.includes(flag)) c.flags.push(flag);
}

/** Is the story running: only then do the story's gates and steps apply. */
export const storyOn = (s: { campaign: Pick<CampaignState, 'mode'> }): boolean =>
  s.campaign.mode === 'story';

/**
 * Has the story opened this (`missions`, `walls`, `turret_nests`, ...)? A colony that is not in the story (a new colony
 * before it begins, or a sandbox) has everything open.
 */
export const isUnlocked = (
  s: { campaign: Pick<CampaignState, 'mode' | 'unlocks'> },
  id: string,
): boolean => s.campaign.mode !== 'story' || s.campaign.unlocks.includes(id);
