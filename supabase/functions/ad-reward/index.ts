// Edge function `ad-reward`: an ad provider's server-side reward callback. A verified view is recorded once and
// takes one of the day's five places (unique keys); the reward reaches the colony at its next sync. With no
// verifier it refuses everything.
import { handleAdView } from '../_shared/colony.js';
import { serveStore } from '../_shared/storeHttp.ts';
import { adVerifier } from '../_shared/verifier.ts';

serveStore('ad-reward', adVerifier, (env, request) => handleAdView(env, request, Date.now()));
