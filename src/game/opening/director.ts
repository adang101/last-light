/**
 * The two ship battles of the opening as they are taught and told (docs/prologue-script.md): lessons in order, the
 * lines on the drive's progress, the wing, and the barks. No Phaser: it reads the battle's events and view and speaks
 * through `Teach`. Lines that must be heard wait in its own queue, which never drops one.
 */
import { t } from '../../i18n';
import type { BattleEvent, ShipBattleView } from '../../shared/shipbattle';
import { BARK_GAP_MS, type Teach, type TeachDeed } from '../shipbattle/teach';

export interface Said {
  /** A speaker's name key; none for narration. */
  speakerKey?: string;
  textKey: string;
  vars?: Record<string, string | number>;
}

export type Who =
  'rask' | 'slip_control' | 'moreau' | 'wren' | 'okafor' | 'takeda' | 'hale' | 'k09';
export const said = (textKey: string, who?: Who, vars?: Said['vars']): Said => ({
  textKey: `ui.opening.${textKey}`,
  ...(who ? { speakerKey: `ui.opening.who.${who}` } : {}),
  ...(vars ? { vars } : {}),
});

/** The drive's progress lines of battle one, in order. */
export const DRIVE_LINES: readonly (readonly [number, Said])[] = [
  [10, said('drive.10')],
  [25, said('drive.25', 'slip_control')],
  [40, said('drive.40')],
  [55, said('drive.55', 'wren')],
  [70, said('drive.70')],
  [85, said('drive.85')],
  [90, said('drive.90', 'slip_control')],
];

/** The wing breaks: the beats, in the script's order. */
export const BREAK_BEATS: readonly Said[] = (
  ['wren', 'k09', 'wren', 'wren', 'okafor', 'wren', 'hale', 'wren'] as const
).map((who, i) => said(`eden.break.${i}`, who));

interface Lesson {
  id: string;
  when(view: ShipBattleView, events: readonly BattleEvent[]): boolean;
  done(deed: TeachDeed, view: ShipBattleView): boolean;
  target?: string;
  who?: Who;
}

const paused = (d: TeachDeed): boolean => d.type === 'pause' || d.type === 'resume';
const ordered = (type: string) => (d: TeachDeed) => d.type === 'order' && d.order.type === type;
const roomOfKind = (view: ShipBattleView, role: string): boolean =>
  view.ember.rooms.some((r) => r.role === role && r.crewIds.length > 0);

const ESCAPE: readonly Lesson[] = [
  { id: 'start', who: 'okafor', when: () => true, done: paused },
  {
    id: 'shot',
    who: 'wren',
    when: (_, ev) => ev.some((e) => e.type === 'shot_fired' && e.side === 'enemy'),
    done: (d) => ordered('move')(d) || ordered('power')(d),
  },
  {
    id: 'power',
    who: 'moreau',
    target: 'power:flak',
    when: (v) => v.tick >= 100,
    done: ordered('power'),
  },
  {
    id: 'flak',
    target: 'power:flak',
    when: (v) => v.ember.flak.layers > 0,
    done: ordered('power'),
  },
  {
    id: 'guns',
    who: 'hale',
    target: 'weapon:gun_port',
    when: (v) => v.ember.weapons.some((w) => w.kind === 'deck' && w.powered && w.charge >= 1),
    done: ordered('aim'),
  },
  {
    id: 'fire',
    who: 'wren',
    when: (_, ev) => ev.some((e) => e.type === 'hazard_started' && e.hazard === 'fire'),
    done: ordered('move'),
  },
  { id: 'half', who: 'okafor', when: (v) => v.ember.jump.progress >= 0.5, done: ordered('move') },
];

const EDEN: readonly Lesson[] = [
  {
    id: 'look',
    who: 'wren',
    when: (v) => v.tick >= 100 || roomOfKind(v, 'sensors'),
    done: (d) => d.type === 'select' || ordered('aim')(d),
  },
  {
    id: 'lance',
    who: 'okafor',
    target: 'enemy:guns',
    when: (v) => v.tick >= 180,
    done: ordered('aim'),
  },
  {
    id: 'wing',
    who: 'okafor',
    target: 'wing',
    when: (v) => v.tick >= 250 && !v.ember.wing.launched,
    done: ordered('wing'),
  },
  {
    id: 'dawn',
    who: 'moreau',
    target: 'power:dawnbreaker',
    when: (v) => v.tick >= 330,
    done: (d) => ordered('power')(d) || ordered('aim')(d),
  },
];

