import AsyncStorage from '@react-native-async-storage/async-storage';
import Purchases, { type PurchasesStoreProduct } from 'react-native-purchases';
import { track } from './analytics';
import { PURCHASES_AVAILABLE } from './purchases';
import { supabase } from './supabase';

// ---------------------------------------------------------------- the catalogue
export type GiftId =
  | 'gold_star'
  | 'thank_you_card'
  | 'library_bookmark'
  | 'good_listener'
  | 'storyteller'
  | 'best_speaker'
  | 'class_monitor'
  | 'first_prize'
  | 'golden_owl';

export type GiftTier = 'free' | 'keepsake' | 'silver' | 'rare' | 'legendary';

export type Gift = {
  id: GiftId;
  /** Short name for tiles. */
  name: string;
  /** Full name for sentences ("sent you a First Prize medal"). */
  fullName: string;
  /** The App Store product, for paid gifts. */
  product: string | null;
  /** Price shown until the store's own price (in the person's currency) loads. */
  fallbackPrice: string | null;
  tier: GiftTier;
  blurb: string;
};

export const GIFTS: Gift[] = [
  { id: 'gold_star', name: 'Gold Star', fullName: 'Gold Star sticker', product: null, fallbackPrice: null, tier: 'free', blurb: 'A quick thank-you after a good talk.' },
  { id: 'thank_you_card', name: 'Thank-You Card', fullName: 'Thank-You Card', product: null, fallbackPrice: null, tier: 'free', blurb: 'A little card to say thanks.' },
  { id: 'library_bookmark', name: 'Bookmark', fullName: 'Library Bookmark', product: 'gift_library_bookmark', fallbackPrice: '$0.99', tier: 'keepsake', blurb: 'Leather, with a gold owl and tassel.' },
  { id: 'good_listener', name: 'Good Listener', fullName: 'Good Listener badge', product: 'gift_good_listener', fallbackPrice: '$1.99', tier: 'keepsake', blurb: 'An enamel pin for someone who really listens.' },
  { id: 'storyteller', name: 'Storyteller', fullName: 'Storyteller badge', product: 'gift_storyteller', fallbackPrice: '$1.99', tier: 'keepsake', blurb: 'An enamel pin for a great story.' },
  { id: 'best_speaker', name: 'Best Speaker', fullName: 'Best Speaker ribbon', product: 'gift_best_speaker', fallbackPrice: '$2.99', tier: 'keepsake', blurb: 'A rosette for someone worth hearing.' },
  { id: 'class_monitor', name: 'Class Monitor', fullName: 'Class Monitor medal', product: 'gift_class_monitor', fallbackPrice: '$4.99', tier: 'silver', blurb: 'A silver medal with a sapphire shield.' },
  { id: 'first_prize', name: 'First Prize', fullName: 'First Prize medal', product: 'gift_first_prize', fallbackPrice: '$9.99', tier: 'rare', blurb: 'Gold, with a laurel wreath. Rare.' },
  { id: 'golden_owl', name: 'Golden Owl', fullName: 'Golden Owl trophy', product: 'gift_golden_owl', fallbackPrice: '$19.99', tier: 'legendary', blurb: 'The best there is. Legendary.' },
];

export const GIFT_BY_ID = Object.fromEntries(GIFTS.map((g) => [g.id, g])) as Record<GiftId, Gift>;
export const FREE_GIFTS = GIFTS.filter((g) => g.tier === 'free');
export const PAID_GIFTS = GIFTS.filter((g) => g.tier !== 'free');

export type GiftLine = 'thanks' | 'great_talk' | 'good_night' | 'well_said' | 'keep_going' | 'made_my_day';
export const GIFT_LINES: { id: GiftLine; text: string }[] = [
  { id: 'thanks', text: 'Thanks for the talk' },
  { id: 'great_talk', text: 'That was a great talk' },
  { id: 'well_said', text: 'Well said' },
  { id: 'made_my_day', text: 'You made my day' },
  { id: 'keep_going', text: 'Keep going' },
  { id: 'good_night', text: 'Good night' },
];
export const LINE_TEXT = Object.fromEntries(GIFT_LINES.map((l) => [l.id, l.text])) as Record<GiftLine, string>;

