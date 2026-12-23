import type { ImageSourcePropType } from 'react-native';
import Purchases, { type PurchasesStoreProduct } from 'react-native-purchases';
import { PURCHASES_AVAILABLE } from './purchases';
import { supabase } from './supabase';

export type GiftId =
  | 'gold_star' | 'bookmark' | 'warm_mug' | 'sleepy_moon' | 'paper_plane' | 'golden_quill'
  | 'class_monitor' | 'best_listener' | 'storyteller' | 'night_owl' | 'first_prize' | 'best_friend';

export type GiftType = {
  id: GiftId;
  name: string;
  /** One line about when to give it. */
  line: string;
  kind: 'sticker' | 'medal';
  /** Hangs from the shelf (things on a ribbon or a clip); the others stand on it. */
  hangs: boolean;
  /** Product id in both stores; null = free. Same list as gift_types in the database. */
  product: string | null;
  image: ImageSourcePropType;
};

/** Every gift, in shop order. Pictures are made by scripts/make-gifts.py. */
export const GIFTS: GiftType[] = [
  { id: 'gold_star', name: 'Gold Star', line: 'For a good chat', kind: 'sticker', hangs: false, product: null, image: require('../../assets/gifts/sticker_star.png') },
  { id: 'bookmark', name: 'Bookmark', line: 'Let’s pick up where we left off', kind: 'sticker', hangs: true, product: null, image: require('../../assets/gifts/ribbon_bookmark.png') },
  { id: 'best_listener', name: 'Best Listener', line: 'For someone who really hears you', kind: 'medal', hangs: true, product: 'gift_best_listener', image: require('../../assets/gifts/best_listener.png') },
  { id: 'night_owl', name: 'Night Owl', line: 'For the late-night calls', kind: 'medal', hangs: true, product: 'gift_night_owl', image: require('../../assets/gifts/night_owl.png') },
  { id: 'class_monitor', name: 'Class Monitor', line: 'For the one who keeps order', kind: 'medal', hangs: true, product: 'gift_class_monitor', image: require('../../assets/gifts/class_monitor.png') },
  { id: 'storyteller', name: 'Storyteller', line: 'For stories worth staying up for', kind: 'medal', hangs: true, product: 'gift_storyteller', image: require('../../assets/gifts/storyteller.png') },
  { id: 'warm_mug', name: 'Warm Mug', line: 'You’re good company', kind: 'sticker', hangs: false, product: 'gift_warm_mug', image: require('../../assets/gifts/sticker_mug.png') },
  { id: 'sleepy_moon', name: 'Sleepy Moon', line: 'Sleep well', kind: 'sticker', hangs: false, product: 'gift_sleepy_moon', image: require('../../assets/gifts/sticker_moon.png') },
  { id: 'paper_plane', name: 'Paper Plane', line: 'Thinking of you from far away', kind: 'sticker', hangs: false, product: 'gift_paper_plane', image: require('../../assets/gifts/sticker_plane.png') },
  { id: 'golden_quill', name: 'Golden Quill', line: 'For someone good with words', kind: 'sticker', hangs: false, product: 'gift_golden_quill', image: require('../../assets/gifts/feather_bookmark.png') },
  { id: 'first_prize', name: 'First Prize', line: 'The best person I’ve talked to here', kind: 'medal', hangs: true, product: 'gift_first_prize', image: require('../../assets/gifts/first_prize.png') },
  { id: 'best_friend', name: 'Best Friend Trophy', line: 'The biggest thank you there is', kind: 'medal', hangs: false, product: 'gift_best_friend', image: require('../../assets/gifts/trophy.png') },
];

const BY_ID = new Map<string, GiftType>(GIFTS.map((g) => [g.id, g]));

/** A gift by id. Undefined for gifts newer than this version of the app. */
export function giftType(id: string | null | undefined): GiftType | undefined {
  return id ? BY_ID.get(id) : undefined;
}

/** A gift someone was given. `username` is null if the giver left Nooks Owl. */
export type Gift = {
  id: string;
  gift: string;
  /** Only you see the notes on your own gifts. */
  note: string | null;
  status: 'new' | 'shown' | 'private';
  worn: boolean;
  created_at: string;
  from_id: string | null;
  username: string | null;
  avatar_path: string | null;
};

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/** Someone's gifts, newest first: all of mine, or what's on someone else's shelf. */
export async function listGifts(userId: string): Promise<Gift[]> {
  const rows = check(await supabase.rpc('list_gifts', { target: userId })) as Gift[];
  // Skip gifts this version of the app has no picture for.
  return rows.filter((g) => BY_ID.has(g.gift));
}

export async function setGiftStatus(id: string, status: 'shown' | 'private') {
  check(await supabase.rpc('set_gift_status', { p_id: id, p_status: status }));
}

/** Wears a gift beside my name (one at a time), or takes it off. */
export async function wearGift(id: string, on: boolean) {
  check(await supabase.rpc('wear_gift', { p_id: id, p_on: on }));
}

export type GiftOptions = { blocked_reason: string | null; can_note: boolean; free_left: number };

export async function getGiftOptions(to: string): Promise<GiftOptions> {
  const rows = check(await supabase.rpc('gift_options', { target: to })) as GiftOptions[];
  if (!rows[0]) throw new Error('Please sign in again.');
  return rows[0];
}

export async function sendFreeGift(to: string, gift: GiftId, note: string) {
  check(await supabase.rpc('send_free_gift', { target: to, p_gift: gift, p_note: note.trim() || null }));
}

async function giftServer<T>(body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke('send-gift', { body });
  if (error) {
    // The function explains what went wrong in its JSON body.
    const ctx = (error as { context?: Response }).context;
    const b = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(b?.error ?? 'Could not reach Nooks Owl. Check your connection and try again.');
  }
  return data as T;
}

/** Gifts I've paid for but that were never delivered (say the connection dropped): gift id → how many. */
export async function unusedGifts(): Promise<Partial<Record<GiftId, number>>> {
  return (await giftServer<{ unused: Partial<Record<GiftId, number>> }>({ action: 'unused' })).unused;
}

/** Delivers a gift I've paid for. */
export async function sendPaidGift(to: string, gift: GiftId, note: string) {
  await giftServer({ action: 'send', to, gift, note: note.trim() || null });
}

/** The paid gifts as the store sells them, by product id, with prices in the person's own currency. */
export async function getGiftProducts(): Promise<Map<string, PurchasesStoreProduct>> {
  if (!PURCHASES_AVAILABLE) return new Map();
  const ids = GIFTS.flatMap((g) => (g.product ? [g.product] : []));
  const products = await Purchases.getProducts(ids, Purchases.PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  return new Map(products.map((p) => [p.identifier, p]));
}

/** Buys one gift. Resolves false if the person backed out of the store sheet. */
export async function buyGift(product: PurchasesStoreProduct): Promise<boolean> {
  try {
    await Purchases.purchaseStoreProduct(product);
    return true;
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return false;
    throw e;
  }
}
