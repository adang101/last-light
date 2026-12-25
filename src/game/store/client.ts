/**
 * The one seam to a payment or ad provider (M4i). The product ships with no implementation: with none set the store's
 * buttons say why they cannot be used. A provider only starts a purchase or an ad; what was granted is the server's
 * word, and the Cryo-stock itself reaches the colony through the next sync.
 */
import type { CryoPack } from '../../data/store';

/** The server's answer to a finished purchase or ad view, or that there is none yet. */
export type StoreResult =
  | { status: 'granted' }
  /** Paid or watched, with the server's grant still to come. */
  | { status: 'pending' }
  | { status: 'failed'; error: string };

export interface StoreClient {
  /** Packs the provider sells while none are configured in the game's data. Only the dev fake has any. */
  readonly demoPacks?: readonly CryoPack[];
  buy(slot: number, packId: string): Promise<StoreResult>;
  /** `timer`: what the reward was chosen for; absent: Cryo-stock. */
  watchAd(slot: number, timer?: string): Promise<StoreResult>;
}

let current: StoreClient | null = null;

export const storeClient = (): StoreClient | null => current;
export function setStoreClient(client: StoreClient | null): void {
  current = client;
}
