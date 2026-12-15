// Product analytics with PostHog: which screens people reach, where they stop during sign-up,
// how calls go and what happens on the Nooks Plus screen. Same setup as Already and Joanna,
// each app with its own PostHog project.
//
// Privacy rules for this file and every call to it:
// - Never send names, nicknames, emails, birth years, bios, topics, messages, notes or anything typed.
//   Only fixed labels (a step, a plan, where a button was) and plain counts or seconds.
// - Never send another person's id. People are identified by their own account id only.
// - Screens are sent as route patterns like /user/[id], never with the real id in them.
// - No session replay: chats and topics show other people's words, and replay only masks text fields.
//
// Everything is a no-op until extra.posthogProjectToken is set in app.json, in development and on web.
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type PostHogType from 'posthog-react-native';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  posthogProjectToken?: string;
  posthogHost?: string;
  posthogInternalUserIds?: unknown;
};
const TOKEN = (extra.posthogProjectToken ?? '').trim();
const HOST = (extra.posthogHost ?? 'https://us.i.posthog.com').trim();
// Account ids of the team's own test accounts: those phones stop sending anything.
const INTERNAL_USER_IDS: string[] = Array.isArray(extra.posthogInternalUserIds)
  ? (extra.posthogInternalUserIds as string[])
  : [];

/** Every event the app sends. Screen views are sent separately. */
export type AnalyticsEvent =
  // Sign-in
  | 'sign_in_started' // { method }
  | 'sign_in_completed' // { method }
  | 'sign_in_failed' // { method }
  | 'email_link_sent'
  // Sign-up (profile setup)
  | 'signup_started'
  | 'signup_privacy_continued'
  | 'signup_details_error' // { reason }
  | 'signup_details_done' // { has_photo }
  | 'signup_completed' // { has_photo, interests }
  // Calls
  | 'call_request_sent'
  | 'call_request_accepted'
  | 'call_request_declined'
  | 'call_started' // a direct call (from a chat or a hoot)
  | 'call_connected' // { role }
  | 'call_ended' // { role, connected, seconds }
  | 'call_unanswered' // { role, outcome: declined | missed }
  | 'call_rated' // { stars }
  // Nooks Plus
  | 'paywall_shown' // { from }
  | 'plan_selected' // { plan }
  | 'purchase_started' // { plan, trial }
  | 'trial_started' // { plan }
  | 'subscription_purchased' // { plan }
  | 'purchase_cancelled' // { plan }
  | 'purchase_failed' // { plan }
  | 'restore_pressed'
  | 'restore_done'
  // Other actions
  | 'topic_posted'
  | 'invite_code_used'
  // Gifts
  | 'gift_sheet_opened' // { from }
  | 'gift_sent' // { gift, paid }
  | 'gift_purchase_cancelled' // { gift }
  | 'gift_purchase_failed' // { gift }
  | 'title_earned'; // { title }

type Props = Record<string, string | number | boolean | null>;

let client: PostHogType | null = null;
let tried = false;

export function getPostHog(): PostHogType | null {
  if (tried) return client;
  tried = true;
  if (!TOKEN || Platform.OS === 'web' || __DEV__) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const PostHog = require('posthog-react-native').default as typeof PostHogType;
    client = new PostHog(TOKEN, {
      host: HOST,
      captureAppLifecycleEvents: true, // Application Installed / Opened / Backgrounded
      personProfiles: 'identified_only',
      enableSessionReplay: false,
    });
  } catch (e) {
    console.warn('[Analytics] PostHog not available:', e);
    client = null;
  }
  return client;
}

export function track(event: AnalyticsEvent, properties?: Props) {
  try {
    getPostHog()?.capture(event, properties);
  } catch {
    // analytics must never break the app
  }
}

/** One screen view, by route pattern (for example /user/[id]). */
export function trackScreen(route: string) {
  try {
    getPostHog()
      ?.screen(route)
      .catch(() => {});
  } catch {
    // ignore
  }
}

let identified: string | null = null;

/** Links this phone's events to the signed-in account (its random id only), or starts fresh on sign-out. */
export function identifyUser(userId: string | null) {
  const ph = getPostHog();
  if (!ph || userId === identified) return;
  try {
    if (userId) {
      if (INTERNAL_USER_IDS.includes(userId)) {
        ph.optOut().catch(() => {});
      } else {
        ph.identify(userId, { platform: Platform.OS });
      }
    } else if (identified) {
      // Signed out: the next person on this phone starts fresh.
      ph.reset();
    }
  } catch {
    // ignore
  }
  identified = userId;
}
