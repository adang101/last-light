/**
 * The prologue's screens as plain data (pure, M4j): the captions and cards (the opening, the fleet exercise, live fire,
 * the Fall and the Eden ambush), the rooms trial's step-by-step guide, the plot strip's layout and its card row. The
 * rules and read models live in `src/shared` (`engagementView`, `liveFireSquad`); nothing here changes the state, and
 * every word goes through the string tables. `PrologueUi` only draws what these functions return.
 */
import { getRoomDef, slotsOf } from '../../data/colony/rooms';
import { JUMP_SPOOL, SCRIPTS, WING_SIZE } from '../../data/engagement/scripts';
import { PROLOGUE_AUTO_MINUTES } from '../../data/vault/balance';
import { t } from '../../i18n';
import { roomName } from '../colony/colonyText';
import type { ColonyAction, ColonyState, EngagementCard, OpeningStep } from '../../shared/colony';
import { engagementView, type EngagementView } from '../../shared/engagement';
import { contactState, prologueKeys, STRIP_EMBER_LEN } from '../pixel/prologue';
import type { StoryCast } from '../story/art';
import { storyKeys } from '../story/art';

// ---- what the prologue is doing -----------------------------------------------------------------------------------

export type ProloguePhase =
  'none' | 'intro' | 'rooms' | 'exercise' | 'live_fire' | 'fall' | 'ambush' | 'last';

/** Where the prologue stands as one word; `none` for a colony that is not in it (the story or a sandbox). */
export function prologuePhase(s: ColonyState): ProloguePhase {
  const c = s.campaign;
  if (!c.opening) return c.mode === 'unstarted' ? 'intro' : 'none';
  const op = c.opening;
  const step: OpeningStep = op.step;
  if (step === 'ambush' && op.engagement?.last) return 'last';
  return step;
}

/** The step needs the plot strip (an engagement is running). */
export const hasStrip = (p: ProloguePhase): boolean =>
  p === 'exercise' || p === 'fall' || p === 'ambush' || p === 'last';

// ---- captions and cards -------------------------------------------------------------------------------------------

export type CardArt = { kind: 'steadfast'; stage: number } | { kind: 'texture'; key: string };

export type CardCommand =
  | { kind: 'dismiss' }
  /** Leave for the hand-played live-fire range. */
  | { kind: 'range' }
  | { kind: 'dispatch'; action: ColonyAction };

export interface CardButton {
  id: string;
  labelKey: string;
  primary?: boolean;
  command: CardCommand;
}

export interface PrologueCardModel {
  /** The id a dismissed card is remembered by (for this run of the scene). */
  id: string;
  art: CardArt;
  speaker: StoryCast;
  kicker: string;
  title: string;
  lines: string[];
  buttons: CardButton[];
}

const dismiss = (labelKey: string): CardButton => ({
  id: 'ok',
  labelKey,
  primary: true,
  command: { kind: 'dismiss' },
});

/** The Steadfast stage of the Fall's intro and the last look at it (src/game/pixel/prologue/steadfast.ts). */
export const FALL_STAGE = 1;
export const FALL_END_STAGE = 4;

/** The exercise's grade as a letter. */
export const gradeLetter = (s: ColonyState): string =>
  t(
    `ui.prologue.grade.${Math.max(0, Math.min(2, Number(s.campaign.choices.exercise_grade ?? 2)))}`,
  );

/**
 * The card the prologue shows now, or null. A card shows at the start of its step, and again when the player comes
 * back to the step's first moment (a reload); `dismissed` is what this run of the scene has already read.
 */
