import { Platform, TurboModuleRegistry } from 'react-native';
import type * as GoogleAds from 'react-native-google-mobile-ads';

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
 * Asks for ad consent where the law needs it (Google's message in the EU/UK, and the
 * iPhone "Allow tracking?" prompt when it's set up in AdMob), then starts ads.
 * Ads still work without consent; they're just not personalised.
 */
export async function prepareAds() {
  if (!ads) return;
  try {
    await ads.AdsConsent.gatherConsent();
  } catch {
    // No consent message configured, offline, etc. Carry on.
  }
  await ads
    .default()
    .initialize()
    .catch(() => {});
}

/** Lets people change their ad choices later (shown in Profile). */
export async function showAdPrivacyOptions(): Promise<boolean> {
  if (!ads) return false;
  try {
    await ads.AdsConsent.showPrivacyOptionsForm();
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

// Keep after-call ads rare: only after real conversations, at most every 15 minutes,
// and never right after someone watched an ad for minutes.
const AFTER_CALL_MIN_SECONDS = 120;
const AD_GAP_MS = 15 * 60 * 1000;
let lastFullScreenAdAt = 0;

export function markFullScreenAdShown() {
  lastFullScreenAdAt = Date.now();
}

// Start loading the after-call ad this far into a call, so it's ready when the call ends.
const AFTER_CALL_PRELOAD_SECONDS = 60;

export function shouldShowAfterCallAd(talkedSeconds: number): boolean {
  return talkedSeconds >= AFTER_CALL_MIN_SECONDS && Date.now() - lastFullScreenAdAt >= AD_GAP_MS;
}

/** Whether to start loading the after-call ad now, while the call is still going. */
export function shouldPreloadAfterCallAd(talkedSeconds: number): boolean {
  return talkedSeconds >= AFTER_CALL_PRELOAD_SECONDS && Date.now() - lastFullScreenAdAt >= AD_GAP_MS;
}
