// Supabase Edge Function: records a paid gift after the App Store purchase.
//
// Called two ways:
//  1. By the app right after someone buys a gift (with their login), with
//     { to, gift, line, transactionId }. It asks RevenueCat whether this person really bought that
//     gift's product in that transaction, then records the gift (once per transaction).
//  2. By a RevenueCat webhook (with the shared secret in the Authorization header). On a refund
//     ("CANCELLATION" of a gift product) the gift leaves the receiver's shelf.
//
// Secrets (supabase secrets set ...):
//   REVENUECAT_SECRET_KEY    the same secret key owl-plus uses (sk_...)
//   REVENUECAT_WEBHOOK_AUTH  the same shared secret owl-plus uses, if a webhook points here
// Deploy with: supabase functions deploy send-gift --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2';

/** Gift id -> App Store product id. Free gifts have no product. */
const PRODUCTS: Record<string, string> = {
  library_bookmark: 'gift_library_bookmark',
  good_listener: 'gift_good_listener',
  storyteller: 'gift_storyteller',
  best_speaker: 'gift_best_speaker',
  class_monitor: 'gift_class_monitor',
  first_prize: 'gift_first_prize',
  golden_owl: 'gift_golden_owl',
};
const PRODUCT_IDS = new Set(Object.values(PRODUCTS));
const LINES = new Set(['thanks', 'great_talk', 'good_night', 'well_said', 'keep_going', 'made_my_day']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

/** The project's admin key. Newer projects expose it as SUPABASE_SECRET_KEYS. */
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    return keys.default ?? Object.values(keys)[0] ?? '';
  } catch {
    return '';
  }
}

type Purchase = { id?: string; store_transaction_id?: string; purchase_date?: string };

/** True when RevenueCat has this person buying `product` in store transaction `tx`. */
async function boughtIt(userId: string, product: string, tx: string): Promise<boolean> {
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${Deno.env.get('REVENUECAT_SECRET_KEY')}` },
  });
  if (!res.ok) throw new Error(`RevenueCat ${res.status}`);
  const body = await res.json();
  const purchases: Purchase[] = body?.subscriber?.non_subscriptions?.[product] ?? [];
  return purchases.some((p) => p.store_transaction_id === tx || p.id === tx);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  if (!Deno.env.get('REVENUECAT_SECRET_KEY')) return json({ error: 'Gifts are not set up yet' }, 503);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } });
  const header = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const body = await req.json().catch(() => ({}));

  // A RevenueCat webhook: take refunded gifts off the shelf.
  const webhookSecret = Deno.env.get('REVENUECAT_WEBHOOK_AUTH');
  if (webhookSecret && header === webhookSecret) {
    const e = body?.event ?? {};
    if (e.type === 'CANCELLATION' && PRODUCT_IDS.has(e.product_id) && typeof e.transaction_id === 'string') {
      const { error } = await admin.rpc('refund_paid_gift', { store_tx: e.transaction_id });
      if (error) return json({ error: error.message }, 500);
    }
    return json({ ok: true });
  }

  // The app, right after a purchase.
  const { data } = await admin.auth.getUser(header);
  if (!data.user) return json({ error: 'Not signed in' }, 401);
  const sender = data.user.id;
  const to = String(body?.to ?? '');
  const gift = String(body?.gift ?? '');
  const tx = String(body?.transactionId ?? '');
  const line = typeof body?.line === 'string' && LINES.has(body.line) ? body.line : null;
  const product = PRODUCTS[gift];
  if (!UUID.test(to) || !product || !tx) return json({ error: 'Something was missing from the gift' }, 400);

  let ok = false;
  try {
    ok = await boughtIt(sender, product, tx);
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
  if (!ok) return json({ error: 'We couldn’t find that purchase yet. Try again in a moment.' }, 402);

  const { data: id, error } = await admin.rpc('record_paid_gift', {
    sender,
    receiver: to,
    gift,
    line,
    store_tx: tx,
  });
  if (error) return json({ error: error.message }, 500);
  return json({ id });
});