/** A lesson nobody acts on gives way to the next after this long (battle time). */
const LESSON_MS = 14_000;
/** The share of the fight's speed while the wing breaks. */
export const BREAK_SPEED = 0.5;

export interface DirectorHost {
  teach: Teach;
  /** A phone: "Tap Pause" instead of the Space bar. */
  touch: boolean;
  roomName(id: string): string;
  personName(id: string): string;
  /** Slow the fight (the wing breaking). */
  slow(speed: number): void;
}

export class Director {
  private readonly queue: Said[] = [];
  private readonly waiting: Lesson[];
  private readonly shown = new Set<string>();
  private readonly drive: (readonly [number, Said])[] = [...DRIVE_LINES];
  private lessonFor = 0;
  private sinceBark = BARK_GAP_MS;
  private broke = false;
  private wingTold = false;
  private turn = 0;
  private last: ShipBattleView;

  constructor(
    readonly battle: 'escape' | 'eden',
    private readonly host: DirectorHost,
    view: ShipBattleView,
  ) {
    this.last = view;
    this.waiting = [...(battle === 'escape' ? ESCAPE : EDEN)];
    if (view.tick > 0) {
      // a battle resumed: what is long past is not told again
      while (this.drive[0] && view.ember.jump.progress * 100 >= this.drive[0][0])
        this.drive.shift();
    } else if (battle === 'escape') {
      this.queue.push(said('escape.free', 'slip_control'), said('escape.mug'));
      this.queue.push(said('escape.turns', 'wren'), said('escape.comes_on'));
    } else this.queue.push(said('bark.jump_in.0', 'wren'));
    this.lesson(view, []);
  }

  /** The lines not yet on screen: whoever takes over says them. */
  unsaid(): Said[] {
    return [...this.queue];
  }

  events(events: readonly BattleEvent[], view: ShipBattleView): void {
    this.last = view;
    this.lesson(view, events);
    if (this.battle === 'escape') this.driveLines(view, events);
    else this.wing(events, view);
    for (const e of events) this.bark(e, view);
  }

  update(dtMs: number): void {
    this.sinceBark += dtMs;
    const { teach } = this.host;
    if (teach.hint) {
      this.lessonFor += dtMs;
      if (this.lessonFor > LESSON_MS) teach.show(null);
    } else this.lesson(this.last, []);
    if (this.queue.length > 0 && (!teach.line || teach.line.bark)) {
      teach.say(this.queue.shift() as Said);
    }
  }

  private lesson(view: ShipBattleView, events: readonly BattleEvent[]): void {
    const { teach } = this.host;
    // a lesson whose moment passes while another is up waits its turn
    for (const l of this.waiting) if (l.when(view, events)) this.shown.add(l.id);
    if (teach.hint) return;
    const i = this.waiting.findIndex((l) => this.shown.has(l.id));
    if (i < 0) return;
    const [l] = this.waiting.splice(i, 1) as [Lesson];
    const prefix = this.battle === 'escape' ? 'escape' : 'eden';
    const shot = view.shots.find((x) => x.side === 'enemy');
    const room = shot ? this.host.roomName(shot.target) : '';
    const hint = l.id === 'start' && this.host.touch ? 'start_touch' : l.id;
    this.lessonFor = 0;
    teach.show({
      textKey: `ui.opening.${prefix}.hint.${hint}`,
      vars: { room },
      ...(l.target ? { target: l.target } : {}),
      until: (deed) => l.done(deed, this.last),
    });
    if (l.who) this.queue.push(said(`${prefix}.radio.${l.id}`, l.who, { room }));
  }

