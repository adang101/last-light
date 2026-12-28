/** Every moment a sound could be hung on is named and sent from here. There is no sound yet. */
export type Cue =
  | 'battle.start'
  | 'battle.pause'
  | 'battle.resume'
  | 'order.ok'
  | 'order.refused'
  | 'select'
  | 'fire.deck'
  | 'fire.missile'
  | 'fire.dawnbreaker'
  | 'fire.enemy'
  | 'warn.incoming'
  | 'stop.flak'
  | 'stop.screen'
  | 'stop.point_defense'
  | 'stop.evasion'
  | 'hit.ember'
  | 'hit.enemy'
  | 'room.wrecked'
  | 'hazard.fire'
  | 'hazard.breach'
  | 'hazard.boarders'
  | 'hazard.ended'
  | 'crew.down'
  | 'crew.up'
  | 'vent'
  | 'wing.launch'
  | 'wing.lost'
  | 'lance.warning'
  | 'enemy.killed'
  | 'enemy.mended'
  | 'end.won'
  | 'end.escaped'
  | 'end.broke_off'
  | 'end.lost'
  | 'end.ambush';

type Listener = (cue: Cue) => void;
const listeners = new Set<Listener>();

export function onCue(fn: Listener): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function cue(name: Cue): void {
  for (const fn of listeners) fn(name);
}
