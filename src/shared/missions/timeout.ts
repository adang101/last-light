import {
  MANUAL_WAIT_MINUTES,
  MISSION_MINUTES,
  TIMEOUT_DURATION_FACTOR,
} from '../../data/missions/balance';
import type { Mission } from '../colony/types';

/**
 * The minute an unattended hand-played mission at contact resolves itself on Cautious: it goes to work once
 * `MANUAL_WAIT_MINUTES` have passed (the step that sees that runs the minute after, hence the +1) and is done
 * 1.5 times the kind's minutes after contact, never sooner than the minute after it started working. Null before contact.
 */
export function timeoutResolveAt(m: Pick<Mission, 'kind' | 'contactAt'>): number | null {
  if (m.contactAt === null) return null;
  return Math.max(
    m.contactAt + MANUAL_WAIT_MINUTES + 1,
    m.contactAt + Math.ceil(MISSION_MINUTES[m.kind] * TIMEOUT_DURATION_FACTOR),
  );
}