export function prologueCard(
  s: ColonyState,
  dismissed: ReadonlySet<string>,
): PrologueCardModel | null {
  const phase = prologuePhase(s);
  const e = s.campaign.opening?.engagement;
  switch (phase) {
    case 'intro':
      return {
        id: 'intro',
        art: { kind: 'steadfast', stage: 0 },
        speaker: 'okafor_reyes',
        kicker: t('ui.prologue.kicker.intro'),
        title: t('ui.prologue.title.intro'),
        lines: [t('ui.prologue.intro.1'), t('ui.prologue.intro.2')],
        buttons: [
          {
            id: 'begin',
            labelKey: 'ui.prologue.begin',
            primary: true,
            command: { kind: 'dispatch', action: { type: 'beginPrologue' } },
          },
        ],
      };
    case 'exercise':
      if (!e || e.exchange > 0 || dismissed.has('exercise')) return null;
      return {
        id: 'exercise',
        art: { kind: 'steadfast', stage: 0 },
        speaker: 'okafor_reyes',
        kicker: t('ui.prologue.trial', { n: 2, name: t('ui.prologue.trial.exercise') }),
        title: t('ui.prologue.exercise.title'),
        lines: [t('ui.prologue.exercise.1'), t('ui.prologue.exercise.2')],
        buttons: [dismiss('ui.prologue.go')],
      };
    case 'live_fire':
      return {
        id: 'live_fire',
        art: { kind: 'steadfast', stage: 0 },
        speaker: 'hale',
        kicker: t('ui.prologue.trial', { n: 3, name: t('ui.prologue.trial.live_fire') }),
        title: t('ui.prologue.live_fire.title'),
        lines: [
          t('ui.prologue.live_fire.grade', { grade: gradeLetter(s) }),
          t('ui.prologue.live_fire.1'),
          t('ui.prologue.live_fire.2'),
        ],
        buttons: [
          {
            id: 'play',
            labelKey: 'ui.prologue.live_fire.play',
            primary: true,
            command: { kind: 'range' },
          },
          {
            id: 'auto',
            labelKey: 'ui.prologue.live_fire.auto',
            command: { kind: 'dispatch', action: { type: 'playLiveFire', mode: 'auto' } },
          },
          {
            id: 'skip',
            labelKey: 'ui.prologue.live_fire.skip',
            command: { kind: 'dispatch', action: { type: 'playLiveFire', mode: 'skip' } },
          },
        ],
      };
    case 'fall':
      if (!e || e.exchange > 0 || dismissed.has('fall')) return null;
      return {
        id: 'fall',
        art: { kind: 'steadfast', stage: FALL_STAGE },
        speaker: 'wren',
        kicker: t('ui.prologue.kicker.fall'),
        title: t('ui.prologue.fall.title'),
        lines: [t('ui.prologue.fall.1'), t('ui.prologue.fall.2')],
        buttons: [dismiss('ui.prologue.run')],
      };
    case 'ambush':
      if (!e || e.exchange > 0) return null;
      if (!dismissed.has('fall_end')) {
        return {
          id: 'fall_end',
          art: { kind: 'steadfast', stage: FALL_END_STAGE },
          speaker: 'wren',
          kicker: t('ui.prologue.kicker.fall'),
          title: t('ui.prologue.fall_end.title'),
          lines: [t('ui.prologue.fall_end.1')],
          buttons: [dismiss('ui.prologue.jump')],
        };
      }
      if (dismissed.has('ambush')) return null;
      return {
        id: 'ambush',
        art: { kind: 'texture', key: storyKeys.chapter(0) },
        speaker: 'wren',
        kicker: t('ui.prologue.kicker.ambush'),
        title: t('ui.prologue.ambush.title'),
        lines: [t('ui.prologue.ambush.1'), t('ui.prologue.ambush.2')],
        buttons: [dismiss('ui.prologue.go')],
      };
    default:
      return null;
  }
}

// ---- the rooms trial's guide ----------------------------------------------------------------------------------------

/** What the guide points the player at. */
export type GuideTarget = { kind: 'room'; roomId: string } | { kind: 'build' } | { kind: 'none' };

export interface RoomsGuide {
  stage: number;
  /** "Trial 1 of 3: the rooms". */
  title: string;
  goal: string;
  hint: string;
  progress: string | null;
  target: GuideTarget;
  /** A button that does the step for the player (the drill fire). */
  action: { labelKey: string; action: ColonyAction } | null;
}

/** The rooms trial's step-by-step guide, from the stage the state is at; null outside the trial. */
export function roomsGuide(s: ColonyState): RoomsGuide | null {
  const op = s.campaign.opening;
  if (!op || op.step !== 'rooms') return null;
  const title = t('ui.prologue.trial', { n: 1, name: t('ui.prologue.trial.rooms') });
  const stage = Math.max(0, Math.min(2, op.stage));
  const base = {
    stage,
    title,
    goal: t(`ui.prologue.rooms.${stage}.goal`),
    hint: t(`ui.prologue.rooms.${stage}.hint`),
  };
  if (stage === 0) {
    const hydro = s.rooms.find((r) => r.type === 'hydroponics' && !r.construction);
    const max = hydro ? slotsOf(getRoomDef('hydroponics'), hydro.cells) : 0;
    const n = hydro ? s.colonists.filter((c) => c.roomId === hydro.id && !c.building).length : 0;
    return {
      ...base,
      progress: t('ui.prologue.rooms.0.progress', { n: Math.min(n, max), max }),
      target: hydro ? { kind: 'room', roomId: hydro.id } : { kind: 'none' },
      action: null,
    };
  }
  if (stage === 1) {
    return { ...base, progress: null, target: { kind: 'build' }, action: null };
  }
  const fire = s.vault.incidents.find((i) => i.source === 'drill');
  return {
    ...base,
    progress: null,
    target: fire ? { kind: 'room', roomId: fire.roomId } : { kind: 'none' },
    action: { labelKey: 'ui.prologue.rooms.answer', action: { type: 'engage' } },
  };
}

