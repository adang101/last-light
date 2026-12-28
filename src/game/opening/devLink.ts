/**
 * Dev only: `/?backend=local&opening=slip|escape|eden|hangar|lances|orbit` begins a new local colony at that step
 * (in the demo's slot). The parameter is taken off the address, so a reload resumes where the player is.
 */
import { OPENING_STEPS } from '../../shared/campaign';
import type { OpeningStep } from '../../shared/colony';

export const OPENING_SLOT = 2;

export function takeOpeningLink(): OpeningStep | null {
  const url = new URL(location.href);
  const to = url.searchParams.get('opening') as OpeningStep | null;
  if (!to || url.searchParams.get('backend') !== 'local' || !OPENING_STEPS.includes(to))
    return null;
  url.searchParams.delete('opening');
  history.replaceState(null, '', url);
  for (const key of Object.keys(localStorage)) {
    if (
      key === `lastlight.save.${OPENING_SLOT}` ||
      key.startsWith('lastlight.opening.') ||
      key === `lastlight.story.${OPENING_SLOT}`
    ) {
      localStorage.removeItem(key);
    }
  }
  return to;
}
