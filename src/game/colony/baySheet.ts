/** Which sheet a tap on a hull bay shows (M4f, pure): in any act, as `hullBayAt` is. */
import type { ColonyState } from '../../shared/colony';
import { shuttleBayModel } from '../eden/shuttleBay';
import type { SheetModel } from '../eden/sheetModel';
import { cryoSheetModel } from './cryoSheet';
import type { HullBayId } from './hullBays';
import { hullBaysOpen } from './hullBays';

export function baySheetModel(
  state: ColonyState,
  id: HullBayId,
  minute: number,
): SheetModel | null {
  if (!hullBaysOpen(state)) return null;
  return id === 'cryo' ? cryoSheetModel(state, minute) : shuttleBayModel(state, minute);
}