// ---------------------------------------------------------------- titles
export type TitleId = 'new_owl' | 'regular' | 'chatterbox' | 'night_owl' | 'topic_starter' | 'welcomer' | 'kind_voice' | 'wise_owl';
export const TITLES: { id: TitleId; name: string; how: string }[] = [
  { id: 'new_owl', name: 'New Owl', how: 'Joined in the last 30 days' },
  { id: 'regular', name: 'Regular', how: 'Talked on 7 days in a row' },
  { id: 'chatterbox', name: 'Chatterbox', how: 'Had 50 calls' },
  { id: 'night_owl', name: 'Night Owl', how: 'Had 20 calls after 10 pm' },
  { id: 'topic_starter', name: 'Topic Starter', how: '10 of your topics got a comment' },
  { id: 'welcomer', name: 'Welcomer', how: '3 friends joined from your invite' },
  { id: 'kind_voice', name: 'Kind Voice', how: 'Got 5 stars after 30 calls' },
  { id: 'wise_owl', name: 'Wise Owl', how: '200 calls with a rating of 4.8 or more' },
];
export const TITLE_BY_ID = Object.fromEntries(TITLES.map((t) => [t.id, t])) as Record<TitleId, (typeof TITLES)[number]>;

// ---------------------------------------------------------------- server
function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

function timeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export type ShelfItem = { gift: GiftId; count: number; last_at: string };
export type ReceivedGift = {
  id: string;
  gift: GiftId;
  line: GiftLine | null;
  created_at: string;
  seen_at: string | null;
  sender_id: string;
  sender_name: string;
  sender_avatar: string | null;
};
export type EarnedTitle = { title: TitleId; earned_at: string; shown: boolean };
export type GiftSettings = { who_can_send: 'everyone' | 'talked' | 'no_one'; shelf_hidden: boolean; hidden_gifts: GiftId[]; shown_title: TitleId | null };

const ORDER = Object.fromEntries(GIFTS.map((g, i) => [g.id, i]));

/** Someone's gift shelf, most precious first. Empty if gifts aren't set up on the server yet. */
export async function getGiftShelf(userId: string): Promise<ShelfItem[]> {
  const { data, error } = await supabase.rpc('get_gift_shelf', { target: userId });
  if (error) return [];
  return ((data ?? []) as ShelfItem[])
    .filter((r) => r.gift in GIFT_BY_ID)
    .map((r) => ({ ...r, count: Number(r.count) }))
    .sort((a, b) => ORDER[b.gift] - ORDER[a.gift]);
}

export async function getTitles(userId: string): Promise<EarnedTitle[]> {
  const { data, error } = await supabase.rpc('get_titles', { target: userId });
  if (error) return [];
  return ((data ?? []) as EarnedTitle[]).filter((t) => t.title in TITLE_BY_ID);
}

/** Works out any titles I've newly earned. Returns the new ones. */
export async function checkMyTitles(): Promise<TitleId[]> {
  const { data, error } = await supabase.rpc('check_my_titles', { tz: timeZone() });
  if (error) return [];
  const fresh = ((data ?? []) as { title: TitleId }[]).map((r) => r.title).filter((t) => t in TITLE_BY_ID);
  fresh.forEach((t) => track('title_earned', { title: t }));
  return fresh;
}

export async function setShownTitle(title: TitleId | null) {
  check(await supabase.rpc('set_shown_title', { title }));
}

export async function getFreeGiftsLeft(): Promise<number> {
  const { data, error } = await supabase.rpc('free_gifts_left', { tz: timeZone() });
  if (error) return 0;
  return Number(data ?? 0);
}

/** Null when I can send this person a gift, or the reason I can't. */
export async function canSendGift(to: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('can_send_gift', { receiver: to });
  if (error) return 'Gifts aren’t ready yet. Try again later.';
  return (data as string | null) ?? null;
}

