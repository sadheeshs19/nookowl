// The plain rules behind ads, without any app or Google code, so they can be tested
// on their own (npm test).

// Keep after-call ads rare: only after real conversations, at most every 15 minutes,
// and never right after someone watched an ad for minutes.
const AFTER_CALL_MIN_SECONDS = 120;
// Start loading the after-call ad this far into a call, so it's ready when the call ends.
const AFTER_CALL_PRELOAD_SECONDS = 60;
const AD_GAP_MS = 15 * 60 * 1000;

// Google drops a loaded ad after about an hour. Replace it a little earlier.
const AD_MAX_AGE_MS = 55 * 60 * 1000;

/** If an ad hasn't opened this long after asking to show it, it isn't going to. */
export const SHOW_TIMEOUT_MS = 5000;

export function afterCallAdAllowed(talkedSeconds: number, msSinceLastAd: number): boolean {
  return talkedSeconds >= AFTER_CALL_MIN_SECONDS && msSinceLastAd >= AD_GAP_MS;
}

export function afterCallPreloadAllowed(talkedSeconds: number, msSinceLastAd: number): boolean {
  return talkedSeconds >= AFTER_CALL_PRELOAD_SECONDS && msSinceLastAd >= AD_GAP_MS;
}

export function adIsStale(loadedAt: number | null, now: number): boolean {
  return loadedAt != null && now - loadedAt >= AD_MAX_AGE_MS;
}

/**
 * True only where consent is required and hasn't been given or refused yet. When Google
 * can't tell (offline, or no consent message set up in AdMob), ads carry on.
 */
export function consentBlocksAds(info: { status: string; canRequestAds: boolean } | null): boolean {
  return !!info && info.status === 'REQUIRED' && !info.canRequestAds;
}