// ---- the plot strip ---------------------------------------------------------------------------------------------------

/** The strip's native height in art px (the band is 56 tall, the biggest contact 58). */
export const STRIP_H = 72;
/** The strip's centre line, where the ships sit. */
const MID = STRIP_H / 2;
/** Gap kept between the Ember's nose and the first contact (art px). */
const EMBER_X = 4;

/** Art px an engagement's contacts need: the Ember, then the contacts side by side. */
export const STRIP_MIN_W = 320;

/** One drawn thing on the strip (art px, strip-relative). */
export interface StripSprite {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Art px cut off the left edge (a contact tucked against the Ember so a narrow phone still fits). */
  cropLeft: number;
  /** The contact's index in the script, when it can be targeted. */
  contact?: number;
  role: 'ember' | 'contact' | 'wing';
}

/** Native sizes of the keys the strip draws (art px), kept here so the layout is testable without painting. */
const SIZE: Readonly<Record<string, readonly [number, number]>> = {
  sparring_frigate: [67, 24],
  defense_fleet: [135, 57],
  harvest_fleet: [129, 58],
  vigil: [96, 48],
  swarm: [56, 32],
  wing: [104, 46],
  ember: [STRIP_EMBER_LEN + 11, 38],
};

export interface StripLayout {
  /** The strip's width in art px (the screen width over the art scale). */
  w: number;
  h: number;
  sprites: StripSprite[];
  /** Header anchors (art px x of each contact's centre) for the hull pips and the intent marker. */
  headers: { contact: number; cx: number; hull: number; maxHull: number; hostile: boolean }[];
  /** Where the Ember's centre is, for the intent marker of a fall (nothing fires on the Ember from a contact). */
  emberCx: number;
}

export interface StripOptions {
  /** Animation frame (the swarm, the wing and the Vigil cycle through two). */
  frame?: number;
}

/** The Ember's strip key for the gun's charge (docked before the wing launches in the ambush). */
export function emberKey(v: EngagementView): string {
  if (v.id === 'ambush' && !v.launched) return prologueKeys.emberDocked;
  return prologueKeys.ember(Math.max(0, Math.min(3, v.charge)));
}

/**
 * Lay the strip out for a screen `widthArt` art px wide (a 390 px phone at 1 px an art px is 390). The Ember sits at
 * the left, the contacts right-aligned and spaced by their widths; when they do not fit, the first one is tucked in
 * against the Ember and cropped, so nothing overlaps another contact and nothing leaves the strip.
 */
