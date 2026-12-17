/**
 * Losing the night (M3e review): when the Landfall Base's contest is lost during Hold the Landfall, the night resets
 * and the base stands. It is never the normal settlement loss (nobody is sent home and no land is razed).
 */
import { getImprovementDef } from '../../data/eden/improvements';
import type { Colonist, ColonyEvent, ColonyState, ImprovementId } from '../colony/types';
import { edenIndex } from '../eden/rules';

export function failHold(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const h = s.campaign.hold;
  if (!h) return;
  const index = edenIndex(s.eden);
  for (const [id, v] of Object.entries(s.campaign.attacks)) {
    if (!v.startsWith('hold')) continue;
    delete s.campaign.attacks[id];
    const hex = v.split('|')[1];
    const at = hex === undefined ? undefined : index.get(hex);
    if (at) delete at.contested;
  }
  if (h.hex) {
    const at = index.get(h.hex);
    if (at) delete at.contested;
  }
  // The waves still in the air are called off, and their defenders are free again.
  for (const a of s.aegis.attacks) {
    if (!a.story?.startsWith('hold')) continue;
    for (const id of a.soldierIds) {
      const rec = s.colonists.find((c) => c.id === id)?.soldier;
      if (rec && rec.missionId === a.id) rec.missionId = null;
    }
  }
  s.aegis.attacks = s.aegis.attacks.filter((a) => !a.story?.startsWith('hold'));
  s.campaign.hold = {
    status: 'ready',
    hex: '',
    elapsed: 0,
    waves: 0,
    sacrifice: null,
    bonus: 0,
    attempts: h.attempts + 1,
  };
  events.push({ type: 'story', minute: now, what: 'hold_failed', n: h.attempts + 1 });
}

/** A kill zone razes something worth the loss: a production improvement or a Turret Nest (never a Road or a Wall). */
export const killableImprovement = (id: string): boolean =>
  id === 'turret_nest' || getImprovementDef(id as ImprovementId).yields !== undefined;

/** The rearguard is a soldier already stationed at the Landfall Base: active, at their post, not away and not wounded. */
export function canHoldRearguard(s: ColonyState, c: Colonist | undefined, now: number): boolean {
  const base = s.eden.settlements[0];
  const rec = c?.soldier;
  return (
    rec?.active === true &&
    base !== undefined &&
    rec.stationedAt === base.id &&
    (rec.arrivesAt ?? 0) <= now &&
    rec.missionId === null &&
    (rec.woundedUntil ?? 0) <= now &&
    (c?.injuredUntil ?? 0) <= now
  );
}
