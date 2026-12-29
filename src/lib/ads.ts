import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { Platform, TurboModuleRegistry } from 'react-native';
import type * as GoogleAds from 'react-native-google-mobile-ads';
import { afterCallAdAllowed, afterCallPreloadAllowed, consentBlocksAds, SHOW_TIMEOUT_MS } from './adRules';

/**
 * Whether this build of the app includes Google's ads native code. A development build
 * made before ads were added (or without them) doesn't, and importing the library there
 * crashes on start. So the library is only loaded when it's really there; otherwise ads
 * are quietly off and everything else works.
 */
export const ADS_AVAILABLE = TurboModuleRegistry.get('RNGoogleMobileAdsModule') != null;

const ads: typeof GoogleAds | null = ADS_AVAILABLE
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react-native-google-mobile-ads')
  : null;

type RewardedAd = ReturnType<typeof GoogleAds.useRewardedAd>;
type InterstitialAd = ReturnType<typeof GoogleAds.useInterstitialAd>;

/** Stand-in when ads aren't in this build: never loads, so callers show "no ad available". */
const NO_AD = {
  status: 'error',
  earnedReward: false,
  load: () => {},
  show: () => {},
  retry: () => {},
  destroy: () => {},
} as unknown as RewardedAd & InterstitialAd;

/** Google's rewarded-ad hook, or a stand-in that never loads when ads aren't in this build. */
export const useRewardedAd: typeof GoogleAds.useRewardedAd = ads
  ? ads.useRewardedAd
  : ((() => NO_AD) as unknown as typeof GoogleAds.useRewardedAd);

/** Google's interstitial-ad hook, or a stand-in that never loads when ads aren't in this build. */
export const useInterstitialAd: typeof GoogleAds.useInterstitialAd = ads
  ? ads.useInterstitialAd
  : ((() => NO_AD) as unknown as typeof GoogleAds.useInterstitialAd);

/**
 * Rewarded ad unit for "watch an ad, get call minutes".
 * Until you add your own AdMob IDs to .env, Google's test ads are used
 * (always safe to tap; they never earn or cost anything).
 */
// Nooks Owl's AdMob ad units (not secret). Environment variables can override them.
const UNITS = {
  rewarded: {
    android: 'ca-app-pub-8952413727551348/8458574866',
    ios: 'ca-app-pub-8952413727551348/1592290320',
  },
  interstitial: {
    android: 'ca-app-pub-8952413727551348/9580084844',
    ios: 'ca-app-pub-8952413727551348/1209146943',
  },
};

export function rewardedAdUnitId(): string {
  const own =
    Platform.OS === 'ios'
      ? process.env.EXPO_PUBLIC_ADMOB_REWARDED_IOS || UNITS.rewarded.ios
      : process.env.EXPO_PUBLIC_ADMOB_REWARDED_ANDROID || UNITS.rewarded.android;
  if (__DEV__ || !own) return ads?.TestIds.REWARDED ?? '';
  return own;
}

/**
 * Whether ads may be requested yet.
 * - pending: still asking for consent / starting Google's ads code
 * - ready: ads can be loaded
 * - blocked: the law here needs an answer to the consent message first, or this build has no ads
 */
export type AdsState = 'pending' | 'ready' | 'blocked';
let adsState: AdsState = ads ? 'pending' : 'blocked';
const adsStateListeners = new Set<() => void>();

function setAdsState(next: AdsState) {
  if (adsState === next) return;
  adsState = next;
  adsStateListeners.forEach((l) => l());
}

function subscribeAdsState(listener: () => void) {
  adsStateListeners.add(listener);
  return () => {
    adsStateListeners.delete(listener);
  };
}

/** Load ads only once this is 'ready', so no request goes out before consent is settled. */
export function useAdsState(): AdsState {
  return useSyncExternalStore(subscribeAdsState, () => adsState, () => adsState);
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function startAdsIfAllowed() {
  if (!ads) return;
  const info = await ads.AdsConsent.getConsentInfo().catch(() => null);
  if (consentBlocksAds(info)) {
    setAdsState('blocked');
    return;
  }
  // Starting can be slow on a bad connection; ads still load if it hasn't finished.
  await Promise.race([
    ads
      .default()
      .initialize()
      .catch(() => {}),
    wait(10000),
  ]);
  setAdsState('ready');
}

let preparing: Promise<void> | null = null;

/**
 * Asks for ad consent where the law needs it (Google's message in the EU/UK, and the
 * iPhone "Allow tracking?" prompt when it's set up in AdMob), then starts ads.
 * Ads still work when people say no; they're just not personalised.
 * Safe to call again, for example when the first try was offline.
 */
export function prepareAds(): Promise<void> {
  if (!ads) return Promise.resolve();
  const { AdsConsent } = ads;
  preparing ??= (async () => {
    // Fails when no consent message is configured, offline, etc. Then carry on.
    const consent = AdsConsent.gatherConsent().then(
      () => {},
      () => {},
    );
    // Don't let a slow consent check keep ads off for the whole visit.
    await Promise.race([consent, wait(20000)]);
    await startAdsIfAllowed();
    if (adsState === 'blocked') {
      // The message may still be on screen: start ads once it's answered.
      await consent;
      await startAdsIfAllowed();
    }
  })().finally(() => {
    preparing = null;
  });
  return preparing;
}

/**
 * The ads library ignores a show that never starts (no error, no event), which would leave
 * the screen waiting forever. Call the returned function together with `show()`: if the ad
 * hasn't opened shortly after, `onStuck` runs.
 */
export function useShowWatchdog(status: string, onStuck: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stuck = useRef(onStuck);
  useEffect(() => {
    stuck.current = onStuck;
  });
  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  // Opened, closed or failed: the ad answered.
  useEffect(() => {
    if (status !== 'loaded') clear();
  }, [status, clear]);
  useEffect(() => clear, [clear]);
  return useCallback(() => {
    clear();
    timer.current = setTimeout(() => {
      timer.current = null;
      stuck.current();
    }, SHOW_TIMEOUT_MS);
  }, [clear]);
}

/** Lets people change their ad choices later (shown in Profile). */
export async function showAdPrivacyOptions(): Promise<boolean> {
  if (!ads) return false;
  try {
    await ads.AdsConsent.showPrivacyOptionsForm();
    prepareAds();
    return true;
  } catch {
    return false;
  }
}

/** Full-screen ad shown after some calls. Test ads until your own IDs are set. */
export function interstitialAdUnitId(): string {
  const own =
    Platform.OS === 'ios'
      ? process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS || UNITS.interstitial.ios
      : process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID || UNITS.interstitial.android;
  if (__DEV__ || !own) return ads?.TestIds.INTERSTITIAL ?? '';
  return own;
}

let lastFullScreenAdAt = 0;

export function markFullScreenAdShown() {
  lastFullScreenAdAt = Date.now();
}

export function shouldShowAfterCallAd(talkedSeconds: number): boolean {
  return afterCallAdAllowed(talkedSeconds, Date.now() - lastFullScreenAdAt);
}

/** Whether to start loading the after-call ad now, while the call is still going. */
export function shouldPreloadAfterCallAd(talkedSeconds: number): boolean {
  return afterCallPreloadAllowed(talkedSeconds, Date.now() - lastFullScreenAdAt);
}
