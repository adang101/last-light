/** Small pure helpers for the salvage effects and the Lab overlay map (M4a review fixes). */
import type { ColonyEvent } from '../../shared/colony';

/** What a batch of events should show: one chip pulse, and one pickup per hex (an offline catch-up can hold dozens). */
export function salvageFxBatch(events: readonly ColonyEvent[]): {
  pulse: boolean;
  hexes: string[];
} {
  const hexes = new Set<string>();
  let pulse = false;
  for (const e of events) {
    if (e.type !== 'salvage_found') continue;
    pulse = true;
    if (e.hex) hexes.add(e.hex);
  }
  return { pulse, hexes: [...hexes] };
}

/** Drop entries whose game object was destroyed (a scene shutdown destroys the display list, not the map). */
export function dropDeadFx<T extends { scene?: unknown }>(map: Map<string, T>): void {
  for (const [id, img] of map) if (!img.scene) map.delete(id);
}
