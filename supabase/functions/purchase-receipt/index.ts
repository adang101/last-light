// Edge function `purchase-receipt`: a payment provider's receipt. Verified, it is recorded once (a unique key); the
// Cryo-stock reaches the colony at its next sync. With no verifier it refuses everything.
import { handleReceipt } from '../_shared/colony.js';
import { serveStore } from '../_shared/storeHttp.ts';
import { purchaseVerifier } from '../_shared/verifier.ts';

serveStore('purchase-receipt', purchaseVerifier, handleReceipt);