  private driveLines(view: ShipBattleView, events: readonly BattleEvent[]): void {
    const at = view.ember.jump.progress * 100;
    const next = this.drive[0];
    if (next && at >= next[0]) {
      this.drive.shift();
      this.queue.push(next[1]);
    }
    if (events.some((e) => e.type === 'ended' && e.result === 'escaped')) {
      this.queue.length = 0;
      this.host.teach.show(null);
      this.host.teach.say(
        view.ember.jump.progress >= 1
          ? said('drive.100', 'okafor')
          : said('escape.caught', 'moreau'),
      );
    }
  }

  private wing(events: readonly BattleEvent[], view: ShipBattleView): void {
    if (!this.wingTold && events.some((e) => e.type === 'wing_launched')) {
      this.wingTold = true;
      this.queue.push(said('eden.wing.0'), said('eden.wing.1'), said('eden.wing.2'));
      this.queue.push(said('eden.wing.away', 'hale'));
    }
    const fired = events.some((e) => e.type === 'shot_fired' && e.kind === 'dawnbreaker');
    const half = view.enemy.hull * 2 <= view.enemy.hullMax;
    if (!this.broke && view.ember.wing.launched && (fired || half || view.tick >= 1800)) {
      this.broke = true;
      this.queue.push(...BREAK_BEATS);
      this.host.slow(BREAK_SPEED);
    }
  }

  private say(key: string, who: Who, variants: number, vars?: Said['vars']): void {
    if (this.sinceBark < BARK_GAP_MS || this.queue.length > 0 || this.host.teach.line) return;
    this.sinceBark = 0;
    const n = this.turn++ % variants;
    this.host.teach.say({ ...said(`bark.${key}.${n}`, who, vars), bark: true });
  }

  /** One of the script's barks for what just happened; Hale speaks only at Steadfast. */
  private bark(e: BattleEvent, view: ShipBattleView): void {
    const hale = this.battle === 'escape';
    const pick = this.turn % 3;
    const enemyRoom = (i: string | number): string =>
      t(`shipbattle.enemy_room.${view.enemy.rooms[Number(i)]?.kind ?? 'core'}`);
    if (e.type === 'shot_hit' && e.side === 'ember') {
      const vars = { target: enemyRoom(e.target) };
      if (hale) this.say('hit_hale', 'hale', 2, vars);
      else this.say('hit_okafor', 'okafor', 2, vars);
    } else if (e.type === 'shot_hit') {
      const vars = { room: this.host.roomName(e.target) };
      if (pick === 0) this.say('hull_wren', 'wren', 2, vars);
      else if (pick === 1) this.say('hull_moreau', 'moreau', 1, vars);
      else this.say('hull_okafor', 'okafor', 2, vars);
    } else if (e.type === 'shot_stopped' && e.by === 'flak') {
      if (pick === 0) this.say('flak_moreau', 'moreau', 1);
      else this.say('flak_wren', 'wren', 2);
    } else if (e.type === 'hazard_started' && e.hazard !== 'boarders') {
      const vars = { room: this.host.roomName(e.roomId) };
      if (e.hazard === 'fire') this.say('fire_moreau', 'moreau', 1, vars);
      else this.say('breach_wren', 'wren', 1, vars);
    } else if (e.type === 'hazard_ended' && e.hazard === 'fire') {
      this.say('out_wren', 'wren', 1, { room: this.host.roomName(e.roomId) });
    } else if (e.type === 'crew_down') {
      this.say('down_takeda', 'takeda', 1, { name: this.host.personName(e.personId) });
    } else if (e.type === 'room_wrecked') {
      this.say('wrecked_wren', 'wren', 1, { room: this.host.roomName(e.roomId) });
    } else if (e.type === 'enemy_room_wrecked') {
      this.say('hit_wren', 'wren', 1, { target: enemyRoom(e.room) });
    } else if (e.type === 'shot_fired' && e.side === 'ember' && e.kind === 'dawnbreaker') {
      this.say('fired_moreau', 'moreau', 1);
    }
  }
}

/** Battle one's ending, by how it went: one line over the jump. */
export function escapeEnding(sunk: boolean, hull: number, startHull: number): Said {
  if (sunk) return said('escape.end.sunk', 'hale');
  return hull >= startHull - 2
    ? said('escape.end.scratched', 'moreau')
    : said('escape.end.hurt', 'moreau');
}