export async function sendFreeGift(to: string, gift: GiftId, line: GiftLine | null) {
  check(await supabase.rpc('send_free_gift', { receiver: to, gift, line, tz: timeZone() }));
  track('gift_sent', { gift, paid: false });
}

export async function getReceivedGifts(): Promise<ReceivedGift[]> {
  const { data, error } = await supabase.rpc('my_received_gifts');
  if (error) return [];
  return ((data ?? []) as ReceivedGift[]).filter((g) => g.gift in GIFT_BY_ID);
}

export async function markGiftsSeen() {
  await supabase.rpc('mark_gifts_seen');
}

export async function getGiftSettings(): Promise<GiftSettings> {
  const { data, error } = await supabase.rpc('my_gift_settings');
  const row = !error ? ((data ?? []) as GiftSettings[])[0] : undefined;
  return row ?? { who_can_send: 'everyone', shelf_hidden: false, hidden_gifts: [], shown_title: null };
}

export async function saveGiftSettings(s: Pick<GiftSettings, 'who_can_send' | 'shelf_hidden' | 'hidden_gifts'>) {
  check(await supabase.rpc('save_gift_settings', { who_can_send: s.who_can_send, shelf_hidden: s.shelf_hidden, hidden_gifts: s.hidden_gifts }));
}

// ---------------------------------------------------------------- buying
/** Store products for the paid gifts, with prices in the person's own currency. */
export async function getGiftProducts(): Promise<Record<string, PurchasesStoreProduct>> {
  if (!PURCHASES_AVAILABLE) return {};
  try {
    const ids = PAID_GIFTS.map((g) => g.product!);
    const products = await Purchases.getProducts(ids, Purchases.PRODUCT_CATEGORY.NON_SUBSCRIPTION);
    return Object.fromEntries(products.map((p) => [p.identifier, p]));
  } catch {
    return {};
  }
}

type Pending = { to: string; gift: GiftId; line: GiftLine | null; transactionId: string };
const PENDING_KEY = 'gifts.pending.v1';

async function recordPaidGift(p: Pending) {
  const { error } = await supabase.functions.invoke('send-gift', { body: p });
  if (error) throw error;
}

async function savePending(list: Pending[]) {
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(list)).catch(() => {});
}

/**
 * Delivers gifts that were paid for but not yet recorded (the network dropped, or the store was
 * slow to confirm). Safe to call often: the server records each purchase once.
 */
export async function deliverPendingGifts() {
  const raw = await AsyncStorage.getItem(PENDING_KEY).catch(() => null);
  const list: Pending[] = raw ? JSON.parse(raw) : [];
  if (!list.length) return;
  const left: Pending[] = [];
  for (const p of list) {
    try {
      await recordPaidGift(p);
    } catch {
      left.push(p);
    }
  }
  await savePending(left);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Buys a paid gift and sends it. Resolves 'sent', 'cancelled' (they backed out of the store sheet)
 * or 'pending' (paid, and it will arrive as soon as the server confirms the purchase).
 */
export async function buyGift(
  product: PurchasesStoreProduct,
  to: string,
  gift: GiftId,
  line: GiftLine | null,
): Promise<'sent' | 'cancelled' | 'pending'> {
  let transactionId: string | undefined;
  try {
    const result = await Purchases.purchaseStoreProduct(product);
    transactionId = result.transaction?.transactionIdentifier;
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) {
      track('gift_purchase_cancelled', { gift });
      return 'cancelled';
    }
    track('gift_purchase_failed', { gift });
    throw e;
  }
  track('gift_sent', { gift, paid: true });
  if (!transactionId) return 'pending';
  const p: Pending = { to, gift, line, transactionId };
  // The store can take a moment to tell RevenueCat; try a few times before leaving it for later.
  for (const delay of [0, 1500, 4000]) {
    if (delay) await wait(delay);
    try {
      await recordPaidGift(p);
      return 'sent';
    } catch {
      // try again
    }
  }
  const raw = await AsyncStorage.getItem(PENDING_KEY).catch(() => null);
  await savePending([...(raw ? (JSON.parse(raw) as Pending[]) : []), p]);
  return 'pending';
}
