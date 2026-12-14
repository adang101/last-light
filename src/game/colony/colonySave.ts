/** Saving the colony through the Backend: campaign slot `slot` (0 by default), under a `colony` field. */
import type { Backend } from '../../services/backend';
import { deserializeColony, serializeColony } from '../../shared/colony';
import type { ColonyState } from '../../shared/colony';

export const COLONY_SLOT = 0;

function asRecord(data: unknown): Record<string, unknown> {
  return data && typeof data === 'object' && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : {};
}

/** The saved colony, or null when there is none or it cannot be read. */
export async function loadColony(
  backend: Backend,
  slot = COLONY_SLOT,
): Promise<ColonyState | null> {
  try {
    const save = await backend.loadSave(slot);
    const raw = asRecord(save?.data).colony;
    return typeof raw === 'string' ? deserializeColony(raw) : null;
  } catch (err) {
    console.warn('[colony] could not read the colony save', err);
    return null;
  }
}

/** Write the colony, keeping whatever else the slot holds (the campaign will share it). */
export async function saveColony(
  backend: Backend,
  state: ColonyState,
  slot = COLONY_SLOT,
): Promise<void> {
  const existing = await backend.loadSave(slot);
  await backend.writeSave(slot, {
    ...asRecord(existing?.data),
    colony: serializeColony(state),
  });
}
