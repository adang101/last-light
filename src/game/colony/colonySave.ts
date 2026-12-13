/** Saving the colony through the Backend: campaign slot 0, under a `colony` field. */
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
export async function loadColony(backend: Backend): Promise<ColonyState | null> {
  try {
    const save = await backend.loadSave(COLONY_SLOT);
    const raw = asRecord(save?.data).colony;
    return typeof raw === 'string' ? deserializeColony(raw) : null;
  } catch (err) {
    console.warn('[colony] could not read the colony save', err);
    return null;
  }
}

/** Write the colony, keeping whatever else the slot holds (the campaign will share it). */
export async function saveColony(backend: Backend, state: ColonyState): Promise<void> {
  const existing = await backend.loadSave(COLONY_SLOT);
  await backend.writeSave(COLONY_SLOT, {
    ...asRecord(existing?.data),
    colony: serializeColony(state),
  });
}