export function stripLayout(
  v: EngagementView,
  widthArt: number,
  o: StripOptions = {},
): StripLayout {
  const frame = o.frame ?? 0;
  const W = Math.max(STRIP_MIN_W, Math.floor(widthArt));
  const [ew, eh] = SIZE.ember as [number, number];
  const sprites: StripSprite[] = [
    {
      key: emberKey(v),
      x: EMBER_X,
      y: Math.round(MID - eh / 2),
      w: ew,
      h: eh,
      cropLeft: 0,
      role: 'ember',
    },
  ];
  const noseX = EMBER_X + ew;
  type Item = { id: string; idx: number; key: string; w: number; h: number; dy: number };
  const items: Item[] = [];
  const idxOf = (id: string): number => v.contacts.findIndex((c) => c.id === id);
  const add = (id: string, state: string, dy = 0): void => {
    const idx = idxOf(id);
    const size = SIZE[id];
    if (idx < 0 || !size) return;
    items.push({
      id,
      idx,
      key: prologueKeys.contact(id, state),
      w: size[0],
      h: size[1],
      dy,
    });
  };
  const hullOf = (id: string): { hull: number; max: number } => {
    const c = v.contacts.find((x) => x.id === id);
    return { hull: c?.hull ?? 0, max: c?.maxHull ?? 0 };
  };
  if (v.id === 'exercise') {
    const h = hullOf('sparring_frigate');
    add('sparring_frigate', contactState('sparring_frigate', h.hull, h.max));
  } else if (v.id === 'fall') {
    // the defense fleet scorches as the jump drive spools; the harvest fleet feeds once the fleets have met
    add('defense_fleet', contactState('defense_fleet', JUMP_SPOOL - v.spool, JUMP_SPOOL));
    add('harvest_fleet', contactState('harvest_fleet', 0, 0, { feeding: v.exchange > 0 }));
  } else {
    const vh = hullOf('vigil');
    const sh = hullOf('swarm');
    const vigil = v.last
      ? 'firing'
      : v.intent.length > 0 && v.exchange > 0
        ? 'charging'
        : 'watching';
    if (sh.hull > 0) add('swarm', contactState('swarm', sh.hull, sh.max, { frame }));
    add('vigil', contactState('vigil', vh.hull, vh.max, { vigil }));
  }
  // right-align the contacts with a small gap, then tuck the first one against the Ember when the strip is narrow
  const GAP = 3;
  const margin = 2;
  let right = W - margin;
  const placed: (Item & { x: number })[] = [];
  for (const it of [...items].reverse()) {
    const x = right - it.w;
    placed.unshift({ ...it, x });
    right = x - GAP;
  }
  const headers: StripLayout['headers'] = [];
  for (const it of placed) {
    // not enough room for all of them clear of the Ember: the first one's left edge is cropped at the nose
    const cropLeft = Math.max(0, noseX - it.x);
    const x = it.x + cropLeft;
    sprites.push({
      key: it.key,
      x,
      y: Math.round(MID - it.h / 2 + it.dy),
      w: it.w - cropLeft,
      h: it.h,
      cropLeft,
      contact: it.idx,
      role: 'contact',
    });
    const c = v.contacts[it.idx]!;
    headers.push({
      contact: it.idx,
      cx: x + (it.w - cropLeft) / 2,
      hull: c.hull,
      maxHull: c.maxHull,
      hostile: c.hostile,
    });
  }
  if (v.id === 'ambush' && v.wing > 0) {
    const [ww, wh] = SIZE.wing as [number, number];
    sprites.push({
      key: prologueKeys.wing(Math.min(WING_SIZE, v.wing), frame % 2),
      x: noseX - 8,
      y: Math.round(MID - wh / 2 + 4),
      w: ww,
      h: wh,
      cropLeft: 0,
      role: 'wing',
    });
  }
  return { w: W, h: STRIP_H, sprites, headers, emberCx: EMBER_X + ew / 2 };
}

/** The contact a tap at strip x, y (art px) lands on, or -1 (a generous box round each hostile contact). */
export function contactAt(layout: StripLayout, v: EngagementView, x: number, y: number): number {
  for (const sp of layout.sprites) {
    if (sp.role !== 'contact' || sp.contact === undefined) continue;
    const c = v.contacts[sp.contact];
    if (!c || !c.hostile || c.hull <= 0) continue;
    if (x >= sp.x - 4 && x <= sp.x + sp.w + 4 && y >= sp.y - 6 && y <= sp.y + sp.h + 6) {
      return sp.contact;
    }
  }
  return -1;
}

// ---- the card row ----------------------------------------------------------------------------------------------------

export type ChargePip = 'empty' | 'charging' | 'full';

export interface CardRowEntry {
  /** An engagement card id, or `hold` (play no order, run the exchange). */
  id: EngagementCard | 'hold';
  labelKey: string;
  /** The icon id (`colony.icon.engagement.<id>`), or null for a card that is only words. */
  icon: string | null;
  enabled: boolean;
  /** One short line under the name: the charge, why it cannot be played, or the card's gist. */
  note: string;
  /** The Dawnbreaker's pips. */
  pips?: ChargePip[];
  action: ColonyAction | null;
}

/** The first contact a Dawnbreaker shot can hit (hostile, hull left), or -1. */
export function firstTarget(v: EngagementView): number {
  return v.contacts.findIndex((c) => c.hostile && c.hull > 0);
}

/** Whether `target` can be hit; falls back to the first contact that can when it cannot. */
export function validTarget(v: EngagementView, target: number | null): number {
  const c = target === null ? undefined : v.contacts[target];
  return c && c.hostile && c.hull > 0 ? (target as number) : firstTarget(v);
}

