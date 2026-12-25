/** The words over a room that lights for the person in the hand (M4k, pure). */
import { t } from '../../../i18n';
import type { Rect } from '../layout';
import type { DropPlan } from './assign';

export interface Offer {
  roomId: string;
  rect: Rect;
  /** An incident: they would answer it. */
  respond: boolean;
  plan: DropPlan | null;
  /** A screen that says its own thing (the ship battle). */
  words?: string;
}

export function offerText(o: Offer): string {
  if (o.words !== undefined) return o.words;
  if (o.respond) return t('ui.drop.respond');
  const p = o.plan!;
  if (p.actions.length === 0) return t('ui.drop.here');
  // a swap in a room that makes nothing adds nobody: it only changes who is there
  if (p.gain === null || !p.resource) return t(p.swapId ? 'ui.drop.swap_only' : 'ui.drop.crew');
  const amount = Math.round(p.gain * 10) / 10;
  const what = t(amount < 0 ? 'ui.drop.loss' : 'ui.drop.gain', {
    amount,
    resource: t(`resource.${p.resource}.name`),
  });
  return p.swapId ? t('ui.drop.swap', { what }) : what;
}
