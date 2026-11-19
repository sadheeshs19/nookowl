import { Linking, NativeModules, Platform } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';
import { supabase } from './supabase';

/** RevenueCat public SDK keys (Project settings > API keys). Safe to ship in the app. */
const API_KEY = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;

/**
 * Whether subscriptions can work in this build: the native module is there (builds made
 * before Nooks Plus don't have it) and a RevenueCat key is set.
 */
export const PURCHASES_AVAILABLE = NativeModules.RNPurchases != null && !!API_KEY;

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

export type PlusPlan = { pkg: PurchasesPackage; kind: 'monthly' | 'yearly'; price: string; perMonth: string | null };

/** The Nooks Plus plans for sale, with prices in the person's own currency. */
export async function getPlusPlans(): Promise<PlusPlan[]> {
  if (!PURCHASES_AVAILABLE) return [];
  const offerings = await Purchases.getOfferings();
  const current = offerings.current;
  if (!current) return [];
  const plans: PlusPlan[] = [];
  if (current.annual) {
    const p = current.annual.product;
    plans.push({ pkg: current.annual, kind: 'yearly', price: p.priceString, perMonth: p.pricePerMonthString ?? null });
  }
  if (current.monthly) {
    plans.push({ pkg: current.monthly, kind: 'monthly', price: current.monthly.product.priceString, perMonth: null });
  }
  return plans;
}

/** Asks our server to check RevenueCat and switch Nooks Plus on (or off). */
export async function syncOwlPlus() {
  const { error } = await supabase.functions.invoke('owl-plus', { method: 'POST' });
  if (error) throw error;
}

/** Buys a plan. Resolves false if the person backed out of the store sheet. */
export async function buyPlan(plan: PlusPlan): Promise<boolean> {
  try {
    await Purchases.purchasePackage(plan.pkg);
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return false;
    throw e;
  }
  await syncOwlPlus();
  return true;
}

/** Restores Nooks Plus bought earlier on this store account. */
export async function restorePlus() {
  await Purchases.restorePurchases();
  await syncOwlPlus();
}

/** Opens the store's subscription page, where people change or cancel. */
export function manageSubscription() {
  Linking.openURL(
    Platform.OS === 'ios'
      ? 'https://apps.apple.com/account/subscriptions'
      : 'https://play.google.com/store/account/subscriptions?package=com.nooksowl.app',
  ).catch(() => {});
}