/** The cards the script shows, then Hold; each with its state. `target` is the contact the gun is aimed at. */
export function cardRow(v: EngagementView, target: number | null, online: boolean): CardRowEntry[] {
  const aim = validTarget(v, target);
  const row: CardRowEntry[] = [];
  for (const id of v.cards) {
    const playable = v.playable.includes(id);
    if (id === 'dawnbreaker') {
      const n = Math.min(v.charge, v.chargeNeeded);
      const pips: ChargePip[] = [];
      for (let i = 0; i < v.chargeNeeded; i++) {
        pips.push(i < n ? 'full' : i === n && online ? 'charging' : 'empty');
      }
      row.push({
        id,
        labelKey: 'ui.prologue.card.dawnbreaker',
        icon: 'dawnbreaker',
        enabled: playable,
        note:
          aim < 0
            ? t('ui.prologue.card.no_target')
            : n >= v.chargeNeeded
              ? t('ui.prologue.card.ready')
              : t('ui.prologue.card.charging', { n, max: v.chargeNeeded }),
        pips,
        action: playable ? { type: 'engage', card: 'dawnbreaker', target: aim } : null,
      });
    } else if (id === 'brace') {
      row.push({
        id,
        labelKey: 'ui.prologue.card.brace',
        icon: 'brace',
        enabled: playable,
        note: v.brace ? t('ui.prologue.card.braced') : '',
        action: playable ? { type: 'engage', card: 'brace' } : null,
      });
    } else {
      row.push({
        id,
        labelKey: 'ui.prologue.card.kindlings',
        icon: 'kindlings',
        enabled: playable,
        note: v.wing > 0 || !playable ? t('ui.prologue.card.launched') : '',
        action: playable ? { type: 'engage', card: 'kindlings' } : null,
      });
    }
  }
  row.push({
    id: 'hold',
    labelKey: 'ui.prologue.card.hold',
    icon: null,
    enabled: !v.last,
    note: t('ui.prologue.card.hold_hint'),
    action: v.last ? null : { type: 'engage' },
  });
  return row;
}

// ---- the strip's words -------------------------------------------------------------------------------------------------

export interface StripHeadline {
  /** "Fleet exercise" and its exchange count. */
  title: string;
  counter: string;
  /** What the strip tracks besides hull: the jump drive, the wing. */
  tracker: string | null;
  /** What the engagement teaches, one line. */
  hint: string;
  /** "Next volley: Reactor, Quarters" or null. */
  intent: string | null;
}

/** The rooms the next volley strikes, as names (the intent marker and the cutaway's brackets). */
export function intentRoomNames(s: ColonyState, v: EngagementView): string[] {
  return v.intent
    .map((id) => s.rooms.find((r) => r.id === id))
    .filter((r): r is NonNullable<typeof r> => r !== undefined)
    .map((r) => roomName(r));
}

export function stripHeadline(s: ColonyState, v: EngagementView): StripHeadline {
  const names = intentRoomNames(s, v);
  const max = SCRIPTS[v.id].maxExchanges;
  return {
    title: t(`ui.prologue.strip.${v.id}`),
    counter:
      v.id === 'ambush'
        ? t('ui.prologue.strip.exchange_open', { n: v.exchange + 1 })
        : t('ui.prologue.strip.exchange', { n: Math.min(v.exchange + 1, max), max }),
    tracker:
      v.id === 'fall'
        ? t('ui.prologue.strip.spool', { n: Math.min(v.spool, JUMP_SPOOL), max: JUMP_SPOOL })
        : v.id === 'ambush' && v.wing > 0
          ? t('ui.prologue.strip.wing', { n: v.wing, max: v.wingSize })
          : null,
    hint: t(`ui.prologue.hint.${v.id}`),
    intent: names.length > 0 ? t('ui.prologue.strip.intent', { rooms: names.join(', ') }) : null,
  };
}

/** What the player sees while the three lances burn. */
export interface LastModel {
  title: string;
  hint: string;
  /** "Let the Bridge choose": the minutes the prologue's own clock gives the player before it does. */
  waitKey: string;
  minutes: number;
  /** The rooms struck, so the screen can ring them. */
  roomIds: string[];
}

export function lastModel(s: ColonyState): LastModel | null {
  if (prologuePhase(s) !== 'last') return null;
  const p = s.vault.prologue;
  return {
    title: t('ui.prologue.last.title'),
    hint: t('ui.prologue.last.hint'),
    waitKey: 'ui.prologue.last.wait',
    minutes: PROLOGUE_AUTO_MINUTES + 1,
    roomIds: p?.roomIds ?? [],
  };
}

/** The strip's read model for the state, or null outside an engagement. */
export const stripView = (s: ColonyState): EngagementView | null => engagementView(s);
