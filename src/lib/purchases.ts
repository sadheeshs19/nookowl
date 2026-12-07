import { Linking, NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';
import { track } from './analytics';
import { supabase } from './supabase';

/** RevenueCat public SDK keys (Project settings > API keys). Safe to ship in the app. */
const API_KEY = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;

/**
 * Whether subscriptions can work in this build: the native module is there (builds made
 * before Nooks Plus don't have it) and a RevenueCat key is set.
 */
export const PURCHASES_AVAILABLE =
  (NativeModules.RNPurchases != null || TurboModuleRegistry.get('RNPurchases') != null) && !!API_KEY;

let configuredFor: string | null = null;

/** Connects RevenueCat to this login, so purchases follow the account, not the phone. */
export async function setupPurchases(userId: string | null) {
  if (!PURCHASES_AVAILABLE) return;
  if (!userId) {
    if (configuredFor) {
      await Purchases.logOut().catch(() => {});
      configuredFor = null;
    }
    return;
  }
  if (configuredFor === userId) return;
  if (configuredFor === null && !(await Purchases.isConfigured())) {
    Purchases.configure({ apiKey: API_KEY!, appUserID: userId });
  } else {
    await Purchases.logIn(userId);
  }
  configuredFor = userId;
}

export type PlusPlan = {
  pkg: PurchasesPackage;
  kind: 'monthly' | 'yearly';
  price: string;
  perMonth: string | null;
  /** Free days before the first charge, if this person can still get the free trial. */
  trialDays: number | null;
};

/** The Nooks Plus plans for sale, with prices in the person's own currency. */
export async function getPlusPlans(): Promise<PlusPlan[]> {
  if (!PURCHASES_AVAILABLE) return [];
  const offerings = await Purchases.getOfferings();
  const current = offerings.current;
  if (!current) return [];
  const pkgs = [
    current.annual ? { pkg: current.annual, kind: 'yearly' as const } : null,
    current.monthly ? { pkg: current.monthly, kind: 'monthly' as const } : null,
  ].filter((x) => x !== null);
  const eligible = await trialEligibility(pkgs.map((x) => x.pkg));
  return pkgs.map(({ pkg, kind }) => ({
    pkg,
    kind,
    price: pkg.product.priceString,
    perMonth: kind === 'yearly' ? (pkg.product.pricePerMonthString ?? null) : null,
    trialDays: eligible.has(pkg.product.identifier) ? freeTrialDays(pkg) : null,
  }));
}

const UNIT_DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };

/** Length of the product's free trial in days, or null if it has none. */
function freeTrialDays(pkg: PurchasesPackage): number | null {
  const p = pkg.product;
  if (Platform.OS === 'android') {
    // Google Play only offers the free phase to people who can still get it.
    const free = p.defaultOption?.freePhase;
    return free ? free.billingPeriod.value * (UNIT_DAYS[free.billingPeriod.unit] ?? 1) : null;
  }
  const intro = p.introPrice;
  if (!intro || intro.price !== 0) return null;
  return intro.periodNumberOfUnits * intro.cycles * (UNIT_DAYS[intro.periodUnit] ?? 1);
}

/**
 * Which products this person can still get a free trial on. Apple gives one trial per
 * subscription group, so someone who already had one sees the plain price instead.
 */
async function trialEligibility(pkgs: PurchasesPackage[]): Promise<Set<string>> {
  const ids = pkgs.map((p) => p.product.identifier);
  if (Platform.OS === 'android') return new Set(ids);
  try {
    const res = await Purchases.checkTrialOrIntroductoryPriceEligibility(ids);
    return new Set(ids.filter((id) => res[id]?.status === Purchases.INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE));
  } catch {
    // Unknown: show the plain price rather than promise a trial they might not get.
    return new Set();
  }
}

/** Asks our server to check RevenueCat and switch Nooks Plus on (or off). */
export async function syncOwlPlus() {
  const { error } = await supabase.functions.invoke('owl-plus', { method: 'POST' });
  if (error) throw error;
}

/** Buys a plan. Resolves false if the person backed out of the store sheet. */
export async function buyPlan(plan: PlusPlan): Promise<boolean> {
  const trial = !!plan.trialDays;
  track('purchase_started', { plan: plan.kind, trial });
  try {
    await Purchases.purchasePackage(plan.pkg);
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) {
      track('purchase_cancelled', { plan: plan.kind });
      return false;
    }
    track('purchase_failed', { plan: plan.kind });
    throw e;
  }
  // Counted once the store has taken the purchase, even if our server is slow to switch Plus on.
  track(trial ? 'trial_started' : 'subscription_purchased', { plan: plan.kind });
  await syncOwlPlus();
  return true;
}

/** Restores Nooks Plus bought earlier on this store account. */
export async function restorePlus() {
  track('restore_pressed');
  await Purchases.restorePurchases();
  await syncOwlPlus();
  track('restore_done');
}

/** Opens the store's subscription page, where people change or cancel. */
export function manageSubscription() {
  Linking.openURL(
    Platform.OS === 'ios'
      ? 'https://apps.apple.com/account/subscriptions'
      : 'https://play.google.com/store/account/subscriptions?package=com.nooksowl.app',
  ).catch(() => {});
}
